import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {THERMAL_EDGE_TRACE_GLSL} from '../src/rtx-sand-lab/edge-mirage.js';

function differences(a,b,mask){
 let changed=0,max=0,samples=0;
 for(let i=0;i<a.length;i+=4){
  if(mask && !mask[i])continue;
  samples++;
  const d=Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]));
  if(d)changed++;max=Math.max(max,d);
 }
 return {samples,changed,max};
}

function checkRays(renderer,camera){
 const width=256,rt=new T.WebGLRenderTarget(width,1,{depthBuffer:false});
 const scene=new T.Scene(),u={uEdgeRayBudget:{value:16},uClock:{value:0},exposure:{value:0}};
 const material=new T.ShaderMaterial({glslVersion:T.GLSL3,uniforms:u,
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:`uniform float uClock,exposure;const float uScale=25.;const int uSandCount=0;
  vec2 sandRayInterval(vec3 o,vec3 d){return vec2(1e4,-1.);}float sandCellExit(vec3 p,vec3 d){return 1e4;}
  float opaque(vec3 p){return length(p)-1.;}
  ${THERMAL_EDGE_TRACE_GLSL}
  out vec4 color;
  void main(){float x=mix(.25,1.001,gl_FragCoord.x/256.);
   float hit=traceEdgeOpaque(vec3(x,0,4),vec3(0,0,-1),vec4(exposure));
   color=vec4(vec3(hit<9999.?1.:0.),1.);}`});
 const mesh=new T.Mesh(new T.PlaneGeometry(2,2),material);mesh.frustumCulled=false;scene.add(mesh);
 const hits=(heat,time)=>{
  u.exposure.value=heat;u.uClock.value=time;renderer.setRenderTarget(rt);renderer.render(scene,camera);
  const pixels=new Uint8Array(width*4);renderer.readRenderTargetPixels(rt,0,0,width,1,pixels);
  return pixels.filter((v,i)=>i%4===0&&v).length;
 };
 try{return {cold:hits(0,0),warm:hits(.4,0),hot:hits(1,0),later:Array.from({length:5},(_,t)=>hits(1,t+1))};}
 finally{renderer.setRenderTarget(null);rt.dispose();material.dispose();mesh.geometry.dispose();}
}

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,report=document.createElement('pre'),results=document.createElement('section');
 results.id='results';let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<120&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {camera,renderer:r}=view,land=view.garden.land,p=land.transectViewpoints().beach.target;
  const errors=[];r.debug.onShaderError=(gl,program,vs,fs)=>errors.push(gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs),gl.getProgramInfoLog(program));
  const align=d=>[p[0]+.422618*d,p[2]+.906308*d];
  const [x,z]=align(24),y=land.height(x,z)+1.6;
  camera.position.set(x,y,z);view.controls.target.set(x+90,y+1,z-25);view.controls.update();
  draw.call(view);
  const capture=view.oceanView.capture,{width:w,height:h}=capture.source;
  const target=new T.WebGLRenderTarget(w,h);
  function frame(temp,time,label){
   land.climate.airTemperature=temp;capture.heat.update(view,time);capture.u.uHeatTime.value=time;
   r.setRenderTarget(target);r.autoClear=true;r.render(capture.copyScene,camera);
   const pixels=new Uint8Array(w*h*4);r.readRenderTargetPixels(target,0,0,w,h,pixels);
   if(label){
    r.setRenderTarget(null);r.render(capture.copyScene,camera);
    const fig=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
    img.src=r.domElement.toDataURL();img.alt=label;caption.textContent=label;fig.append(img,caption);results.append(fig);
   }
   return pixels;
  }
  const t=100+performance.now()*.001;
  const cold=frame(-20,t),still=differences(cold,frame(-20,t+2));
  const hot=frame(42,t+4,'Warm sightline along the dunes'),later=frame(42,t+6),motion=differences(hot,later);
  const maskMaterial=new T.ShaderMaterial({uniforms:capture.u,vertexShader:capture.wetCopy.vertexShader,fragmentShader:`
   uniform vec2 viewport;uniform mat4 inverseProjection;uniform sampler2D bulkDepth,sceneDepth;
   void main(){vec2 uv=gl_FragCoord.xy/viewport;float z=min(texture2D(bulkDepth,uv).r,texture2D(sceneDepth,uv).r);
    vec4 p=inverseProjection*vec4(uv*2.-1.,z*2.-1.,1.);gl_FragColor=vec4(vec3(length(p.xyz/p.w)<10.?1.:0.),1.);}`});
  capture.copy.material=maskMaterial; r.setRenderTarget(target);r.render(capture.copyScene,camera);
  const mask=new Uint8Array(w*h*4);r.readRenderTargetPixels(target,0,0,w,h,mask);
  const near=differences(hot,later,mask);capture.copy.material=capture.heatCopy;maskMaterial.dispose();r.setRenderTarget(null);
  camera.position.x+=6;view.controls.target.x+=6;view.controls.update();draw.call(view);
  const moved=frame(42,t+8,'After moving six metres'),movedMotion=differences(moved,frame(42,t+10));
  const rays=checkRays(r,camera);
  const pass=!still.changed&&near.samples>0&&near.changed===0&&motion.changed>0&&movedMotion.changed>0&&rays.cold>rays.warm&&rays.warm>rays.hot&&new Set(rays.later).size>1&&!errors.length&&!r.getContext().isContextLost();
  report.textContent=JSON.stringify({pass,width:w,height:h,cold:still,near,hot:motion,moved:movedMotion,grazingRayHits:rays,errors},null,2);
  target.dispose();
 }catch(error){report.textContent=String(error.stack||error);}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
  results.prepend(report);document.body.append(results);
 }
};
