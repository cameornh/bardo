import * as T from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';

const width=192,height=112,near=.03;
const light=`
 float sampleSunShadow(vec3 p,vec3 n){return 1.;}
 vec3 shade(vec3 c,vec3 n,vec3 p,vec4 m){return c*(.7+.3*abs(n.y));}
 vec3 shadeOriented(vec3 c,vec3 n,vec3 p,vec4 m,float s,float b){return shade(c,n,p,m);}
`;
const poses=[
 // Axial distance in major-axis lengths, clearance in metres, downward aim, yaw.
 ['Approach',2.3,.22,.13,0],['Grazing',.49,.15,0,0],['Beside',.08,.20,0,0],
 ['Center behind camera',-.10,.12,.55,0],['Turning near the tip',.96,.065,.25,1.29],
 ['Looking across',.35,.045,.64,1.53],['Oblique',.50,.16,.82,.85],['Turning away',-.10,.14,-.16,0]
];

function getSamples(){
 const land=new Wetland(2187),sections=[];
 for(let z=-2;z<=2;z++)for(let x=-2;x<=2;x++){
  const tile=coastalPropsForTile(land,x,z);
  for(const item of tile.items)if(item.materialId==='driftwood'){
   for(const i of item.anchor.indices)if(tile.ellipsoids[i].maxRange>0)sections.push(tile.ellipsoids[i]);
  }
 }
 sections.sort((a,b)=>Math.hypot(b.ax,b.ay,b.az)-Math.hypot(a.ax,a.ay,a.az));
 return [['Wood',sections[0]],['Splinter',sections.find(e=>Math.hypot(e.bx,e.by,e.bz)<.018)]];
}

function loadSection(mesh,e){
 const a=mesh.geometry.attributes;
 a.propCenter.setXYZW(0,e.cx,e.cy,e.cz,e.maxRange);
 a.propAxisA.setXYZ(0,e.ax,e.ay,e.az);
 a.propAxisB.setXYZ(0,e.bx,e.by,e.bz);
 a.propAxisC.setXYZ(0,e.nx,e.ny,e.nz);
 a.propColor.setXYZW(0,e.r,e.g,e.b,e.rough);
 a.benthicStroke.setXYZW(0,...(e.deposit??[0,0,0,0]));
 for(const attr of Object.values(a))attr.needsUpdate=true;
 mesh.geometry.instanceCount=1;
 mesh.visible=true;
}

function checkPixels(rgba,camera,center,inverse){
 const origin=camera.position.clone().sub(center).applyMatrix3(inverse);
 const ray=new T.Vector3(),closest=new T.Vector3();
 let outside=0,missingCore=0,core=0,painted=0;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  ray.set((2*(x+.5)/width-1)/camera.projectionMatrix.elements[0],
   (1-2*(y+.5)/height)/camera.projectionMatrix.elements[5],-1)
   .applyQuaternion(camera.quaternion).applyMatrix3(inverse);
  const t=-origin.dot(ray)/ray.lengthSq();
  const r2=closest.copy(origin).addScaledVector(ray,Math.max(near,t)).lengthSq();
  const ink=rgba[(y*width+x)*4+3]>2;
  if(ink)painted++;
  // Leave a small margin outside the finite Gaussian and inside its opaque core.
  if(ink&&r2>1.80**2)outside++;
  if(t>near+.03&&r2<.5){core++;if(!ink)missingCore++;}
 }
 return {painted,outside,core,missingCore};
}

function checkSection(renderer,mesh,camera,label,e){
 loadSection(mesh,e);
 const major=new T.Vector3(e.ax,e.ay,e.az),side=new T.Vector3(e.bx,e.by,e.bz),up=new T.Vector3(e.nx,e.ny,e.nz);
 const inverse=new T.Matrix3().set(major.x,side.x,up.x,major.y,side.y,up.y,major.z,side.z,up.z).invert();
 const center=new T.Vector3(e.cx,e.cy,e.cz),length=major.length(),thickness=up.length();
 up.normalize();major.normalize();side.normalize();camera.up.copy(up);
 return poses.map(([pose,forward,clearance,aim,yaw])=>{
  camera.position.copy(center).addScaledVector(major,forward*length).addScaledVector(up,1.9*thickness+clearance);
  camera.lookAt(camera.position.clone().addScaledVector(major,-Math.cos(yaw)).addScaledVector(side,Math.sin(yaw)).addScaledVector(up,-aim));
  camera.updateMatrixWorld();
  renderer.render(mesh,camera);
  const frame=document.createElement('canvas');frame.width=width;frame.height=height;
  const ctx=frame.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(renderer.domElement,0,0);
  const counts=checkPixels(ctx.getImageData(0,0,width,height).data,camera,center,inverse);
  if(label==='Wood'){
   const figure=document.createElement('figure'),caption=document.createElement('figcaption');
   caption.textContent=pose;figure.append(frame,caption);document.querySelector('#frames').append(figure);
  }
  return {label,pose,...counts};
 });
}

document.querySelector('#run').onclick=function(){
 this.disabled=true;
 let renderer,props,grain;
 const result=document.querySelector('#result');
 try{
  const camera=new T.PerspectiveCamera(48,width/height,near,10000);
  renderer=new T.WebGLRenderer({alpha:true,antialias:false});
  renderer.setSize(width,height);renderer.setClearColor(0,0);
  renderer.debug.onShaderError=(gl,p,v,f)=>{throw Error(gl.getShaderInfoLog(v)+' '+gl.getShaderInfoLog(f));};
  grain=new T.DataTexture(new Uint8Array([255,255,255,128]),1,1);grain.needsUpdate=true;
  props=new CoastalPropsView({scene:new T.Scene(),uniforms:{
   sunDirection:{value:new T.Vector3(0,1,0)},sunColor:{value:new T.Color(1,1,1)},hazeColor:{value:new T.Color()},
   viewport:{value:new T.Vector2(width,height)},grainMap:{value:grain}}},light);
  const rows=getSamples().flatMap(([label,e])=>checkSection(renderer,props.mesh,camera,label,e));
  const outside=rows.reduce((n,r)=>n+r.outside,0),missing=rows.reduce((n,r)=>n+r.missingCore,0);
  const pass=outside===0&&missing===0&&rows.some(r=>r.core>100)&&!renderer.getContext().isContextLost();
  result.textContent=(pass?'Passed':'Failed')+' · '+rows.length+' views · '+outside+' pixels outside the wood · '+missing+' missed core pixels';
  document.querySelector('#counts').textContent=JSON.stringify(rows,null,2);
 }catch(error){result.textContent=String(error.stack??error);}
 finally{props?.dispose();renderer?.dispose();grain?.dispose();}
};
