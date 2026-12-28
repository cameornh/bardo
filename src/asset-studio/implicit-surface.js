import {projectionGLSL} from './vertex-wobble.js';
import {studioSpectralGLSL} from './spectral-studio-light.js';
import {finishIndex} from './spectral-optics.js';
import {solidOptics} from './material-reactions.js';
import {pigmentColor} from './surface-pigment.js';
import {reflectedSurfaceClip} from './wave-surface.js';
import {surfaceRelief,grainParams} from './surface-grain.js';
import * as THREE from 'three';
import {LIMITS} from './model.js';
const finishColor=new THREE.Color();

 export function implicitStamp(part,materials){
  if(part.stamps.length!==1)return null;
  const s=part.stamps[0],m=materials.find(m=>m.id===s.materialId);
  return s.mode==='add'&&['sphere','box'].includes(s.shape)&&m?.opacity===1&&!solidOptics(m)&&
    !m.fiberLength&&m.surfaceMode!=='gaussian'&&m.phase==='solid'&&m.liquidity<.999?s:null;
 }
// The unit sphere and box have closed-form zero-isosurface intersections.
// The box hull bounds rasterization; the shader writes the exact surface depth.
export class ImplicitSurfaces {
 constructor(scene,environment,lighting,grainMap,clipUniforms,sunUniforms={}){this.grainMap=grainMap;this.clipUniforms=clipUniforms;this.sunUniforms=sunUniforms;
  this.scene=scene;this.geometry=new THREE.BoxGeometry(2,2,2);
  this.materials=new Map();this.batches=new Map();this.environment=environment;this.lighting=lighting;
 }
 clear(){
  for(const {mesh} of this.batches.values()){mesh.removeFromParent();mesh.dispose();}
  this.batches.clear();
 }
 mesh(stamp,m){
  const key=m.id+'/'+stamp.shape, sphere=stamp.shape==='sphere';
  let mat=this.materials.get(key);
  if(!mat){
   mat=new THREE.ShaderMaterial({side:sphere?THREE.BackSide:THREE.FrontSide,defines:sphere?{ELLIPSOID:1}:{},
    uniforms:{coat:{value:new THREE.Vector2()},retro:{value:0},fleckAmount:{value:0},grainMap:this.grainMap,grain:{value:new THREE.Vector3()},...this.clipUniforms,...this.sunUniforms,environment:this.environment,color:{value:new THREE.Color()},properties:{value:new THREE.Vector4()}},
    vertexShader:projectionGLSL(this.clipUniforms)+`flat varying vec3 coatAxis;varying vec3 finishTint;varying vec3 worldPoint,detailCoord,detailNormal;flat varying vec3 dimensions;
    #ifdef ELLIPSOID
     varying vec3 localPosition;varying vec3 eye;varying mat3 normalToWorld;
    #else
     varying vec3 faceNormal;
    #endif
    void main(){finishTint=instanceColor;mat4 transform=modelMatrix*instanceMatrix;vec4 world=transform*vec4(position,1.);
     coatAxis=normalize(transform[0].xyz);mat3 normalTransform=transpose(inverse(mat3(transform)));worldPoint=world.xyz;dimensions=vec3(length(transform[0].xyz),length(transform[1].xyz),length(transform[2].xyz));detailCoord=position*dimensions;detailNormal=normal;
    #ifdef ELLIPSOID
     localPosition=position;eye=(inverse(transform)*vec4(cameraPosition,1.)).xyz;normalToWorld=normalTransform;
    #else
     faceNormal=normalize(normalTransform*normal);
    #endif
     gl_Position=rasterClip(projectionMatrix*viewMatrix*world);}`,
    fragmentShader:reflectedSurfaceClip+this.lighting+studioSpectralGLSL+surfaceRelief+`varying vec3 finishTint;varying vec3 worldPoint,detailCoord,detailNormal;flat varying vec3 dimensions;uniform mat4 projectionMatrix;uniform vec3 grain;flat varying vec3 coatAxis;uniform vec2 coat;uniform float retro,fleckAmount;uniform vec3 color;uniform vec4 properties;
    #ifdef ELLIPSOID
     varying vec3 localPosition;varying vec3 eye;varying mat3 normalToWorld;
    #else
     varying vec3 faceNormal;
    #endif
    void main(){float depth=gl_FragCoord.z;vec3 p=worldPoint,n,coord=detailCoord,ln=detailNormal;
    #ifdef ELLIPSOID
     vec3 delta=localPosition-eye,d=normalize(delta),perp=cross(eye,d);
     float b=dot(eye,d),h=1.-dot(perp,perp);if(h<0.)discard;
     float t=-b-sqrt(h);if(t<=0.)t=-b+sqrt(h);if(t<=0.)discard;
     ln=normalize(eye+d*t);coord=(eye+d*t)*dimensions;n=normalize(normalToWorld*ln);
     p=mix(cameraPosition,worldPoint,t/length(delta));
     vec4 clip=projectionMatrix*viewMatrix*vec4(p,1.);depth=.5+.5*clip.z/clip.w;
    #else
     n=normalize(faceNormal);
    #endif
     if(belowReflector(p))discard;
     vec3 base=color*finishTint,prior=n;float lift=grainSurface(coord,ln,grain,n,base,cameraPosition-p);gl_FragDepth=reliefDepth(depth,p,prior,lift,projectionMatrix);pigmentFlecks(coord,ln,fleckAmount,base);gl_FragColor=vec4(shadeRetro(base,n,p,properties,retro),1.);
     if(coat.x>.5)gl_FragColor.rgb=coatSurface(gl_FragColor.rgb,coat,coord,p,n,coatAxis,sampleSunShadow(p,n));
     #include <tonemapping_fragment>
     #ifdef TONE_MAPPING
      gl_FragColor.rgb=emissionHue(gl_FragColor.rgb,base,properties.w);
     #endif
     #include <colorspace_fragment>
    }`});
   mat.name='Studio implicit '+stamp.shape;this.materials.set(key,mat);
  }
  mat.uniforms.coat.value.set(finishIndex(m.structuralFinish),m.opticalScale??1);mat.uniforms.retro.value=m.retroreflection??0;mat.uniforms.fleckAmount.value=m.fleckAmount??0;mat.uniforms.grain.value.set(...grainParams(m));mat.uniforms.color.value.set(m.color);mat.uniforms.properties.value.set(m.roughness,m.metallic,m.opacity,m.emission);
  const proxy=new THREE.Object3D();proxy.position.fromArray(stamp.position);proxy.scale.fromArray(stamp.size);proxy.userData.implicit=stamp.shape;
  proxy.userData.pigment=stamp.pigment;
  let batch=this.batches.get(key);
  if(!batch){
   const mesh=new THREE.InstancedMesh(this.geometry,mat,LIMITS.previewParts);mesh.frustumCulled=false;mesh.count=0;mesh.setColorAt(0,finishColor.setScalar(1));
   batch={mesh,parts:[]};this.batches.set(key,batch);this.scene.add(mesh);
  }
   batch.parts.push(proxy);batch.mesh.count=batch.parts.length;
   return proxy;
  }
  drawShadows(renderer,camera,emitter=null){
   if(!this.batches.size)return;
   this.shadowSphere??=new THREE.SphereGeometry(1,24,16);
   this.shadowMat??=new THREE.ShaderMaterial({colorWrite:false,uniforms:{skip:{value:-1}},
    vertexShader:`uniform int skip;void main(){gl_Position=gl_InstanceID==skip?vec4(2.,2.,2.,1.):projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:'void main(){gl_FragColor=vec4(0.);}'});
   for(const [key,{mesh}] of this.batches){
    if(!mesh.count)continue;
    const proxy=emitter?.children.find(c=>c.shadowBatch===mesh);
    this.shadowMat.uniforms.skip.value=proxy?.userData.shadowIndex??-1;
    this.shadowMat.uniformsNeedUpdate=true;
    const material=mesh.material,geometry=mesh.geometry;
    mesh.material=this.shadowMat;if(key.endsWith('/sphere'))mesh.geometry=this.shadowSphere;
    try{renderer.render(mesh,camera);}finally{mesh.material=material;mesh.geometry=geometry;}
   }
  }
  update(sim){
  for(const {mesh,parts} of this.batches.values()){
   let count=0;for(const part of parts)if(part.parent.visible){
    const parent=part.parent,body=sim?.get(parent.parent.userData.instanceId,parent.userData.partId);
    let finish=0,area=0;for(const s of body?.field?.sites??[])if(!s.mark){finish+=s.finish*s.area;area+=s.area;}
    part.shadowBatch=mesh;part.userData.shadowIndex=count;
    finishColor.setScalar(1-(area?finish/area:0));
    mesh.setColorAt(count,pigmentColor(finishColor,part.userData.pigment));mesh.setMatrixAt(count++,part.matrixWorld);
   }mesh.count=count;mesh.instanceColor.needsUpdate=true;
   mesh.instanceMatrix.needsUpdate=true;
  }
 }
  dispose(){this.clear();this.geometry.dispose();for(const mat of this.materials.values())mat.dispose();this.shadowMat?.dispose();this.shadowSphere?.dispose();}
 }
export function intersectImplicit(ray,mesh){
 const local=ray.clone().applyMatrix4(mesh.matrixWorld.clone().invert()),point=new THREE.Vector3();
 const ball=mesh.userData.implicit==='sphere';
 const hit=ball?local.intersectSphere(new THREE.Sphere(new THREE.Vector3(),1),point):
  local.intersectBox(new THREE.Box3(new THREE.Vector3(-1,-1,-1),new THREE.Vector3(1,1,1)),point);
 if(!hit)return null;
 const normal=point.clone();
 if(!ball){const values=point.toArray().map(Math.abs),axis=values.indexOf(Math.max(...values));normal.set(0,0,0).setComponent(axis,Math.sign(point.getComponent(axis)));}
 normal.applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld));
 return {localPoint:point.clone().applyMatrix4(mesh.matrix),point:point.applyMatrix4(mesh.matrixWorld),normal};
}
