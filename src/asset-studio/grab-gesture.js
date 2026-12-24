import {CircleGeometry,Mesh,MeshBasicMaterial,Scene,Vector3} from 'three';
import {handShift,resumeCursor,moveCursor,placeCursor} from './island-shore/hand-controls.js';
import {fixtureDepth,gripDisplayCenter} from './physical-hand.js';
import {submergedEye} from './coastal-water-column.js';

export const handReach=18,handSizes=[.8,.45,.26,.15,.08];
// Approximately equal ratios between diameters, down to a two-finger pinch.
export const beachHandSizes=[.8,.342,.146,.062,.027];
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
export function bindGrabGesture(view,{enabled,primary,canAim,simulation,radius,setRadius,acquire,release,dual=false,select,toggleFast}){
 const canvas=view.canvas,doc=canvas.ownerDocument,win=doc.defaultView;
 const scene=new Scene(),material=new MeshBasicMaterial({color:0xbfc3c6,transparent:true,opacity:.52,depthWrite:false,toneMapped:false});
 const disk=new Mesh(new CircleGeometry(1,96),material);
 scene.add(disk);view.handIndicator=scene;scene.visible=false;
 let hand=null,id=null,rightDown=false,pending=null,replaying=false;
 const disks=[disk],dots=[],slots=[null,null],target=new Vector3();
 let index=0,joined=false,borrowed=false,lastX,lastY,keys;
 const separation=new Vector3();
 function join(on){
  joined=on;
  if(on){
   borrowed=!hand&&!!slots[1-index];
   if(borrowed)focus(1-index);
   if(hand&&slots[1-index])separation.subVectors(slots[1-index].point,hand.point);
  }else if(borrowed){borrowed=false;focus(1-index);}
 }
 const cursor=canvas.style.cursor,arrow=dual?doc.createElement('span'):null;
 function syncCursor(){
  if(!arrow)return;
  const show=!!hand?.direction&&!view.firstPerson&&enabled();
  const style=show?'none':cursor;
  if(canvas.style.cursor!==style)canvas.style.cursor=style;
  if(arrow.hidden===show)arrow.hidden=!show;
  if(show){
   view.camera.updateMatrixWorld();
   target.copy(hand.point).project(view.camera);
   arrow.style.left=(target.x+1)*50+'%';
   arrow.style.top=(1-target.y)*50+'%';
  }
 }
 if(dual){
  // Stand in for the system pointer while it is offset from the grip.
  arrow.className='hand-pointer';arrow.setAttribute('aria-hidden','true');
  arrow.style.cssText='position:absolute;pointer-events:none;width:13px;height:18px';
  arrow.innerHTML='<svg width="13" height="18" viewBox="0 0 13 18"><path d="M1 1L11.5 11H7L10 16L7 17L4.5 12L1 15Z" stroke="white" stroke-linejoin="round"/></svg>';
  arrow.hidden=true;canvas.parentElement.append(arrow);
  disks.push(new Mesh(disk.geometry,material.clone()));scene.add(disks[1]);
  for(let i=0;i<2;i++){
   const dot=new Mesh(disk.geometry,new MeshBasicMaterial({color:0xffffff,toneMapped:false,transparent:true,depthWrite:false}));
   // Test a held point at the near face of its own grip. Otherwise
   // the held Gaussian surface can hide the white center completely.
   // Keep the world point (and the large disk's depth) unchanged.
   const bias=dot.userData.bias={value:0};
   dot.material.onBeforeCompile=shader=>{
    shader.uniforms.handSkin=bias;
    shader.vertexShader='uniform float handSkin;\n'+shader.vertexShader.replace('#include <project_vertex>',`
     #include <project_vertex>
     vec4 surface=projectionMatrix*vec4(mvPosition.xy,mvPosition.z+handSkin,1.);
     gl_Position.z=surface.z*gl_Position.w/surface.w;`);
   };
   dot.renderOrder=10;dots.push(dot);scene.add(dot);
  }
 }
 function focus(next){
  if(!dual||next===index||pending||hand?.phase==='aim')return;
  slots[index]=hand;index=next;hand=slots[index];
  if(hand)resumeCursor(hand,view.camera);
  select(index,hand);draw();
 }
 function draw(){
  if(!dual&&!hand)return;
  const camera=view.camera,sim=simulation();
  scene.visible=dual?enabled():!!hand;
  scene.userData.phase=hand?.phase;
  if(hand){
   if(hand.direction)placeCursor(hand,camera);
   else view.ray(hand,false).at(hand.distance,hand.point);
   const peer=slots[1-index];
   if(joined&&hand.phase==='held'&&peer){
    peer.point.copy(hand.point).add(separation);
    const parked=sim?.beachHands?.parked;
    if(parked?.sphereGrip){
     parked.sphereGrip.target.copy(peer.point);
     parked.heldDeposit?.grip.target.copy(peer.point);
     const chunk=parked.heldChunk;
     if(chunk)chunk.target.copy(peer.point).add(chunk.offset);
    }
   }
  }
  for(let i=0;i<disks.length;i++){
   const active=i===index,h=active?hand:slots[i],d=disks[i],dot=dots[i];
   d.visible=!!h;
   if(h){
    target.copy(h.point);d.position.copy(target);
    if(h.phase==='held')gripDisplayCenter(active?sim:sim?.beachHands?.parked,target,h.radius,d.position);
    d.quaternion.copy(camera.quaternion);d.scale.setScalar(h.radius);
    d.material.color.setHex(h.phase==='aim'?0xbfc3c6:0xffffff);
   }
   if(dot){
    // A hand marks its commanded world position. The large disk retains
    // its resistance-weighted center. Both are tested against scene depth.
    const p=dot.position;
    if(h)p.copy(h.point);
    else{
     p.set((i===0?.82:-.82)/camera.projectionMatrix.elements[0],-.78/camera.projectionMatrix.elements[5],-1)
      .multiplyScalar(.55).applyQuaternion(camera.quaternion).add(camera.position);
    }
    dot.userData.bias.value=h?Math.min(.32,h.radius+.06,camera.position.distanceTo(p)*.42):0;
    dot.quaternion.copy(camera.quaternion);
    dot.scale.setScalar(5.6*camera.position.distanceTo(p)/(Math.max(1,canvas.clientHeight)*camera.projectionMatrix.elements[5]));
   }
  }
  syncCursor();
 }
 if(dual){
  // Only an intentional reach enters the wildlife simulation. Neither
  // idle hand markers nor ordinary editor camera motion are threats.
  view.aimedGrab=()=>hand?.phase==='aim'?{x:hand.point.x,y:hand.point.y,z:hand.point.z,radius:hand.radius}:null;
  keys=handShift(join,toggleFast,()=>focus(1-index));
  win.addEventListener('keydown',keys.change,true);win.addEventListener('keyup',keys.change,true);
  win.addEventListener('blur',keys.reset);
 }
 function clear(){
  clearTimeout(pending?.timer);pending=null;rightDown=false;const pointer=id;id=null;hand=null;slots[index]=null;scene.visible=false;syncCursor();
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
  if(joined&&slots[1-index])separation.subVectors(slots[1-index].point,hand.point);
  hand.phase='held';draw();
  acquire(hand,hand.point.clone(),index);
  if(joined&&hand&&slots[1-index])separation.subVectors(slots[1-index].point,hand.point);
 };
 function aim(e){
  if(!enabled()){clear();return;}
  if(dual)canvas.focus({preventScroll:true});
  const sim=simulation(),ignoreFluids=grabStartsInLiquid(view,sim);
  const r=radius(),sceneDepth=view.pick(e,{optimized:true,grab:true,ignoreFluids})?.point.distanceTo(view.camera.position);
  const limit=Math.min(handReach,sceneDepth??handReach),depth=fixtureDepth(sim,view.ray(e,false),limit,4/(view.camera.projectionMatrix.elements[5]*canvas.clientHeight),ignoreFluids);
  hand={point:new Vector3(),clientX:e.clientX,clientY:e.clientY,radius:r,ignoreFluids,distance:clampHandDepth(depth===handReach&&!sceneDepth?2:depth,r),phase:'aim'};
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
  if(replaying||e.button!==0||e.ctrlKey&&e.pointerType!=='touch'||!e.isPrimary||(!enabled()&&!hand))return;
  keys?.use();lastX=e.clientX;lastY=e.clientY;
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
  const sizes=dual?beachHandSizes:handSizes;
  const r=sizes.find(v=>v<hand.radius-.0005)??sizes[0];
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
  const dx=e.clientX-(lastX??e.clientX),dy=e.clientY-(lastY??e.clientY);
  lastX=e.clientX;lastY=e.clientY;
  if(!hand)return;
  if(dx||dy||e.movementX||e.movementY)keys?.use();
  if(hand.direction){
   // In a first-person view mouse movement already turns the camera.
   if(!view.firstPerson)moveCursor(hand,view.camera,canvas,dx,dy);
  }else{hand.clientX=e.clientX;hand.clientY=e.clientY;}
  if(hand.phase==='aim'){
   if(e.button===2&&(e.buttons&2)){stop(e);cycle();}
   if(!(e.buttons&2))rightDown=false;
   if(e.button===0&&!(e.buttons&1))accept(e);
  }
 },true);
 canvas.addEventListener('wheel',e=>{
  if(pending)aimPending();
  if(!hand)return;
  keys?.use();stop(e);const px=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
  if(dual&&hand.phase==='held'&&e.altKey&&simulation()?.sphereGrip){
   const sim=simulation();
   for(const grip of [sim.sphereGrip,joined&&sim.beachHands?.parked.sphereGrip]){
    if(!grip)continue;
    grip.tiltAxis??=new Vector3(1,0,0).applyQuaternion(view.camera.quaternion);
    grip.tilt=Math.max(-1.45,Math.min(1.45,(grip.tilt??0)+px*.004));
   }
   return;
  }
  const scale=Math.exp(Math.max(-1,Math.min(1,px*.0016)));
  hand.distance=clampHandDepth(hand.distance*scale,hand.radius);
  draw();
 },{capture:true,passive:false});
 function cancel(){if(hand||pending){clear();release();}}
 win.addEventListener('pointercancel',e=>{if(id===e.pointerId||pending?.event.pointerId===e.pointerId)cancel();},true);
 canvas.addEventListener('lostpointercapture',e=>{if(id===e.pointerId)cancel();});
 win.addEventListener('keydown',e=>{if(e.key==='Escape')cancel();});
 win.addEventListener('blur',cancel);
 return {draw,clear,reset(){clear();slots.fill(null);},get active(){return !!hand;},get any(){return !!(hand||slots[1-index]);},get index(){return index;}};
}
