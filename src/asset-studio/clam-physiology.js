import {gape,walker,loadCavity,limitStroke,shellGap} from './clam-vault.js';
import {mantleProperties} from './organism-materials.js';
import {dimensions,animalMass} from './wildlife-anatomy.js';
import {occupied,forEachAnimal,gulfSector} from './wildlife-presence.js';
import {nearbyBarriers,barriers,barrierIndex} from './wildlife-barriers.js';
import {addRemains} from './coastal-carrion.js';

const {PI,min,max,abs,exp,sqrt}=Math;
const unit=x=>min(1,max(0,x));
const carbonate=2650;

// Wet mantle and mineral are displaced volumes, not the water between
// the leaves. The two identities survive failure of their common joint.
export function joinValves(a,mineralKg,softM3){
 const kg=softM3*mantleProperties.density;
 a.valves=[-1,1].map(side=>({id:a.id+':valve:'+side,side,kg:.5*mineralKg}));
 a.displacedVolume=softM3+mineralKg/carbonate;
 a.densityKgM3=(mineralKg+kg)/a.displacedVolume;
 // Undisturbed, continuously immersed residents have equilibrated.
 Object.assign(a.hinge,{kg,capacityJ:3*kg,energyJ:3*kg,spent:false});
}

// Only energy lost to the normal impact is available for penetration.
// A blow to carbonate cannot rupture the adductor under the saddle.
export function mantleImpact(a,part,loss,radius){
 if(!a.valves||part?.materialId!=='clam-mantle')return;
 const area=PI*radius**2;
 const depth=loss/(area*mantleProperties.yieldStress);
 if(depth>.017*a.len)a.alive=false;
}

// The last hinge pose is the rest pose of each rigid fragment. Ignore
// spin about the long axis, dissipating that mode on rupture. Velocities
// are those of the translating centre of mass, also for the soft remains.
export function releaseValves(a,ctx,sim){
 const {x,y,z,yaw,vx,vy,vz,len,hinge}=a;
 const {ribs,phase,finish,angle,kg}=hinge;
 const width=.29*len,length=.7*len;
 const car={x,y,z,yaw,vx,vy,vz,len:length,width,height:6*kg/(PI*width*length*mantleProperties.density),
  radius:length/2,foodSector:gulfSector(a),densityKgM3:mantleProperties.density,
  subtidal:y<(ctx.sea?.height?.(x,z)??ctx.seaLevel),color:[.27,.41,.37],nutrition:1,unitMass:.008,ttl:120};
 const flow=ctx.ecology?.energyFlow;
 if(flow){flow.carrion+=car.unitMass;flow.deaths++;}
 if(sim)addRemains(sim,car);
 else (ctx.remains??=[]).push(car);
 return a.valves.map(v=>Object.assign(v,{
  speciesId:'clam-valve',commonName:'Giant clam valve',materialId:'shell-calc',
  x,y,z,yaw,vx,vy,vz,len,height:a.height,width:a.width*.5,shellBody:true,loose:true,emerged:true,
  locomotion:{fixed:true},subtidal:true,carried:false,displacedVolume:v.kg/carbonate,densityKgM3:carbonate,
  valve:{ribs,phase,finish,angle,side:v.side}
 }));
}

// The living pair and either detached plate are hollow obstacles.
// Locomotion proposals and articulated link contacts query the same gap.
export function shellObstacles(records){
 const parts=[];
 for(const rec of records.values())for(const a of rec.shellBed??[]){
  if(!(a.valves||a.valve))continue;
  const size=.67*a.len,mass=animalMass(a);
  parts.push({x:a.x,y:a.y,z:a.z,hx:size,hy:size,hz:size,pitch:.012*a.len,
   gap:(x,y,z,r)=>shellGap(a,x,y,z,r,r*2,r),
   impulse(x,y,z){
    if(!a.carried){a.vx+=x/mass;a.vy+=y/mass;a.vz+=z/mass;}
   }
  });
 }
 return parts.length?barrierIndex(parts):null;
}

// Sample physical bodies once per decision. Discard sub-resolution
// silhouettes before looking up costly population occupancy.
export function cavityLoads(ctx,sim,bodies){
 const loads=[];
 const p=ctx.stimuli?.player;
 if(p)loads.push({x:p.x,y:p.y-walker.eye+walker.height/2,z:p.z,
  l:2*walker.radius,w:2*walker.radius,h:walker.height});
 function visit(b){
  if((b.len??b.size*2)<.10||b.shellBody)return;
  const {l,w,h}=dimensions(b);
  if(max(l,w)*h<.015||!occupied(b,ctx.ecology))return;
  loads.push({x:b.x,y:b.y,z:b.z,yaw:b.bodyYaw??b.yaw,l,w,h});
 }
 if(sim)forEachAnimal(sim,visit);
 else for(const b of ctx.agents??[])visit(b);
 for(const {a:b} of bodies){
  if(b.hinge)continue;
  loads.push({x:b.x,y:b.y,z:b.z,yaw:b.yaw,...dimensions(b)});
 }
 for(const b of ctx.remains??[]){
  const k=Math.cbrt(b.nutrition??1);
  if(b.len)loads.push({x:b.x,y:b.y,z:b.z,yaw:b.yaw,l:k*b.len,w:k*b.width,h:k*b.height});
 }
 for(const b of (ctx.sea?.stones??ctx.physics?.shore?.stones)?.local?.values()??[]){
  const h=b.bearingHeight??b.thickness,d=2*b.radius;
  if(d*h>=.015)loads.push({x:b.px,y:b.floor+b.lift+h*.5,z:b.pz,l:d,w:d,h});
 }
 return loads;
}

// A slow background gape follows exposure. Rapid protective contraction
// works against a torsional spring and requires continued activation to
// hold tension even at a hard stop. The usable short-term reserve is in
// joules. New work comes from irradiance intercepted by the open mantle.
export function contract(a,dt,rest,irradiance,loads,land){
 const h=a.hinge;
 const field=barriers(land);
 const end=loads.length;
 if(field)for(const b of nearbyBarriers(field,a.x,a.z,a.len))
  loads.push({x:b.x,y:b.y,z:b.z,l:2*b.hx,w:2*b.hz,h:2*b.hy});
 const {intrusion,walls}=loadCavity(a,loads);
 loads.length=end;
 const effort=h.spent?0:intrusion?1:unit(2.8*a.alarm);
 const target=h.spent?gape:rest*(1-effort);
 const k=(target<h.angle?16:4.6)/sqrt(a.len);
 const delta=h.angle-target,v=h.rate+k*delta,q=exp(-k*dt);
 const next=max(0,min(gape,target+(delta+v*dt)*q));
 const angle=limitStroke(h.angle,next,walls);
 const work=.5*h.kg*max(0,(rest-angle)**2-(rest-h.angle)**2);
 const demand=effort*(work+.24*h.kg*dt);
 const income=.10*irradiance*.23*a.len**2*(h.angle/gape)*(1-effort)*dt;
 const available=h.energyJ+income;
 const limited=demand>available;
 h.angle=limited?h.angle+(angle-h.angle)*(available/demand):angle;
 h.rate=angle!==next||next===0||next===gape||limited?0:(h.rate-k*v*dt)*q;
 h.energyJ=max(0,min(h.capacityJ,available-demand));
 // Excitable muscle cannot fire again on a trickle of incoming light.
 if(!h.energyJ)h.spent=true;
 else if(h.energyJ>=.7*h.capacityJ)h.spent=false;
 a.state=h.spent?'recovering':h.angle<.05?'closed':h.rate<-.04?'withdrawing':
  effort&&abs(target-h.angle)>.01?'braced':'mantle extended';
}
