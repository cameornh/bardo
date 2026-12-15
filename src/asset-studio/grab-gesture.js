import {Vector3} from 'three';
import {fixtureDepth} from './physical-hand.js';

export const handReach=6,handSizes=[.8,.45,.26,.15,.08];
export const clampHandDepth=(distance,radius)=>Math.max(radius+.08,Math.min(handReach-radius,distance));

// Project the tangent circle of the physical sphere. The cursor is a final
// viewport overlay so transparent water and late vegetation passes cannot hide it.
export function bindGrabGesture(view,{enabled,primary,simulation,radius,setRadius,acquire,release}){
 const canvas=view.canvas,doc=canvas.ownerDocument,win=doc.defaultView,ns='http://www.w3.org/2000/svg';
 const overlay=doc.createElementNS(ns,'svg'),ring=doc.createElementNS(ns,'polygon');
 overlay.classList.add('studio-grab-overlay');overlay.setAttribute('aria-hidden','true');overlay.style.display='none';
 ring.setAttribute('fill','none');ring.setAttribute('stroke-width','1.6');overlay.append(ring);canvas.after(overlay);
 let hand=null,id=null,rightDown=false,pending=null,replaying=false;
 const center=new Vector3(),across=new Vector3(),up=new Vector3(),p=new Vector3();
 function draw(){
  if(!hand)return;
  const ray=view.ray(hand,false),r=hand.radius,d=hand.distance,k=Math.sqrt(1-r*r/(d*d));
  ray.at(d-r*r/d,center);
  across.setFromMatrixColumn(view.camera.matrixWorld,0);
  up.crossVectors(across,ray.direction).normalize();across.crossVectors(ray.direction,up).normalize();
  const pts=[],width=canvas.clientWidth,height=canvas.clientHeight;
  for(let j=0;j<64;j++){
   const a=j*Math.PI/32;
   p.copy(center).addScaledVector(across,r*k*Math.cos(a)).addScaledVector(up,r*k*Math.sin(a)).project(view.camera);
   pts.push((.5+.5*p.x)*width+','+(.5-.5*p.y)*height);
  }
  ring.setAttribute('points',pts.join(' '));ring.setAttribute('stroke',hand.phase==='aim'?'#bfc3c6':'#fff');
  overlay.style.display='block';overlay.dataset.phase=hand.phase;overlay.dataset.radius=r;overlay.dataset.distance=d;
 }
 function clear(){
  clearTimeout(pending?.timer);pending=null;rightDown=false;const pointer=id;id=null;hand=null;overlay.style.display='none';delete overlay.dataset.phase;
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
  const r=radius(),sceneDepth=view.pick(e,{optimized:true,grab:true})?.point.distanceTo(view.camera.position);
  const limit=Math.min(handReach,sceneDepth??handReach),depth=fixtureDepth(simulation(),view.ray(e,false),limit);
  hand={clientX:e.clientX,clientY:e.clientY,radius:r,distance:clampHandDepth(depth===handReach&&!sceneDepth?2:depth,r),phase:'aim'};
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
