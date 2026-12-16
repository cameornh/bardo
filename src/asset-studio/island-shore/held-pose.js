import {Euler,Quaternion,Vector3} from 'three';
import {pinch,drapeWrack} from './wrack-drape.js';
import {woodClearance} from './prop-contact.js';

const angles=new Euler(0,0,0,'YZX');
export const orientation=st=>new Quaternion().setFromEuler(angles.set(st.pitch,st.yaw??0,st.roll,'YZX'));
const center=st=>new Vector3(st.g.x+st.dx,st.g.baseH+st.dy,st.g.z+st.dz);
const actual=item=>item.grip.carrier?.position??item.grip.target;
function latch(item,point){
 const {st,grip}=item;
 item.rest=orientation(st);
 item.local=point.clone().sub(center(st)).applyQuaternion(item.rest.clone().invert());
 item.offset.copy(center(st)).sub(point);
 item.startTilt=grip.tilt??0;item.tilt=0;
 if(st.wood){
  const e=st.tile.ellipsoids[st.g.indices[0]];
  item.axis=new Vector3(-e.az,0,e.ax).normalize();
 }
}
export function attachPoint(item,grip,point,radius){
 const {st}=item;
 item.grip=grip;item.radius=radius;
 (st.handles??=new Set()).add(item);
 latch(item,point);
 if(st.g.wrackSector&&st.g.indices.length)pinch(st,item,point,radius);
 if(st.handles.size===2){
  const [a,b]=st.handles;
  const rest=b.local.clone().sub(a.local);
  st.span={a,b,length:Math.max(.001,rest.length()),rest:rest.normalize(),damage:0};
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

// Opposed point constraints share one rigid pose. Project the extension
// away from the braced hand. Forces are bounded even for distant targets.
export function opposed(st,dt){
 const span=st.span;
 if(!span||st.locked||span.length<.04)return false;
 const {a,b,length}=span;
 const extra=a.grip.target.distanceTo(b.grip.target)-length;
 const effort=Math.min(a.grip.forceLimit,b.grip.forceLimit,Math.max(0,extra)*(st.wood?1580:68));
 let limit=2.2+3*st.g.mass;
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
export function poseHeld(props,item,point){
 const {st,grip}=item,sim=props.view.activePhysics;
 if(!grip||!st.handles?.size)return false;
 if(st.span&&item!==st.span.b)return true;
 let pivot=point,local=item.local,rot=item.rest;
 if(st.span){
  const {a,b,length,rest}=st.span;
  const brace=sim.beachHands?.focus===a.grip.slot?b:a;
  const free=brace===a?b:a;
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
 }else if(st.wood){
  const target=(grip.tilt??0)-item.startTilt;
  item.tilt=(item.tilt??0)+Math.max(-.04,Math.min(.04,target-(item.tilt??0)));
  rot=new Quaternion().setFromAxisAngle(item.axis,item.tilt).multiply(rot);
 }else if(!st.drape)return false;
 const pos=local.clone().applyQuaternion(rot).negate().add(pivot);
 angles.setFromQuaternion(rot,'YZX');
 st.pitch=angles.x;st.yaw=angles.y;st.roll=angles.z;
 st.dx=pos.x-st.g.x;st.dy=pos.y-st.g.baseH;st.dz=pos.z-st.g.z;
 if(st.drape){
  drapeWrack(st,sim,grip.dt??1/90);
 }else{
  props._applyGroupTransform(st);
  if(st.wood&&(item.tilt||st.span)){
   const penetration=-woodClearance(st,(x,z)=>sim.matter.groundHeight(sim,x,z));
   if(penetration>0){st.dy+=penetration;props._applyGroupTransform(st);}
  }
 }
 for(const h of st.handles)h.offset.copy(center(st)).sub(actual(h));
 props.signature=undefined;
 return true;
}
