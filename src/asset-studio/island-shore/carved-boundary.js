import * as T from 'three';
import {projectionGLSL} from '../vertex-wobble.js';
import {coastalCovarianceFrame} from '../coastal-brush.js';
import {aerialVeilGLSL} from '../coastal-clouds.js';
import {reflectedSurfaceClip} from '../wave-surface.js';
import {sampleBands} from './bands.js';
import {loftGeometry,rememberSections,cachedSections} from './carved-solid.js';
import {displayedLobe} from './prop-contact.js';

// Rasterize the indexed boundary of a trimmed Gaussian instead of searching
// a deeply concave surface along every view ray. Positions are in its unit
// covariance frame. The hardware depth and shadow passes see the same cuts.
const vertexShader=coastalCovarianceFrame+aerialVeilGLSL+`
 attribute float access;
 uniform float hazeDensity;
 varying vec3 point,localP,localEye,stoneNormal;
 varying float ambientAccess,veil;
 void main(){
  mat3 axes=mat3(modelMatrix);
  point=(modelMatrix*vec4(position,1.)).xyz;
  localP=position;
  localEye=inverse(axes)*(cameraPosition-modelMatrix[3].xyz);
  stoneNormal=normalize(gaussianGradientFrame(axes)*normal);
  ambientAccess=access;
  veil=gaussianAerialVeil(distance(point,cameraPosition),hazeDensity);
  gl_Position=rasterClip(projectionMatrix*viewMatrix*vec4(point,1.));
 }`;
const body=`
 varying vec3 point,localP,localEye,stoneNormal;
 varying float ambientAccess,veil;
 uniform vec3 hazeColor;
 uniform sampler2D shoreMinerals;
 uniform vec3 stoneTint;
 void main(){
  if(clipWaves&&belowReflector(point))discard;
  // The same perspective covariance projection as an opaque mineral
  // lobe, now bounded by its actual first surface instead of 24 planes.
  vec3 ray=normalize(localP-localEye);
  vec3 closest=localP-ray*dot(ray,localP);
  float r2=.38*dot(closest,closest);
  if(exp(-.5*r2*(1.+.45*r2))<.22)discard;
  vec3 metric=localP*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));
  vec2 uv=vec2(dot(metric,vec3(.74,.68,.11)),dot(metric,vec3(-.22,.27,.96)));
  // The mineral sample supplies only the grain of the stone.
  vec3 grain=texture2D(shoreMinerals,uv*2.2).rgb-.5;
  float mottling=texture2D(shoreMinerals,uv*.28).x-.5;
  vec3 n=normalize(stoneNormal+.114*grain);
  vec3 base=stoneTint*clamp(1.+.44*mottling+.34*grain.y+.19*grain.z,.61,1.29);
  float shadow=sampleSunShadow(point,n);
  vec3 lit=shadeOriented(base,n,point,vec4(.72,0.,1.,0.),shadow,0.);
  #ifdef COASTAL_FOCUS
   if(!clipWaves){
    float focus=suspendedSunlight(point,length(fwidth(point)),sunDirection);
    lit+=base*sunColor*max(-.58,focus*1.24)*max(0.,dot(n,normalize(sunDirection)))*shadow;
   }
  #endif
  gl_FragColor=vec4(mix(lit*ambientAccess*ambientAccess,hazeColor,veil),1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
 }`;

export class CarvedBoundaries {
 constructor(parent,uniforms,lighting){
  this.parent=parent;
  this.uniforms=uniforms;
  this.source=sampleBands(lighting+reflectedSurfaceClip+'\nuniform mat4 modelMatrix;\n'+body);
  this.active=new Map();this.moving=[];
  this.shadow=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide});
 }
 // At most one outstanding upload. Drop jobs for evicted courses,
 // including replies from a previous detail level. No simulation reads
 // a provisional mesh or depends on the time a worker takes.
 next(){
  if(this.busy||!this.pending?.size)return;
  const [mesh,job]=this.pending.entries().next().value;
  this.pending.delete(mesh);
  const {desc,stride}=job;
  this.busy={mesh,job};
  // Already carved sections are small enough to clone on a detail
  // change. Never transfer the main thread's physical arrays away.
  this.worker.postMessage({desc,stride,cached:cachedSections(desc)});
 }
 install(mesh,g){
  mesh.geometry.dispose();
  mesh.geometry=g;
 }
 request(mesh,desc,stride,planes){
  if(!this.worker&&!this.failed&&typeof Worker!=='undefined'){
   try{
    this.worker=new Worker(new URL('./stone-worker.js',import.meta.url),{type:'module'});
    this.pending=new Map();
    this.worker.onmessage=({data:{loft,arrays}})=>{
     const {mesh,job}=this.busy;
     this.busy=null;
     if(mesh.userData.job===job&&this.active.get(job.desc)===mesh){
      if(loft)rememberSections(job.desc,loft);
      const g=new T.BufferGeometry();
      for(const [i,k] of ['position','normal','access'].entries())g.setAttribute(k,new T.BufferAttribute(arrays[i],i===2?1:3));
      g.setIndex(new T.BufferAttribute(arrays[3],1));
      this.install(mesh,g);
     }
     this.next();
    };
    this.worker.onerror=()=>{
     this.failed=true;this.worker.terminate();this.worker=null;
     this.pending.clear();this.busy=null;
     for(const [d,m] of this.active)this.install(m,loftGeometry(d,m.userData.stride,m.userData.planes));
    };
   }catch{this.failed=true;}
  }
  const job=mesh.userData.job={desc,stride};
  this.pending?.delete(mesh);
  if(!this.worker||desc.blank||planes.some(f=>f[4])){
   this.install(mesh,loftGeometry(desc,stride,planes));
   return;
  }
  if(!mesh.geometry.index)this.install(mesh,loftGeometry(desc,8,[],true));
  this.pending.set(mesh,job);
 }
 update(rows,eye){
  const keep=new Set();this.moving.length=0;
  for(const e of rows){
   const desc=e.carving;
   const d=Math.hypot(eye.x-e.cx,eye.y-e.cy,eye.z-e.cz)/e.bedding[0];
   const stride=desc.blank?1:d>14?8:d>7.5?4:d>4.7?2:1;
   let mesh=this.active.get(desc);
   if(!mesh){
    // Shore and lighting passes add their shared bindings after the first
    // survey. Inherit those references, including later replacements.
    const uniforms=Object.create(this.uniforms);
    uniforms.stoneTint={value:new T.Vector3(e.r,e.g,e.b)};
    const mat=new T.ShaderMaterial({uniforms,vertexShader:projectionGLSL(uniforms)+vertexShader,fragmentShader:this.source});
    mesh=new T.Mesh(undefined,mat);
    mesh.userData.color=mat;
    mesh.matrixAutoUpdate=false;
    this.active.set(desc,mesh);this.parent.add(mesh);
   }
   if(mesh.userData.stride!==stride||mesh.userData.planes!==e.planes){
    this.request(mesh,desc,stride,e.planes);
    mesh.userData.stride=stride;
    mesh.userData.planes=e.planes;
   }
   if(e.movingPart)this.moving.push({e,mesh});
   this.pose(mesh,e);
   keep.add(desc);
  }
  for(const [key,mesh] of this.active)if(!keep.has(key)){
   mesh.removeFromParent();mesh.geometry.dispose();mesh.userData.color.dispose();
   this.pending?.delete(mesh);
   this.active.delete(key);
  }
  if(this.pending?.size){
   this.pending=new Map([...this.pending].sort((a,b)=>a[1].stride-b[1].stride));
   this.next();
  }
 }
 pose(mesh,e){
  mesh.matrix.set(e.ax,e.bx,e.nx,e.cx,e.ay,e.by,e.ny,e.cy,e.az,e.bz,e.nz,e.cz,0,0,0,1);
  mesh.matrixWorldNeedsUpdate=true;
 }
 updateMoving(){
  const lobe={};
  for(const {mesh,e} of this.moving){
   mesh.visible=!e.movingPart.load.pose.hidden;
   this.pose(mesh,displayedLobe(e,lobe));
  }
 }
 shadows(on){
  for(const mesh of this.active.values())mesh.material=on?this.shadow:mesh.userData.color;
 }
 dispose(){this.update([]);this.worker?.terminate();this.shadow.dispose();}
}
