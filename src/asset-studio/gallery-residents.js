import {stepStride} from './ground-stride.js';
import {mudFrame} from './hopper-frame.js';
import {stepAxial} from './axial-motion.js';
import {surveyMeals} from './coastal-bed-meals.js';
import {notice} from './animal-attention.js';
import {power} from './wildlife-defence.js';
import {activity,bedScour,engagement,findGallery,gallery,galleryHeight,galleryRates,respire,suitableBottom,sustainable,throughput} from './bed-gallery.js';

const {cos,sin,hypot,atan2,min,max,PI}=Math;
const supported=a=>a.worm?a.contacts:a.stride.contacts>0;
export function startMudShrimp(a,land){
 if(a.stride)return;
 const frame=mudFrame(a);
 a.bed=a.bedY;
 a.densityKgM3=1090;
 stepStride(a,0,{land},null,frame);
}

function orient(p,a){
 // The passage works either way around. Back up when the centre
 // is astern rather than pirouetting inside a narrow run.
 const dx=p.x-a.x,dz=p.z-a.z;
 const sign=cos(p.yaw-a.yaw)<0?-1:1;
 const angle=p.yaw+(sign<0?PI:0);
 const dist=hypot(dx,dz);
 if(dist>.39*p.length)return {heading:atan2(dz,dx),speed:1};
 const forward=(dx*cos(angle)+dz*sin(angle))/p.length;
 const cross=(dz*cos(angle)-dx*sin(angle))/p.r;
 const speed=min(1,max(-.55,forward*5));
 return {heading:angle+min(.61,max(-.61,cross))*(speed<0?-1:1),speed};
}

export function workGallery(a,dt,ctx,s,water,escape,opening=false){
 const {land,ecology:e,time}=ctx,key=a.foodSector??a.sectorKey;
 const L=a.len*a.sizeScale,bed=land.height(a.x,a.z);
 const list=ctx.sectors?.get(a.sectorKey)?.galleries;
 const air=activity(e.foodAt('marineOxygen',key));
 const current=ctx.flow??ctx.sea?.flow?.(a.x,a.z)??{x:0,z:0};
 const p=findGallery(list,a);
 const viable=air>0&&e.foodAt('sedimentFood',key)>.02&&water>bed+.25*L&&
  (p||suitableBottom(s,land,a.x,a.z,bed))&&
  sustainable(s.duct,p?.scour??bedScour(land,a.x,a.z),e,key,p?.bed??bed);
 let heading=a.yaw,speed=0;
 const at=p&&viable;
 if(escape!=null){
  heading=escape;speed=3.2*power(a);
 }else if(!viable){
  const left=a.yaw-.94,right=a.yaw+.94;
  const depth=y=>land.height(a.x+L*cos(y),a.z+L*sin(y));
  heading=depth(left)<depth(right)?left:right;
  speed=1;
 }else if(at){
  ({heading,speed}=orient(p,a));
  if(hypot(a.x-p.x,a.z-p.z)>.31*L)notice(a,'lip','shelter',p.x,p.bed,p.z,.71,time,.5);
  else{
   const intake=p.ports[cos(a.yaw-p.yaw)>0?1:0];
   const drift=.17*L/max(.01,hypot(current.x,current.z));
   notice(a,'intake','food',intake.x-current.x*drift,intake.bed+p.r,intake.z-current.z*drift,.72,time,.5);
  }
 }
 const local=p?{...ctx,footingSurface:{height(x,z){
  const h=galleryHeight(p,x,z);
  return h>0?p.bed+h:-Infinity;
 }}}:ctx;
 const drive={heading,speed:speed*s.speed,escaping:escape!=null};
 if(a.worm){
  stepAxial(a,dt,local,drive);
  a.falling=!a.contacts&&a.y>a.bedY+L*.083;
 }else{
  stepStride(a,dt,local,drive,mudFrame(a));
  a.speed=hypot(a.vx,a.vz);a.bedY=a.bed;
  a.falling=!a.stride.contacts&&a.y>a.bed+.18*L;
 }
 const contact=supported(a)&&!a.falling;
 a.ashore=a.y>=water;
 const tending=escape==null&&viable&&contact&&!a.ashore;
 let ration=0;
 a.pumping=0;
 if(tending&&p){
  const effort=air*power(a)*engagement(p,a);
  const v=throughput(a,p,ctx,water,effort);
  a.pumping=effort;
  if(!opening){
   p.work=max(p.work??0,effort);
   respire(e,key,v.used,dt);
  }
  ration=v.ration;
 }else if(tending&&list&&!p){
  // Work can start on any patch of wet, fine sediment under the animal.
  const q=gallery(a,land);
  q.work=air*power(a);
  list.push(q);
 }
 a.gait+=dt*2*PI*s.duct.hz*a.pumping;
 a.state=a.stateLabel=a.falling?(a.ashore?'falling':'sinking'):escape!=null?'escaping':
  !viable?'seeking water':ration>.1?'filtering':tending?'working sediment':'searching';
 if(a.ashore)a.energy=max(0,a.energy-.002*dt);
 return ration;
}

// Occupied channels under background flow have the equilibrium bound
// fraction for their local fines and oxygen. Resolve support and stance
// before the first live tick. Historical meals are in the opening ledger.
export function settleGallery(a,s,rec,land,ecology,key,seaLevel){
 const p=gallery(a,land);
 const air=activity(ecology.foodAt('marineOxygen',key));
 p.bound=galleryRates(p,ecology,key,undefined,air).limit;
 if(!p.bound)return;
 rec.galleries.push(p);
 const ctx={land,ecology,seaLevel,sectors:new Map([[key,rec]])};
 let ration=0;
 for(let i=0;i<12;i++){
  ctx.time=(i-11)/30;
  ration=workGallery(a,1/30,ctx,s,seaLevel,null,true);
 }
 surveyMeals(a,ctx,()=>ration,2*PI*s.duct.hz*a.pumping);
}
