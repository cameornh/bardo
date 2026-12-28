import {stepFringe} from './shield-fringe.js';
import {solveTwoLinkIK} from './coastal-kinematics.js';
import {floorBelow,stableSlope} from './wildlife-routes.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {bedPassable} from './coastal-bed-travel.js';
import {horseshoe,walkerPoint,claspPoint,hookRadius,hasHooks} from './shield-geometry.js';
export {horseshoe,walkerPoint};

const {sin,cos,atan2,hypot,abs,min,max,exp,PI}=Math;
const limit=(v,r)=>min(r,max(-r,v));
const wrap=v=>atan2(sin(v),cos(v));

function joint(f){
 solveTwoLinkIK(f.hx,-.022,f.hz,f.x,f.y,f.z,.47*f.span,.53*f.span,
  -.1,.85,f.side,f);
}

export function createWalker(a,plan=horseshoe){
 const feet=[];
 for(const side of [-1,1])for(const [hx,hz,x,z,span,grip] of plan.pairs){
  const f={side,hx,hz:side*hz,x,y:-.079,z:side*z,span,grip,plant:false,swing:0};
  joint(f);feet.push(f);
 }
 return {feet,cycle:0,spin:0,hinge:0,hingeRate:0,tilt:0,tiltRate:0,
  sweep:0,rate:0,yaw:a.yaw,contacts:0};
}

// The abdomen pitches at the back of the helmet. The telson swivels
// independently. This forward transform is also used by the hand query.
export function tailPose(w,plan=horseshoe){
 const root=[plan.hinge-plan.back*cos(w.hinge),-.013+plan.back*sin(w.hinge),0];
 const length=plan.tail*(w.tailScale??1),h=length*cos(w.tilt);
 return {root,tip:[root[0]-h*cos(w.sweep),root[1]+length*sin(w.tilt),-h*sin(w.sweep)]};
}

// A bed or a supported shell can carry the weight of the trailing shaft.
// At the angular stop only motion into the support is cancelled.
export function supportTail(w,stop){
 if(w.tilt<stop){w.tilt=min(w.hinge+.96,stop);w.tiltRate=max(w.tiltRate,0);}
}

function articulate(a,w,plan,dt,land,water,flow,grounded){
 const l=a.len*a.sizeScale,c=cos(a.yaw),s=sin(a.yaw);
 const bottom=(x,z)=>(floorBelow(land,a.x+l*(x*c-z*s),a.z+l*(z*c+x*s),a.y)-a.y)/l;
 const wet=a.y<water,down=wet?.85:9.81;
 // Hinge torque per unit inertia. Gravity and drag act about the joint.
 const bed=grounded?bottom(plan.hinge-plan.back,0):null;
 const turn=wrap(a.yaw-w.yaw);
 w.yaw=a.yaw;
 w.sweep=limit(w.sweep-turn,.79);
 const cross=wet?((flow.z-a.vz)*c-(flow.x-a.vx)*s)/l:0;
 // Inertia of a slender trailing shaft relative to the planted chassis.
 // rate is absolute yaw velocity. Only the elastic and viscous joint
 // torque acts equally and oppositely on the shield.
 const tail=plan.tail*(w.tailScale??1);
 const inertia=plan.tailMass*tail**3/(3*plan.tail);
 const n=max(1,Math.ceil(dt*90)),h=dt/n;
 for(let i=0;i<n;i++){
  w.hingeRate+=h*(-148*w.hinge-20*w.hingeRate-.44*down/(l*plan.back));
  w.hinge=limit(w.hinge+h*w.hingeRate,.48);
  if(!tail)continue;
  const torque=inertia*(-31*w.sweep-3.8*(w.rate-w.spin));
  if(grounded)w.spin-=h*torque/plan.inertia;
  w.rate+=h*(torque/inertia-(wet?3.2*w.rate+6*cross:0));
  w.sweep=limit(w.sweep+h*w.rate,.79);
  if(abs(w.sweep)===.79&&w.rate*w.sweep>0){
   if(grounded)w.spin+=w.rate*inertia/plan.inertia;
   w.rate=0;
  }
  w.tiltRate+=h*(-42*(w.tilt-w.hinge)-(wet?8:4)*w.tiltRate-.78*down/(l*tail));
  w.tilt=w.hinge+limit(w.tilt+h*w.tiltRate-w.hinge,.96);
 }
 if(land){
  if(bed!=null){
   const stop=Math.asin(limit((bed+.055)/plan.back,.46));
   if(w.hinge<stop){w.hinge=stop;w.hingeRate=max(w.hingeRate,0);}
  }
  if(!tail)return;
  // Solve nonpenetration along the length, not just at the terminal
  // point. An obstacle above the hinge limit transmits load to the body.
  const {root,tip}=tailPose(w,plan);
  const field=barriers(land);
  let stop=w.hinge-.96;
  for(let i=1;i<=4;i++){
   const t=i*.25,x=root[0]+t*(tip[0]-root[0]),z=t*tip[2];
   const rise=bottom(x,z)+.016-.011*t-root[1];
   stop=max(stop,Math.asin(limit(rise/(tail*t),1)));
  }
  supportTail(w,stop);
  const p=walkerPoint(a,...root),q=walkerPoint(a,...tailPose(w,plan).tip);
  const snag=stop>w.hinge+.96||blocked(field,p.x,p.y,p.z,q.x,q.y,q.z,.009*l);
  if(snag){
   // Inelastic contact takes up slack before the joint hits its limit.
   // The holding constraint, if any, owns the translational impulse.
   w.rate=0;
   w.sweep=limit(w.sweep+w.spin*dt-.5*cross*dt,.79);
   if(grounded){
    const damping=exp(-dt*(plan.tailMass*36+abs(w.sweep)*13));
    a.vx*=damping;a.vz*=damping;w.spin*=damping;
   }
  }
 }
}

// Suspended paddles reach without purchase. Keep local contacts moving
// with the integrated hand, even when the ordinary decision tick is paused.
export function suspendWalker(a,dt,land,water=-Infinity,flow={x:0,z:0},plan=horseshoe,turn){
 const w=a.walk;
 w.contacts=0;w.spin*=exp(-dt*8);w.cycle+=dt*(a.carried?2.3:.7);
 for(const [i,f] of w.feet.entries()){
  f.plant=false;f.swing=0;
  if(f.reaching){f.reaching=f.enclosing=f.grasping=false;f.curl=f.load=0;}
  const wave=sin(2*PI*(w.cycle+.21*i)),k=1-exp(-dt*14);
  f.x+=k*(f.hx+wave*.052-f.x);
  f.z+=k*(f.hz+f.side*.072-f.z);
  f.y+=k*(-.131+.031*wave-f.y);
  joint(f);
 }
 articulate(a,w,plan,dt,land,water,flow,false);
 if(plan===horseshoe)stepFringe(a,dt,land,water,flow,turn);
}

// Reach with the front legs independently. Aiming at a projection only
// moves the wrist. Closing and carrying a load require actual contact
// with the moving hinged plate when both animals have applied thrust.
function reachForRim(a,f,target,field,dt,l,c,s){
 if(abs(a.x-target.x)+abs(a.z-target.z)>.5*(l+target.len))return false;
 const q=claspPoint(target,f.side);
 const u=(q.x-a.x)/l,v=(q.z-a.z)/l;
 const x=u*c+v*s-hookRadius,z=v*c-u*s,y=(q.y-a.y)/l;
 // The wrist can extend to its joint limit and still surround part of
 // the spine. Only the final IK endpoint counts in the load solve.
 if(x<f.hx||z*f.side<0||hypot(x-f.hx,y+.022,z-f.hz)>.994*f.span+hookRadius)return false;
 const hip=walkerPoint(a,f.hx,-.022,f.hz);
 if(blocked(field,hip.x,hip.y,hip.z,q.x,q.y,q.z,.009*l))return false;
 const k=min(1,dt*.92/max(.0001,hypot(x-f.fx,y-f.fy,z-f.fz)));
 f.x=f.fx+(x-f.fx)*k;f.y=f.fy+(y-f.fy)*k;f.z=f.fz+(z-f.fz)*k;
 f.plant=false;f.swing=0;
 return true;
}

// Foot servos request a tangential ground velocity at each planted foot.
// The substrate reacts against slip with bounded traction. Integrate the
// sum of impulses and moments, including drag and off-centre pushes.
export function walkBottom(a,dt,land,water,floor,heading,speed,flow={x:0,z:0},plan=horseshoe,resolveFringe=true,contact){
 const target=contact?.target;
 const w=a.walk??=createWalker(a,plan),l=a.len*a.sizeScale,clearance=.5*a.height*a.sizeScale;
 const c=cos(a.yaw),s=sin(a.yaw),error=wrap(heading-a.yaw);
 // At arm's reach face the trailing edge, even while matching the
 // other's sideways speed or backing out of a crowd.
 let facing=error;
 if(target&&hasHooks(a)){
  const dx=target.x-a.x,dz=target.z-a.z;
  const weight=min(1,max(0,(.65-hypot(dx,dz)/(l+target.len))/.26));
  facing+=weight*wrap(atan2(dz,dx)-heading);
 }
 const turn=limit(wrap(facing)*2.6,2.05),stride=speed/l;
 const fwd=stride*cos(error),side=.38*stride*sin(error);
 const fore=(a.vx*c+a.vz*s)/l,lateral=(a.vz*c-a.vx*s)/l;
 const previous=w.cycle;
 w.cycle+=dt*min(3.4,(stride+.18*abs(turn))/.136);
 const field=barriers(land);
 let ax=0,az=0,moment=0,contacts=0;
 for(const [j,f] of w.feet.entries()){
  const i=j%plan.pairs.length,[,,reach,out]=plan.pairs[i];
  if(i===0&&(target&&hasHooks(a)||f.reaching)){
   const wasReaching=f.reaching;
   f.load=0;f.enclosing=f.grasping=false;
   f.reaching=!!target&&reachForRim(a,f,target,field,dt,l,c,s);
   if(f.reaching){joint(f);continue;}
   f.curl=0;
   // A released leg has to swing down before it can supply thrust.
   if(wasReaching){f.swing=1;f.fromX=f.fx;f.fromZ=f.fz;f.fromY=f.fy;}
  }
  const phase=(j%2)*.5+.095*i;
  const lift=Math.floor(w.cycle+phase)!==Math.floor(previous+phase);
  const dx=fwd-turn*f.z,dz=side+turn*f.x;
  const lead=min(.16,.052/max(.01,hypot(dx,dz)));
  const x=reach+lead*dx,z=f.side*out+lead*dz;
  // Lift one group at a time, or recover a foot dragged past its reach.
  if(!f.swing&&(lift||f.reachRatio>=.994)){
   f.swing=1;f.fromX=f.x;f.fromZ=f.z;f.fromY=f.y;
  }
  if(f.swing){
   f.swing=max(0,f.swing-dt*(5+6*stride));
   const t=1-f.swing,k=t*t*(3-2*t);
   f.x=f.fromX+(x-f.fromX)*k;f.z=f.fromZ+(z-f.fromZ)*k;
   f.y=f.fromY+(-.079-f.fromY)*k+.052*sin(PI*t);
  }
  const X=a.x+l*(c*f.x-s*f.z),Z=a.z+l*(s*f.x+c*f.z);
  const bed=floorBelow(land,X,Z,floor+clearance);
  const drop=(bed-floor-clearance)/l+.007;
  f.plant=!f.swing&&drop<-.014&&hypot(f.x-f.hx,drop+.022,f.z-f.hz)<.994*f.span&&
   !blocked(field,a.x,floor+clearance,a.z,X,bed+.007*l,Z,l*.006);
  if(!f.plant){
   if(!f.swing){f.x+=(x-f.x)*.4;f.z+=(z-f.z)*.4;f.y+=.3*(-.11-f.y);}
   continue;
  }
  f.y=drop;contacts++;
  const slipX=dx-fore+w.spin*f.z,slipZ=dz-lateral-w.spin*f.x;
  const grip=f.grip*max(0,1-abs(bed-floor)/(.1*l));
  const force=grip*min(15,5.2/(l*max(.001,hypot(slipX,slipZ))))/w.feet.length;
  ax+=force*slipX;az+=force*slipZ;
  moment+=force*(f.x*slipZ-f.z*slipX);
 }
 w.contacts=contacts;
 // Angular inertia in body-length units. Damping keeps the contact solve
 // stable across the different decision and real-time integration rates.
 const drag=floor<water?1.6:.19;
 const gain=dt/(1+dt*7);
 w.spin=limit(w.spin+gain*(moment/plan.inertia-drag*w.spin),3);
 a.vx+=gain*(l*(c*ax-s*az)+drag*((floor<water?flow.x:0)-a.vx));
 a.vz+=gain*(l*(s*ax+c*az)+drag*((floor<water?flow.z:0)-a.vz));
 // Neighbours must all have applied thrust before a hook takes up
 // the difference. Never save the work list or a pointer to a mate.
 if(contact?.steps){
  contact.steps.push({a,water,floor,flow,plan,resolveFringe,target});
  return;
 }
 advanceWalker(a,dt,land,water,floor,flow,plan,resolveFringe);
}

export function advanceWalker(a,dt,land,water,floor,flow,plan,resolveFringe){
 const w=a.walk;
 const pass=moveShield(a,land,water,floor,a.vx*dt,a.vz*dt,w.spin*dt);
 if(!pass){
  a.vx=a.vz=w.spin=0;a.bedY=floor;a.y=floor+.5*a.height*a.sizeScale;
  a.bearing=a.yaw+PI;a.stateTimer=1.2;
  for(const f of w.feet)joint(f);
 }
 articulate(a,w,plan,dt,land,water,flow,true);
 if(resolveFringe&&plan===horseshoe)stepFringe(a,dt,land,water,flow);
}

// Both walking and overlap correction respect the same obstacles, slopes
// and planted feet. A rejected correction leaves the pose untouched.
export function moveShield(a,land,water,floor,dx,dz,step=0){
 const w=a.walk,l=a.len*a.sizeScale,clearance=.5*a.height*a.sizeScale;
 const c=cos(a.yaw),s=sin(a.yaw),field=barriers(land);
 const run=hypot(dx,dz),x=a.x+dx,z=a.z+dz;
 const next=floorBelow(land,x,z,floor+clearance),y=next+clearance;
 let pass=bedPassable(floor,next,run,water-clearance)&&stableSlope(land,a.x,a.z,a.y,x,z,floor,next,run,1);
 // The shell sweeps across obstructions while turning as well as walking.
 for(const [u,v] of [[.145,0],[0,-.127],[0,.127],[-.13,0]]){
  if(!pass)break;
  const C=cos(a.yaw+step),S=sin(a.yaw+step);
  const X=x+l*(u*C-v*S),Z=z+l*(v*C+u*S);
  pass=floorBelow(land,X,Z,y)<=y+.01*l&&!blocked(field,
   a.x+l*(u*c-v*s),a.y,a.z+l*(v*c+u*s),X,y,Z,.068*l,true);
 }
 if(!pass)return false;
 a.x=x;a.z=z;a.bedY=next;a.yaw+=step;a.y=y;
 const C=cos(step),S=sin(step);
 for(const f of w.feet){
  if(f.plant){
   const u=f.x-(dx*c+dz*s)/l,v=f.z-(dz*c-dx*s)/l;
   f.x=u*C+v*S;f.z=v*C-u*S;f.y+=(floor-next)/l;
  }
  joint(f);
  // The IK solve shortens an out-of-reach request to its last reachable
  // point. That is a slipping foot, so it can no longer bear weight.
  if(f.plant&&f.reachRatio>=.994){f.plant=false;w.contacts--;}
 }
 return true;
}
