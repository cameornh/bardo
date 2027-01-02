import {establishedBed} from './gallery-earthwork.js';
import {moveSediment,patchAt,relief} from './sediment-work.js';
import {overlaps,volumes} from './sediment-volume.js';
import {stepStride} from './ground-stride.js';
import {mudFrame} from './hopper-frame.js';
import {stepAxial} from './axial-motion.js';
import {surveyMeals} from './coastal-bed-meals.js';
import {notice} from './animal-attention.js';
import {power} from './wildlife-defence.js';
import {section,localBed} from './gallery-section.js';
import {activity,bedScour,engagement,findGallery,gallery,galleryRates,respire,suitableBottom,sustainable,throughput} from './bed-gallery.js';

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
 const cross=atan2(dz*cos(angle)-dx*sin(angle),.48*p.length);
 const speed=min(1,max(-.55,forward*5));
 return {heading:angle+min(.61,max(-.61,cross))*(speed<0?-1:1),speed};
}

export function workGallery(a,dt,ctx,s,water,escape,opening=false){
 const {land,ecology:e,time}=ctx,key=a.foodSector??a.sectorKey;
 const L=a.len*a.sizeScale,bed=land.height(a.x,a.z);
 const rec=ctx.sectors?.get(a.sectorKey),list=rec?.galleries;
 const air=activity(e.foodAt('marineOxygen',key));
 const current=ctx.flow??ctx.sea?.flow?.(a.x,a.z)??{x:0,z:0};
 const near=findGallery(list,a);
 const q=near&&section(near);
 // A closed roof supports an animal arriving from above. An open
 // trench remains accessible while its occupant works down through it.
 const inside=near&&(q.depth<=2*q.r||a.y<bed+near.length*(2*q.r-q.depth));
 const p=inside?near:null;
 const viable=air>0&&e.foodAt('sedimentFood',key)>.02&&water>bed+.25*L&&
  (p||((!near||rec?.earth)&&suitableBottom(s,land,a.x,a.z,bed,L)))&&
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
 const site=rec?.earth&&patchAt(rec,a.x,a.z);
 const local=p?{...ctx,footingSurface:localBed(p,q,land,inside)}:site?{...ctx,footingSurface:{
  floor:(x,z)=>land.height(x,z)+relief(rec,x,z,a.y-bed),height:()=>-Infinity
 }}:near?{...ctx,footingSurface:localBed(near,q,land,inside)}:ctx;
 const drive={heading,speed:speed*s.speed,escaping:escape!=null};
 if(a.worm){
  stepAxial(a,dt,local,drive);
  a.falling=!a.contacts&&a.y>a.bedY+L*.083;
 }else{
  stepStride(a,dt,local,drive,mudFrame(a));
  a.speed=hypot(a.vx,a.vz);
  a.falling=!a.stride.contacts&&a.y>a.bed+.18*L;
 }
 // Keep the outer bed datum separate from the floor under the legs
 // and bristles. Rendering corrects only the terrain sampling offset.
 a.bedY=land.height(a.x,a.z);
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
   // When the working end turns into a wall, the share of the stroke
   // outside the pumping run excavates along the live body axis.
   const yaw=a.spine?.course??a.yaw;
   const lateral=(a.z-p.z)*cos(p.yaw)-(a.x-p.x)*sin(p.yaw);
   if(rec.earth&&a.y<bed&&Math.abs(lateral+.65*L*sin(yaw-p.yaw))>p.r){
    const reach=gallery({...a,yaw},land);
    reach.work=max(0,air*power(a)-effort);
    extendRun(rec,land,reach,a,dt);
   }
   respire(e,key,v.used,dt);
  }
  ration=v.ration;
 }else if(tending&&list&&!p){
  // Work can start on any patch of wet, fine sediment under the animal.
  const q=gallery(a.worm?{...a,yaw:a.spine.course}:a,land);
  q.work=air*power(a);
  if(q.cut>2*q.r/q.length){
   if(availablePatch(q,rec))list.push(q);
   else if(rec.earth)extendRun(rec,land,q,a,dt);
  }
 }
 a.gait+=dt*2*PI*s.duct.hz*a.pumping;
 a.state=a.stateLabel=a.falling?(a.ashore?'falling':'sinking'):escape!=null?'escaping':
  !viable?'seeking water':ration>.1?'filtering':tending?(p&&q.depth<2*q.r?'excavating':'working sediment'):'searching';
 if(a.ashore)a.energy=max(0,a.energy-.002*dt);
 return ration;
}

// A feeding station has two pumping ports. They do not constrain
// the geology. On reaching worked ground, sweep from the live body
// into the exposed face, including when crossing a different station.
export function extendRun(rec,land,q,a,dt){
 const {x,z,yaw,length:L,r}=q;
 const depth=q.cut*L;
 const start=min(depth,max(2*r,land.height(x,z)-a.y+r));
 return moveSediment(rec,land,{x,z,yaw,across:r,along:r,run:.65*L,
  start,depth,thickness:2*r},PI*r*r*L*q.sweep*q.work*dt);
}

function availablePatch(p,rec){
 for(const site of volumes(rec))if(overlaps(p,site))return false;
 return true;
}

// Occupied channels under background flow have the equilibrium bound
// fraction for their local fines and oxygen. Resolve support and stance
// before the first live tick. Historical meals are in the opening ledger.
export function settleGallery(a,s,rec,land,ecology,key,seaLevel){
 const p=gallery(a,land);
 const air=activity(ecology.foodAt('marineOxygen',key));
 p.bound=galleryRates(p,ecology,key,undefined,air).limit;
 if(!p.bound||p.cut<=2*p.r/p.length)return;
 if(!availablePatch(p,rec)){
  if(rec.earth)extendRun(rec,land,{...p,work:air},a,Infinity);
  return;
 }
 establishedBed(p,land,max(0,ecology.foodAt('sedimentFood',key)-.02));
 rec.galleries.push(p);
 a.bed=p.bed;
 shiftFloor(a,-section(p).depth*p.length);
 const ctx={land,ecology,seaLevel,sectors:new Map([[key,rec]])};
 let ration=0;
 // Resolve loading of the feet or bristles over two full strokes,
 // including the slower return stroke of a soft body.
 const ticks=Math.ceil(60/(s.duct.hz*air));
 for(let i=0;i<ticks;i++){
  ctx.time=(i+1-ticks)/30;
  ration=workGallery(a,1/30,ctx,s,seaLevel,null,true);
 }
 surveyMeals(a,ctx,()=>ration,2*PI*s.duct.hz*a.pumping);
}

// Initial settlement and coarse travel both resolve a resting rig on
// the local floor. During live excavation only the contact solver moves
// the animal. A released or unsupported body gets no travel adjustment.
function shiftFloor(a,dy){
 a.y+=dy;a.bed+=dy;
 if(a.worm){
  const spine=a.spine;
  delete spine.previous;
  for(const [i,n] of spine.body.nodes.entries()){
   n.y+=dy;spine.elevations[i]=n.y;
  }
 }else{
  const s=a.stride;
  delete s.previous;
  s.y+=dy;
  for(const f of s.feet){
   f.y+=dy;
   if(f.ky!=null){f.ky+=dy;f.hy+=dy;}
  }
  for(const n of s.tail.nodes)n.y+=dy;
 }
}

export function resumeGallery(a,list,land){
 const p=findGallery(list,a);
 if(!p||a.falling||!(a.bed<a.bedY)||!engagement(p,a))return;
 // Eviction releases the many free links. A rebuilt chain starts
 // supported by the uncut surface, with the archived bearing.
 if(a.worm)a.bed=land.height(a.x,a.z);
 else if(!supported(a))return;
 const floor=localBed(p,section(p),land,true).floor(a.x,a.z);
 shiftFloor(a,floor-a.bed);
 a.bedY=land.height(a.x,a.z);
}
