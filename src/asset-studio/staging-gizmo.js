import * as THREE from 'three';

const AXIS_VECTORS={
 X:new THREE.Vector3(1,0,0),
 Y:new THREE.Vector3(0,1,0),
 Z:new THREE.Vector3(0,0,1),
 XYZ:new THREE.Vector3(1,1,1).normalize()
};
const DEFAULT_PLANE_NORMAL=new THREE.Vector3();
const _v0=new THREE.Vector3(),_v1=new THREE.Vector3(),_p0=new THREE.Vector3(),_p1=new THREE.Vector3(),_cross=new THREE.Vector3(),_plane=new THREE.Plane();

function bestDragPlane(axis,origin,cameraDir,outNormal){
 // Choose the normal orthogonal to `axis` most aligned with `cameraDir` so
 // ray-plane intersection stays well-conditioned away from edge-on silhouettes.
 outNormal.copy(cameraDir).addScaledVector(axis,-cameraDir.dot(axis));
 if(outNormal.lengthSq()<1e-6){
  outNormal.set(axis.y,axis.z,axis.x);
  if(Math.abs(outNormal.dot(axis))>0.9)outNormal.set(0,1,0);
  outNormal.addScaledVector(axis,-outNormal.dot(axis));
 }
 return outNormal.normalize();
}

export function computeAxisTranslationDelta(axis,origin,startRay,currentRay,cameraDir){
 const n=bestDragPlane(axis,origin,cameraDir,DEFAULT_PLANE_NORMAL);
 _plane.setFromNormalAndCoplanarPoint(n,origin);
 const hit0=startRay.intersectPlane(_plane,_p0);
 const hit1=currentRay.intersectPlane(_plane,_p1);
 if(!hit0||!hit1)return 0;
 const delta=_v0.copy(hit1).sub(hit0).dot(axis);
 return Number.isFinite(delta)?delta:0;
}

export function computeAxisRotationDelta(axis,origin,grabPoint,startRay,currentRay,cameraDir,startNdc,currentNdc,screenTangent){
 const faceOn=Math.abs(cameraDir.dot(axis))>0.22;
 if(faceOn){
  _plane.setFromNormalAndCoplanarPoint(axis,origin);
  const hit0=startRay.intersectPlane(_plane,_p0);
  const hit1=currentRay.intersectPlane(_plane,_p1);
  if(hit0&&hit1){
   _v0.copy(hit0).sub(origin);
   _v1.copy(hit1).sub(origin);
   if(_v0.lengthSq()>1e-6&&_v1.lengthSq()>1e-6){
    _v0.normalize();_v1.normalize();
    const angle=Math.atan2(axis.dot(_cross.crossVectors(_v0,_v1)),Math.max(-1,Math.min(1,_v0.dot(_v1))));
    if(Number.isFinite(angle))return angle;
   }
  }
 }
 if(!startNdc||!currentNdc||!screenTangent)return 0;
 const dx=currentNdc.x-startNdc.x,dy=currentNdc.y-startNdc.y;
 const proj=dx*screenTangent.x+dy*screenTangent.y;
 return Number.isFinite(proj)?proj*Math.PI:0;
}

export function computeUniformScaleFactor(scaleDir,origin,startRay,currentRay,cameraDir,gizmoScale=1){
 const delta=computeAxisTranslationDelta(scaleDir,origin,startRay,currentRay,cameraDir);
 const norm=Math.max(0.1,gizmoScale*0.85);
 const expArg=Math.max(-4,Math.min(4,delta/norm));
 return Math.exp(expArg);
}

export function applyUniformScale(startScale,factor,min=0.01,max=100){
 const clampedFactor=Number.isFinite(factor)&&factor>0?factor:1;
 const clamp=v=>Math.max(min,Math.min(max,v*clampedFactor));
 return [clamp(startScale[0]),clamp(startScale[1]),clamp(startScale[2])];
}

function makeMaterial(color,opacity=1){
 return new THREE.MeshBasicMaterial({color,transparent:opacity<1,opacity,depthTest:true,depthWrite:opacity>=1});
}

function addTranslateHandle(root,pickers,materials,axisName,dir,color,hoverColor){
 const group=new THREE.Group();group.name='T:'+axisName;
 const mat=makeMaterial(color);
 materials.push({group,mat,baseColor:new THREE.Color(color),hoverColor:new THREE.Color(hoverColor)});
 const quat=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
 const shaftGeo=new THREE.CylinderGeometry(0.018,0.018,0.82,12);
 const shaft=new THREE.Mesh(shaftGeo,mat);
 shaft.position.copy(dir).multiplyScalar(0.51);shaft.quaternion.copy(quat);
 const headGeo=new THREE.ConeGeometry(0.062,0.24,14);
 const head=new THREE.Mesh(headGeo,mat);
 head.position.copy(dir).multiplyScalar(1.04);head.quaternion.copy(quat);
 const pickGeo=new THREE.CylinderGeometry(0.11,0.11,1.16,8);
 const pickMat=new THREE.MeshBasicMaterial({visible:false});
 const picker=new THREE.Mesh(pickGeo,pickMat);
 picker.position.copy(dir).multiplyScalar(0.64);picker.quaternion.copy(quat);
 picker.userData.handleId='T:'+axisName;picker.userData.handleGroup=group;
 group.add(shaft,head,picker);
 root.add(group);
 pickers.push(picker);
}

function addRotateHandle(root,pickers,materials,axisName,uAxis,vAxis,color,hoverColor){
 const group=new THREE.Group();group.name='R:'+axisName;
 const mat=makeMaterial(color);
 materials.push({group,mat,baseColor:new THREE.Color(color),hoverColor:new THREE.Color(hoverColor)});
 const radius=0.72,t0=Math.PI*(20/180),t1=Math.PI*(70/180),pts=[];
 for(let i=0;i<=16;i++){
  const th=t0+(t1-t0)*(i/16);
  pts.push(new THREE.Vector3().addScaledVector(uAxis,radius*Math.cos(th)).addScaledVector(vAxis,radius*Math.sin(th)));
 }
 const curve=new THREE.CatmullRomCurve3(pts);
 const tubeGeo=new THREE.TubeGeometry(curve,16,0.017,10,false);
 const tube=new THREE.Mesh(tubeGeo,mat);
 group.add(tube);
 const headGeo=new THREE.ConeGeometry(0.052,0.16,12);
 const tip1Tangent=new THREE.Vector3().addScaledVector(uAxis,-Math.sin(t1)).addScaledVector(vAxis,Math.cos(t1)).normalize();
 const head1=new THREE.Mesh(headGeo,mat);
 head1.position.copy(pts[pts.length-1]).addScaledVector(tip1Tangent,0.04);
 head1.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tip1Tangent);
 const tip0Tangent=new THREE.Vector3().addScaledVector(uAxis,Math.sin(t0)).addScaledVector(vAxis,-Math.cos(t0)).normalize();
 const head0=new THREE.Mesh(headGeo,mat);
 head0.position.copy(pts[0]).addScaledVector(tip0Tangent,0.04);
 head0.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tip0Tangent);
 group.add(head1,head0);
 const pickGeo=new THREE.TubeGeometry(curve,12,0.095,8,false);
 const pickMat=new THREE.MeshBasicMaterial({visible:false});
 const picker=new THREE.Mesh(pickGeo,pickMat);
 picker.userData.handleId='R:'+axisName;picker.userData.handleGroup=group;
 group.add(picker);
 root.add(group);
 pickers.push(picker);
}

function addScaleHandle(root,pickers,materials,dir,color,hoverColor){
 const group=new THREE.Group();group.name='S:XYZ';
 const mat=makeMaterial(color);
 materials.push({group,mat,baseColor:new THREE.Color(color),hoverColor:new THREE.Color(hoverColor)});
 const quatOut=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir);
 const quatIn=new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),dir.clone().negate());
 const shaftGeo=new THREE.CylinderGeometry(0.019,0.019,0.46,12);
 const shaft=new THREE.Mesh(shaftGeo,mat);
 shaft.position.copy(dir).multiplyScalar(1.11);shaft.quaternion.copy(quatOut);
 const headGeo=new THREE.ConeGeometry(0.058,0.18,14);
 const headOut=new THREE.Mesh(headGeo,mat);
 headOut.position.copy(dir).multiplyScalar(1.41);headOut.quaternion.copy(quatOut);
 const headIn=new THREE.Mesh(headGeo,mat);
 headIn.position.copy(dir).multiplyScalar(0.81);headIn.quaternion.copy(quatIn);
 const pickGeo=new THREE.CylinderGeometry(0.12,0.12,0.88,8);
 const pickMat=new THREE.MeshBasicMaterial({visible:false});
 const picker=new THREE.Mesh(pickGeo,pickMat);
 picker.position.copy(dir).multiplyScalar(1.11);picker.quaternion.copy(quatOut);
 picker.userData.handleId='S:XYZ';picker.userData.handleGroup=group;
 group.add(shaft,headOut,headIn,picker);
 root.add(group);
 pickers.push(picker);
}

export class StagingGizmo{
 constructor(camera,domElement,onChange,onDragStart){
  this.camera=camera;this.domElement=domElement;
  this.onChange=onChange;this.onDragStart=onDragStart;
  this.group=new THREE.Group();this.group.visible=false;this.group.name='StagingGizmo';
  this.pickers=[];this.handles=[];this.object=null;
  this.enabled=true;this.dragging=false;this.axis=null;
  this._dragPointerId=null;this._dragHandle=null;this._gizmoScale=1;
  this._raycaster=new THREE.Raycaster();
  this._startRay=new THREE.Ray();this._curRay=new THREE.Ray();
  this._startPos=new THREE.Vector3();this._startQuat=new THREE.Quaternion();this._startScale=[1,1,1];
  this._origin=new THREE.Vector3();this._grabPoint=new THREE.Vector3();this._camDir=new THREE.Vector3();
  this._startNdc=new THREE.Vector2();this._curNdc=new THREE.Vector2();this._screenTangent=new THREE.Vector2(1,0);

  const hubGeo=new THREE.SphereGeometry(0.048,14,10);
  this._hub=new THREE.Mesh(hubGeo,makeMaterial('#e2e8f0'));
  this.group.add(this._hub);

  addTranslateHandle(this.group,this.pickers,this.handles,'X',AXIS_VECTORS.X,'#ef4444','#fde047');
  addTranslateHandle(this.group,this.pickers,this.handles,'Y',AXIS_VECTORS.Y,'#22c55e','#fde047');
  addTranslateHandle(this.group,this.pickers,this.handles,'Z',AXIS_VECTORS.Z,'#3b82f6','#fde047');

  addRotateHandle(this.group,this.pickers,this.handles,'X',AXIS_VECTORS.Y,AXIS_VECTORS.Z,'#f87171','#fef08a');
  addRotateHandle(this.group,this.pickers,this.handles,'Y',AXIS_VECTORS.Z,AXIS_VECTORS.X,'#4ade80','#fef08a');
  addRotateHandle(this.group,this.pickers,this.handles,'Z',AXIS_VECTORS.X,AXIS_VECTORS.Y,'#60a5fa','#fef08a');

  addScaleHandle(this.group,this.pickers,this.handles,AXIS_VECTORS.XYZ,'#f59e0b','#fef08a');

  this._onPointerDown=e=>this._handlePointerDown(e);
  this._onPointerMove=e=>this._handlePointerMove(e);
  this._onPointerUp=e=>this._handlePointerUp(e);
  if(domElement){
   domElement.addEventListener('pointerdown',this._onPointerDown);
   domElement.addEventListener('pointermove',this._onPointerMove);
   window.addEventListener('pointermove',this._onPointerMove);
   window.addEventListener('pointerup',this._onPointerUp);
   window.addEventListener('pointercancel',this._onPointerUp);
  }
 }
 attach(object){
  this.object=object||null;
  this.group.visible=!!this.object;
  this.dragging=false;this._dragPointerId=null;this._dragHandle=null;
  this._setHover(null);
  if(this.object)this.update(this.camera);
  return this;
 }
 detach(){
  if(this.dragging)this.pointerUp(null);
  this.object=null;this.group.visible=false;this._setHover(null);
  return this;
 }
 update(camera=this.camera){
  if(!this.object){this.group.visible=false;return;}
  this.group.visible=true;
  this.object.updateMatrixWorld(true);
  this.object.getWorldPosition(this._origin);
  this.group.position.copy(this._origin);
  if(camera){
   const dist=this._origin.distanceTo(camera.position);
   this._gizmoScale=Math.max(0.12,Math.min(80,dist*0.17));
   this.group.scale.setScalar(this._gizmoScale);
  }
  this.group.updateMatrixWorld(true);
 }
 _eventNdc(event,out){
  const rect=this.domElement?.getBoundingClientRect?.();
  if(!rect||!rect.width||!rect.height){out.set(event.x??0,event.y??0);return out;}
  out.set(((event.clientX-rect.left)/rect.width)*2-1,1-((event.clientY-rect.top)/rect.height)*2);
  return out;
 }
 _setHover(handleId){
  this.axis=handleId;
  for(const h of this.handles){
   const active=h.group.name===handleId;
   h.mat.color.copy(active?h.hoverColor:h.baseColor);
   h.group.scale.setScalar(active?1.10:1);
  }
  if(this.domElement?.style){
   this.domElement.style.cursor=this.dragging?'grabbing':(handleId?'grab':'');
  }
 }
 _pickHandle(ndc){
  if(!this.object||!this.camera)return null;
  this.update(this.camera);
  this._raycaster.setFromCamera(ndc,this.camera);
  const hits=this._raycaster.intersectObjects(this.pickers,false);
  return hits.length?hits[0]:null;
 }
 pointerHover(pointer){
  if(!this.object)return this._setHover(null),null;
  if(this.dragging)return this.axis;
  const ndc=new THREE.Vector2(pointer.x,pointer.y);
  const hit=this._pickHandle(ndc);
  this._setHover(hit?hit.object.userData.handleId:null);
  return this.axis;
 }
 _handlePointerDown(e){
  if(!this.enabled||!this.object||this.dragging||e.button!==0)return;
  this._eventNdc(e,this._startNdc);
  const hit=this._pickHandle(this._startNdc);
  if(!hit)return;
  e.stopImmediatePropagation?.();
  this.dragging=true;
  this._dragPointerId=e.pointerId;
  this._dragHandle=hit.object.userData.handleId;
  this._setHover(this._dragHandle);
  this.object.updateMatrixWorld(true);
  this.object.getWorldPosition(this._origin);
  this._startPos.copy(this.object.position);
  this._startQuat.copy(this.object.quaternion);
  this._startScale=this.object.scale.toArray();
  this._grabPoint.copy(hit.point);
  this._startRay.copy(this._raycaster.ray);
  this.camera.getWorldDirection(this._camDir);
  if(this._dragHandle.startsWith('R:')){
   const ax=AXIS_VECTORS[this._dragHandle.slice(2)];
   const rel=_v0.copy(this._grabPoint).sub(this._origin);
   const tang=_cross.crossVectors(ax,rel);
   if(tang.lengthSq()<1e-6)tang.set(1,0,0);
   tang.normalize();
   const pA=_p0.copy(this._grabPoint).project(this.camera);
   const pB=_p1.copy(this._grabPoint).addScaledVector(tang,0.2*this._gizmoScale).project(this.camera);
   this._screenTangent.set(pB.x-pA.x,pB.y-pA.y);
   if(this._screenTangent.lengthSq()<1e-6)this._screenTangent.set(1,0);
   else this._screenTangent.normalize();
  }
  this.onDragStart?.(true,this.object);
 }
 _handlePointerMove(e){
  if(!this.object)return;
  if(this.dragging){
   if(this._dragPointerId!=null&&e.pointerId!=null&&e.pointerId!==this._dragPointerId)return;
   this._eventNdc(e,this._curNdc);
   this._raycaster.setFromCamera(this._curNdc,this.camera);
   this._curRay.copy(this._raycaster.ray);
   const [kind,axKey]=this._dragHandle.split(':');
   if(kind==='T'){
    const ax=AXIS_VECTORS[axKey];
    const delta=computeAxisTranslationDelta(ax,this._origin,this._startRay,this._curRay,this._camDir);
    this.object.position.copy(this._startPos).addScaledVector(ax,delta);
   }else if(kind==='R'){
    const ax=AXIS_VECTORS[axKey];
    const angle=computeAxisRotationDelta(ax,this._origin,this._grabPoint,this._startRay,this._curRay,this._camDir,this._startNdc,this._curNdc,this._screenTangent);
    const qDelta=new THREE.Quaternion().setFromAxisAngle(ax,angle);
    this.object.quaternion.copy(qDelta).multiply(this._startQuat);
    this.object.rotation.setFromQuaternion(this.object.quaternion,'XYZ');
   }else if(kind==='S'){
    const factor=computeUniformScaleFactor(AXIS_VECTORS.XYZ,this._origin,this._startRay,this._curRay,this._camDir,this._gizmoScale);
    this.object.scale.fromArray(applyUniformScale(this._startScale,factor));
   }
   this.object.updateMatrixWorld(true);
   this.update(this.camera);
   this.onChange?.(this.object,true);
   return;
  }
  if(e.target!==this.domElement||(e.buttons&&e.buttons!==0))return;
  this._eventNdc(e,this._curNdc);
  const hit=this._pickHandle(this._curNdc);
  this._setHover(hit?hit.object.userData.handleId:null);
 }
 _handlePointerUp(e){
  if(!this.dragging)return;
  if(e&&this._dragPointerId!=null&&e.pointerId!=null&&e.pointerId!==this._dragPointerId)return;
  this.pointerUp(e);
 }
 pointerUp(){
  if(!this.dragging)return;
  const obj=this.object;
  this.dragging=false;this._dragPointerId=null;this._dragHandle=null;
  this._setHover(this.axis);
  if(this.domElement?.style)this.domElement.style.cursor=this.axis?'grab':'';
  this.onDragStart?.(false,obj);
 }
 dispose(){
  if(this.domElement){
   this.domElement.removeEventListener('pointerdown',this._onPointerDown);
   this.domElement.removeEventListener('pointermove',this._onPointerMove);
   window.removeEventListener('pointermove',this._onPointerMove);
   window.removeEventListener('pointerup',this._onPointerUp);
   window.removeEventListener('pointercancel',this._onPointerUp);
   if(this.domElement.style)this.domElement.style.cursor='';
  }
  this.group.traverse(o=>{
   if(o.geometry)o.geometry.dispose();
   if(o.material)o.material.dispose();
  });
  this.group.removeFromParent();
 }
}
