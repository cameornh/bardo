import {crestColumn} from './breaking-wave.js';
import {displacedVolume} from './pelagic-drift.js';

// Small heave relative to the translating swell. Mass per unit
// waterplane area is rho * loadLength, and dB/dz = -rho*g*A.
// Added mass uses half the ideal disk value for one wet face.
// The incident sea is a prescribed reservoir (one-way coupling).
export function heaveTime(radius,loadLength){
 return Math.sqrt((loadLength+4*radius/(3*Math.PI))/9.81);
}

// Integrate the critically damped response in units of tau. Freeze each
// interval's water load at its midpoint and linearize the buoyancy there.
// Use the same recent history on first sight, in a worker and after travel.
// 8 tau retains 99.7% of the linear impulse response. The slower drift
// solver owns changes to mean draft, including sustained submersion.
const dq=1/3,decay=Math.exp(-dq);
export function heave(time,tau,load,body){
 if(!tau)return load(time);
 const rest=body?displacedVolume(body,body.depth):0;
 const volumePerArea=body?body.h/(.5+body.gas):0;
 let y=0,v=0;
 for(let i=23;i>=0;i--){
  const delta=load(time-tau*(i+.5)*dq)-y;
  const force=body?(displacedVolume(body,body.depth+delta)-rest)*volumePerArea:delta;
  // Exact step for y'' + 2 y' + y = y_start + force.
  const dv=(force-v)*dq;
  y+=force*(1-decay)-dv*decay;
  v=(v+dv)*decay;
 }
 return y;
}

// A raft moves little compared with a travelling breaker over one
// response time. Reconstruct the pressure anomaly at its current station.
// Only disturbed columns pay for the history quadrature.
export function breakerHeave(sea,x,z,tau,body){
 const section=sea.shoreBreak?.columnHistory(x,z);
 let nearby;
 function consider(c){
  const dx=x-c.x,dz=z-c.z;
  if(Math.abs(-c.dz*dx+c.dx*dz)>=c.span)return;
  const d=c.dx*dx+c.dz*dz;
  if(d< -1.65*c.width||d>c.travelSpeed*c.duration+1.65*c.width)return;
  (nearby??=[]).push(c);
 }
 for(const c of sea.crests)consider(c);
 if(sea.pastCrests)for(const c of sea.pastCrests)consider(c);
 if(!section&&!nearby)return 0;
 return heave(sea.time,tau,t=>{
  let h=section?.(t)??0;
  if(nearby)for(const c of nearby){
   const age=t-c.t;
   if(age>0&&age<c.duration)h+=crestColumn(c,x,z,age);
  }
  return h;
 },body);
}
