import {inverseAt} from '../rod-rigid-contact.js';

export const fixed={speed:0,inverse:0,push(){}};
export function rigidEndpoint(body,p,n){
 if(body.isFixed())return fixed;
 const mass=body.isDynamic()?{com:body.worldCom(),inertia:body.effectiveWorldInvInertia(),inverse:body.effectiveInvMass()}:null;
 return {speed:n.dot(body.velocityAtPoint(p)),inverse:inverseAt(mass,p,n),
  push:j=>{if(mass)body.applyImpulseAtPoint(n.clone().multiplyScalar(j),p,true);}};
}

// A signed impulse J changes relative contact velocity from v to v - K J.
// Integrate over that change. K includes both inverse masses, the contact
// levers and any blocked axes. Projection of overlap does no work.
export function dissipated(v,j,k){
 return Math.max(0,j*(v-.5*j*k));
}

export function contactWork(approach,normalImpulse,normalK,slip=0,frictionImpulse=0,tangentK=0){
 const normal=dissipated(approach,normalImpulse,normalK);
 const shear=dissipated(slip,frictionImpulse,tangentK);
 return {approach,normalImpulse,normalK,slip,frictionImpulse,tangentK,normal,shear,total:normal+shear};
}

// Inverse of dissipated() on the stopping branch. With no spring, the
// greatest payable work is the energy of relative motion at the point.
// Both endpoints see the same impulse, including after a partial cut.
export function exchangeWork(a,b,request,allOrNothing=false){
 const speed=a.speed-b.speed,k=a.inverse+b.inverse;
 if(!(k>0&&speed>0&&request>0))return;
 const available=.5*speed*speed/k;
 if(allOrNothing&&request>available)return;
 const work=Math.min(available,request);
 const impulse=2*work/(speed+Math.sqrt(Math.max(0,speed*speed-2*k*work)));
 a.push(-impulse);
 b.push(impulse);
 return {speed,k,impulse,work,available};
}

// Pay for an opening impulse at the chip's centre. The same impulse can
// rotate the host. Include that energy and any initial relative motion.
export function releaseWork(a,b,joules){
 const speed=a.speed-b.speed,k=a.inverse+b.inverse;
 if(!(k>0&&joules>0))return;
 const final=Math.sqrt(speed*speed+2*k*joules);
 const j=speed>=0?2*joules/(speed+final):(final-speed)/k;
 a.push(j);
 b.push(-j);
}
