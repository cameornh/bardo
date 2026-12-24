import {anchor,footing,reaction,resolveTrunk} from '../animal-support.js';
import {advanceGaze} from '../animal-attention.js';
import {animalMass} from '../wildlife-anatomy.js';
import {solveLimb,stepFoot,plantContact} from '../stance-foot.js';
import {timberFloor} from './footing.js';
import {shellPose,skipperPose} from './posture.js';
import {advanceGrip} from './shingle.js';

const {sin,cos,hypot,min,max,abs,atan2,exp,sqrt}=Math;
const turn=x=>atan2(sin(x),cos(x)),limit=(x,b)=>max(-b,min(b,x));
const g=9.81;

// The basal chamber determines both sockets. A skipper can stoop without
// moving its planted feet. Recompute the hip positions as the trunk bends.
function sockets(a,frame){
 const {shell,length:L}=frame;
 const pose=shell?shellPose(a):skipperPose(a);
 for(const b of frame.feet){
  const [x,y,z]=shell?pose.socket(b.side):pose.root(-.025,-.27,.078*b.side);
  b.hip=x*L;b.up=y*L;b.hipZ=z*L;
 }
}

export function pairFrame(a){
 const shell=a.speciesId==='hobbleshell',L=a.len*(a.sizeScale??1);
 const f=shell?shellPose(a).fit.pivot[0]:.018;
 const feet=[-1,1].map(side=>({side,pair:side,f:L*f,z:L*side*(shell?.078:.143),
  l1:L*(shell?.113:.251),l2:L*(shell?.11:.246),pole:1,outward:.18*side}));
 const frame={biped:shell?'shell':'skipper',shell,feet,length:L,base:.5*a.height*(a.sizeScale??1),
  reach:L*(shell?.121:.20),sole:L*(shell?.014:.041),bodyRadius:L*(shell?.28:.16),
  stepTime:shell?.071:.049,stride:L*(shell?.088:.197),variableCadence:true,
  clearance:L*(shell?.038:.105),contactTolerance:L*.068,inertia:L*L*(shell?.079:.026),
  maxTurn:shell?3.4:10.5};
 sockets(a,frame);
 return frame;
}

// An equal and opposite couple on a finite contact patch.
function twistReaction(space,part,f,pad,impulse){
 if(!part||!impulse||!space.loads)return;
 reaction(space,part,{x:f.x+pad,y:f.y,z:f.z},0,0,-impulse*.5);
 reaction(space,part,{x:f.x-pad,y:f.y,z:f.z},0,0,impulse*.5);
}

// A stance supplies a bounded ground impulse. Account for the moment arm
// of each sole and use the spread of the contacts to steer. A finite sole
// can twist on one foot. There is no steering torque during free flight.
function push(a,s,frame,space,contacts,drive,h,launch){
 const {length:L,shell,inertia}=frame;
 const mass=s.mass,I=mass*inertia;
 const accel=launch||a.probe?1/h:32;
 const tx=(drive.x-a.vx)*accel,tz=(drive.z-a.vz)*accel;
 const angular=(drive.turn-s.rate)*(a.probe?1/h:36);
 // Follow descending ground by unloading the stance before the next step.
 // A unilateral contact can never accelerate the animal down faster than g.
 const ahead=launch||!contacts.length?0:footing(space,a.x+h*(a.vx+h*tx),a.z+h*(a.vz+h*tz),a.y-frame.base+frame.reach).y;
 const gap=ahead+frame.base-a.y;
 const settle=shell?limit((gap+.092*L*a.footExtension)*26,.36):min(0,gap/h);
 let weight=0,mx=0,mz=0;
 for(const c of contacts){
  c.w=launch&&shell&&contacts.length>1?+(c.f.side===s.pushSide):1;
  mx+=(c.f.x-a.x)*c.w;mz+=(c.f.z-a.z)*c.w;weight+=c.w;
 }
 if(!weight){a.vy-=g*h;return;}
 mx/=weight;mz/=weight;
 let spread=0;
 for(const c of contacts)spread+=c.w*((c.f.x-a.x-mx)**2+(c.f.z-a.z-mz)**2)/weight;
 const pad=L*(shell?.037:.093);
 const spin=(angular*inertia-mx*tz+mz*tx)/(spread+pad*pad);
 let ix=0,iz=0,iy=0,moment=0,roll=0;
 for(const {f,part,mu,vx,vz,w} of contacts){
  if(!w)continue;
  const x=f.x-a.x,z=f.z-a.z;
  const share=w/weight;
  // Active extension costs force even on the way up. Stroke ends at
  // anatomical reach. Changing mass alone cannot strengthen the leg.
  const normal=g+((launch?launch.up:settle)-a.vy)/h;
  const cap=s.muscle*(shell?1:1.28);
  const jy=min(cap,max(0,mass*share*normal))*h;
  const fx=mass*share*(tx+vx*32-(z-mz)*spin);
  const fz=mass*share*(tz+vz*32+(x-mx)*spin);
  const twist=mass*share*pad*spin;
  const k=min(1,mu*jy/(h*hypot(fx,fz,twist)||1e-12));
  const jx=fx*h*k,jz=fz*h*k,jt=twist*h*k;
  ix+=jx;iz+=jz;iy+=jy;moment+=x*jz-z*jx+pad*jt;
  roll-=(z*cos(a.yaw)-x*sin(a.yaw))*jy;
  f.load=jy/h;
  if(k<1){
   const d=-(1-k)*h/(accel*mass*share);
   f.x+=fx*d;f.z+=fz*d;f.slip+=hypot(fx,fz)*abs(d);
   f.anchor=anchor(part,f);
  }
  reaction(space,part,f,-jx,-jy,-jz);
  twistReaction(space,part,f,pad,jt);
 }
 a.vx+=ix/mass;a.vz+=iz/mass;a.vy+=iy/mass-g*h;
 s.rate+=moment/I;
 if(shell)s.rollRate+=roll/(mass*L*L*.143);
}

function airborneFeet(a,s,frame,h){
 const {length:L,shell}=frame;
 const gain=1-exp(-h*50);
 for(let i=0;i<2;i++){
  const f=s.feet[i],b=frame.feet[i];
  const folded=shell&&!a.carried&&!a.jumping;
  const lift=folded?.14:shell?-.115*a.footExtension:a.jumping&&a.vy<0?0:.105;
  const dx=b.f+(a.carried?L*.063*b.side*sin(16*s.time):0);
  const y=max(a.carried?-Infinity:a.stepFloor??a.bedY,a.y-frame.base+lift*L)+frame.sole;
  f.load=0;f.anchor=null;f.plant=false;f.swing=0;
  f.x+=gain*(a.x+dx*cos(a.yaw)-b.z*sin(a.yaw)-f.x);
  f.y+=gain*(y-f.y);
  f.z+=gain*(a.z+dx*sin(a.yaw)+b.z*cos(a.yaw)-f.z);
  f.yaw+=gain*turn(a.yaw-f.yaw);
 }
}

function launchGoal(a,o,L){
 // Pick a launch speed from the measured height difference. Limited
 // force, sliding or running out of leg travel can all spoil the jump.
 const {x,y,z}=o.jump;
 const up=sqrt(2*g*max(.42*L,y-a.y+.5*a.height*(a.sizeScale??1)+.14*L));
 const flight=(up+sqrt(max(0,up*up+2*g*(a.y-.5*a.height*(a.sizeScale??1)-y))))/g;
 const k=min(1/flight,1.16/(hypot(x-a.x,z-a.z)||1));
 return {x:(x-a.x)*k,z:(z-a.z)*k,up};
}

export function advancePair(a,s,frame,order,space,dt,ctx){
 const {length:L,shell,base,reach}=frame;
 const initialYaw=a.yaw;
 const n=Math.ceil(dt*144),h=dt/n,ik={},contacts=[];
 s.length=L;s.mass=animalMass(a);
 // Effective cross section at equal proportions scales with length squared.
 s.muscle=(shell?3550:1700)*L*L;
 if(!shell&&a.perch){
  const seat=a.perch.read?.(),wood=a.perch.readWood?.();
  if(seat||wood?.length)space.perch={height(x,z){
   const top=seat?.height?.(x,z)??(seat&&hypot(seat.x-x,seat.z-z)<a.perch.radius?seat.y:-Infinity);
   return timberFloor(a,x,z,Number.isFinite(top)?top:-Infinity,wood??[],true);
  }};
 }
 // Test the intended foothold before committing to a deeper wade.
 // A lost foothold or a jump over a channel must preserve momentum.
 let speed=order.speed;
 if(speed&&!a.carried&&!a.jumping&&a.bedY<ctx.seaLevel+L){
  const d=Math.sign(speed)*L*.6;
  const ahead=space.land.height(a.x+d*cos(order.heading),a.z+d*sin(order.heading));
  if(ahead<ctx.seaLevel-base&&ahead<a.bedY)speed=0;
 }
 const retract=shell&&!a.carried&&!speed&&!order.jump;
 if(a.carried){
  s.launch=null;a.onPerch=false;a.jumping=false;
 }
 // Skip the muscle solve only for a settled shell on static ground.
 // Probe again every tick so digging out the seat wakes it immediately.
 if(retract&&a.retracted&&!a.footExtension&&!a.jumping&&!space.parts.length&&
    !s.launch&&!s.contacts&&!s.rate&&!a.vy&&!a.vx&&!a.vz&&
    abs(s.rollRate)+abs(a.shellRoll)<1e-6&&a.y===a.bedY+base&&
    a.bedY===footing(space,a.x,a.z,a.bedY+reach).y&&s.feet.every(f=>!f.plant)){
  s.rollRate=a.shellRoll=a.speed=a.hopHeight=0;
  s.recover=max(0,(s.recover??0)-dt);
  advanceGaze(a,dt,s.time);
  return;
 }
 for(let i=1;i<=n;i++){
  const error=turn(order.heading-a.yaw);
  const yaw=retract?0:limit(error*12,frame.maxTurn);
  // Step backwards or sideways during a turn. A short leg has less
  // travel in these directions than in a forward stride.
  const forward=cos(error);
  const walk=speed*forward*(forward>=0?1:shell?.18:.48);
  const side=speed*sin(error)*(shell?.18:.52);
  const time=s.time-dt+i*h;
  advanceGaze(a,h,time);
  if(shell){
   const t=retract?0:1;
   a.footExtension=(a.footExtension??0)+limit(t-(a.footExtension??0),h*10);
   a.retracted=a.footExtension<=.01;
  }else{
   const response=1-exp(-24*h);
   s.stoop+=response*((a.jumping||a.carried?0:order.stoop??0)-s.stoop);
   s.lean+=response*((a.jumping?.30:.18*min(1,hypot(a.vx,a.vz)/.26))+.94*(a.probe?.bow??s.stoop)-s.lean);
   advanceGrip(a,s,h,time,space,frame.inertia);
  }
  const target=s.launch;
  contacts.length=0;
  if(a.carried||a.jumping&&!target||retract)airborneFeet(a,s,frame,h);
  else for(let k=0;k<2;k++){
   const f=s.feet[k],b=frame.feet[k];
   f.side=b.side;
   if(!target||!f.plant)stepFoot(a,s,f,b,frame,space,h,walk,yaw,false,null,side);
   f.load=0;
   if(f.plant)plantContact(a,f,frame,space,h,dt,i/n,contacts);
  }
  s.contacts=contacts.length;
  if(!a.carried){
   if(!target&&!a.jumping&&contacts.length&&(s.recover??0)<=0){
    if(order.jump)s.launch=launchGoal(a,order,L);
    else if(order.bound&&a.footExtension>.55){
     const up=.51*sqrt(g*L);
     s.launch={x:walk*cos(a.yaw),z:walk*sin(a.yaw),up};
    }
   }
   s.recover=max(0,(s.recover??0)-h);
   const launch=s.launch;
   const drive=launch?{...launch,turn:yaw}:{
    x:walk*cos(a.yaw)-side*sin(a.yaw),z:walk*sin(a.yaw)+side*cos(a.yaw),turn:yaw};
   push(a,s,frame,space,contacts,drive,h,launch);
   if(launch){
    if(a.vy>0){a.jumping=true;a.onPerch=false;}
    if(!contacts.length||a.vy>=launch.up-1e-5||!a.jumping&&!order.bound&&!order.jump){
     s.launch=null;s.pushSide*=-1;
    }
   }
   // The shell rolls under off-centre load. Contact with the base
   // supplies the restoring moment. In flight it retains angular speed.
   if(shell){
    const roll=a.shellRoll??0;
    if(!a.jumping||contacts.length)s.rollRate-=(roll*142+s.rollRate*17)*h;
    const stop=.37;
    a.shellRoll=limit(roll+h*s.rollRate,stop);
    if(abs(a.shellRoll)>=stop)s.rollRate=0;
   }
   a.x+=a.vx*h;a.z+=a.vz*h;a.y+=a.vy*h;
   const rising=a.vy>0;
   resolveTrunk(space,a,frame.bodyRadius,s.mass);
   if(rising&&a.vy<=0)s.launch=null;
   const floor=footing(space,a.x,a.z,a.y-base+reach);
   // The foot plant has sub-millimetre positional tolerance on a
   // descending slope. Never apply that tolerance to free flight.
   const tolerance=contacts.length&&!a.jumping?frame.sole*.015:0;
   if(a.y<=floor.y+base+tolerance&&a.vy<=0){
    const impulse=-a.vy*s.mass;
    if(impulse){
     // Cancel only as much tangential momentum as impact friction allows.
     const m=s.mass,pad=frame.bodyRadius;
     const twist=retract?s.rate*frame.inertia/pad:0;
     const k=a.jumping||retract?min(1,-floor.friction*a.vy/max(1e-9,hypot(a.vx,a.vz,twist))):0;
     const point={x:a.x,y:floor.y,z:a.z};
     reaction(space,floor.part,point,m*k*a.vx,-impulse,m*k*a.vz);
     twistReaction(space,floor.part,point,pad,-m*k*twist);
     a.vx*=1-k;a.vz*=1-k;
     if(retract)s.rate*=1-k;
    }
    if(a.jumping){
     if(floor.y<ctx.seaLevel)ctx.sea?.ripple?.(a.x,a.z,.04,.16);
     s.recover=.036;
    }
    a.y=floor.y+base;a.vy=0;a.jumping=false;
   }
   if(abs(s.rate)>1e-5)a.yaw=turn(a.yaw+s.rate*h);
   else s.rate=0;
   a.stepFloor=floor.y;
   a.gait=(a.gait??0)+h*(hypot(a.vx,a.vz)/L*4+abs(s.rate));
  }
  sockets(a,frame);
  for(let k=0;k<2;k++)solveLimb(a,s,s.feet[k],frame.feet[k],ik);
 }
 a.bedY=space.land.height(a.x,a.z);
 a.hopHeight=max(0,a.y-a.bedY-base);
 // Include the tangential travel of the resting rim in a stepping turn.
 const translation=hypot(a.vx,a.vz);
 a.speed=max(translation<1e-5?0:translation,frame.bodyRadius*abs(turn(a.yaw-initialYaw))/dt);
}
