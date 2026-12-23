import {Quaternion,Vector3} from 'three';
import {dimensions} from '../wildlife-anatomy.js';
import {gripSwing,stepSwing} from './grip-swing.js';
import {turnGrainJoints} from './hand-tilt.js';

const axis=new Vector3(),v=new Vector3(),delta=new Quaternion(),up=new Vector3(0,1,0);

// A scoop moves about its collective centre of mass. Independently
// swinging every drop would collapse the whole volume onto a line.
function bundle(points,grains=false){
 let total=0;
 v.set(0,0,0);
 for(const {offset,mass} of points){v.addScaledVector(offset,mass);total+=mass;}
 if(!total)return;
 const s=gripSwing(v.divideScalar(total),axis=>{
  let inertia=0;
  for(const {offset,mass,radius} of points){
   inertia+=mass*(offset.lengthSq()-offset.dot(axis)**2+.4*radius**2);
  }
  return inertia/total;
 });
 if(!s)return;
 return {s,points,grains};
}

function scoops(sim,g){
 const loads=[],water=sim.beachHands?.sea?.held;
 if(water?.length)loads.push(bundle(water.map(({drop,offset})=>({
  offset:new Vector3().fromArray(offset),output:offset,mass:drop.r**3,radius:drop.r,
 }))));
 if(g.packets?.length){
  const captured=new Map(g.packets.map(p=>[p.body,p])),sand=[],liquid=[];
  g.parcels=captured;
  for(const item of g.items){
   const p=captured.get(item.body);
   if(!p||!item.body.isValid())continue;
   const material=p.material??item.body.collider(0).soundMaterial;
   if(material?.phase==='gas')continue;
   // Parcel rotations are locked. Use the centre for both the spring
   // and the rotating joint anchor, even on a grazing pickup.
   item.offset.sub(v.copy(item.local).applyQuaternion(item.body.rotation()));
   item.local.set(0,0,0);
   (material?.phase==='liquid'?liquid:sand).push({offset:item.offset,mass:item.mass,radius:p.radius});
  }
  loads.push(bundle(sand,true),bundle(liquid));
 }
 return loads.filter(Boolean);
}

function animalLoad(item){
 if(item.animal.spine?.body?.pin||item.animal.cement)return null;
 const a=item.animal,{l,w,h}=item.size??dimensions(a);
 const arm=item.offset.clone().clampLength(0,.5*Math.max(l,w,h));
 const s=gripSwing(arm,()=>arm.lengthSq()+(l*l+h*h)/20);
 if(!s)return null;
 return {s,arm,pivot:item.offset.clone().sub(arm),yaw:a.yaw??0,turn:new Quaternion(),l,w,h};
}

// Latch before applying any wrist rotation. The two hands swap their
// own selections into the simulation before each fixed physics step.
export function latchLoads(sim,g){
 if(g.loads)return;
 g.loads=scoops(sim,g);
 for(const item of sim.beachHands?.garden?.fauna?.hand??[])item.load=animalLoad(item);
}

export function swingLoads(sim,g,dt){
 const gravity=sim.world.gravity.y,braced=g.rotation&&g.appliedTilt!==0;
 for(const {s,points,grains} of g.loads){
  if(braced){s.speed=0;continue;}
  const previous=s.angle;
  stepSwing(s,gravity,dt);
  if(s.angle===previous)continue;
  delta.setFromAxisAngle(s.axis,s.angle-previous);
  for(const {offset,output} of points){
   if(output)offset.fromArray(output);
   offset.applyQuaternion(delta);
   if(output)offset.toArray(output);
  }
  if(grains)turnGrainJoints(g,delta);
 }
}

export function swingAnimals(sim,g,dt){
 const gravity=sim.world.gravity.y,braced=g.rotation&&g.appliedTilt!==0;
 for(const item of sim.beachHands?.garden?.fauna?.hand??[]){
  if(!item.load)continue;
  const {s,arm,pivot,yaw,turn,l,w,h}=item.load;
  if(braced)s.speed=0;else stepSwing(s,gravity,dt);
  s.rot.setFromAxisAngle(s.axis,s.angle);
  v.copy(arm).applyQuaternion(s.rot).add(pivot);
  if(g.rotation){v.applyQuaternion(g.rotation);s.rot.premultiply(g.rotation);}
  // Keep the struggle displacement and animation, but prevent changes
  // of heading from moving the held tail or wing around the torso.
  if(item.restOffset){
   item.offset.sub(item.restOffset).add(v);
   item.restOffset.copy(v);
  }else item.offset.copy(v);
  item.turn=turn.setFromAxisAngle(up,(item.animal.yaw??0)-yaw).premultiply(s.rot);
  const c=Math.cos(yaw),z=Math.sin(yaw);
  const along=axis.set(c,0,z).applyQuaternion(s.rot).y;
  const across=axis.set(-z,0,c).applyQuaternion(s.rot).y;
  const vertical=axis.copy(up).applyQuaternion(s.rot).y;
  item.clearance=.5*Math.hypot(l*along,w*across,h*vertical);
 }
}
