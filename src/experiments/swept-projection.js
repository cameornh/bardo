// Relative half-space projection on the trajectory that the integrator
// will actually keep. The support can translate and rotate through a
// prescribed angle, or exchange impulse as a finite mass rigid body.
import {Vector3,Triangle,Matrix3} from 'three';
import {edgeDistance} from './planar-dat.js';

const vec=()=>new Vector3(),sample=Array.from({length:4},vec),other=sample.map(vec);
const firstNormal=vec(),n=vec(),bary=vec(),closest=vec(),face=new Triangle(),weights=new Float64Array(4);
const gradient=sample.map(vec),arms=sample.map(vec),torque=vec(),center=vec(),inertia=new Matrix3();
const tolerance=1e-8;

// All trajectories share the same frame. The driven capsule is stationary
// in this frame, including at intermediate times. For other trajectories,
// bound |x''| by |omega|² r + 2 |omega| |v| to enclose the curved sweep.
function sampleAt(points,t,out,drive){
 for(let i=0;i<4;i++){
  const p=points[i],v=out[i];
  if(drive?.nodes.includes(p)){v.copy(p.at);continue;}
  v.copy(p.at).addScaledVector(p.delta,t);
  if(drive)v.sub(drive.pivot).addScaledVector(drive.travel,-t).applyAxisAngle(drive.axis,-drive.angle*t).add(drive.pivot);
 }
}
function curvature(p,drive){
 if(!drive||drive.nodes.includes(p))return 0;
 const travel=closest.subVectors(p.delta,drive.travel).length(),w=Math.abs(drive.angle);
 return w*w*(p.at.distanceTo(drive.pivot)+travel)+2*w*travel;
}

function witness(s,edges){
 if(edges){
  const gap=edgeDistance(...s,n,weights);
  if(gap)n.divideScalar(gap);
  return gap;
 }
 face.set(s[1],s[2],s[3]);
 face.closestPointToPoint(s[0],closest);
 if(!face.getBarycoord(closest,bary))return NaN;
 weights[0]=1;weights[1]=-bary.x;weights[2]=-bary.y;weights[3]=-bary.z;
 n.subVectors(s[0],closest);
 const gap=n.length();
 if(gap&&gap<1e-6&&Math.min(bary.x,bary.y,bary.z)>0){
  // A tiny point-to-plane difference loses its direction to cancellation.
  // An interior witness has the face normal, even at first contact.
  face.getNormal(closest);
  n.copy(closest.multiplyScalar(n.dot(closest)<0?-1:1));
 }else if(gap)n.divideScalar(gap);
 return gap;
}
function support(s,edges){
 const a=n.dot(s[0]),b=n.dot(s[1]),c=Math.max(n.dot(s[2]),n.dot(s[3]));
 return edges?Math.min(a,b)-c:a-Math.max(b,c);
}

// Project a change of endpoint into the mass-orthogonal complement of
// translation and rotation. With v = (end-start)/dt, end × v = start × v.
// Use the same metric on XPBD's contact-only change and on new half-spaces.
function removeRigid(points,changes,body){
 center.set(0,0,0);closest.set(0,0,0);
 let mass=0;
 for(let i=0;i<points.length;i++){
  const p=points[i],m=1/p.w;
  center.addScaledVector(p.at,m);
  closest.addScaledVector(changes[i],m);
  mass+=m;
 }
 center.divideScalar(mass);closest.divideScalar(mass);
 torque.set(0,0,0);
 let xx=0,yy=0,zz=0,xy=0,yz=0,zx=0;
 for(let i=0;i<points.length;i++){
  const p=points[i],r=(arms[i]??=vec()).subVectors(p.at,center),m=1/p.w;
  xx+=m*r.x*r.x;yy+=m*r.y*r.y;zz+=m*r.z*r.z;
  xy+=m*r.x*r.y;yz+=m*r.y*r.z;zx+=m*r.z*r.x;
  torque.addScaledVector(bary.crossVectors(r,changes[i].sub(closest)),m);
 }
 if(body)torque.add(bary.copy(body.spin).applyMatrix3(body.inertia));
 const eps=(xx+yy+zz)*1e-12;
 inertia.set(yy+zz+eps,-xy,-zx,-xy,xx+zz+eps,-yz,-zx,-yz,xx+yy+eps);
 if(body){
  for(let i=0;i<9;i++)inertia.elements[i]+=body.inertia.elements[i];
 }
 torque.applyMatrix3(inertia.invert());
 if(body)body.spin.sub(torque);
 for(let i=0;i<points.length;i++)changes[i].sub(closest.crossVectors(torque,arms[i]));
}

function root(p){
 while(p.parent!==p){p.parent=p.parent.parent;p=p.parent;}
 return p;
}
function balance(nodes,pairs){
 let changed=false;
 for(const p of nodes){
  p.parent=p;
  p.moved=!p.goal.equals(p.before);
  changed||=p.moved;
 }
 if(!changed)return;
 // Keep the correction local. Never distribute a reaction through fixed
 // vertices, a separate island or nodes outside the contact solve.
 for(const [a,b] of pairs){
  const first=root(a[0]);
  for(const p of a)root(p).parent=first;
  for(const p of b)root(p).parent=first;
 }
 const groups=new Map();
 for(const p of nodes)if(!p.w||p.moved){
  const key=root(p);
  if(!p.w){groups.set(key,null);continue;}
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key)?.push(p);
 }
 for(const group of groups.values())if(group&&group.length>1){
  const changes=group.map(p=>p.delta.subVectors(p.goal,p.before));
  removeRigid(group,changes);
  for(const p of group)p.goal.addVectors(p.before,p.delta);
 }
}

// A finite support has six degrees of freedom shared by all its features.
// The spin coordinate is the rotation vector over the tick. Pull the
// contact normal through the exponential map at the time of the witness.
// Account for its intrinsic inertia as well as orbital angular momentum.
function freeSupport(drive){
 const rotation=drive.axis.clone().multiplyScalar(drive.angle);
 return {...drive,at:drive.pivot,w:1/drive.mass,axis:drive.axis.clone(),travel:drive.travel.clone(),
  rotation,inverse:drive.inertia.clone().invert(),spin:vec(),shift:vec(),lever:vec()};
}
const arm=vec(),cross=vec(),linear=[],mobile=[];
function respond(points,depth,body,time){
 const {nodes,axis,angle,pivot,spin,shift,lever}=body;
 let share=0,pinned=false;
 mobile.length=linear.length=0;
 arm.setScalar(0);
 for(let i=0;i<4;i++){
  const p=points[i];
  if(nodes.includes(p)){
   share+=weights[i];
   arm.addScaledVector(closest.subVectors(p.at,pivot),weights[i]);
  }else if(p.w){
   mobile.push(p);
   linear.push(gradient[i].copy(n).multiplyScalar(weights[i]*p.w));
  }else pinned=true;
 }
 const a=angle*time;
 lever.crossVectors(arm.applyAxisAngle(axis,a),n);
 if(Math.abs(a)>1e-7){
  cross.crossVectors(axis,lever);
  lever.addScaledVector(cross,(Math.cos(a)-1)/a);
  lever.addScaledVector(closest.crossVectors(axis,cross),1-Math.sin(a)/a);
 }
 spin.copy(lever).applyMatrix3(body.inverse);
 shift.copy(n).multiplyScalar(share*body.w);
 mobile.push(body);linear.push(shift);
 if(!pinned)removeRigid(mobile,linear,body);
 let denom=share*n.dot(shift)+lever.dot(spin);
 for(let i=0;i<4;i++)if(points[i].w&&!nodes.includes(points[i]))denom+=weights[i]*gradient[i].dot(n);
 if(!(denom>1e-15))return false;
 const lambda=depth/denom;
 for(let i=0;i<mobile.length-1;i++)mobile[i].delta.addScaledVector(linear[i],lambda);
 body.travel.addScaledVector(shift,lambda);
 body.rotation.addScaledVector(spin,lambda);
 body.angle=body.rotation.length();
 if(body.angle>0)body.axis.copy(body.rotation).divideScalar(body.angle);
 return true;
}

function correct(points,depth,drive,time){
 if(drive?.mass&&points.some(p=>drive.nodes.includes(p)))return respond(points,depth,drive,time);
 for(let i=0;i<4;i++)gradient[i].copy(n).multiplyScalar(weights[i]*points[i].w);
 if(points.every(p=>p.w>0))removeRigid(points,gradient);
 let denom=0;
 for(let i=0;i<4;i++)denom+=weights[i]*gradient[i].dot(n);
 if(denom<1e-15)return false;
 for(let i=0;i<4;i++)points[i].delta.addScaledVector(gradient[i],depth/denom);
 return true;
}

// Interpolating unit normals gives length <= 1. Each vertex-pair
// separation along this moving plane is quadratic. It is non-negative
// on [0,1] iff its two endpoint coefficients are non-negative and the
// mixed coefficient is at least minus their geometric mean.
function rotatingPlane(edges,limit){
 firstNormal.copy(n);
 if(!(witness(other,edges)>=limit)||n.dot(firstNormal)<=0)return false;
 const split=edges?2:1;
 for(let i=0;i<split;i++)for(let j=split;j<4;j++){
  const a=closest.subVectors(sample[i],sample[j]),b=bary.subVectors(other[i],other[j]);
  const l=firstNormal.dot(a)-limit,r=n.dot(b)-limit;
  if(l<0||r<0)return false;
  const m=n.dot(a)+firstNormal.dot(b)-2*limit;
  if(m<0&&m*m>4*l*r)return false;
 }
 return true;
}

// A separating plane valid at both ends is sufficient for a linear sweep.
// Search only unresolved intervals, first impact first. Rebuild the plane
// after each correction. The original, unprojected endpoints never replace
// an intermediate collision-free path.
function interval(points,edges,drive,clearance,bend,lo,hi,level,apply){
 sampleAt(points,lo,sample,drive);
 sampleAt(points,hi,other,drive);
 const gap=witness(sample,edges);
 if(!Number.isFinite(gap)||gap<1e-13)return -1;
 const margin=bend*(hi-lo)**2/8;
 if(Math.min(support(sample,edges),support(other,edges))>=clearance+margin-tolerance)return 0;
 const mid=(lo+hi)/2;
 if(level>0&&gap>=clearance-tolerance){
  if(gap>=clearance+margin-tolerance&&rotatingPlane(edges,clearance+margin-tolerance))return 0;
  const first=interval(points,edges,drive,clearance,bend,lo,mid,level-1,apply);
  if(first)return first;
  return interval(points,edges,drive,clearance,bend,mid,hi,level-1,apply);
 }
 let sep=0;
 for(let i=0;i<4;i++)sep+=weights[i]*n.dot(other[i]);
 if(sep>=clearance+margin-tolerance){
  return rotatingPlane(edges,clearance+margin-tolerance)?0:-1;
 }
 if(!apply)return 1;
 // Evaluate the same material points at the proposed end when the
 // initial configuration needs recovery, or when the step tunnels.
 if(hi<1){
  sampleAt(points,1,other,drive);
  let end=0;
  for(let i=0;i<4;i++)end+=weights[i]*n.dot(other[i]);
  if(clearance-end>(clearance-sep)/hi){hi=1;sep=end;}
 }
 if(drive)n.applyAxisAngle(drive.axis,drive.angle*hi);
 const correction=(clearance+margin+2*tolerance-sep)/hi;
 return correct(points,correction,drive,hi)?1:-1;
}

// A straight chord stays in the swept box of its endpoints. Reject
// disjoint boxes without a closest feature query or a normalization.
function disjoint(a,b){
 const p=a[0],q=a[1]??p,r=b[0],s=b[1],t=b[2]??s;
 return Math.min(p.x0,q.x0)>Math.max(r.x1,s.x1,t.x1)||
        Math.max(p.x1,q.x1)<Math.min(r.x0,s.x0,t.x0)||
        Math.min(p.z0,q.z0)>Math.max(r.z1,s.z1,t.z1)||
        Math.max(p.z1,q.z1)<Math.min(r.z0,s.z0,t.z0)||
        Math.min(p.y0,q.y0)>Math.max(r.y1,s.y1,t.y1)||
        Math.max(p.y1,q.y1)<Math.min(r.y0,s.y0,t.y0);
}
function bounds(p,d){
 const {at:a,delta:v}=p;
 p.x0=a.x+Math.min(0,v.x)-d;p.x1=a.x+Math.max(0,v.x);
 p.y0=a.y+Math.min(0,v.y)-d;p.y1=a.y+Math.max(0,v.y);
 p.z0=a.z+Math.min(0,v.z)-d;p.z1=a.z+Math.max(0,v.z);
}
const quartet=Array(4);
export function sweptProject(nodes,pairs,passes,{drive=null,clearance=0,sweeps=8,observe}={}){
 const source=drive;
 if(drive?.mass){
  if(!(drive.mass>0&&Number.isFinite(drive.mass)&&drive.inertia?.determinant()>0))throw Error('Invalid rigid mass or inertia');
  drive=freeSupport(drive);
 }
 if(nodes[0]?.before)balance(nodes,pairs);
 for(const p of nodes){
  p.delta.subVectors(p.goal,p.at);
  if(!drive)bounds(p,clearance);
 }
 let hits=0,unresolved=0,steps=0;
 const budget=passes*sweeps;
 for(;steps<=budget;steps++){
  unresolved=0;
  for(const [a,b] of pairs){
   if(!drive&&disjoint(a,b))continue;
   let k=0,bend=0;
   for(const p of a){quartet[k++]=p;if(drive)bend+=curvature(p,drive);}
   for(const p of b){quartet[k++]=p;if(drive)bend+=curvature(p,drive);}
   const r=interval(quartet,a.length===2,drive,clearance,bend,0,1,12,steps<budget);
   if(r){
    unresolved++;
    if(r>0&&steps<budget){
     hits++;
     if(!drive)for(const p of quartet)bounds(p,clearance);
    }
   }
  }
  if(!unresolved)break;
 }
 let motion;
 if(drive?.mass){
  for(const p of drive.nodes){
   p.delta.subVectors(p.at,drive.pivot).applyAxisAngle(drive.axis,drive.angle)
    .add(drive.pivot).add(drive.travel).sub(p.at);
  }
  // Return the projected motion and changes in momentum times dt.
  motion={travel:drive.travel,rotation:drive.rotation,
   linear:drive.travel.clone().sub(source.travel).multiplyScalar(drive.mass),
   angular:drive.rotation.clone().addScaledVector(source.axis,-source.angle).applyMatrix3(drive.inertia)};
 }
 for(const p of nodes)p.at.add(p.delta);
 observe?.(nodes);
 return {hits,unresolved,steps,motion};
}
