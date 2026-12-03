// The order of parts and painted joints is fixed for a wind reference world.
// Only activated plants have collisions with the rest of the studio.
import {Quaternion,Vector3} from 'three';

export function windLayout(sim){
 const keys=[];
 let size=0;
 for(const r of sim.bodies.values()){
  const count=sim.paintedHinges.parts.get(r.key)?.length??0;
  keys.push([r.key,count]);
  size+=23+2*count;
 }
 return {size,signature:JSON.stringify(keys)};
}

export function packWind(sim,data){
 let i=0;
 for(const r of sim.bodies.values()){
  r.matrix.toArray(data,i);i+=16;
  for(const v of [r.body.linvel(),r.body.angvel()]){
   data[i++]=v.x;data[i++]=v.y;data[i++]=v.z;
  }
  data[i++]=Number(!!r.jointBroken);
  for(const h of sim.paintedHinges.parts.get(r.key)??[]){
   data[i++]=h.angle;data[i++]=h.velocity;
  }
 }
 return {data,time:sim.time,steps:sim.steps,broken:sim.broken};
}

export function applyWind(sim,frame){
 const {data,time,steps,broken}=frame;
 const p=new Vector3(),q=new Quaternion(),s=new Vector3();
 let i=0;
 for(const r of sim.bodies.values()){
  r.matrix.fromArray(data,i);i+=16;
  r.matrix.decompose(p,q,s);
  r.body.setTranslation(p,false);r.body.setRotation(q,false);
  r.body.setLinvel(p.fromArray(data,i),false);i+=3;
  r.body.setAngvel(p.fromArray(data,i),false);i+=3;
  r.jointBroken=!!data[i++];
  for(const h of sim.paintedHinges.parts.get(r.key)??[]){
   h.angle=data[i++];h.velocity=data[i++];
  }
 }
 if(broken!==sim.broken){
  for(let j=sim.joints.length-1;j>=0;j--){
   const link=sim.joints[j];
   if(!link.child.jointBroken)continue;
   sim.world.removeImpulseJoint(link.joint,true);
   sim.joints.splice(j,1);
  }
 }
 sim.time=time;sim.steps=steps;sim.broken=broken;
}

export function runWind(sim,batch){
 for(const {wind,dt,count} of batch){
  sim.wind=wind;
  for(let i=0;i<count;i++)sim.step(dt);
 }
}
