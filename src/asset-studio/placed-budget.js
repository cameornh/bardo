import * as T from 'three';
import {waterDetail,waterScale} from './coastal-water-column.js';
import {gaussianBudget,pixelScale,reduceGaussians,spatialOrder} from './gaussian-budget.js';

// Convert placed studio surfaces and hinged paint into the same local-space
// hierarchy as generated plants. Keep separate optical passes intact.
export function placedSource(g){
 const a=g.attributes,paint=!!a.root,rows=[];
 const center=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3(),n=new T.Vector3();
 for(let i=0;i<g.instanceCount;i++){
  const props=paint?a.props:a.properties;
  if(!paint&&(a.phaseId.getX(i)!==0||props.getZ(i)<.999))return null;
  let l,w,h;
  if(paint){
   const length=a.style.getX(i),width=a.style.getY(i),dab=a.style.getW(i)===1;
   if(a.style.getW(i)>1)return null;
   center.fromBufferAttribute(a.root,i);
   u.fromBufferAttribute(a.axis,i);n.fromBufferAttribute(a.markUp,i);
   v.crossVectors(u,n).normalize();
   u.applyAxisAngle(v,a.swing.getX(i));
   n.crossVectors(v,u).normalize();
   const curl=a.style.getZ(i);
   if(!dab)center.addScaledVector(n,length*curl*.12);
   if(!dab)center.addScaledVector(u,.5*length);
   u.addScaledVector(n,curl*.48).normalize();
   if(dab)center.addScaledVector(u,.5*length);
   n.crossVectors(v,u).normalize();
   l=length*(dab ? .23 : .27);w=length*width*.46;h=dab?w*.30/.46:length*(.012+.04*Math.abs(curl));
  }else{
   center.fromBufferAttribute(a.center,i);n.fromBufferAttribute(a.surfaceNormal,i).normalize();
   u.set(Math.abs(n.x)<.8?1:0,Math.abs(n.x)<.8?0:1,0).cross(n).normalize();
   v.crossVectors(n,u);
   l=w=a.radius.getX(i);h=Math.hypot(l*.187,a.fiberLength.getX(i)*.46);
   center.addScaledVector(n,a.fiberLength.getX(i)*.46);
  }
  rows.push({cx:center.x,cy:center.y,cz:center.z,ax:u.x*l,ay:u.y*l,az:u.z*l,
   bx:v.x*w,by:v.y*w,bz:v.z*w,nx:n.x*h,ny:n.y*h,nz:n.z*h,
   r:a.tint.getX(i),g:a.tint.getY(i),b:a.tint.getZ(i),rough:props.getX(i),
   metal:props.getY(i),opacity:props.getZ(i),emission:props.getW(i),coat:a.coat?.getX(i)??0,spacing:a.coat?.getY(i)??1,retro:a.retro.getX(i)});
 }
 const sorted=spatialOrder(rows);
 sorted.nodes=new Map();
 return sorted;
}

function geometry(capacity){
 const g=new T.InstancedBufferGeometry();
 g.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));
 g.setIndex([0,1,2,0,2,3]);
 for(const [key,n] of Object.entries({root:3,axis:3,markUp:3,sideAxis:3,tint:3,props:4,retro:1,coat:2}))
  g.setAttribute(key,new T.InstancedBufferAttribute(new Float32Array(capacity*n),n));
 return g;
}

function upload(g,rows){
 const a=g.attributes;
 for(let i=0;i<rows.length;i++){
  const e=rows[i];
  a.root.setXYZ(i,e.cx,e.cy,e.cz);a.axis.setXYZ(i,e.ax,e.ay,e.az);
  a.sideAxis.setXYZ(i,e.bx,e.by,e.bz);a.markUp.setXYZ(i,e.nx,e.ny,e.nz);
  a.tint.setXYZ(i,e.r,e.g,e.b);a.retro.setX(i,e.retro);a.coat.setXY(i,e.coat,e.spacing);
  a.props.setXYZW(i,e.rough,e.metal,e.opacity,e.emission);
 }
 g.instanceCount=rows.length;
 for(const attr of Object.values(a))if(attr.isInstancedBufferAttribute){
  attr.clearUpdateRanges();attr.addUpdateRange(0,rows.length*attr.itemSize);attr.needsUpdate=true;
 }
}

export class PlacedBudget{
 constructor(paint){
  this.entries=new Map();
  this.scene=new T.Scene();
  this.material=paint.budgetMaterial();
  this.center=new T.Vector3();
 }
 clear(){
  for(const e of this.entries.values())e.proxy.geometry.dispose();
  this.entries.clear();this.scene.clear();
 }
 dispose(){this.clear();this.material.dispose();}
 begin(view){
  const scale=pixelScale(view,view.camera),water=waterDetail(view,view.camera.position);
  view.root.updateWorldMatrix(true,true);view.paintView.scene.updateMatrixWorld();
  const visit=mesh=>{
   const g=mesh.geometry,a=g?.attributes;
   if(!g||!Number.isFinite(g.instanceCount)||g.instanceCount<2||!g.boundingSphere||
      !(mesh.material===view.material&&a.center||mesh.material===view.paintView.material&&a.root))return;
   const bounds=g.boundingSphere,r=bounds.radius*mesh.matrixWorld.getMaxScaleOnAxis();
   const d=this.center.copy(bounds.center).applyMatrix4(mesh.matrixWorld).distanceTo(view.camera.position);
   const pixels=2*r*scale*waterScale(water,d-r,this.center.y+r)/Math.max(.001,d-r);
   const budget=gaussianBudget(g.instanceCount,pixels);
   if(budget>=g.instanceCount)return;
   let e=this.entries.get(mesh);
   const version=a.tint.version+(a.coat?.version??0)+(a.props??a.properties).version+a.retro.version+(a.swing??a.fiberLength).version;
   if(!e){
    const proxy=new T.Mesh(geometry(16),this.material);
    proxy.visible=false;proxy.frustumCulled=false;proxy.matrixAutoUpdate=false;
    this.scene.add(proxy);
    this.entries.set(mesh,e={proxy});
   }
   if(e.geometry!==g||e.version!==version){
    e.source=placedSource(g);e.geometry=g;e.version=version;e.budget=undefined;
   }
   if(!e.source)return;
   const {proxy}=e;
   if(e.budget!==budget){
    const rows=[];
    reduceGaussians(e.source,budget,rows,false,0,e.source.length,view.beachDetail.compactMidrange);
    if(rows.length>proxy.geometry.attributes.root.count){
     proxy.geometry.dispose();proxy.geometry=geometry(2**Math.ceil(Math.log2(rows.length)));
    }
    upload(proxy.geometry,rows);e.budget=budget;
   }
   proxy.matrix.copy(mesh.matrixWorld);proxy.matrixWorldNeedsUpdate=true;
   proxy.visible=true;mesh.visible=false;
  };
  view.root.traverseVisible(visit);
  for(const b of [view.paintView.batches,view.paintView.tufts])for(const {mesh} of b)if(mesh.visible)visit(mesh);
 }
 end(){
  for(const [mesh,e] of this.entries)if(e.proxy.visible){mesh.visible=true;e.proxy.visible=false;}
 }
}
