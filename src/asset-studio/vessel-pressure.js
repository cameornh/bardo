import {Vector3,Quaternion} from 'three';
import {recordLoad} from './fracture.js';
import {activeMass,conditionLiquid,heat} from './material-reactions.js';
import {waterSaturationK} from './boiling.js';

const airR=287.05,steamR=461.5;
const vec=p=>new Vector3().copy(p);
const basis=i=>new Vector3().setComponent(i,1);
const range=1.6,epsilon=1e-5;
const displacement=s=>activeMass(s)/s.material.density;

// Work in the bottom collider's frame. Six short inside-out casts give a
// local control volume. Resolve seams at panel boundaries, even for a slit
// much smaller than the physics contact skin. Curved faces use quadrature.
function enclosure(sim,seed,records){
 const {world,R}=sim;
 const filter=c=>!c.isSensor()&&records.has(c.parent()?.handle);
 const cast=(dir,origin=seed)=>world.castRay(new R.Ray(origin,dir),range,true,undefined,undefined,undefined,sim.ground,filter);
 const floor=cast(new Vector3(0,-1,0));
 if(!floor||floor.timeOfImpact<epsilon)return;
 const q=new Quaternion().copy(floor.collider.rotation());
 const axes=[0,1,2].map(i=>basis(i).applyQuaternion(q));
 const center=seed.clone(),half=[];
 // An opening can lie directly above the boiling site. Probe either
 // side of a missed centreline before ruling out a perforated panel.
 function panel(direction,lateral){
  const hit=cast(direction);
  if(hit)return hit;
  const left=cast(direction,seed.clone().addScaledVector(lateral,-.012));
  const right=left&&cast(direction,seed.clone().addScaledVector(lateral,.012));
  if(right&&Math.abs(left.timeOfImpact-right.timeOfImpact)<epsilon)return left;
 }
 for(const [i,axis] of axes.entries()){
  const lateral=axes[(i+1)%3];
  const a=panel(axis,lateral),b=a&&panel(axis.clone().negate(),lateral);
  if(!b||Math.min(a.timeOfImpact,b.timeOfImpact)<epsilon)return;
  half.push(.5*(a.timeOfImpact+b.timeOfImpact));
  center.addScaledVector(axis,.5*(a.timeOfImpact-b.timeOfImpact));
 }
 const volume=8*half[0]*half[1]*half[2];
 if(volume<1e-6)return;
 const candidates=[],radius=Math.hypot(...half)+.004;
 world.collidersWithAabbIntersectingAabb(center,new Vector3(radius,radius,radius),c=>{
  if(!filter(c))return true;
  const record=records.get(c.parent().handle),entry={record};
  if(c.shapeType()===R.ShapeType.Cuboid){
   const h=c.halfExtents(),r=new Quaternion().copy(c.rotation()),pos=vec(c.translation()).sub(center);
   const dims=[0,1,2].map(i=>basis(i).applyQuaternion(r));
   const bounds=axes.map(axis=>{
    const d=pos.dot(axis),w=dims.map(n=>Math.abs(axis.dot(n)));
    if(Math.max(...w)<.9999999)return;
    const extent=h.x*w[0]+h.y*w[1]+h.z*w[2];
    return [d-extent,d+extent];
   });
   if(bounds.every(Boolean))entry.bounds=bounds;
  }
  candidates.push(entry);return candidates.length<384;
 });
 if(!candidates.length||candidates.length>=384)return;
 const faces=[],panels=new Map(),complex=candidates.some(e=>!e.bounds);
 let leak=0,largest=0,outlet,jet;
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const u=(axis+1)%3,v=(axis+2)%3,normal=axes[axis].clone().multiplyScalar(sign);
  const face=center.clone().addScaledVector(normal,half[axis]);
  const cuts=i=>{
   const h=half[i],points=new Set([-h,h]);
   for(const e of candidates)if(e.bounds)for(const x of e.bounds[i])if(x>-h&&x<h)points.add(x);
   if(complex)for(let k=1;k<7;k++)points.add(h*(2*k/7-1));
   // Ignore sub-skin seams from the float32 Rapier transforms of flush
   // faces. Keep the full outer dimensions when snapping panel edges.
   const sorted=[...points].sort((a,b)=>a-b),result=[-h];
   for(const x of sorted)if(x-result.at(-1)>epsilon&&x<h-epsilon)result.push(x);
   result.push(h);
   return result;
  };
  const xs=cuts(u),ys=cuts(v);
  if(xs.length*ys.length>2500)return;
  let missing=0;
  const patches=new Map();
  for(let i=1;i<xs.length;i++)for(let j=1;j<ys.length;j++){
   const x=(xs[i-1]+xs[i])*.5,y=(ys[j-1]+ys[j])*.5;
   const area=(xs[i]-xs[i-1])*(ys[j]-ys[j-1]);
   if(area<1e-12)continue;
   const point=face.clone().addScaledVector(axes[u],x).addScaledVector(axes[v],y);
   let record;
   if(complex){
    const dir=point.clone().sub(center).normalize();
    const hit=world.castRay(new R.Ray(center,dir),radius*1.25,false,undefined,undefined,undefined,sim.ground,filter);
    if(hit){record=records.get(hit.collider.parent().handle);point.copy(center).addScaledVector(dir,hit.timeOfImpact);}
   }else{
    const p=sign*half[axis];
    record=candidates.find(({bounds:b})=>b[axis][0]<=p+epsilon&&b[axis][1]>=p-epsilon&&
     b[u][0]<=x&&x<=b[u][1]&&b[v][0]<=y&&y<=b[v][1])?.record;
   }
   if(!record){
    missing+=area;
    if(area>largest){outlet=point;jet=normal;largest=area;}
    continue;
   }
   let patch=patches.get(record);
   if(!patch){patch={record,normal,area:0,point:new Vector3()};patches.set(record,patch);}
   patch.point.addScaledVector(point,area);
   patch.area+=area;
  }
  if(missing>half[u]*half[v])return;
  leak+=missing;
  for(const patch of patches.values()){
   patch.point.divideScalar(patch.area);
   const b=patch.record.body;
   panels.set(b,{p:b.translation(),q:b.rotation(),n:b.numColliders()});
   faces.push(patch);
  }
 }
 if(!faces.length)return;
 return {volume,faces,center,axes,half,panels,leak,outlet,jet};
}

function moved(g){
 for(const [body,{p,q,n}] of g.panels){
  if(!body.isValid()||body.numColliders()!==n)return true;
  const a=body.translation(),b=body.rotation();
  if(Math.abs(a.x-p.x)+Math.abs(a.y-p.y)+Math.abs(a.z-p.z)+Math.abs(b.x-q.x)+Math.abs(b.y-q.y)+Math.abs(b.z-q.z)+Math.abs(b.w-q.w)>epsilon)return true;
 }
 return false;
}

function inside(g,p){
 const delta=vec(p).sub(g.center);
 return g.axes.every((a,i)=>Math.abs(delta.dot(a))<g.half[i]+epsilon);
}

// Isentropic orifice with a discharge coefficient. Limit downstream ratio
// at Mach one. Both air and vapours cross in the upstream mass proportions.
export function discharge(area,up,down,T,R){
 const k=1.34,r=Math.max((2/(k+1))**(k/(k-1)),down/up);
 return .66*area*up*Math.sqrt(Math.max(0,2*k/((k-1)*R*T)*(r**(2/k)-r**((k+1)/k))));
}

class Pocket{
 constructor(g,pa,T){
  this.g=g;this.ambient=pa;this.T=T;this.members=[];
  this.steam=this.other=this.otherRT=0;
  this.air=null;this.pressure=pa;
 }
 volume(){
  const g=this.g;
  return Math.max(.02*g.volume,g.volume-this.members.reduce((sum,s)=>sum+displacement(s),0));
 }
 capacity(){
  return Math.max(.001,718*this.air+1450*this.steam+900*this.other);
 }
 update(){
  this.V=this.volume();
  this.air??=this.ambient*this.V/(airR*this.T);
  this.pressure=(this.air*airR+this.steam*steamR+this.otherRT)*this.T/this.V;
 }
 // Limit a flash by the saturation pressure reached during the same heat
 // step. Unspent energy stays in the liquid, ready to flash on release.
 flash(s,kg,latent){
  const m=s.material,mass=activeMass(s),wet=m.waterContent>.5;
  const gasR=wet?steamR:8.314*latent/((m.vaporEntropy??88)*m.boilingPoint);
  const C=this.capacity(),cv=wet?1450:900;
  const inventory=this.pressure*this.V/this.T;
  const initial=wet?waterSaturationK(this.pressure):0;
  let lo=0,hi=kg;
  for(let i=0;i<18;i++){
   const x=.5*(lo+hi);
   const mixT=(C*this.T+x*cv*s.t)/(C+x*cv);
   const pressure=(inventory+x*gasR)*mixT/(this.V+x/m.density);
   const extra=wet?waterSaturationK(pressure)-initial:
    s.boilK*8.314/(m.vaporEntropy??88)*Math.log(pressure/this.pressure);
   if(mass*(s.h-m.latentHeat-m.heatCapacity*(s.boilK+extra))>=x*latent)lo=x;
   else hi=x;
  }
  return lo;
 }
 evaporate(s,dt){
  // Below the boiling plateau, transfer stops at the water partial
  // pressure in the cavity. It is independent of outdoor wind and RH.
  if(!s.melt||s.gas||!s.bulkWater||s.t<273.16)return;
  const dew=waterSaturationK(this.steam*steamR*this.T/this.V);
  const kg=Math.min(s.bulkWater,activeMass(s)*.05,Math.max(0,s.t-dew)*s.area*dt*32/2.26e6);
  if(!kg)return;
  s.bulkWater-=kg;s.lost+=kg/s.mass;s.evaporated+=kg;
  heat(s,-kg*2.26e6);
  this.receive(kg,0,airR,s.t);
  conditionLiquid(s,this.pressure);
 }
 receive(water,other,R,T){
  const c=1450*water+900*other;
  this.T+=(T-this.T)*c/(this.capacity()+c);
  this.steam+=water;this.other+=other;this.otherRT+=other*R;
  this.update();
 }
 vent(sim,liquids,fraction,dt){
  const water=this.steam*fraction,other=this.other*fraction;
  this.air*=1-fraction;this.otherRT*=1-fraction;this.steam-=water;this.other-=other;
  if(!(water+other>0))return;
  const p=this.g.outlet??this.g.center,cell=sim.materialWorld.air.at(p);
  if(cell){cell.water+=water;cell.vapour+=other;}
  liquids.exhaustKg+=water+other;
  if(liquids.emissions.length<128&&water+other>1e-10){
   const last=this.plume;
   if(last&&liquids.time-last.time<.08){last.rate+=(water+other)/.08;return;}
   this.plume={time:liquids.time,position:p.clone(),y:p.y,rate:(water+other)/Math.max(.08,dt),
    radius:Math.max(.012,Math.sqrt(this.g.leak/Math.PI)),jet:this.g.jet,wet:water>=other};
   liquids.emissions.push(this.plume);
  }
 }
 advance(sim,liquids,dt){
  // Revisit openings as well as known moving walls. A new object can
  // plug a gap without disturbing any of the original boundary panels.
  if(moved(this.g)||this.g.leak&&liquids.time>=(this.refresh??0)){
   this.refresh=liquids.time+.125;
   const next=enclosure(sim,this.g.center,liquids.vessels);
   if(!next){
    // A departing lid or fragment is the last known outlet.
    const open=this.g.faces.find(f=>f.record.body.isValid()&&f.record.body.isDynamic());
    if(open){this.g.outlet=open.point;this.g.jet=open.normal;}
    return false;
   }
   this.g=next;
  }
  const prev=this.V;
  this.update();
  // Expansion does work. Relax to the wetted walls and the liquid through
  // finite heat exchange. Condensate deposits as film on the cold face.
  this.T*=Math.pow(prev/this.V,.34);
  const C=this.capacity();
  const exchange=(s,area,h)=>{
   if(!s)return;
   const joules=(s.t-this.T)*Math.min(C,activeMass(s)*s.material.heatCapacity)*(-Math.expm1(-dt*h*area/C));
   this.T+=joules/C;heat(s,-joules);
  };
  for(const s of this.members)exchange(s,s.area,65);
  for(const f of this.g.faces){
   const sites=f.record.field?.sites;
   if(!sites?.length)continue;
   const s=sites.reduce((a,b)=>a.position.distanceToSquared(f.point)<b.position.distanceToSquared(f.point)?a:b);
   exchange(s,f.area,8);
   if(this.steam>0){
    const dew=waterSaturationK(this.steam*steamR*this.T/this.V);
    const kg=Math.min(this.steam,Math.max(0,dew-s.t)*90*f.area*dt/2.26e6);
    if(kg){this.steam-=kg;s.water+=kg;heat(s,kg*2.26e6);}
   }
  }
  this.update();
  const {ambient,pressure,g,T,V}=this;
  const delta=pressure-ambient;
  if(g.leak){
   const mass=this.air+this.steam+this.other;
   if(delta>0){
    const out=discharge(g.leak,pressure,ambient,T,pressure*V/(mass*T))*dt;
    this.vent(sim,liquids,Math.min(delta/pressure,out/mass),dt);
   }else this.air+=Math.min(-delta*V/(airR*T),dt*discharge(g.leak,ambient,pressure,T,airR));
   this.update();
  }
  const gauge=this.pressure-ambient;
  if(Math.abs(gauge)>.01)for(const {record,normal,area,point} of g.faces){
   const force=normal.clone().multiplyScalar(gauge*area);
   recordLoad(record,force,point);
   if(record.body.isDynamic())record.body.applyImpulseAtPoint(force.multiplyScalar(dt),point,true);
  }
  return true;
 }
}

export class VesselPressure{
 pockets=new Set();
 // Resolve membership atomically. Adding a second copy of the batch
 // before releasing the first would artificially compress the gas.
 transfer(sim,liquids,sites){
  const affected=new Set();
  for(const s of sites){
   const old=s.pocket;
   const present=s.mass*(1-s.lost)>1e-12;
   let next=null;
   if(present)for(const p of this.pockets)if(inside(p.g,s.position)){next=p;break;}
   if(old&&old!==next){
    const i=old.members.indexOf(s);
    if(i>=0)old.members.splice(i,1);
    affected.add(old);
   }
   s.pocket=next;
   if(next){
    if(next!==old)next.members.push(s);
    affected.add(next);
   }else if(present)liquids.condition(sim,s);
  }
  for(const p of affected){
   p.update();
   for(const s of p.members)conditionLiquid(s,p.pressure);
  }
 }
 advance(sim,liquids,dt){
  for(const p of this.pockets)if(!p.advance(sim,liquids,dt)){
   p.vent(sim,liquids,1,dt);
   for(const s of p.members){s.pocket=null;liquids.condition(sim,s);}
   this.pockets.delete(p);
  }
 }
 connect(sim,liquids,baths){
  for(const p of this.pockets){
   for(const s of p.members)s.pocket=null;
   p.members.length=0;
  }
  if(!liquids.vessels.size){
   for(const p of this.pockets)p.vent(sim,liquids,1,.125);
   this.pockets.clear();return;
  }
  for(const s of baths){
   if(s.t<Math.min(320,s.boilK-2)||s.residue)continue;
   if([...this.pockets].some(p=>inside(p.g,s.position)))continue;
   const g=enclosure(sim,s.position,liquids.vessels);
   if(g)this.pockets.add(new Pocket(g,liquids.pressure(sim,s),sim.materialWorld.air.temperature));
  }
  for(const p of this.pockets){
   for(const s of baths)if(!s.pocket&&inside(p.g,s.position)){
    s.pocket=p;p.members.push(s);
   }
   if(p.members.length)p.ambient=liquids.pressure(sim,p.members[0]);
   p.update();
   if(!p.members.length&&p.g.leak&&Math.abs(p.pressure-p.ambient)<1&&p.steam+p.other<1e-9)this.pockets.delete(p);
  }
 }
}
