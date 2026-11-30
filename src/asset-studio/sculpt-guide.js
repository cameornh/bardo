import {BufferGeometry,Float32BufferAttribute,Group,LineBasicMaterial,LineSegments,Plane,Vector3} from 'three';
import {brushCopies} from './gaussian-marks.js';

// The guide is fixed at pen-down so a new volume can extend beyond its support.
export function strokePlane(hit,eyeDirection){
 return hit&&{hit,plane:new Plane().setFromNormalAndCoplanarPoint(eyeDirection,hit.point)};
}
export function onStrokePlane(guide,ray){
 const point=ray.intersectPlane(guide.plane,new Vector3());
 return point?{...guide.hit,point}:null;
}

export function brushPlacement(hit,partId,tool,radius,aspect,pattern,toLocal){
 if(!hit||(tool!=='add'&&hit.partId!==partId))return null;
 const point=hit.point.clone();
 if(tool==='add')point.addScaledVector(hit.normal,(hit.ground?.9:.15)*radius*Math.min(1,aspect));
 const local=toLocal(point,partId);
 if(local.some(v=>!Number.isFinite(v)||Math.abs(v)>500))return null;
 return {local,size:[radius,Math.max(.025,radius*aspect),radius],copies:brushCopies(local,pattern)};
}

function outline(shape,height){
 const vertices=[];
 const edge=(a,b)=>vertices.push(...a,...b);
 const loop=fn=>{let previous=fn(0);for(let i=1;i<=48;i++){const next=fn(Math.PI*2*i/48);edge(previous,next);previous=next;}};
 if(shape==='box'){
  for(let axis=0;axis<3;axis++)for(const a of [-1,1])for(const b of [-1,1]){
   const p=[0,0,0];p[axis]=-1;p[(axis+1)%3]=a;p[(axis+2)%3]=b;
   const q=p.slice();q[axis]=1;edge(p,q);
  }
 }else if(shape==='capsule'){
  for(const y of [-height,height])loop(t=>[Math.cos(t),y,Math.sin(t)]);
  for(const axis of [0,2]){
   for(const sign of [-1,1]){
    const p=[0,-height,0],q=[0,height,0];p[axis]=q[axis]=sign;edge(p,q);
    let previous;
    for(let i=0;i<=24;i++){
     const t=Math.PI*i/24,next=[0,sign*(height+Math.sin(t)),0];next[axis]=Math.cos(t);
     if(previous)edge(previous,next);previous=next;
    }
   }
  }
 }else{
  loop(t=>[Math.cos(t),Math.sin(t),0]);loop(t=>[Math.cos(t),0,Math.sin(t)]);loop(t=>[0,Math.cos(t),Math.sin(t)]);
 }
 return new BufferGeometry().setAttribute('position',new Float32BufferAttribute(vertices,3));
}

export class SculptGuide extends Group{
 constructor(){super();this.visible=false;this.matrixAutoUpdate=false;this.material=new LineBasicMaterial({transparent:true,opacity:.86,depthWrite:false});}
 update(part,shape,tool,placement){
  this.visible=!!part&&!!placement;if(!this.visible)return;
  part.updateWorldMatrix(true,false);this.matrix.copy(part.matrixWorld);this.matrixWorldNeedsUpdate=true;
  const {copies,size}=placement,height=size[1]/size[0],key=shape==='capsule'?shape+height:shape;
  if(key!==this.key){
   this.key=key;this.geometry?.dispose();this.geometry=outline(shape,height);
   for(const line of this.children)line.geometry=this.geometry;
  }
  const colors={add:0xadebcb,subtract:0xffa789,paint:0xeac4ff};
  this.material.color.setHex(colors[tool]);
  while(this.children.length<copies.length)this.add(new LineSegments(this.geometry,this.material));
  this.children.forEach((line,i)=>{
   line.visible=i<copies.length;if(!line.visible)return;
   line.position.fromArray(copies[i].point);
   if(shape==='capsule')line.scale.setScalar(size[0]);else line.scale.fromArray(size);
  });
 }
 dispose(){this.geometry?.dispose();this.material.dispose();this.removeFromParent();}
}
