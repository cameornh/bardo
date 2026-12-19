import {Euler,Quaternion,Vector3} from 'three';
import {pinch,drapeWrack} from './wrack-drape.js';
import {propClearance} from './prop-contact.js';
import {propSwing,swingFloor} from './grip-swing.js';

const angles=new Euler(0,0,0,'YZX');
export const orientation=st=>new Quaternion().setFromEuler(angles.set(st.pitch,st.yaw??0,st.roll,'YZX'));
const center=st=>new Vector3(st.g.x+st.dx,st.g.baseH+st.dy,st.g.z+st.dz);
const actual=item=>item.grip.carrier?.position??item.grip.target;
function latch(item,point){
 const {st,grip}=item;
 item.rest=orientation(st);
 item.baseline=grip.rotation?.clone().invert();
 item.offset.copy(center(st)).sub(point);
 const pivot=center(st),wash=st.swashHeld;
 item.lobe=null;
 // The wave solver turns a rolling object about its first lobe, after
 // the manual transform. Locate the grip in that same material frame.
 if(wash){
  if(wash.rotation){
   const e=st.tile.ellipsoids[st.g.indices[0]];
   item.lobe=eCenter(e).sub(center(st)).applyQuaternion(item.rest.clone().invert());
   pivot.copy(eCenter(e));
   item.rest.premultiply(wash.rotation);
  }
  pivot.add(new Vector3(wash.dx,wash.dy,wash.dz));
 }
 item.local=point.clone().sub(pivot).applyQuaternion(item.rest.clone().invert());
 // Wrack already solves the hanging sections as a flexible strand.
 if(!st.g.wrackSector&&!st.g.cord)item.swing=propSwing(item,point);
 if(st.wood){
  const e=st.tile.ellipsoids[st.g.indices[0]];
  if(Math.hypot(e.ax,e.az)>.001)grip.tiltAxis??=new Vector3(-e.az,0,e.ax).normalize();
 }
}
export function attachPoint(item,grip,point,radius){
 const {st}=item;
 item.grip=grip;item.radius=radius;
 (st.handles??=new Set()).add(item);
 latch(item,point);
 if(st.g.wrackSector&&st.g.indices.length)pinch(st,item,point,radius);
 if(st.handles.size===2&&!st.g.cord){
  const [a,b]=st.handles;
  if(a.swing?.offset.lengthSq())latch(a,actual(a));
  const rest=b.local.clone().sub(a.local);
  st.span={a,b,firstTurn:a.grip.rotation?.clone().invert(),length:Math.max(.001,rest.length()),rest:rest.normalize(),damage:0};
 }
}
export function detachPoint(item){
 const {st}=item;
 if(!st.handles)return false;
 st.handles.delete(item);st.span=null;
 const remaining=st.handles.values().next().value;
 if(remaining){
  if(st.locked&&item.pin)remaining.pin=item.pin;
  latch(remaining,actual(remaining));
  return true;
 }
 st.drape=null;return false;
}

// Dried blades flake under load. A polymer coating reinforces the surface.
export function fibreToughness(g){
 const film=g.treatment;
 return film?1-.55*film.flake+.55*film.bond:1;
}
// Opposed point constraints share one rigid pose. Project the extension
// away from the braced hand. Forces are bounded even for distant targets.
export function opposed(st,dt){
 const span=st.span;
 if(!span||st.locked||span.length<.04)return false;
 const {a,b,length}=span;
 const extra=a.grip.target.distanceTo(b.grip.target)-length;
 const effort=Math.min(a.grip.forceLimit,b.grip.forceLimit,Math.max(0,extra)*(st.wood?1580:68));
 let limit=(2.2+3*st.g.mass)*fibreToughness(st.g);
 if(st.wood){
  const mid=actual(a).clone().lerp(actual(b),.5);
  let dist=Infinity,r=.08;
  for(const i of st.g.indices){
   const e=st.tile.ellipsoids[i],d=mid.distanceToSquared(eCenter(e));
   if(d<dist){dist=d;r=Math.hypot(e.bx,e.by,e.bz);}
  }
  limit=Math.max(48,Math.PI*r*r*24500);
 }
 span.damage=Math.max(0,span.damage+dt*(effort/limit-1)*6);
 return span.damage>=1;
}
function eCenter(e){return new Vector3(e.cx,e.cy,e.cz);}
function wristPose(item){
 const {grip,baseline}=item;
 const rest=item.swing?.rot??item.rest;
 if(!grip.rotation)return rest;
 const rot=grip.rotation.clone();
 if(baseline)rot.multiply(baseline);
 return rot.multiply(rest);
}
function placeGroup(st,rot,pos){
 angles.setFromQuaternion(rot,'YZX');
 st.pitch=angles.x;st.yaw=angles.y;st.roll=angles.z;
 st.dx=pos.x-st.g.x;st.dy=pos.y-st.g.baseH;st.dz=pos.z-st.g.z;
}
const origin=new Vector3(),inverseWash=new Quaternion();
function placeProp(props,item,pivot,local,rot){
 const {st}=item,wash=st.swashHeld;
 origin.copy(local).applyQuaternion(rot).negate().add(pivot);
 if(wash){
  origin.x-=wash.dx;origin.y-=wash.dy;origin.z-=wash.dz;
  if(item.lobe){
   rot=inverseWash.copy(wash.rotation).invert().multiply(rot);
   origin.sub(item.lobe.clone().applyQuaternion(rot));
  }
 }
 placeGroup(st,rot,origin);
 if(st.drape)return;
 props._applyGroupTransform(st);
 // Refresh the wave rotation for contact even between draw calls.
 if(wash&&st.g.load)props.grainPose(st.g,st.tile,props.land,props.view.activePhysics.sandTerrain);
}
// The carrier needs the floor at the new angle before it clamps the hand.
// Consume exactly one physics step, even when a grip also moves other props.
export function heldPropFloor(props,item,point,sim){
 return swingFloor(item,point,sim,(rot,pivot,local)=>placeProp(props,item,pivot,local,rot));
}
export function poseHeld(props,item,point){
 const {st,grip}=item,sim=props.view.activePhysics;
 if(!grip||!st.handles?.size)return false;
 if(st.span&&item!==st.span.b)return true;
 if(item.swing&&!st.span){
  // Direct physics callers may omit the carrier's floor callback.
  if(item.swing.dt)point.y=Math.max(point.y,heldPropFloor(props,item,point,sim));
  // The floor pass placed every branch. Only repeat the transform if
  // the carrier was subsequently raised, e.g. by another held object.
  const y=item.swing.posedY;
  item.swing.posedY=undefined;
  if(y===point.y){
   item.offset.copy(center(st)).sub(point);
   props.signature=undefined;
   return true;
  }
 }
 let pivot=point,local=item.local,rot=wristPose(item);
 if(st.span){
  const {a,b,length,rest}=st.span;
  const brace=sim.beachHands?.focus===a.grip.slot?b:a;
  const free=brace===a?b:a;
  // Both holds keep their twist when focus changes. The second latch
  // already includes the orientation at which it joined the first.
  if(a.grip.rotation){
   rot=rot.clone();
   if(st.span.firstTurn)rot.premultiply(st.span.firstTurn);
   rot.premultiply(a.grip.rotation);
  }
  const diff=actual(b).clone().sub(actual(a));
  const dist=diff.length();
  if(dist>1e-6){
   diff.divideScalar(dist);
   if(!st.drape||dist>length){
    const correction=diff.clone().multiplyScalar((length-dist)*(brace===a?1:-1));
    actual(free).add(correction);
    free.grip.carrier.velocity.addScaledVector(diff,-free.grip.carrier.velocity.dot(diff));
   }
   rot=new Quaternion().setFromUnitVectors(rest.clone().applyQuaternion(rot),diff).multiply(rot);
  }
  pivot=actual(brace);local=brace.local;
 }else if(item.swing){
  local=item.swing.local;
  pivot=item.swing.offset.clone();
  if(item.baseline)pivot.applyQuaternion(item.baseline);
  if(grip.rotation)pivot.applyQuaternion(grip.rotation);
  pivot.add(point);
 }else if(!st.wood&&!st.drape&&!grip.rotation)return false;
 placeProp(props,item,pivot,local,rot);
 if(st.drape){
  drapeWrack(st,sim,grip.dt??1/90);
 }else if((st.wood||item.swing)&&(grip.rotation||st.span)){
  const penetration=-propClearance(st,(x,z)=>sim.matter.groundHeight(sim,x,z));
  if(penetration>0){st.dy+=penetration;props._applyGroupTransform(st);}
 }
 for(const h of st.handles)h.offset.copy(center(st)).sub(actual(h));
 props.signature=undefined;
 return true;
}
