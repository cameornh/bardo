import {Frustum,Matrix4} from 'three';

// Presentation only. Keep both the resident and its shadow in the draw list
// if the swept sphere from the body towards the bed crosses the view volume.
// Flying, perched and carried poses can be far from their ground footprint.
export class PoseVisibility {
 constructor(){
  this.matrix=new Matrix4();
  this.frustum=new Frustum();
  this.outside=a=>{
   if(a.carried||a.airborne||a.onPerch||a.probe||a.haulId)return false;
   const extent=Math.max(a.len||0,a.width||0,a.height||0,a.size||0,a.wingSpan||0);
   const radius=1.15+2*extent*Math.max(1,a.sizeScale||1);
   for(const p of this.frustum.planes){
    const d=p.distanceToPoint(a);
    if(d>=-radius)continue;
    if(this.sun&&this.sun.y>0){
     const travel=(extent+.32)/Math.max(.025,this.sun.y);
     if(d-travel*p.normal.dot(this.sun)>=-radius)continue;
    }
    return true;
   }
   return false;
  };
 }
 update(camera,sun){
  camera.updateMatrixWorld();
  this.frustum.setFromProjectionMatrix(this.matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  this.sun=sun;
  return this.outside;
 }
}
