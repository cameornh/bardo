// Relative half-space projection on the trajectory that the integrator
// will actually keep. The support can translate and rotate through a
// prescribed angle about a fixed axis during a step.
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
 if(gap)n.divideScalar(gap);
 return gap;
}
function support(s,edges){
 const a=n.dot(s[0]),b=n.dot(s[1]),c=Math.max(n.dot(s[2]),n.dot(s[3]));
 return edges?Math.min(a,b)-c:a-Math.max(b,c);
}

// Project a change of endpoint into the mass-orthogonal complement of
// translation and rotation. With v = (end-start)/dt, end × v = start × v.
// Use the same metric on XPBD's contact-only change and on new half-spaces.
function removeRigid(points,changes){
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
 const eps=(xx+yy+zz)*1e-12;
 inertia.set(yy+zz+eps,-xy,-zx,-xy,xx+zz+eps,-yz,-zx,-yz,xx+yy+eps);
 torque.applyMatrix3(inertia.invert());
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

function correct(points,depth){
 for(let i=0;i<4;i++)gradient[i].copy(n).multiplyScalar(weights[i]*points[i].w);
 if(points.every(p=>p.w>0))removeRigid(points,gradient);
 let denom=0;
 for(let i=0;i<4;i++)denom+=weights[i]*gradient[i].dot(n);
 if(denom<1e-15)return false;
 for(let i=0;i<4;i++)points[i].delta.addScaledVector(gradient[i],depth/denom);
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
  const first=interval(points,edges,drive,clearance,bend,lo,mid,level-1,apply);
  if(first)return first;
  return interval(points,edges,drive,clearance,bend,mid,hi,level-1,apply);
 }
 let sep=0;
 for(let i=0;i<4;i++)sep+=weights[i]*n.dot(other[i]);
 if(sep>=clearance+margin-tolerance){
  // A sliding closest point can rotate the normal. Interpolate the
  // two unit normals (norm <= 1). Bound each vertex-pair separation
  // along it by the three Bernstein coefficients of the quadratic.
  firstNormal.copy(n);
  const lower=clearance+margin-tolerance;
  if(!(witness(other,edges)>=lower)||gap<lower)return -1;
  const split=edges?2:1;
  for(let i=0;i<split;i++)for(let j=split;j<4;j++){
   const cross=n.dot(sample[i])-n.dot(sample[j])+firstNormal.dot(other[i])-firstNormal.dot(other[j]);
   if(cross<2*lower)return -1;
  }
  return 0;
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
 return correct(points,correction)?1:-1;
}

const quartet=Array(4);
export function sweptProject(nodes,pairs,passes,{drive=null,clearance=0,sweeps=8,observe}={}){
 if(nodes[0]?.before)balance(nodes,pairs);
 for(const p of nodes)p.delta.subVectors(p.goal,p.at);
 let hits=0,unresolved=0,steps=0;
 const budget=passes*sweeps;
 for(;steps<=budget;steps++){
  unresolved=0;
  for(const [a,b] of pairs){
   let k=0,bend=0;
   for(const p of a){quartet[k++]=p;if(drive)bend+=curvature(p,drive);}
   for(const p of b){quartet[k++]=p;if(drive)bend+=curvature(p,drive);}
   const r=interval(quartet,a.length===2,drive,clearance,bend,0,1,12,steps<budget);
   if(r){unresolved++;if(r>0&&steps<budget)hits++;}
  }
  if(!unresolved)break;
 }
 for(const p of nodes)p.at.add(p.delta);
 observe?.(nodes);
 return {hits,unresolved,steps};
}
