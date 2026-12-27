import {Color,FramebufferTexture,LinearFilter,Vector2} from 'three';
import {FXAAShader} from 'three/examples/jsm/shaders/FXAAShader.js';
import {ShaderPass} from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {SMAAPass} from 'three/examples/jsm/postprocessing/SMAAPass.js';

// The same canvas is used by all the depth, reflection and screen passes.
// Resolve each 2x2 sample block to one display colour in linear light,
// including on high-DPI displays where CSS scaling alone wouldn't average it.
const resolve4={
 name:'Beach 4× resolve',
 uniforms:{tDiffuse:{value:null}},
 vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
 fragmentShader:`
  uniform sampler2D tDiffuse;
  vec3 tap(ivec2 p){
   return sRGBTransferEOTF(texelFetch(tDiffuse,min(p,textureSize(tDiffuse,0)-1),0)).rgb;
  }
  void main(){
   ivec2 p=ivec2(gl_FragCoord.xy)/2*2;
   vec3 sum=tap(p)+tap(p+ivec2(1,0))+tap(p+ivec2(0,1))+tap(p+ivec2(1,1));
   gl_FragColor=sRGBTransferOETF(vec4(sum*.25,1.));
  }`
};

export function setAntialias(view,mode){
 if((view.antialias?.mode??'off')===mode)return;
 const oldScale=view.antialias?.scale??1;
 view.antialias?.dispose();
 view.antialias=mode==='off'?null:new BeachAntialias(mode);
 if(oldScale!==(view.antialias?.scale??1))view.resize();
}

class BeachAntialias{
 constructor(mode){
  this.mode=mode;
  this.scale=mode==='ssaa'?2:1;
  this.size=new Vector2();
  this.clearColor=new Color();
  this.pass=mode==='smaa'?new SMAAPass():new ShaderPass(mode==='fxaa'?FXAAShader:resolve4);
  this.pass.renderToScreen=true;
 }
 draw(renderer){
  if(renderer.getRenderTarget())return;
  const {x:w,y:h}=renderer.getDrawingBufferSize(this.size);
  if(!w||!h)return;
  if(this.texture?.image.width!==w||this.texture.image.height!==h){
   this.texture?.dispose();
   this.texture=new FramebufferTexture(w,h);
   this.texture.minFilter=this.texture.magFilter=LinearFilter;
   if(this.mode==='fxaa')this.pass.uniforms.resolution.value.set(1/w,1/h);
   this.pass.setSize(w,h);
  }
  renderer.copyFramebufferToTexture(this.texture);
  const clear=renderer.autoClear,alpha=renderer.getClearAlpha();
  renderer.getClearColor(this.clearColor);
  try{
   // SMAA discards non-edge pixels. Its two scratch buffers must be
   // cleared to zero even when a preceding transparency pass left clear off.
   renderer.autoClear=true;
   renderer.setClearColor(0,0);
   this.pass.render(renderer,null,this);
  }finally{
   renderer.setRenderTarget(null);
   renderer.setClearColor(this.clearColor,alpha);
   renderer.autoClear=clear;
  }
 }
 dispose(){this.texture?.dispose();this.pass.dispose();}
}
