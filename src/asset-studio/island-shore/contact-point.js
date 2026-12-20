import {Vector3,Quaternion} from 'three';
import {fixed,rigidEndpoint} from './contact-work.js';
import {materialEndpoint} from './flexible-motion.js';
import {carriedMass} from './grip-reaction.js';
import {orientation} from './held-pose.js';

const V=(...args)=>new Vector3(...args);
// Scalar velocity and inverse mass along n, plus the conjugate impulse.
// Use the degrees of freedom each solver actually advances.
function linear(s,n,w,speed){
 return {speed,inverse:w,push(j){
  s.vx=(s.vx??0)+j*w*n.x;s.vy=(s.vy??0)+j*w*n.y;s.vz=(s.vz??0)+j*w*n.z;
 }};
}

function heldEndpoint(st,s,n,w,speed){
 const grips=Array.from(st?.handles??[]).filter(h=>h.grip?.carrier?.velocity&&h.grip.mass>0);
 let mass=0,momentum=0;
 for(const {grip} of grips){
  mass+=grip.mass;
  momentum+=grip.mass*grip.carrier.velocity.dot(n);
 }
 // A kinematically sampled prop can have no hand (e.g. recorded motion).
 // For physical holds always re-read velocity after any earlier impulses.
 if(mass>0){w=1/carriedMass(st);speed=momentum/mass;}
 const base=linear(s,n,w,speed);
 return {speed,inverse:w,push(j){
  base.push(j);
  if(s!==st&&st)linear(st,n,w,speed).push(j);
  for(const {grip} of grips)grip.carrier.velocity.addScaledVector(n,j*w);
 }};
}

export function stoneEndpoint(s,center,p,n,travel){
 const w=s.invMass;
 if(s.held)return heldEndpoint(s.carrier,s,n,w,travel);
 const arm=p.clone().sub(center).cross(n),iw=2.5*w/(s.radius*s.radius);
 const speed=V(s.vx,s.vy,s.vz).dot(n)+arm.dot(V(s.wx,s.wy,s.wz));
 const base=linear(s,n,w,speed);
 return {speed,inverse:w+arm.lengthSq()*iw,push(j){
  base.push(j);
  s.wx=(s.wx??0)+arm.x*j*iw;s.wy=(s.wy??0)+arm.y*j*iw;s.wz=(s.wz??0)+arm.z*j*iw;
  s.awake=true;s.speed=Math.hypot(s.vx,s.vz);
 }};
}

export function stockEndpoint(st,p,n,travel){
 if(!st||st.embedded||st.locked||st.g.fixed||!(st.g.mass>0))return fixed;
 const w=1/st.g.mass;
 if(st.held)return heldEndpoint(st,st,n,w,travel);
 const b=st.bodyState;
 if(b){
  const arm=p.clone().sub(b.pos).cross(n),iw=w*b.inertia;
  return {speed:n.dot(b.vel)+arm.dot(b.omega),inverse:w+arm.lengthSq()*iw,push(j){
   b.vel.addScaledVector(n,j*w);b.omega.addScaledVector(arm,j*iw);
   st.vx=b.vel.x;st.vy=b.vel.y;st.vz=b.vel.z;st.sleeping=false;
  }};
 }
 const lever=(p.z-st.g.z-st.dz)*n.x-(p.x-st.g.x-st.dx)*n.z;
 const iw=3*w/Math.max(.03,(st.g.r??0)**2);
 const d=n.clone();
 if(st.supported&&n.y<0)d.y=0;
 const speed=V(st.vx,st.vy,st.vz).dot(d)+lever*(st.spin??0);
 const base=linear(st,d,w,speed);
 return {speed,inverse:w*d.lengthSq()+lever*lever*iw,push(j){
  base.push(j);st.spin=(st.spin??0)+j*lever*iw;st.sleeping=false;
 }};
}

// A contact can be sampled once (impact) or revisited in material
// coordinates (bond). Links use the same interpolation in both directions.
export function pointEndpoint(owner,p,n,travel=0,link){
 if(link){
  const row=materialEndpoint(link.rod,link.weights,n);
  return {...row,push(j){row.push(j);owner.sleeping=false;}};
 }
 if(owner.body)return rigidEndpoint(owner.body,p,n);
 if(owner.g)return stockEndpoint(owner,p,n,travel);
 return stoneEndpoint(owner,center(owner),p,n,travel);
}
export function center(owner){
 if(owner.body)return V().copy(owner.body.translation());
 if(owner.g)return V(owner.g.x+owner.dx,owner.g.baseH+owner.dy,owner.g.z+owner.dz);
 return V(owner.px,owner.floor+owner.lift+.5*owner.thickness,owner.pz);
}
function frame(owner){
 if(owner.body)return new Quaternion().copy(owner.body.rotation());
 if(owner.g)return orientation(owner);
 return owner.rotation?.clone()??new Quaternion();
}
export function materialPoint(owner,p,link){
 if(link){
  const {rod,weights,edge}=link;
  return {valid:()=>owner.line?.rod===rod&&rod.edges[weights[0][0]]===edge&&!edge.cut,
   read:()=>V().addScaledVector(rod.p[weights[0][0]],weights[0][1]).addScaledVector(rod.p[weights[1][0]],weights[1][1]),
   at:(p,n)=>pointEndpoint(owner,p,n,0,link)};
 }
 const local=p.clone().sub(center(owner)).applyQuaternion(frame(owner).invert());
 return {valid:()=>!owner.g?.spent&&(!owner.body||owner.body.isValid()),
  read:()=>local.clone().applyQuaternion(frame(owner)).add(center(owner)),
  at(p,n){
   const speed=V(owner.vx,owner.vy,owner.vz).dot(n);
   // Prescribed motion without a physical hand has no receiving mass.
   // Writing a reaction into it would feed one patch's load into the next.
   if(owner.held&&!(owner.carrier??owner).handles?.size)return {...fixed,speed};
   return pointEndpoint(owner,p,n,speed);
  }};
}
