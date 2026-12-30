// Historical analytical yard survey. Only the original standalone
// experiment imports this entry point. Live water uses water-support.js.
import {inspectSections} from './mound-yard.js';
import {Vector3 as V} from 'three';
import {posedLobe} from './prop-contact.js';
import {emptyInventory,mixInventory,withdraw} from '../material-transfer.js';
import {surfaceState,phaseState} from '../material-reactions.js';

const pi=Math.PI,sphere=4*pi/3,zero=new V();

inspectSections((g,profile,thick,h)=>{
 g.basin=openCavity(y=>profile((y-thick)/(h-thick))-.68*thick,thick,h);
 g.restoreSurvey=(rows,sim)=>restoreFill(g,rows[0],sim);
});

// A turned shell is a particularly simple open cavity. Integrate disks
// normal to its axis, clipped by a horizontal free surface. Midpoint
// quadrature in height, analytic circular segments in the transverse plane.
export function openCavity(radius,bottom,top,n=32){
 const step=(top-bottom)/n;
 const disks=Array.from({length:n},(_,i)=>{
  const y=bottom+(i+.5)*step,r=radius(y);
  return {y,r,volume:pi*r*r*step};
 });
 const capacity=disks.reduce((v,d)=>v+d.volume,0);
 return {bottom,top,lip:radius(top),capacity,disks,step};
}

// Height relative to the centre of the mouth.
export function belowLip(basin,cos,y){
 const sin=Math.sqrt(Math.max(0,1-cos*cos));
 let v=0;
 for(const disk of basin.disks){
  const d=y+cos*(basin.top-disk.y),a=sin*disk.r;
  const w=Math.abs(cos)*basin.step;
  if(a<w*.5)v+=disk.volume*Math.min(1,Math.max(0,.5+d/w));
  else if(d>=a)v+=disk.volume;
  else if(d>-a){
   const t=d/a;
   v+=disk.volume*(Math.acos(-t)+t*Math.sqrt(1-t*t))/pi;
  }
 }
 return v;
}

function surface(basin,c,volume){
 let lo=-basin.top-basin.lip,hi=-lo;
 for(let i=0;i<20;i++){
  const y=(hi+lo)*.5;
  if(belowLip(basin,c,y)<volume)lo=y;else hi=y;
 }
 return (lo+hi)*.5;
}

export function waterFrame(props,tile,g){
 const b=g.basin;
 props.grainPose(g,tile,props.land,props.sand);
 // Use the carried floor and the same pivot as the wall contacts.
 const e=posedLobe(g.walls[0],0,{});
 const axis=new V(e.nx,e.ny,e.nz).normalize();
 const mouth=new V(e.cx,e.cy,e.cz).addScaledVector(axis,b.top-.5*b.bottom);
 const low=new V(axis.x,0,axis.z);
 const sin=low.length();
 if(sin<1e-7)low.set(1,0,0);else low.divideScalar(sin);
 const rim=mouth.clone().addScaledVector(new V(low.x*axis.y,-sin,low.z*axis.y),b.lip);
 return {axis,low,mouth,rim,sin};
}

function changeLoad(v,dm,velocity){
 const {g,body}=v,m=g.mass;
 g.mass=Math.max(0,m+dm);
 for(const h of g.manual?.handles??[])if(h.grip.mass!=null)h.grip.mass+=dm;
 if(!body||g.mass<=0)return;
 body.invMass=1/g.mass;
 // Water has its own displaced volume when immersed. The dry wall
 // displaces only its stock volume once the mouth floods.
 const water=g.basin.water.mass,solid=(g.mass-water)/g.grain.relativeDensity;
 body.relativeDensity=g.mass/(solid+water);
 if(body.held)return;
 for(const a of ['x','y','z'])body['v'+a]+=(velocity[a]-body['v'+a])*dm/g.mass;
 body.speed=Math.hypot(body.vx,body.vz);body.revision++;
}
function receive(v,source,volume,velocity,pooled=volume){
 const b=v.g.basin,w=b.water,kg=volume*w.material.density;
 v.body??=v.sim.pondSea.stones?.track?.(v.g,v.key);
 mixInventory(w,source,kg);
 w.pooled=(w.pooled??0)+pooled;
 Object.assign(w,phaseState(w.material,w.h));
 changeLoad(v,kg,velocity);
 v.dirty=true;
}

function spill(sim,v,volume,speed){
 const sea=sim.pondSea,b=v.g.basin,w=b.water,{low,rim,axis}=v.frame;
 const r=Math.cbrt(volume/sphere),s=v.body;
 const kg=Math.min(w.mass,volume*w.material.density);
 const pooled=(w.pooled??0)*(kg/w.mass);
 const displacement=axis.y>0?r+.003:0;
 const drop={x:rim.x+low.x*displacement,y:rim.y,z:rim.z+low.z*displacement,
  vx:(s?.held?v.g.manual?.vx:s?.vx)??0,vy:(s?.held?v.g.manual?.vy:s?.vy)??0,
  vz:(s?.held?v.g.manual?.vz:s?.vz)??0,r,flow:true,poolVolume:pooled};
 // The jet exits along the falling edge. At inversion gravity accelerates
 // it down the throat. The remaining stock takes the opposite impulse.
 const radial=Math.max(0,axis.y);
 drop.vx+=low.x*radial*speed;drop.vz+=low.z*radial*speed;
 drop.vy-=Math.sqrt(1-radial*radial)*speed;
 if(sea.appendDrop?!sea.appendDrop(drop):!sea.drops?.push(drop))return false;
 if(sim.materialWorld.liquids){
  const d=sim.materialWorld.liquids.drop(sim,drop);
  d.mass=d.bulkWater=d.water=0;
  mixInventory(d,w,kg);
  Object.assign(d,phaseState(d.material,d.h));
 }
 withdraw(w,kg);w.pooled-=pooled;
 changeLoad(v,-kg,{x:drop.vx,y:drop.vy,z:drop.vz});
 v.dirty=true;
 return true;
}

// Only finite water parcels cross the aperture. The transit entry moves
// with the water until its final landing. Spray samples carry no inventory.
export function catchWater(sea,d,from){
 if(!(d.poolVolume||d.flow)||d.held||sea.cavities?.at(d))return false;
 for(const v of sea.openVessels.values()){
  const {frame,sim,g}=v,b=g.basin;
  if(!frame||g.spent)continue;
  const {axis,mouth}=frame;
  const a=new V().subVectors(from,mouth),z=new V().subVectors(d,mouth);
  const h=a.dot(axis),k=z.dot(axis);
  if(h<0||k>=0||a.lerp(z,h/(h-k)).lengthSq()>b.lip*b.lip)continue;
  const w=b.water,rho=w.material.density;
  const drop=sim.materialWorld.liquids.drop(sim,d);
  const available=drop.mass*(1-drop.lost)/rho;
  const take=Math.min(available,b.capacity-w.mass/rho);
  if(drop.melt<=0||take<=1e-12)continue;
  // An authored outlet can also supply a finite jet. Only the fraction
  // borrowed from the sea can repay its transit ledger on landing.
  const pooled=(d.poolVolume??0)*(take/available);
  receive(v,drop,take,{x:d.vx,y:d.vy,z:d.vz},pooled);
  withdraw(drop,take*rho);
  if(d.poolVolume)d.poolVolume-=pooled;
  d.r=drop.radius=Math.cbrt((available-take)/sphere);drop.area=4*pi*d.r*d.r;
  return take===available;
 }
 return false;
}

function exchange(sim,v,dt){
 const {g,frame:{axis,mouth,rim,sin}}=v,sea=sim.pondSea,pools=sea.pools;
 const b=g.basin,w=b.water,rho=w.material.density;
 const gravity=-sim.world.gravity.y;
 if(!(gravity>0))return;
 const volume=w.mass/rho;
 const external=sea.height(rim.x,rim.z);
 const head=external-rim.y;
 const area=pi*b.lip*b.lip;
 // Limit either direction at equal heads. Even a coarse tick should
 // never empty a partially immersed cup below the outside waterline.
 const target=g.spent?0:head>0?belowLip(b,axis.y,external-mouth.y):
  axis.y>0?belowLip(b,axis.y,-b.lip*sin):0;
 if(head>0&&pools?.withdrawAt&&volume<target){
  const flux=.62*area*Math.sqrt(2*gravity*head)*Math.min(1,head/(2*b.lip*sin||head));
  const amount=Math.min(target-volume,pools.availableAt(rim),dt*flux);
  if(amount>1e-12){
   const src=surfaceState(w.material,'',rim,area,amount*rho);
   const flow=sea.flow?.(rim.x,rim.z,rim.y)??zero;
   pools.withdrawAt(rim,amount);
   receive(v,src,amount,flow);
  }
 }
 const excess=volume-target;
 if(excess>1e-12){
  const inside=mouth.y+surface(b,axis.y,volume);
  const depth=Math.max(0,inside-Math.max(external,rim.y));
  // A partly wet rim acts as a weir. A downward-facing opening
  // discharges over the aperture instead, including the last drops.
  const fall=g.spent||axis.y<=0&&head<=0?Math.max(depth,excess/area):depth;
  if(fall>0){
   const speed=Math.sqrt(2*gravity*fall);
   const section=g.spent||axis.y<=0?area:Math.min(area,2*b.lip*fall);
   spill(sim,v,Math.min(excess,.62*dt*speed*section),speed);
  }
 }
}

export function savedFill(w){
 const {mass,h,bulkWater,water,pooled,trapped,solutes}=w;
 return {mass,h,bulkWater,water,pooled,trapped,solutes:solutes&&{...solutes}};
}
export function restoreFill(g,fill,sim){
 const w=emptyInventory(sim.waterMaterial,'',new V());
 Object.assign(w,fill,phaseState(w.material,fill.h));
 if(fill.solutes)w.solutes={...fill.solutes};
 g.basin.water=w;
 g.mass+=w.mass;
 const body=sim.pondSea?.stones?.body(g);
 if(body)changeLoad({body,g},0,zero);
}

export function stepVessels(props,dt){
 const sim=props.view.activePhysics,sea=sim?.pondSea;
 if(!sim?.waterMaterial||!sea)return;
 const active=sea.openVessels??=new Map();
 for(const [key,tile] of props.tiles)for(const g of tile.groups){
  const b=g.basin;
  if(!b)continue;
  if(g.spent&&!b.water?.mass)continue;
  let v=active.get(g);
  if(!v){
   b.water??=emptyInventory(sim.waterMaterial,'',new V());
   active.set(g,v={sim,key,tile,g});
  }
  const body=sea.stones?.body(g);
  if(v.body!==body){
   v.body=body;
   if(body&&b.water.mass)changeLoad(v,0,zero);
  }
  v.frame=waterFrame(props,tile,g);
  exchange(sim,v,dt);
  if(v.dirty){
   const st=g.manual??props._activateGroup(key,tile,g);
   if(!st.held&&v.body)st.sleeping=true;
   st.water=b.water.mass?[savedFill(b.water)]:undefined;
   props._savePose(st);v.dirty=false;
  }
 }
 for(const [g,v] of active)if(props.tiles.get(v.key)!==v.tile||g.spent&&!g.basin.water.mass)active.delete(g);
}

// Cross the same cavity with a horizontal plane. Each strip runs
// perpendicular to the tilt and ends at the circular wall on both sides.
export function waterRows(vessels,eye,rows){
 for(const v of vessels.values()){
  const {axis,low,mouth,sin}=v.frame,b=v.g.basin,w=b.water;
  if(!w.mass||v.g.spent||mouth.distanceToSquared(eye)>17**2)continue;
  const level=Math.min(0,surface(b,axis.y,w.mass/w.material.density));
  const span=b.lip+b.top*sin,width=span/16;
  for(let i=-16;i<16;i++){
   const x=width*(i+.5),y=b.top+x*sin+level*axis.y;
   const disk=b.disks[Math.floor((Math.min(b.top-1e-7,y)-b.bottom)/b.step)];
   if(!disk||y>b.top+1e-5)continue;
   const length=disk.r**2-(axis.y*x-level*sin)**2;
   if(length<=0)continue;
   const a=Math.sqrt(length);
   rows.push({cx:mouth.x+low.x*x,cy:mouth.y+level,cz:mouth.z+low.z*x,
    ax:-low.z*a,ay:0,az:low.x*a,bx:low.x*width*.85,by:0,bz:low.z*width*.85,
    nx:0,ny:.0018,nz:0,r:.16,g:.32,b:.36,rough:.08,maxRange:-17});
  }
 }
}
