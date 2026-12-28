import {animalMass} from './wildlife-anatomy.js';
import {helmet} from './shield-fringe.js';
import {horseshoe,walkerPoint,abdomen,rear,claspPoint,opening,spineRadius,hookCenter,hookRadius} from './shield-geometry.js';
import {advanceWalker,moveShield,supportTail,tailPose} from './benthic-walker.js';
import {barriers,blocked} from './wildlife-barriers.js';

const {abs,cos,sin,hypot,PI,min,max,sqrt,atan2,acos}=Math;
const length=a=>a.len*a.sizeScale;
const onBed=a=>a.alive!==false&&!a.carried&&!a.falling;
const inverseYaw=a=>1/(animalMass(a)*horseshoe.inertia*length(a)**2);

// Planar rigid contact at a common point. The velocity at that point
// includes both yaw rates. A free contact can only compress. A closed
// hook resists relative motion in either direction up to its load limit.
// In both cases clamp the impulse at sticking so it cannot add energy.
function exchange(a,b,p,capacity){
 const ma=1/animalMass(a),mb=1/animalMass(b);
 const ia=inverseYaw(a),ib=inverseYaw(b);
 const ax=a.z-p.z,az=p.x-a.x,bx=b.z-p.z,bz=p.x-b.x;
 const vx=a.vx-b.vx+ax*a.walk.spin-bx*b.walk.spin;
 const vz=a.vz-b.vz+az*a.walk.spin-bz*b.walk.spin;
 const xx=ma+mb+ax*ax*ia+bx*bx*ib,zz=ma+mb+az*az*ia+bz*bz*ib,xz=ax*az*ia+bx*bz*ib;
 let x,z;
 if(p.nx!=null){
  const {nx,nz}=p,speed=vx*nx+vz*nz;
  if(speed<=0)return;
  const j=speed/(nx*nx*xx+2*nx*nz*xz+nz*nz*zz);
  x=j*nx;z=j*nz;
 }else{
  const det=xx*zz-xz*xz;
  x=(zz*vx-xz*vz)/det;z=(xx*vz-xz*vx)/det;
  const j=hypot(x,z);
  if(j>capacity){x*=capacity/j;z*=capacity/j;}
 }
 a.vx-=ma*x;a.vz-=ma*z;a.walk.spin-=ia*(ax*x+az*z);
 b.vx+=mb*x;b.vz+=mb*z;b.walk.spin+=ib*(bx*x+bz*z);
 return {x,z};
}

// Convex footprint at bed height. Sample the round leading edge, the
// two rear corners of the helmet, and the hinged plate at the tail root.
// Flexible fringe and slender spines are outside the solid footprint.
const hood=[helmet(-1,0)];
for(let i=-6;i<=6;i++)hood.push(helmet(sin(i*PI/12),1));
hood.push(helmet(1,0));
const stern=abdomen(0,1);
function shell(a){
 const points=hood.map(p=>walkerPoint(a,...p));
 points.push(walkerPoint(a,...rear(a.walk,stern)));
 return points;
}

// Test every outward face of the two shells. For parallel edges use
// the middle of the shared interval rather than either endpoint.
function faces(from,to,sign,hit){
 let p=from.at(-1);
 for(const q of from){
  const dx=q.x-p.x,dz=q.z-p.z,d=hypot(dx,dz),nx=dz/d,nz=-dx/d;
  let depth=-Infinity,lo,hi;
  for(const v of to){
   const gap=(p.x-v.x)*nx+(p.z-v.z)*nz;
   if(gap<depth-1e-9)continue;
   const t=(v.z-p.z)*nx-(v.x-p.x)*nz;
   if(gap>depth+1e-9){depth=gap;lo=hi=t;}
   else{lo=min(lo,t);hi=max(hi,t);}
  }
  if(depth<0)return false;
  if(depth<hit.depth){
   const t=max(0,min(d,(max(0,lo)+min(d,hi))*.5));
   hit.depth=depth;hit.nx=nx*sign;hit.nz=nz*sign;
   hit.x=p.x-t*nz-.5*depth*nx;hit.z=p.z+t*nx-.5*depth*nz;
  }
  p=q;
 }
 return true;
}

export function shieldOverlap(a,b){
 const A=shell(a),B=shell(b),hit={depth:Infinity};
 if(faces(A,B,1,hit)&&faces(B,A,-1,hit))return hit;
}

// Invert the dorsal surface along a vertical line in shield coordinates.
// The nose is elliptical in plan. Two refinements follow the taper of
// the other plate as it pitches. Ignore the narrow spines at the corners.
function dorsal(w,x,z){
 if(abs(z)>=.25||x<-.28||x>.313)return -Infinity;
 const u=z/.25;
 if(x>=.056){
  const t=(x-.056)/(.257*sqrt(1-u*u));
  return t<=1?helmet(u,.33+.67*t)[1]:-Infinity;
 }
 if(x>=horseshoe.hinge)return helmet(u,.33*(x-horseshoe.hinge)/.109)[1];
 let v=(horseshoe.hinge-x)/horseshoe.back,h;
 for(let i=0;i<3;i++){
  const t=min(1,v),width=.172-.014*t-.093*t*t;
  if(abs(z)>width)return -Infinity;
  const point=rear(w,abdomen(z/width,t));
  v=t+(point[0]-x)/horseshoe.back;
  h=point[1];
 }
 return v<=1?h:-Infinity;
}

function restOnShell(a,b){
 const w=a.walk,reach=length(a)*horseshoe.tail*(w.tailScale??1);
 if(!reach)return;
 const root=walkerPoint(a,...tailPose(w).root);
 const c=cos(b.yaw),s=sin(b.yaw),l=length(b);
 const x=((root.x-b.x)*c+(root.z-b.z)*s)/l,z=((root.z-b.z)*c-(root.x-b.x)*s)/l;
 const angle=a.yaw+w.sweep-b.yaw,dx=cos(angle)/l,dz=sin(angle)/l;
 let stop=w.tilt;
 // Sample the horizontal ray under the shaft. A point either clears
 // the plate or retreats past its rim as the hinge rotates up.
 for(let i=1;i<=12;i++){
  const t=i/12,d=reach*t;
  const h=dorsal(b.walk,x-d*dx,z-d*dz);
  if(h===-Infinity)continue;
  const rise=b.y+h*l+length(a)*(.016-.011*t)-root.y;
  stop=max(stop,min(acos(t),atan2(rise,d)));
 }
 supportTail(w,stop);
}

function separate(a,b,hit,land,water){
 exchange(a,b,hit);
 // Split positional error by inverse mass without turning overlap into
 // speed. Corrections are small and yield to a bank, wall or ledge.
 const d=min(hit.depth,.05*min(length(a),length(b)));
 if(d<1e-9)return;
 const ma=animalMass(a),mb=animalMass(b);
 const {nx,nz}=hit,span=(b.x-a.x)*nx+(b.z-a.z)*nz;
 const shift=(body,k)=>moveShield(body,land,water,body.bedY,d*k*hit.nx,d*k*hit.nz);
 if(!shift(a,-mb/(ma+mb)))shift(b,1);
 else if(!shift(b,ma/(ma+mb)))shift(a,-ma/(ma+mb));
 else if(span>0){
  // Moving the centres apart lengthens the lever of the tangential
  // velocity. Preserve orbital angular momentum about the shared centre
  // of mass. A one-sided correction instead bears against the bed.
  const slip=(b.vz-a.vz)*nx-(b.vx-a.vx)*nz;
  const correction=slip*d/((span+d)*(ma+mb));
  a.vx-=nz*correction*mb;a.vz+=nx*correction*mb;
  b.vx+=nz*correction*ma;b.vz-=nx*correction*ma;
 }
}

function insideHook(a,f,b,land){
 const p=walkerPoint(a,...hookCenter(f)),q=claspPoint(b,f.side),l=length(a);
 if(hypot(p.x-q.x,p.y-q.y,p.z-q.z)>hookRadius*l)return;
 const hip=walkerPoint(a,f.hx,-.022,f.hz);
 if(!blocked(barriers(land),hip.x,hip.y,hip.z,q.x,q.y,q.z,.009*l))return q;
}

// The opening has to enclose a terminal projection in three dimensions.
// A gap, lifted plate or blocked arm immediately removes the load path.
function grip(a,b,land,dt){
 if(a.releaseAlarm||b.releaseAlarm||b.walk.tailScale===0)return;
 const l=length(a),radius=spineRadius*length(b);
 if(radius>l*opening(0))return;
 const contacts=[];
 for(const f of a.walk.feet){
  if(!f.reaching||f.plant)continue;
  const q=insideHook(a,f,b,land);
  if(!q)continue;
  f.enclosing=true;
  f.curl=min(1,(f.curl??0)+dt*9);
  f.grasping=opening(f.curl)*l<radius;
  if(!f.grasping)continue;
  // Isometric strength scales with muscle area. Provisional maximum
  // about 1 N per fully closed hook on a 36 cm animal.
  contacts.push({f,q,limit:7.6*l*l*f.curl*dt});
 }
 if(!contacts.length)return;
 const [left,right]=contacts;
 if(!right){
  const j=exchange(a,b,left.q,left.limit);
  left.f.load=hypot(j.x,j.z)/dt;
  return;
 }
 // Share the pull about the centre of pressure. The remaining purchase
 // at the two points can resist relative yaw as an equal force couple.
 const dx=right.q.x-left.q.x,dz=right.q.z-left.q.z,d=hypot(dx,dz);
 const limit=left.limit+right.limit,k=right.limit/limit;
 const j=exchange(a,b,{x:left.q.x+k*dx,z:left.q.z+k*dz},limit);
 const free=max(0,limit-hypot(j.x,j.z))*min(k,1-k);
 const ia=inverseYaw(a),ib=inverseYaw(b);
 const torque=min(d*free,max(-d*free,(a.walk.spin-b.walk.spin)/(ia+ib)));
 a.walk.spin-=torque*ia;b.walk.spin+=torque*ib;
 const couple=torque/max(1e-12,d*d);
 left.f.load=hypot((1-k)*j.x+dz*couple,(1-k)*j.z-dx*couple)/dt;
 right.f.load=hypot(k*j.x-dz*couple,k*j.z+dx*couple)/dt;
}

// Solve after ground thrust and before displacement so that sticking
// contacts don't gain a frame's worth of slip on every step.
export function finishShields(ctx,dt,group,validate){
 const {land,seaLevel,shieldSteps}=ctx;
 for(const {a,target} of shieldSteps){
  if(!target||!onBed(a))continue;
  if(onBed(target))grip(a,target,land,dt);
  for(const f of a.walk.feet)if(f.reaching&&!f.enclosing)f.curl=0;
 }
 for(const {a,water,floor,flow,plan,resolveFringe} of shieldSteps){
  if(!onBed(a))continue;
  const {x,y,z}=a;
  advanceWalker(a,dt,land,water,floor,flow,plan,resolveFringe);
  validate?.(a,x,y,z);
 }
 resolveShields(group,land,seaLevel);
 // The last load is the impulse just applied divided by the interval.
 // A slipping wrist can already be clear at the end of that interval.
 for(const {a,target} of shieldSteps)if(target){
  for(const f of a.walk.feet)if(f.enclosing&&!insideHook(a,f,target,land)){
   f.enclosing=f.grasping=false;f.curl=0;
  }
 }
 shieldSteps.length=0;
}

// Nearby adults are sparse. Reject distant pairs before building hulls.
export function resolveShields(group,land,water){
 if(group.length<2)return;
 const sorted=group.filter(onBed).sort((a,b)=>a.x-b.x||a.z-b.z);
 let longest=0;
 for(const a of sorted)longest=max(longest,length(a));
 for(let i=0;i<sorted.length;i++){
  const a=sorted[i];
  for(let j=i+1;j<sorted.length;j++){
   const b=sorted[j];
   if(b.x-a.x>.70*(length(a)+longest))break;
   if(abs(a.y-b.y)>.5*(a.height*a.sizeScale+b.height*b.sizeScale))continue;
   const d2=(a.x-b.x)**2+(a.z-b.z)**2;
   const ra=.70*length(a)+.32*length(b),rb=.70*length(b)+.32*length(a);
   if(d2>max(ra,rb)**2)continue;
   if(blocked(barriers(land),a.x,a.y,a.z,b.x,b.y,b.z,.002))continue;
   if(d2<(.32*(length(a)+length(b)))**2){
    const hit=shieldOverlap(a,b);
    if(hit)separate(a,b,hit,land,water);
   }
   if(d2<ra*ra)restOnShell(a,b);
   if(d2<rb*rb)restOnShell(b,a);
  }
 }
}
