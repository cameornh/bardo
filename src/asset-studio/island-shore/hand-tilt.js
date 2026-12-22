import {Quaternion,Vector3} from 'three';

const v=new Vector3(),w=new Vector3(),frame=new Quaternion(),error=new Quaternion(),delta=new Quaternion();
const right=new Vector3(1,0,0);

// Apply an angular spring in the body's principal frame. Keep collisions,
// pinned axes and inertia in the solver, including for a freshly cut handful.
function drive(body,item,g,dt){
 if(!body.isValid()||!body.isDynamic())return;
 item.wristRest??=new Quaternion().copy(body.rotation());
 error.copy(body.rotation()).invert().premultiply(item.wristRest).premultiply(g.rotation);
 v.set(error.x,error.y,error.z);
 const s=v.length();
 if(s>1e-8)v.multiplyScalar(2*Math.atan2(s,Math.abs(error.w))*(error.w<0?-1:1)/s);
 v.multiplyScalar(400).addScaledVector(body.angvel(),-40).multiplyScalar(dt/(1+40*dt+400*dt*dt));
 angularImpulse(body,g,dt);
}

// A point spring damps the velocity of the contact, but a long load can
// swing about a stationary contact for many seconds. Resist that swing
// without imposing an orientation or braking spin along the lever.
export function dampSwing(body,site,g,dt){
 w.copy(site).sub(body.worldCom());
 const r=w.length();
 if(r<.001)return;
 v.copy(body.angvel());
 v.addScaledVector(w,-v.dot(w)/(r*r));
 if(v.lengthSq()<1e-9)return;
 v.multiplyScalar(Math.expm1(-dt*Math.min(14,3/Math.sqrt(r))));
 angularImpulse(body,g,dt);
}
function angularImpulse(body,g,dt){
 frame.copy(body.rotation()).multiply(error.copy(body.principalInertiaLocalFrame()));
 v.applyQuaternion(frame.invert()).multiply(body.principalInertia()).applyQuaternion(frame.invert());
 const share=body.mass()/Math.max(.001,g.mass);
 v.clampLength(0,(g.forceLimit??825)*share*(g.radius??.15)*dt);
 body.applyTorqueImpulse(v,true);
}

// Apply a couple to the touched nodes. Cancel the mean impulse so a
// rotation doesn't add a second lift force to the ordinary point grip.
const mean=new Vector3();
export function turnPatch(s,g,dt){
 const {body,rod}=s;
 if(!s.patch){
  const ids=rod&&s.ids.length===1?[s.ids[0]-1,s.ids[0]]:s.ids;
  const origin=rod?body.p[ids[0]]:new Vector3().fromArray(body.positions,3*ids[0]);
  s.patch=ids.map(id=>{
   const rest=rod?body.p[id].clone():new Vector3().fromArray(body.positions,3*id);
   return {id,rest:rest.sub(origin),impulse:new Vector3()};
  });
 }
 const count=s.patch.length;
 mean.set(0,0,0);
 for(const {id,rest,impulse} of s.patch){
  const velocity=rod?body.vel[id]:w.fromArray(body.velocities,3*id);
  const p=rod?body.p[id]:v.fromArray(body.positions,3*id);
  impulse.copy(rest).applyQuaternion(g.rotation).sub(p).multiplyScalar(800).addScaledVector(velocity,-40);
  mean.add(impulse);
 }
 mean.divideScalar(count);
 let scale=Infinity;
 const limit=(g.forceLimit??825)*s.mass*dt/(Math.max(.001,g.mass)*count);
 for(const {id,impulse} of s.patch){
  const inv=rod?body.w[id]:body.inverseMass[id];
  impulse.sub(mean);
  if(inv)scale=Math.min(scale,dt/inv,limit/Math.max(1e-10,impulse.length()));
 }
 for(const {id,impulse} of s.patch){
  const inv=rod?body.w[id]:body.inverseMass[id];
  if(!inv)continue;
  const velocity=rod?body.vel[id]:w.fromArray(body.velocities,3*id);
  velocity.addScaledVector(impulse,scale*inv);
  if(!rod)velocity.toArray(body.velocities,3*id);
 }
}

export function stepTilt(sim,g,dt){
 const angle=g.appliedTilt??0;
 const change=Math.max(-4.8*dt,Math.min(4.8*dt,g.tilt-angle));
 g.appliedTilt=angle+change;
 const axis=g.tiltAxis??right;
 (g.rotation??=new Quaternion()).setFromAxisAngle(axis,g.appliedTilt);
 const chunk=sim.heldChunk,hands=sim.beachHands;
 if(change){
  delta.setFromAxisAngle(axis,change);
  for(const item of g.items)item.offset.applyQuaternion(delta);
  for(const item of g.soft)item.offset.applyQuaternion(delta);
  for(const item of hands?.garden?.props?.hand??[]){
   for(const pin of item.pins??[])pin.offset.applyQuaternion(delta);
  }
  for(const item of hands?.garden?.fauna?.hand??[]){
   item.offset.applyQuaternion(delta);
   item.restOffset?.applyQuaternion(delta);
   item.turn=g.rotation;
  }
  for(const {offset} of hands?.sea?.held??[])v.fromArray(offset).applyQuaternion(delta).toArray(offset);
  for(const p of sim.heldDeposit?.packets??[])p.gripOffset.applyQuaternion(delta);
  turnGrainJoints(g,delta);
  if(chunk){
   chunk.offset.applyQuaternion(delta);
   chunk.target.copy(g.target).add(chunk.offset);
  }
 }
 if(sim.shore&&!g.appliedTilt)return;
 // Parcel bodies lock all three angular axes. Avoid a WASM torque
 // calculation per grain per substep, even after the wrist has stopped.
 if(g.packets?.length)g.parcels??=new Set(g.packets.map(p=>p.body));
 for(const item of g.items)if(!g.parcels?.has(item.body))drive(item.body,item,g,dt);
 if(chunk)drive(chunk.body,chunk,g,dt);
}

// Loose grains have locked rotations. Turn their relative joint anchors
// with the selection so the internal constraints don't fight the hand.
export function turnGrainJoints(g,rotation){
 for(const joint of g.grainJoints??[]){
  if(!joint.isValid())continue;
  frame.copy(joint.body1().rotation());
  v.copy(joint.anchor1()).applyQuaternion(frame).applyQuaternion(rotation).applyQuaternion(frame.invert());
  joint.setAnchor1(v);
 }
}

// The live pose is generated in its normal frame. Turn the completed
// animal about its carried origin before both picking and drawing.
export function turnCarried(rows,owners,hand){
 for(const {animal:a,turn} of hand??[]){
  if(!turn)continue;
  for(let i=0;i<rows.length;i++){
   if(owners[i]!==a)continue;
   const e=rows[i];
   if(e.worldFibre)continue;
   v.set(e.cx-a.x,e.cy-a.y,e.cz-a.z).applyQuaternion(turn);
   e.cx=a.x+v.x;e.cy=a.y+v.y;e.cz=a.z+v.z;
   v.set(e.ax,e.ay,e.az).applyQuaternion(turn);
   e.ax=v.x;e.ay=v.y;e.az=v.z;
   v.set(e.sx,e.sy,e.sz).applyQuaternion(turn);
   e.sx=v.x;e.sy=v.y;e.sz=v.z;
   if(e.nx!=null){
    v.set(e.nx,e.ny,e.nz).applyQuaternion(turn);
    e.nx=v.x;e.ny=v.y;e.nz=v.z;
   }
  }
 }
}
