import {solveTwoLinkIK} from './coastal-kinematics.js';
import {footing,anchor,follow} from './animal-support.js';
import {segmentPoint} from './meadow-frame.js';
import {axisPoint} from './reptile-anatomy.js';

const {abs,min,max,sin,cos,hypot,atan2,exp}=Math;
const turn=x=>atan2(sin(x),cos(x));
const clamp=(x,limit)=>max(-limit,min(limit,x));
const at=(a,f,y,z)=>({x:a.x+f*cos(a.yaw)-z*sin(a.yaw),y:a.y+y,z:a.z+f*sin(a.yaw)+z*cos(a.yaw)});

export function solveLimb(a,s,f,b,ik){
 if(b.l1==null)return; // Distributed sole contacts have no articulated leg.
 const hip=b.rotate?segmentPoint(a,b.hip,b.up,b.hipZ):axisPoint(a,b.hip,b.up,b.hipZ??b.z*.86);
 const side=b.outward??0,c=cos(a.yaw),sn=sin(a.yaw);
 solveTwoLinkIK(hip.x,hip.y,hip.z,f.x,f.y,f.z,b.l1,b.l2,b.pole*c-side*sn,.18,b.pole*sn+side*c,ik);
 f.hx=hip.x;f.hy=hip.y;f.hz=hip.z;
 f.kx=ik.kx;f.ky=ik.ky;f.kz=ik.kz;
 if(ik.reachRatio>.994){
  f.plant=false;f.anchor=null;
  f.x=ik.fx;f.y=ik.fy;f.z=ik.fz;
 }
}

// Retain the old target during the swing, even when the goal reverses.
export function stepFoot(a,s,f,b,frame,space,h,speed,rate,hand,goal,lateral=0){
 f.load=0;
 const bottom=a.y-(frame.base??0);
 const nominal=at(a,b.f,frame.sole-(frame.base??0),b.z);
 if(hand||goal){
  // Free a limb from stance to reach a point. The same two-link
  // solve below limits the wrist when the goal is too far away.
  const yaw=goal?atan2(goal.z-a.z,goal.x-a.x):a.yaw;
  const target=goal?at({...goal,yaw},-b.grip,-.001,b.side*.0028):{...nominal,y:bottom-.005};
  f.plant=false;f.anchor=null;f.swing=0;
  const g=1-exp(-38*h);
  f.x+=g*(target.x-f.x);f.z+=g*(target.z-f.z);
  f.y+=g*(target.y-f.y);
  f.yaw+=g*turn(yaw-f.yaw);
  return;
 }
 const drift=hypot(nominal.x-f.x,nominal.z-f.z);
 const swingTime=frame.variableCadence?frame.stepTime/(1+abs(speed)*1.3):frame.stepTime;
 const travel=frame.stanceTravel;
 const release=travel?min(frame.stride*.64,max(.2*frame.stride,travel-abs(speed)*swingTime)):frame.stride*.64;
 if(!f.swing&&(!f.plant||b.pair===s.pair&&drift>release)){
  f.startX=f.x;f.startY=f.y;f.startZ=f.z;f.swing=1;f.plant=false;f.anchor=null;
  // Allow the hip to pass over the new contact during stance. Without
  // this allowance a nearly extended leg can pull both feet off the bed.
  const aheadOfHip=travel?clamp(speed*swingTime,release*.88):0;
  const lead=travel?clamp(speed*swingTime+aheadOfHip,travel):
   frame.variableCadence?clamp(speed*swingTime,frame.stride*.76):min(frame.stride*.84,speed*swingTime);
  const ahead=a.yaw+rate*swingTime;
  const side=b.z+clamp(lateral*swingTime,frame.stride*.6);
  f.tx=a.x+(b.f+lead)*cos(ahead)-side*sin(ahead);
  f.tz=a.z+(b.f+lead)*sin(ahead)+side*cos(ahead);
  f.ty=footing(space,f.tx,f.tz,bottom+frame.reach).y+frame.sole;
  f.ty=max(bottom-frame.reach,f.ty);
  f.targetYaw=ahead;
 }
 if(f.swing){
  f.swing=max(0,f.swing-h*(1+(frame.variableCadence?abs(speed):speed)*1.3)/frame.stepTime);
  const t=1-f.swing,k=t*t*(3-2*t);
  f.x=f.startX+k*(f.tx-f.startX);f.z=f.startZ+k*(f.tz-f.startZ);
  f.y=f.startY+k*(f.ty-f.startY)+frame.clearance*sin(Math.PI*t);
  f.yaw+=min(1,h/(h+f.swing*frame.stepTime))*turn(f.targetYaw-f.yaw);
  if(!f.swing){
   const ground=footing(space,f.x,f.z,bottom+frame.reach);
   f.plant=abs(ground.y+frame.sole-f.y)<.004;
   if(f.plant){
    f.y=ground.y+frame.sole;f.yaw=f.targetYaw;
    f.anchor=anchor(ground.part,f);
    s.pair=-b.pair;
   }
  }
 }
}

export function plantContact(a,f,frame,space,h,dt,alpha,contacts){
 const base=frame.base??0;
 const p=follow(space.parts,f.anchor);
 let vx=0,vz=0,y=f.y;
 if(p){
  vx=(p.x-f.x)/(dt*(1-alpha)+h);
  vz=(p.z-f.z)/(dt*(1-alpha)+h);
  f.x+=vx*h;f.z+=vz*h;y=f.y+(p.y-f.y)*h/(dt*(1-alpha)+h);
 }
 const contact=footing(space,f.x,f.z,a.y-base+frame.reach);
 if(!p)y=contact.y+frame.sole;
 if(abs(y-f.y)>(frame.contactTolerance??.006)||abs(y+base-a.y)>frame.reach){
  f.plant=false;f.anchor=null;return;
 }
 f.y=y;
 if(!p)f.anchor=anchor(contact.part,f);
 contacts.push({f,part:p?.part??contact.part,mu:contact.friction,vx,vz});
}
