import {amphipodFrame} from './hopper-frame.js';
import {surveyMeals} from './coastal-bed-meals.js';
import {stepStride} from './ground-stride.js';
import {power} from './wildlife-defence.js';
import {notice} from './animal-attention.js';
import {aerobicScope} from './coastal-bed-stocks.js';
import {bedExposure} from './coastal-bed-life.js';
import {nearestPocket,pocketCover,rimHeight,conditions} from './sediment-pocket.js';
import {amphipodPose} from './amphipod-form.js';

const {cos,sin,atan2,min,max,hypot}=Math;
export function startAmphipod(a,land){
 a.densityKgM3=1090;
 if(a.stride)return;
 a.bed=a.bedY;
 stepStride(a,0,{land},null,amphipodFrame(a));
}

// Locomotion follows the feet, tail and water solver even during descent.
// Exposed antennae fan suspended particles towards the mouth. Current
// above the surrounding leaves differs from that at the sheltered legs.
export function workAmphipod(a,dt,ctx,s,water,escape){
 const frame=amphipodFrame(a),L=frame.length,key=a.foodSector??a.sectorKey;
 const rec=ctx.sectors?.get(a.sectorKey);
 const p=nearestPocket(rec?.pockets,a,rec);
 const {cover,work}=conditions(ctx.ecology,key,{bed:a.bedY},ctx.alongWorldFn?.(ctx.land,a.x,a.z));
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z)??{x:0,z:0};
 const exposure=bedExposure(cover)*(1-pocketCover(p,a,rec));
 const medium={...ctx,flow:{x:flow.x*exposure,z:flow.z*exposure,y:flow.y??0}};
 if(rec?.earth)medium.footingSurface={
  floor:(x,z)=>ctx.land.height(x,z)+rimHeight(p,x,z,rec),height:()=>-Infinity
 };
 else if(p)medium.footingSurface={height:(x,z)=>p.bed+rimHeight(p,x,z)};
 const speed=hypot(flow.x,flow.z);
 const bearing=speed>.002?atan2(-flow.z,-flow.x):p?.yaw??a.yaw;
 let heading=bearing,pace=0;
 if(escape!=null){
  heading=escape;pace=2.6*s.speed*power(a);
 }else if(p&&work>0){
  const dist=hypot(a.x-p.x,a.z-p.z);
  if(dist>.14*L){
   heading=atan2(p.z-a.z,p.x-a.x);
   // Aim one foot placement inside the feeding reach. Approaching
   // the exact threshold asymptotically causes repeated restarts.
   pace=min(s.speed,(dist-(rec?.earth ? .10 : .14)*L)*7);
   notice(a,'rim','shelter',p.x,p.bed,p.z,.67,ctx.time,.42);
  }else{
   notice(a,'suspension','food',a.x+cos(bearing)*L,a.y+.17*L,a.z+sin(bearing)*L,.71,ctx.time,.5);
  }
 }else if(!work||a.ashore){
  heading=a.yaw+.44*sin(a.phase+ctx.time);
  // Compare two accessible patches when exposed by the tide.
  const left=heading-1,right=heading+1;
  const bed=h=>ctx.land.height(a.x+2*L*cos(h),a.z+2*L*sin(h));
  if(a.ashore)heading=bed(left)<bed(right)?left:right;
  pace=s.speed;
 }
 stepStride(a,dt,medium,{speed:pace,heading,escaping:escape!=null},frame);
 a.speed=hypot(a.vx,a.vz);
 a.bedY=rec?.earth?ctx.land.height(a.x,a.z):a.bed;
 a.falling=a.y>a.bed+frame.base+.09*L&&!a.stride.contacts;
 const [,y]=amphipodPose(a).mouth;
 const wet=y<water;
 const active=wet&&!a.falling&&escape==null&&a.stride.contacts>0;
 a.state=a.stateLabel=a.falling?wet?'sinking':'falling':escape!=null?'escaping':
  !wet?'seeking water':pace?'searching':!p||p.bound<.44?'binding sediment':'filtering';
 if(!wet)a.energy=max(0,a.energy-dt*.002);
 const oxygen=max(0,ctx.ecology.foodAt('marineOxygen',key)-.02);
 const ration=active?aerobicScope(oxygen):0;
 a.gait+=dt*(2+18*ration+4*a.speed/L);
 return ration;
}

// Start an occupied census with feet already supporting the animal on
// the banks. Resolve one second of the local stance at the survey phase.
// Regional history has already paid for feeding in this interval.
export function settleAmphipod(a,s,p,land,ecology,key,seaLevel,rec){
 const ctx={land,ecology,seaLevel,sectors:new Map([[key,rec??{pockets:[p]}]]),alongWorldFn:()=>a.homeAlong};
 let ration;
 for(let i=0;i<20;i++){
  ctx.time=(i-19)*.05;
  ration=workAmphipod(a,.05,ctx,s,seaLevel,null);
 }
 const food=ecology.foodAt(s.food,key);
 surveyMeals(a,ctx,()=>food>0?ration:0);
}
