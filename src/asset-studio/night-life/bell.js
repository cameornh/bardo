import {contactSpace} from '../animal-support.js';
import {advanceChain,trailingChain} from '../passive-chain.js';
import {waterForces,moveImmersed,volume} from '../immersed-body.js';
import {fluidImpulse} from '../animal-water.js';
import {advanceAlarm,exert,power} from '../wildlife-defence.js';
import {advanceGaze} from '../animal-attention.js';
import {bellPose} from './bell-pose.js';

const {max,min,cos,sin,hypot,atan2,PI}=Math;
const limits={bend:.92,stiffness:2.7,friction:8,drag:2,passes:8};
const axesFor=a=>({l:.5*a.len,w:.5*a.width,r:.5*a.height});
const limit=(angle,bound)=>min(bound,max(-bound,angle));
const wrap=v=>atan2(sin(v),cos(v));

export function startBell(a,land){
 const length=a.len*(.91+.19*a.rank);
 a.bell={pitch:0,turn:0,tilt:0,effort:0,extent:.5*a.len+length};
 const mass=volume(axesFor(a))*a.densityKgM3;
 const pose=bellPose(a);
 a.bell.feelers=[-1,1].map(side=>{
  const chain=trailingChain(pose.root(side),pose.tangent(side),length,a.width*.035,mass*.003,8);
  for(const p of chain.nodes){
   p.ground=land.height(p.x,p.z);
   p.vx=a.vx;p.vy=a.vy;p.vz=a.vz;
  }
  return chain;
 });
}

// Rigid translation of the grip reference between hand updates. The
// flexible strands keep their bends and continue to lag in the flow.
export function carryBell(a,x,y,z){
 for(const chain of a.bell.feelers)for(const q of chain.nodes){
  q.x+=x-a.x;q.y+=y-a.y;q.z+=z-a.z;
 }
}

function aim(a,b,goal,h,wet,level){
 const active=a.emerged&&!a.carried?wet*a.activity:0;
 const alarm=a.releaseAlarm;
 const t=a.roam=(a.roam??a.rank*18)+h*active;
 const home=hypot(a.x-a.homeX,a.z-a.homeZ)>3;
 let heading=home?atan2(a.homeZ-a.z,a.homeX-a.x):a.yaw+.44*sin(t*.71);
 // Search a preferred fraction of the column between dives. Pressure
 // error steers subsequent strokes, never a direct position change.
 const depth=max(0,level-a.bedY-2*a.height);
 const lift=a.bedY+a.height+depth*(a.station??.5)-a.y;
 let pitch=.3*sin(.85*t)+atan2(lift,2*a.len);
 let effort=.64;
 if(alarm){
  heading=atan2(alarm.z,alarm.x);pitch=.22;effort=1;
 }else if(goal){
  const dx=goal.x-a.x,dz=goal.z-a.z,dy=goal.y-a.y;
  heading=atan2(dz,dx);pitch=atan2(dy,hypot(dx,dz));
  const gap=hypot(dx,dz,dy)-.48*a.len-goal.r;
  effort=min(.93,max(0,gap/a.len+.085));
 }else if(a.y<a.bedY+a.height*.87)pitch=.74;
 else if(wet<1)pitch=-.94;
 const delta=wrap(heading-a.yaw);
 const torque=active*power(a);
 // Damped angular inertia. A cast, turn or release cannot reset yaw.
 b.turn+=(torque*limit(delta*14,8)-4*b.turn)*h;
 b.tilt+=(torque*limit((pitch-b.pitch)*15,7)-4*b.tilt)*h;
 b.pitch=limit(b.pitch+h*b.tilt,1.32);
 a.yaw+=h*b.turn;
 const drive=torque*effort*max(.25,cos(delta));
 b.effort+=(drive-b.effort)*(-Math.expm1(-h*7));
 if(alarm&&!a.carried)advanceAlarm(a,h,drive);
 else exert(a,.44*drive,h);
}

// Establish phase, thrust, velocity and trailing bends together before
// the first visit. Assume a locally flat bed, still water and no food
// for the previous three seconds. A resting, slightly heavy animal
// starts supported by the bed. Return visits restore the saved stroke.
export function primeBell(a,level){
 const bed=a.bedY;
 if(!a.emerged){
  carryBell(a,a.x,bed+.5*a.height,a.z);
  a.y=bed+.5*a.height;
  return;
 }
 const x=a.x,z=a.z;
 swimBell(a,3,{land:{height:()=>bed},seaLevel:level,time:0});
 carryBell(a,x,a.y,z);
 a.x=x;a.z=z;
}

export function swimBell(a,dt,ctx,goal){
 if(!a.bell)startBell(a,ctx.land);
 const b=a.bell,axes=axesFor(a),n=Math.ceil(dt*60),h=dt/n;
 const space=contactSpace(ctx,a,2*a.len);
 const floor=(x,z)=>ctx.land.height(x,z);
 for(let i=0;i<n;i++){
  const {mass,cell,wet,flow,bed,surface=ctx.seaLevel}=a.carried?
   {mass:a.densityKgM3*volume(axes),wet:0,flow:ctx.flow,bed:floor(a.x,a.z)}:waterForces(a,axes,h,ctx);
  a.bedY=bed;
  aim(a,b,goal,h,wet,surface);
  const last=a.phase;
  // Pump volume comes from the free cavity. Refill draws from around
  // the skirt, with negligible net axial momentum. No change to the
  // volume of displaced tissue. Motor work supplies the jet energy.
  const frequency=1.55*b.effort;
  if(!a.carried&&a.emerged)a.phase=(a.phase+2*PI*h*frequency)%(2*PI);
  const p=bellPose(a),axis=p.axis;
  const expelled=.17*volume(axes)*max(0,cos(last)-cos(a.phase))*wet;
  const area=.19*PI*p.skirt**2;
  const speed=expelled/(h*area);
  const dv=1000*expelled*speed/mass;
  if(dv)fluidImpulse(a,mass,cell,dv*axis.x,dv*axis.y,dv*axis.z);
  const water={surface,exchange:ctx.exchange,flow:flow??{x:0,z:0},density:1.003,resistance:11,floor};
  for(let k=0;k<2;k++){
   const side=k?1:-1,root=p.root(side);
   const j=advanceChain(b.feelers[k],space,root,p.tangent(side),h,{mass,held:a.carried},limits,water);
   if(a.carried)continue;
   a.x+=j.bx;a.y+=j.by;a.z+=j.bz;
   a.vx+=j.x/mass;a.vy+=j.y/mass;a.vz+=j.z/mass;
   b.turn+=((root.x-a.x)*j.z-(root.z-a.z)*j.x)/(mass*.1*a.len*a.len);
  }
  if(!a.carried)moveImmersed(a,axes.r,h,mass,space);
 }
 space.finish();
 advanceGaze(a,dt,ctx.time);
}
