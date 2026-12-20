import {Vector3} from 'three';

const direction=new Vector3(),arm=new Vector3(),anchor=new Vector3();

// A light shoot pinned in the ground can transmit far more force than is
// needed to accelerate it in free flight. Resolve the blocked travel as a
// reaction at the joint, without imparting that impulse to the freed shoot.
export function plantPulls(sim,grip,dt){
 const fatigue=grip.plantFatigue??=new Map();
 const loads=grip.plantLoads??=new Map();
 loads.clear();
 const joints=grip.plantJoints??=new Map();
 joints.clear();
 for(const l of sim.joints)if((sim.stand.records.has(l.child.key)||l.child.sawn&&l.child.isPlant))joints.set(l.child,l);
 for(const item of grip.items){
  const {record,body}=item;
  if(!joints.has(record)||!body.isValid())continue;
  anchor.copy(item.local).applyQuaternion(body.rotation()).add(body.translation());
  direction.copy(grip.target).add(item.offset).sub(anchor);
  const extension=direction.length();
  if(extension<=.055)continue;
  const share=grip.forceLimit*item.mass/Math.max(.001,grip.mass);
  const tension=Math.min(share,1900*(extension-.055));
  direction.normalize();
  let weakest,ratio=0;
  for(let l=joints.get(record);l;l=joints.get(l.parent)){
   const r=l.child,b=r.body;
   arm.copy(l.anchorChild).applyQuaternion(b.rotation()).add(b.translation()).sub(anchor);
   const lever=arm.cross(direction).length();
   // Circular section modulus pi*r^3/4. Limit the hand-induced bending
   // moment separately from the authored axial and passive wind limits.
   const radius=(r.field?.shapes?.[0]?.radius??r.part.stamps[0].size[0])*r.scale.x;
   const capacity=(l.j.breakForce??50000)*l.support;
   const moment=Math.max(.4,Math.PI/4*radius**3*5e6)*l.support;
   const effort=Math.hypot(tension/capacity,tension*lever/moment);
   if(effort>ratio){weakest=l;ratio=effort;}
  }
  if(weakest)loads.set(weakest,(loads.get(weakest)??0)+ratio);
 }
 for(const l of fatigue.keys())if(!loads.has(l))fatigue.delete(l);
 for(const [l,ratio] of loads)fatigue.set(l,Math.max(0,(fatigue.get(l)??0)+dt*Math.min(2,ratio-1)));
}

// A severed wind reference has a flat floor. The hurricane can rotate
// a long capsule through that plane in one solver step. Project the lower
// cap back out before publishing the pose to every matching island tree.
export function seatDetachedStems(bodies){
 for(const r of bodies.values()){
  if(!r.jointBroken||!r.isPlant)continue;
  const b=r.body,p=b.translation(),q=b.rotation(),size=r.part.stamps[0].size;
  const up=1-2*(q.x*q.x+q.z*q.z);
  const bottom=p.y+Math.min(0,2*size[1]*up*r.scale.y)-size[0]*r.scale.x;
  if(bottom>=-.002)continue;
  p.y-=bottom;b.setTranslation(p,true);
  const v=b.linvel();
  if(v.y<0){v.y=0;b.setLinvel(v,true);}
 }
}
