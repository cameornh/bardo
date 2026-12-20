// A deforming surface has no single prior pose. Track the material nodes
// on the same clock as the blade. Never match indices across a remesh.
import {Box3,Line3,Quaternion,Triangle,Vector3} from 'three';

const V=()=>new Vector3();
const at=(positions,i)=>V().fromArray(positions,3*i);
export function sampleFlexible(body,prior,poses,moving,owner){
 const size=body.positions?.length??3*body.p.length;
 if(!size)return;
 const last=prior?.get(body);
 const positions=last?.previous?.length===size?last.previous:new Float64Array(size);
 if(body.positions)positions.set(body.positions);
 else for(let i=0;i<body.p.length;i++)body.p[i].toArray(positions,i*3);
 const previous=last?.positions.length===size?last.positions:null;
 const box=new Box3().setFromArray(positions),p=box.getCenter(V()),r=box.getSize(V()).length()*.5;
 const pose={p,r,positions,previous};
 poses.set(body,pose);
 if(previous&&positions.some((x,i)=>Math.abs(x-previous[i])>1e-7)){
  pose.changed=true;
  moving.push(pose);
  if(owner)poses.set(owner,pose);
 }
}

// Local rigid part of a segment or triangle's motion, including the
// twist around the first edge when a third point defines the plane.
function motion(before,after){
 const tangent=p=>p[1].clone().sub(p[0]).normalize();
 const oldAxis=tangent(before),axis=tangent(after);
 const q=new Quaternion().setFromUnitVectors(oldAxis,axis);
 if(before.length===3){
  const up=points=>new Triangle(...points).getNormal(V());
  const n=up(before).applyQuaternion(q),m=up(after);
  const angle=Math.atan2(axis.dot(n.clone().cross(m)),n.dot(m));
  q.premultiply(new Quaternion().setFromAxisAngle(axis,angle));
 }
 const center=points=>points.reduce((s,v)=>s.add(v),V()).divideScalar(points.length);
 return {old:{p:center(before),q:new Quaternion()},p:center(after),q};
}

function shapeWeights(points,p){
 if(points.length===2){
  const t=new Line3(...points).closestPointToPointParameter(p,true);
  return [1-t,t];
 }
 return new Triangle(...points).getBarycoord(p,V()).toArray();
}

// Interpolate velocity and scatter the conjugate impulse with the same
// shape functions. Adjacent faces may contribute to the same particle.
export function materialEndpoint(body,weights,n){
 const w=body.inverseMass??body.w;
 let inverse=0,speed=0;
 for(const [i,f] of weights){
  const v=body.vel?body.vel[i]:at(body.velocities,i);
  speed+=f*v.dot(n);
  inverse+=f*f*w[i];
 }
 return {speed,inverse,push(j){
  for(const [i,f] of weights){
   if(!w[i])continue;
   const v=body.vel?body.vel[i]:at(body.velocities,i);
   v.addScaledVector(n,j*f*w[i]);
   if(!body.vel)v.toArray(body.velocities,3*i);
  }
  body.contactSleeping=false;
 }};
}

export function elementTarget(frame,body,ids,points,element){
 const sample=frame.shore.edgePoses.get(body),w=body.inverseMass??body.w;
 if(sample&&sample.positions.length!==(body.positions?.length??3*body.p.length))return;
 const pose=sample?.changed?motion(ids.map(i=>at(sample.previous,i)),points):null;
 const mass=ids.reduce((m,i)=>m+(w[i]?1/w[i]:0),0);
 return {pose,element,bodyRef:body,inverse:mass?1/mass:0,endpoint(p,n){
  const weights=shapeWeights(points,p);
  return materialEndpoint(body,ids.map((id,i)=>[id,weights[i]]),n);
 }};
}

// A cut across several faces is one stroke. Integrate the linear shape
// functions along the incision and charge the whole slit atomically.
export function lineContact(body,changes){
 const p=V(),weights=new Map();
 let length=0;
 for(const {ids,points,a,b,length:l} of changes.values()){
  const mid=(a.tip??a.p).clone().lerp(b.tip??b.p,.5);
  p.addScaledVector(mid,l);length+=l;
  const w=shapeWeights(points,mid);
  ids.forEach((id,i)=>weights.set(id,(weights.get(id)??0)+w[i]*l));
 }
 for(const [i,w] of weights)weights.set(i,w/length);
 return {point:p.divideScalar(length),endpoint:(_,n)=>materialEndpoint(body,weights,n)};
}
