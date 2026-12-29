import {insectScale} from './wildlife-anatomy.js';

// Alternating tripods. The two long femora fold up alongside the tegmina.
// Lengths are in metres, spring work in joules per kilogram of animal.
const frames=new Map();
export function hopperFrame(a){
 const L=.035*insectScale(a)*(a.sizeScale??1);
 if(frames.has(L))return frames.get(L);
 const feet=[];
 for(const side of [-1,1]){
  const leg=(hip,f,z,upper,lower,pair,pole,extensor=false)=>feet.push({
   hip:hip*L,up:0,hipZ:side*.086*L,f:f*L,z:side*z*L,side,pair:pair*side,
   l1:upper*L,l2:lower*L,pole,outward:side*.23,extensor
  });
  leg(.22,.36,.235,.184,.22,1,-.75);
  leg(.07,.004,.29,.21,.24,-1,-.75);
  leg(-.04,-.234,.267,.408,.476,1,-.49,true);
 }
 const frame={feet,length:L,tailless:true,span:.36*L,root:0,tailSpan:0,base:.225*L,reach:.29*L,
  bodyRadius:.115*L,inertia:.105*L*L,stride:.21*L,clearance:.10*L,stepTime:.047,
  maxTurn:8,sole:.013*L,solverHz:240,spring:{travel:.24*L,accel:250,slope:.62,recovery:.72}};
 if(frames.size<32)frames.set(L,frame);
 return frame;
}
