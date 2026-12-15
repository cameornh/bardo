import {CircleGeometry,Mesh,MeshBasicMaterial,Scene,Vector3} from 'three';
import {fixtureDepth,gripDisplayCenter} from './physical-hand.js';
import {submergedEye} from './coastal-water-column.js';

export const handReach=18,handSizes=[.8,.45,.26,.15,.08];
export const clampHandDepth=(distance,radius)=>Math.max(radius+.08,Math.min(handReach-radius,distance));

// Determine the medium once at aim time. Wheel adjustment and pickup use the
// same ray policy even when a wave passes the eye during the gesture.
export function grabStartsInLiquid(view,sim){
 const eye=view.camera.position;
 if(submergedEye(view,eye))return true;
 if(!sim?.matter?.beds?.size)return false;
 const column=sim.matter.liquidColumn(sim,eye.x,eye.z);
 return !!column&&eye.y>=column.bottom&&eye.y<column.top;
}

// A disk through the middle of the selection volume shares the scene depth buffer.
export function bindGrabGesture(view,{enabled,primary,canAim,simulation,radius,setRadius,acquire,release}){
 const canvas=view.canvas,doc=canvas.ownerDocument,win=doc.defaultView;
 const scene=new Scene(),material=new MeshBasicMaterial({color:0xbfc3c6,transparent:true,opacity:.52,depthWrite:false,toneMapped:false});
 const disk=new Mesh(new CircleGeometry(1,96),material);
 scene.add(disk);view.handIndicator=scene;scene.visible=false;
 let hand=null,id=null,rightDown=false,pending=null,replaying=false;
 const target=new Vector3();
 function draw(){
  if(!hand)return;
  const ray=view.ray(hand,false);
  ray.at(hand.distance,target);
  disk.position.copy(target);
  if(hand.phase==='held')gripDisplayCenter(simulation(),target,hand.radius,disk.position);
  disk.quaternion.copy(view.camera.quaternion);disk.scale.setScalar(hand.radius);
  material.color.setHex(hand.phase==='aim'?0xbfc3c6:0xffffff);
  scene.visible=true;scene.userData.phase=hand.phase;
 }
 function clear(){
  clearTimeout(pending?.timer);pending=null;rightDown=false;const pointer=id;id=null;hand=null;scene.visible=false;
  if(pointer!=null&&canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
 }
 function aimPending(){
  if(!pending)return;
  const {event,timer}=pending;clearTimeout(timer);pending=null;aim(event);
 }
 const stop=e=>{e.preventDefault();e.stopImmediatePropagation();};
 const accept=e=>{
  if(hand?.phase!=='aim'||e.button!==0)return;
  stop(e);id=null;
  hand.phase='held';draw();
  acquire(hand,view.ray(hand,false).at(hand.distance,new Vector3()));
 };
 function aim(e){
  if(!enabled()){clear();return;}
  const sim=simulation(),ignoreFluids=grabStartsInLiquid(view,sim);
  const r=radius(),sceneDepth=view.pick(e,{optimized:true,grab:true,ignoreFluids})?.point.distanceTo(view.camera.position);
  const limit=Math.min(handReach,sceneDepth??handReach),depth=fixtureDepth(sim,view.ray(e,false),limit,4/(view.camera.projectionMatrix.elements[5]*canvas.clientHeight),ignoreFluids);
  hand={clientX:e.clientX,clientY:e.clientY,radius:r,ignoreFluids,distance:clampHandDepth(depth===handReach&&!sceneDepth?2:depth,r),phase:'aim'};
  id=e.pointerId;
  if(!doc.pointerLockElement)canvas.setPointerCapture(id);
  draw();
 }
 function replayTool(){
  if(!pending)return;
  const {event,timer}=pending;clearTimeout(timer);pending=null;
  replaying=true;
  try{canvas.dispatchEvent(new PointerEvent('pointerdown',event));}finally{replaying=false;}
 }
 canvas.addEventListener('pointerdown',e=>{
  if(replaying||e.button!==0||!e.isPrimary||(!enabled()&&!hand))return;
  if(hand){stop(e);release();clear();return;}
  if(canAim&&!canAim(e))return;
  if(primary()){stop(e);aim(e);return;}
  // Explicit editing tools keep their quick click and drag. A stationary
  // hold borrows the hand, including while staging a newly placed object.
  e.stopImmediatePropagation();
  pending={event:e,timer:setTimeout(aimPending,220)};
 },true);
 function cycle(){
  if(rightDown)return;rightDown=true;
  const r=handSizes.find(v=>v<hand.radius-.001)??handSizes[0];
  hand.radius=r;setRadius(r);hand.distance=clampHandDepth(hand.distance,r);draw();
 }
 canvas.addEventListener('mousedown',e=>{
  if(e.button===2&&pending)aimPending();
  if(e.button===2&&hand?.phase==='aim'){stop(e);cycle();}
 },true);
 win.addEventListener('mouseup',e=>{if(e.button===2)rightDown=false;},true);
 canvas.addEventListener('contextmenu',e=>{if(hand)stop(e);},true);
 win.addEventListener('pointerup',e=>{if(pending?.event.pointerId===e.pointerId)replayTool();
  if(id===e.pointerId)accept(e);},true);
 win.addEventListener('mouseup',accept,true);
 canvas.addEventListener('pointermove',e=>{
  if(e.button===2&&e.buttons&2&&pending)aimPending();
  if(pending&&Math.hypot(e.clientX-pending.event.clientX,e.clientY-pending.event.clientY)>5)replayTool();
  if(!hand)return;
  hand.clientX=e.clientX;hand.clientY=e.clientY;
  if(hand.phase==='aim'){
   if(e.button===2&&(e.buttons&2)){stop(e);cycle();}
   if(!(e.buttons&2))rightDown=false;
   if(e.button===0&&!(e.buttons&1))accept(e);
  }
 },true);
 canvas.addEventListener('wheel',e=>{
  if(pending)aimPending();
  if(!hand)return;
  stop(e);const px=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
  hand.distance=clampHandDepth(hand.distance*Math.exp(Math.max(-1,Math.min(1,px*.0016))),hand.radius);
  draw();
 },{capture:true,passive:false});
 function cancel(){if(hand||pending){clear();release();}}
 win.addEventListener('pointercancel',e=>{if(id===e.pointerId||pending?.event.pointerId===e.pointerId)cancel();},true);
 canvas.addEventListener('lostpointercapture',e=>{if(id===e.pointerId)cancel();});
 win.addEventListener('keydown',e=>{if(e.key==='Escape')cancel();});
 win.addEventListener('blur',cancel);
 return {draw,clear,get active(){return !!hand;}};
}
