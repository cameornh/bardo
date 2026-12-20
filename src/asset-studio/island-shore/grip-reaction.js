import {balance} from './work-balance.js';

// The rigid pose removes one DOF between two palms. Integrate that axial
// compliance separately, so a change of target cannot instantly prescribe
// a force or fracture work. x is compression of the two contact pads in
// series. Positive compression here puts the held section in tension.
// The driver can supply at most the weaker hand's force. Solve the spring
// implicitly with the reduced hand mass (kg, m, s, N/m).
const stiffness=2400;
export function gripReaction(span,axis,dt){
 const {a,b}=span,left=a.grip,right=b.grip;
 const mass=1/(1/left.mass+1/right.mass);
 const travel=right.target.clone().sub(right.carrier.position).dot(axis)
  -left.target.clone().sub(left.carrier.position).dot(axis);
 const cap=Math.min(left.forceLimit,right.forceLimit);
 const x=span.compression??0,v=span.openingSpeed??0;
 const book=balance('constraint',a.st,b.st,left.carrier.position.clone().lerp(right.carrier.position,.5));
 const k=stiffness;
 // End-of-step drive and contact forces share a damped axial mode.
 // First solve the coupled equations, then re-solve for a saturated drive.
 const damping=2*Math.sqrt(2*k*mass);
 const rate=(mass*v+dt*k*(travel-2*x))/(mass+dt*(damping+2*k*dt));
 const requested=dt*(k*(travel-x-dt*rate)-damping*rate);
 const drive=Math.max(-cap*dt,Math.min(cap*dt,requested));
 const free=v+drive/mass;
 const impulse=(x+dt*free)/(1/(k*dt)+dt/mass);
 const next=free-impulse/mass;
 span.compression=impulse/(dt*k);
 span.openingSpeed=next;
 book.impulse=impulse;
 book.kineticBefore=.5*mass*v*v;
 book.kineticAfter=.5*mass*next*next;
 book.elasticBefore=.5*k*x*x;
 book.elasticAfter=.5*k*span.compression**2;
 book.input=drive*next;
 // Numerical damping of the implicit spring goes to heat. Only the
 // recoverable energy can be released on rupture. Holding adds no work.
 book.remaining=.5*(mass*(next-v)**2+k*(span.compression-x)**2);
 return book;
}
