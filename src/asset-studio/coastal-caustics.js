import * as T from 'three';
import {wetlandGLSL} from './wetland.js';
import {sandReliefShader} from './ground-surface.js';
import {waveHeight} from './wave-surface.js';
import {shoreFrameGLSL} from './shore-break-view.js';
import {breakerVertex} from './breaking-grid.js';
import {coastalRippleOptics} from './coastal-ripple-optics.js';

// A world-aligned window. Both grids divide a metre exactly, so moving the
// window never changes the sample locations of an overlapping patch of sand.
const width=36, resolution=360, lightResolution=720, segments=360;
const coordinates=/* glsl */`
 uniform vec2 causticOrigin;
 const float patchWidth=${width}.;
 vec2 atlasUV(vec2 world){return (world-causticOrigin)/patchWidth+.5;}
 vec2 decodeHeight(vec4 t){return vec2(dot(t.rg,vec2(256.,1.)),dot(t.ba,vec2(256.,1.)))*(32./257.)-16.;}
`;

export const coastalCausticReceiver=coordinates+/* glsl */`
 #define COASTAL_FOCUS
 uniform sampler2D shoreHeights,shoreLight;
 uniform vec2 causticEye;
 uniform float causticDaylight,causticExtinction;
 float focusedBeam(vec3 p,float footprint,vec2 travel){
  vec2 uv=atlasUV(p.xz);
  float range=length(p.xz-causticEye);
  float fade=(1.-smoothstep(10.,15.,range))*causticDaylight;
  if(fade<=0.)return 0.;
  // A conservative contact band: read the *drawn water triangles*, including
  // overturned breakers. An unresolved sliver of wash carries no focused light.
  ivec2 cell=ivec2(floor(uv*float(${resolution})-.5));
  vec2 levels=decodeHeight(texelFetch(shoreHeights,cell,0));
  float a=levels.x;
  float b=decodeHeight(texelFetch(shoreHeights,cell+ivec2(1,0),0)).x;
  float c=decodeHeight(texelFetch(shoreHeights,cell+ivec2(0,1),0)).x;
  float d=decodeHeight(texelFetch(shoreHeights,cell+ivec2(1,1),0)).x;
  float depth=min(min(a,b),min(c,d))-p.y;
  if(depth<=.035)return 0.;
  // Reproject elevated receivers along the refracted beam to the shared
  // bottom irradiance map. Keep the wet/dry test at the receiver itself.
  uv+=travel*clamp(p.y-levels.y,0.,4.)/patchWidth;
  fade*=1.-smoothstep(.45,.49,max(abs(uv.x-.5),abs(uv.y-.5)));
  float flux=textureLod(shoreLight,uv,max(.20,log2(max(1.,footprint*${lightResolution/width}.)))).r*5.;
  return (flux-1.)*(.59+1.98*smoothstep(1.55,3.3,flux))*fade*smoothstep(.035,.24,depth)*exp(-causticExtinction*depth);
 }
 float submergedSunlight(vec3 p,float footprint){
  return focusedBeam(p,footprint,vec2(0.));
 }
 float suspendedSunlight(vec3 p,float footprint,vec3 sun){
  vec3 beam=refract(-normalize(sun),vec3(0,1,0),.75);
  return focusedBeam(p,footprint,beam.xz/max(.25,-beam.y));
 }`;

function makeHeightSurface(source,breaking,uniforms){
 const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,
  vertexShader:waveHeight+wetlandGLSL+sandReliefShader+coordinates+(breaking?breakerVertex:shoreFrameGLSL+'attribute float spacing;')+`
   varying vec2 levels;
   void main(){
    vec3 surface;
    ${breaking?'refineOcean(surface);':'surface=(modelMatrix*vec4(position,1.)).xyz;surface.y=surfaceHeight(surface.xz,spacing);'}
    float bed=landHeight(surface.xz);
    if(granular)bed+=sandHeight(surface.xz)+localSurface(surface.xz).x;
    levels=vec2(surface.y,bed);
    // Sunlight enters at the upper intersection of an overturned sheet.
    gl_Position=vec4(atlasUV(surface.xz)*2.-1.,clamp(-surface.y/16.,-.999,.999),1.);
   }`,
  fragmentShader:`varying vec2 levels;
   vec2 packHeight(float h){
    float v=floor(clamp((h+16.)/32.,0.,1.)*65535.+.5);
    return vec2(floor(v/256.),mod(v,256.))/255.;
   }
   void main(){gl_FragColor=vec4(packHeight(levels.x),packHeight(levels.y));}`});
 const mesh=new T.Mesh(source.geometry,material);
 mesh.frustumCulled=false;
 return mesh;
}

function makeLightGrid(uniforms){
 const material=new T.ShaderMaterial({uniforms,side:T.DoubleSide,depthTest:false,depthWrite:false,
  transparent:true,forceSinglePass:true,blending:T.CustomBlending,blendEquation:T.AddEquation,
  blendSrc:T.OneFactor,blendDst:T.OneFactor,
  vertexShader:coordinates+coastalRippleOptics+`
   uniform sampler2D shoreHeights;
   uniform vec3 sunDirection;
   uniform float ior;
   varying vec2 flatLanding;
   vec2 levels(vec2 p){return decodeHeight(textureLod(shoreHeights,atlasUV(p),0.));}
   vec2 landing(vec2 p,vec2 h,vec3 ray){
    vec2 direction=ray.xz/max(.25,-ray.y);
    vec2 trial=p+direction*clamp(h.x-h.y,0.,4.);
    return p+direction*clamp(h.x-levels(trial).y,0.,4.);
   }
   void main(){
    vec2 p=causticOrigin+position.xy;
    vec2 h=levels(p);
    const float e=.20;
    vec2 slope=vec2(levels(p+vec2(e,0)).x-levels(p-vec2(e,0)).x,
                    levels(p+vec2(0,e)).x-levels(p-vec2(0,e)).x)/(2.*e);
    slope+=shoreRippleSlope(p,h.x);
    vec3 incident=-normalize(sunDirection);
    float eta=1./max(1.,ior);
    vec3 referenceRay=refract(incident,vec3(0,1,0),eta);
    vec3 bent=refract(incident,normalize(vec3(-slope.x,1.,-slope.y)),eta);
    flatLanding=landing(p,h,referenceRay)-causticOrigin;
    vec2 hit=landing(p,h,bent);
    gl_Position=vec4(atlasUV(hit)*2.-1.,0.,1.);
   }`,
  fragmentShader:`varying vec2 flatLanding;
   void main(){
    vec2 dx=dFdx(flatLanding),dy=dFdy(flatLanding);
    float flux=abs(dx.x*dy.y-dx.y*dy.x)*${(lightResolution/width)**2}.;
    gl_FragColor=vec4(min(4.8,flux)*.2,0.,0.,1.);
   }`});
 const mesh=new T.Mesh(new T.PlaneGeometry(width,width,segments,segments),material);
 mesh.frustumCulled=false;
 return mesh;
}

export class CoastalCaustics{
 constructor(terrainUniforms){
  this.uniforms={shoreHeights:{value:null},shoreLight:{value:null},
   causticDaylight:{value:0},causticExtinction:{value:.4},causticOrigin:{value:new T.Vector2()},causticEye:{value:new T.Vector2()}};
  this.terrainUniforms=terrainUniforms;
 }
 prepare(ocean){
  this.heights=new T.WebGLRenderTarget(resolution,resolution);
  this.light=new T.WebGLRenderTarget(lightResolution,lightResolution,{depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
  this.uniforms.shoreHeights.value=this.heights.texture;
  this.uniforms.shoreLight.value=this.light.texture;
  const shared={...this.terrainUniforms,...ocean.uniforms,...this.uniforms};
  this.heightScene=new T.Scene();
  this.base=makeHeightSurface(ocean.mesh,false,shared);
  this.crest=makeHeightSurface(ocean.breakingGrid.mesh,true,{...shared,...ocean.breakingGrid.uniforms});
  this.heightScene.add(this.base,this.crest);
  this.lightScene=new T.Scene();
  this.grid=makeLightGrid(shared);
  this.lightScene.add(this.grid);
  this.clear=new T.Color();
  this.direction=new T.Vector3();
 }

 update(view){
  const {camera,sea,renderer,oceanView}=view,u=this.uniforms;
  const water=oceanView.uniforms,sun=water.sunDirection.value;
  u.causticExtinction.value=.045+.30*water.absorption.value+(.42+.85*(sea?.organicLoad??0))*water.scattering.value;
  u.causticDaylight.value=sea?T.MathUtils.smoothstep(sun.y,.04,.26)*
   (1-T.MathUtils.smoothstep(Math.abs(camera.position.y-sea.seaLevel),20,32)):0;
  if(!u.causticDaylight.value)return;
  if(!this.heights)this.prepare(oceanView);
  camera.getWorldDirection(this.direction);
  const eye=u.causticEye.value.set(camera.position.x+5*this.direction.x,camera.position.z+5*this.direction.z);
  u.causticOrigin.value.set(Math.round(eye.x),Math.round(eye.y));
  this.base.position.copy(oceanView.mesh.position);
  this.crest.position.copy(this.base.position);
  this.crest.visible=oceanView.breakingGrid.mesh.visible;
  const target=renderer.getRenderTarget(),auto=renderer.autoClear,alpha=renderer.getClearAlpha();
  renderer.getClearColor(this.clear);
  try{
   renderer.autoClear=true;
   renderer.setClearColor(0,0);
   renderer.setRenderTarget(this.heights);
   renderer.render(this.heightScene,camera);
   renderer.setRenderTarget(this.light);
   renderer.render(this.lightScene,camera);
  }finally{
   renderer.setRenderTarget(target);
   renderer.setClearColor(this.clear,alpha);
   renderer.autoClear=auto;
  }
 }
 dispose(){
  if(!this.heights)return;
  this.heights.dispose();this.light.dispose();
  this.base.material.dispose();this.crest.material.dispose();
  this.grid.geometry.dispose();this.grid.material.dispose();
 }
}
