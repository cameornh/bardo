import {Vector3} from 'three';
import {balance,settle} from './work-balance.js';

const V=()=>new Vector3();
// A grip shares one Newton budget across everything it encloses. Contact
// modes receive only the share belonging to this piece of material.
export function pointLimit(h){
 const {grip:g}=h;
 const mass=h.st?.g.mass??h.mass??g.mass;
 return (g.forceLimit??825)*Math.min(1,mass/Math.max(.001,g.mass||mass));
}

// Store forces *on the material* at the contact. The force on the palm
// has the opposite sign. Never retain a scratch vector or a moving target.
export function reaction(h,p,f){
 const load=h.reaction??={p:V(),f:V()};
 load.p.copy(p);load.f.copy(f);
 return load;
}

// Contact islands can contain several faster carrier steps. Accumulate
// the impulse so a reported mean force covers exactly the bearing interval.
export function integratePoint(h,dt){
 if(h.driveTime>0)(h.pointImpulse??=V()).addScaledVector(h.reaction.f,dt);
}

// Eliminate the allowed motion first. Two free point grips on a rigid
// body block only the relative velocity along their chord. A clamped
// body blocks all three components at each grip. Both are the same
// implicit contact oscillator in the remaining degrees of freedom.
// x is elastic deflection, v its rate. Units are kg, m, s and N/m.
const stiffness=2400;
export const driveStiffness=155,driveDamping=23;
function solve(mode,a,b,point,travel,dt){
 const m=h=>Math.max(.001,h.st?.g.mass??h.mass??h.grip.mass);
 const mass=1/(1/m(a)+(b?1/m(b):0)),k=stiffness;
 const cap=b?Math.max(0,Math.min(pointLimit(a)-(a.carried?.length()??0),pointLimit(b)-(b.carried?.length()??0))):pointLimit(a);
 const x=mode.deflection??=V(),v=mode.rate??=V();
 const book=balance('constraint',a.st,b?.st,point);
 const damping=2*Math.sqrt(k*mass);
 // The drive is the only place where commanded motion enters. Its
 // damping and the backward Euler losses are not fracture credits.
 const drive=travel.multiplyScalar(k*.5).clampLength(0,cap);
 const next=v.clone().multiplyScalar(mass).addScaledVector(drive,dt)
  .addScaledVector(x,-k*dt).divideScalar(mass+dt*(damping+k*dt));
 const after=x.clone().addScaledVector(next,dt);
 const beforeClamp=after.lengthSq();
 after.clampLength(0,cap/k);
 const force=after.clone().multiplyScalar(k);
 book.kineticBefore=.5*mass*v.lengthSq();
 book.kineticAfter=.5*mass*next.lengthSq();
 book.elasticBefore=.5*k*x.lengthSq();
 book.elasticAfter=.5*k*after.lengthSq();
 book.input=dt*drive.dot(next);
 book.remaining=.5*k*(beforeClamp-after.lengthSq())+dt*damping*next.lengthSq()+.5*mass*v.distanceToSquared(next)+.5*k*dt*dt*next.lengthSq();
 x.copy(after);v.copy(next);
 mode.work=book;
 book.force=force;
 return book;
}

function driveError({grip:g}){
 return g.target.clone().sub(g.carrier.position);
}

export function gripReaction(span,axis,dt){
 const {a,b}=span,p=a.grip.carrier.position,q=b.grip.carrier.position;
 // Carrier drives include the force needed to carry the common mass.
 // Share that load by the lever arms to its centre. The axial couple is
 // a separate mode with only the unused force budget of each point.
 if(a.drive&&b.drive){
  const mean=(span.common??=V()).addVectors(a.drive,b.drive).multiplyScalar(.5);
  const along=mean.dot(axis),t=span.share??.5;
  (a.carried??=V()).copy(mean).multiplyScalar(1-t).addScaledVector(axis,(t-.5)*along);
  (b.carried??=V()).subVectors(mean,a.carried);
  a.carried.clampLength(0,pointLimit(a));b.carried.clampLength(0,pointLimit(b));
  mean.addVectors(a.carried,b.carried);
 }
 const travel=driveError(b).sub(driveError(a));
 const book=solve(span,a,b,p.clone().lerp(q,.5),V().setX(travel.dot(axis)),dt);
 // The scalar mode turns with the material. Keep its sign on reversal
 // and report a single conjugate pair, including in compression.
 book.impulse=dt*book.force.x;
 book.force.copy(axis).multiplyScalar(book.impulse/dt);
 reaction(b,q,book.force);reaction(a,p,book.force.clone().negate());
 if(span.common){
  a.reaction.f.add(a.carried);b.reaction.f.add(b.carried);
  integratePoint(a,dt);integratePoint(b,dt);
 }
 return book;
}

export function fixedReaction(h,support,dt){
 const p=h.grip.carrier.position;
 const book=solve(h,h,null,p.clone(),driveError(h),dt);
 book.impulse=dt*book.force.length();
 const load=reaction(h,p,book.force);
 // The distributed bearing also resists a couple. Balance about its
 // measured centre of pressure, even when two hands load the same end.
 const f=load.f.clone().negate();
 h.bearing={p:support.anchor,f,torque:p.clone().sub(support.anchor).cross(f)};
 return book;
}

export function finishReaction(shore,book,mode,broken=false){
 if(broken){
  book.remaining+=book.kineticAfter+book.elasticAfter;
  book.kineticAfter=book.elasticAfter=0;
  mode.deflection=mode.rate=null;
 }
 settle(shore,book);
 mode.sink=shore;
}

// Opening a loaded constraint discards the remaining elastic mode.
// Account for it exactly once, even if the grip is immediately reused.
export function releaseReaction(mode){
 if(!mode)return;
 const old=mode.work;
 mode.work=mode.deflection=mode.rate=null;
 if(!old?.closed||!mode.sink||!(old.kineticAfter+old.elasticAfter>0))return;
 const book=balance('release',old.a,old.b,old.point);
 book.kineticBefore=old.kineticAfter;book.elasticBefore=old.elasticAfter;
 book.remaining=old.elasticAfter+old.kineticAfter;
 settle(mode.sink,book);
}

// Translation is shared when both hands enclose the same piece. Count
// its mass once, plus the other loads attached to each carrier.
export function carriedMass(st){
 const shared=st.g?.mass??0;
 let mass=shared;
 for(const {grip} of st.handles??[])mass+=Math.max(0,(grip.mass||0)-shared);
 return mass;
}

// Sum point loads once per hand about the selected world point. This is
// a readout of solved constraints. Reading it never advances a solver.
export function handWrench(grip,about=grip.carrier?.position??grip.target){
 const force=V(),moment=V(),arm=V();
 function sum(points){
  for(const h of points??[]){
   if(h.body?.isValid&&!h.body.isValid())continue;
   if(h.rod){
    const k=h.constraint;
    if(!k||h.body[h.slot]!==k)continue;
    const p=h.body.p[k.index];
    arm.copy(p);
    if(k.t)arm.lerp(h.body.p[k.index+1],k.t);
    reaction(h,arm,k.lambda.clone().multiplyScalar(k.hz**2));
   }
   if(!h.reaction)continue;
   const {p,f,torque}=h.reaction;
   force.add(f);moment.add(arm.subVectors(p,about).cross(f));
   if(torque)moment.add(torque);
  }
 }
 sum(grip.items);sum(grip.soft);sum(grip.points);
 return {force,moment};
}
