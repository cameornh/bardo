import {body,inCover} from './shelter-traits.js';
import {clear,dist,floor} from './shelter-clearance.js';
import {feedingChains} from './feeding-anatomy.js';

const along=(p,d,t)=>({x:p.x+t*d.x,y:p.y+t*d.y,z:p.z+t*d.z});
const dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const axis=(yaw,pitch)=>({x:Math.cos(yaw)*Math.cos(pitch),y:Math.sin(pitch),z:Math.sin(yaw)*Math.cos(pitch)});

// Solve backwards from the bite. A lowered wrist can put a horizontal
// digit under a ledge even when the direct line hits its edge. Keep the
// bend in the strike plane. Turning the whole animal is a separate motion.
function fit(chain,root,goal,aim,length,space,trace){
 const yaw=Math.atan2(goal.z-root.z,goal.x-root.x);
 const pitch=Math.atan2(goal.y-root.y,Math.hypot(goal.x-root.x,goal.z-root.z));
 const limit=Math.cos(chain.swing),reach=dist(root,goal);
 // Triangle inequality and the hinge stop bound the possible tilt on
 // either side of the line of sight. Test the limits too, since a narrow
 // slot can need almost the entire stroke at a particular angle.
 const cos=(reach*reach+length*length-chain.stroke**2)/(2*reach*length);
 const bend=chain.bend-Math.asin(Math.min(1,length*Math.sin(chain.bend)/reach));
 const arc=Math.min(bend,Math.acos(Math.max(-1,Math.min(1,cos))));
 const low=Math.max(-Math.PI/2,pitch-arc),high=Math.min(Math.PI/2,pitch+arc);
 const poses=[pitch];
 if(arc>1e-6){
  const height=floor(space.geo,goal)+Math.max(chain.arm,chain.joint);
  const tangent=Math.asin(Math.min(1,Math.max(-1,(goal.y-height)/length)));
  if(tangent>low&&tangent<high)poses.push(tangent);
  if(low<0&&high>0)poses.push(0);
  poses.push(high,low,(pitch+high)/2,(pitch+low)/2);
 }
 for(const tilt of poses){
  const dir=axis(yaw,tilt);
  if(aim&&dot(aim,dir)<limit)continue;
  const pivot=along(goal,dir,-length);
  const arm={x:pivot.x-root.x,y:pivot.y-root.y,z:pivot.z-root.z};
  const span=Math.hypot(arm.x,arm.y,arm.z);
  if(span>chain.stroke+1e-9||dot(arm,dir)+1e-9<Math.cos(chain.bend)*span)continue;
  const path=trace?[]:null;
  function check(a,b,r){
   const ok=clear(space.geo,a,b,r,space.parts,space.door);
   if(path)path.push({a,b,r,ok});
   return ok;
  }
  let open=check(root,pivot,chain.arm)&&check(pivot,pivot,chain.joint);
  let start=pivot;
  for(const [len,r] of chain.sections){
   if(!open&&!trace)break;
   const end=along(start,dir,len);
   if(!check(start,end,r))open=false;
   start=end;
  }
  if(trace&&(open||!trace.path))trace.path=path;
  if(open)return true;
 }
 return false;
}

// A search can include a future approach, never a future catch. A meal
// always uses the animal's actual position, heading and pitch after motion.
export function predatorAccess(geo,hunter,prey,contact=false,trace){
 if(!inCover(prey))return true;
 const door=prey.refuge.door;
 const s=body(hunter),food=body(prey),torso=Math.min(s.w,s.h)/2;
 const bed=floor(geo,hunter);
 const from={x:hunter.x,y:Math.max(hunter.y,bed+torso),z:hunter.z};
 const target=door?prey:{x:prey.x,y:Math.max(prey.y,floor(geo,prey)+food.h/2),z:prey.z};
 const dx=target.x-from.x,dy=target.y-from.y,dz=target.z-from.z;
 if(door&&((from.x-door.x)*door.dx+(from.y-door.y)*door.dy+(from.z-door.z)*door.dz>0))return false;
 const distance=dist(from,target),horizontal=Math.hypot(dx,dz);
 const surface=Math.min(food.h,food.w)/2;
 const aim=contact&&Number.isFinite(hunter.yaw)?axis(hunter.yaw+(hunter.headYaw||0),-(hunter.pitch||0)):null;
 // A walking approach ends at a stance above the local terrain. In
 // flight or free swimming the advance can include a dive. Neither
 // projection changes the measured position used at actual contact.
 const free=hunter.airborne||hunter.pelagicSwim>.5||hunter.fishSpine;
 const lift=hunter.bipedRig?.legH!=null?hunter.bipedRig.legH+s.h/2:from.y-bed;
 const advance=free?distance:horizontal;
 let space;
 for(const chain of feedingChains(hunter,s)){
  let length=0;
  for(const [len] of chain.sections)length+=len;
  const range=chain.stroke+length;
  if(trace)trace.reach=Math.max(trace.reach??0,range);
  if(distance>range+surface&&(contact||!advance))continue;
  // A straight approach must clear the torso before reaching a viable
  // stance. Do not slide a hypothetical attacker through the wall.
  space??={geo,door,parts:geo.nearby((from.x+target.x)/2,(from.z+target.z)/2,horizontal/2+range+torso)};
  let run=advance;
  if(distance>range+surface){
   const rise=free?0:target.y-floor(geo,target)-lift;
   run=Math.min(advance,Math.sqrt(Math.max(0,(range+surface)**2-rise*rise)));
  }
  // Full extension may be too steep. Search up to two nearer stances
  // along the same approach. Contact never moves the root.
  const step=chain.stroke/3;
  for(let i=0;i<=(contact?0:2);i++){
   const remaining=run-i*step;
   if(remaining<0)break;
   const f=advance?1-remaining/advance:0;
   const root={x:from.x+dx*f,y:from.y,z:from.z+dz*f};
   if(f>0)root.y=free?from.y+dy*f:floor(geo,root)+lift;
   if(!clear(geo,from,root,torso,space.parts,door))break;
   const d=dist(root,target);
   if(d>range+surface+1e-9)continue;
   // The distal section is rigid. Stop on the near surface, or a little
   // farther into the prey envelope when already folded against the body.
   const travel=Math.max(length,d-surface);
   if(travel>d+surface+1e-9||d<1e-9)break;
   const goal=along(root,{x:target.x-root.x,y:target.y-root.y,z:target.z-root.z},travel/d);
   if(fit(chain,root,goal,aim,length,space,trace))return true;
  }
 }
 return false;
}
