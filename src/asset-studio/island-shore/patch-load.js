// Simultaneous contact constraints for loose fitted bodies. Work on
// velocities first. A geometric overlap is not a source of kinetic energy.
import {Vector3 as V,Quaternion} from 'three';

// Same spherical moment approximation as the granular solver. Rotation
// is prescribed while in the hand. A free case can turn out of a snag.
export const inertia=s=>s.held?0:2.5*s.invMass/(s.radius*s.radius);
export const spinSpeed=(s,axis)=>s.held?0:s.wx*axis.x+s.wy*axis.y+s.wz*axis.z;
export function torque(s,axis,j){
 const f=inertia(s)*j;
 s.wx+=f*axis.x;s.wy+=f*axis.y;s.wz+=f*axis.z;
}
const stepAxis=new V(),stepRotation=new Quaternion();
export function advanceRotation(s,dt){
 const rate=stepAxis.set(s.wx,s.wy,s.wz).length();
 if(!rate||!dt||s.held)return;
 s.rotation.premultiply(stepRotation.setFromAxisAngle(stepAxis.divideScalar(rate),rate*dt)).normalize();
 s.angle=(s.angle??0)+rate*dt;
}

const axisA=new V(),axisB=new V(),slip=new V(),spin=new V(),tangent=new V();
function shift(s,n,f,vertical){
 s.px+=n.x*f;s.pz+=n.z*f;
 if(!vertical)return;
 if(s.held)s.floor+=n.y*f;
 else s.lift=Math.max(0,s.lift+n.y*f);
}
function kick(s,n,f){
 s.vx+=n.x*f;s.vy+=n.y*f;s.vz+=n.z*f;
}

function relative({a,b,armA,armB}){
 slip.set(a.vx-b.vx,a.vy-b.vy,a.vz-b.vz);
 if(!a.held)slip.add(spin.set(a.wx,a.wy,a.wz).cross(armA));
 if(!b.held)slip.sub(spin.set(b.wx,b.wy,b.wz).cross(armB));
}
function translation({a,b,liftA,liftB},u){
 const lateral=u.x*u.x+u.z*u.z;
 return a.invMass*(liftA?1:lateral)+b.invMass*(liftB?1:lateral);
}
// The bed is a unilateral contact too. A grounded body may lift.
// Keep the two moment arms for the following impulse along u.
function weight(c,u){
 axisA.crossVectors(c.armA,u);axisB.crossVectors(c.armB,u);
 return c.a.invMass+c.b.invMass+axisA.lengthSq()*inertia(c.a)+axisB.lengthSq()*inertia(c.b);
}
function apply({a,b},u,j){
 if(a.invMass){kick(a,u,a.invMass*j);torque(a,axisA,j);}
 if(b.invMass){kick(b,u,-b.invMass*j);torque(b,axisB,-j);}
}
function gap({a,b,anchor}){
 slip.set(a.px-b.px,a.floor+a.lift-b.floor-b.lift,a.pz-b.pz).sub(anchor);
}
function move({a,b,liftA,liftB},u,j){
 shift(a,u,a.invMass*j,liftA);shift(b,u,-b.invMass*j,liftB);
}
function constrain(c,measure,inverse,correct,friction){
 const n=c.normal;
 measure(c);
 const w=inverse(c,n);
 if(!(w>0))return 0;
 // Only the accumulated impulse is unilateral. A later pass can undo
 // excess load from an earlier pass without pulling across an open gap.
 let j=-(slip.dot(n)+c.bias)/w;
 if(c.foot){
  // Solve for a common downward speed of the bed. Above yield,
  // sum(J) = limit + drag * speed. Reducing the fixed-bed trial
  // impulse by speed/w enforces that law without a second kick.
  const f=c.foot,excess=f.j+j-f.limit;
  if(excess>0)j-=Math.min(f.rate/w,excess/(1+w*f.drag));
  j=Math.max(-c.load,j);
  f.j+=j;
 }else j=Math.max(-c.load,j);
 c.load+=j;
 if(j)correct(c,n,j);
 const error=Math.abs(j)*w;
 if(!friction||!c.load&&!c.drag.lengthSq())return error;

 measure(c);
 const speed=slip.addScaledVector(n,-slip.dot(n)).length();
 tangent.copy(c.drag);
 if(speed>1e-12){
  slip.divideScalar(speed);
  const k=inverse(c,slip);
  if(k>0)tangent.addScaledVector(slip,-speed/k);
 }
 // Project the whole tangential impulse onto the friction disc. More
 // iterations or more simultaneous patches do not grant extra traction.
 tangent.clampLength(0,.38*c.load);
 slip.subVectors(tangent,c.drag);
 const change=slip.length();
 if(!change)return error;
 c.drag.copy(tangent);
 slip.divideScalar(change);
 const k=inverse(c,slip);
 correct(c,slip,change);
 return Math.max(error,k*change);
}

export function balanceLoads(contacts){
 for(const c of contacts)if(!c.bed)c.a.awake=c.b.awake=true;
 iterate(contacts,relative,weight,apply);
}

// Project the residual displacement with the same friction cone. Moving
// only along each normal would turn a vertical drop into sideways slip
// even where the patch has enough static friction to hold its place.
export function separate(contacts){
 for(const c of contacts){
  const {a,b,normal:n}=c;
  c.bias=0;
  c.liftA=a.held||a.lift>0||n.y>0;
  c.liftB=b.held||b.lift>0||n.y<0;
 }
 iterate(contacts,gap,translation,move);
}

function iterate(contacts,measure,inverse,correct){
 for(const c of contacts){c.load=0;(c.drag??=new V()).setScalar(0);}
 // First solve the normal constraints. A stack can sustain pressure
 // across multiple contacts without a source of tangential momentum.
 // Starting friction too soon can lock in a transient torque.
 let friction=contacts.length<3;
 for(let pass=0;pass<192;pass++){
  let residual=0;
  for(const c of contacts)residual=Math.max(residual,constrain(c,measure,inverse,correct,friction));
  if(friction&&residual<1e-11)return;
  if(residual<1e-11||pass>=95)friction=true;
 }
}
