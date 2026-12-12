import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

const params=new URLSearchParams(location.search);
const report=document.querySelector('#playback-results');
const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const $=name=>document.getElementById('studio-'+name);
// Compare both GPU paths against the same pre-paint beach pixels, outside
// the timing window. Raw texel copies preserve display encoding and depth.
function comparePatch(view){
 const renderer=view.renderer,gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
 const source=new T.FramebufferTexture(w,h);
 const material=new T.RawShaderMaterial({glslVersion:T.GLSL3,uniforms:{source:{value:source}},
  vertexShader:'in vec3 position;void main(){gl_Position=vec4(position,1.);}',
  fragmentShader:'precision highp float;uniform sampler2D source;out vec4 ink;void main(){ink=texelFetch(source,ivec2(gl_FragCoord.xy),0);}',
  depthWrite:false,depthTest:false,blending:T.NoBlending});
 const union=view.patchUnion,copy=new T.Mesh(union.geometry,material);copy.frustumCulled=false;
 const read=()=>{const p=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,p);return p;};
 const original=union.draw,clear=renderer.autoClear;
 let result;
 union.draw=function(r,settings){
  r.copyFramebufferToTexture(source);
  original.call(this,r,{...settings,localSubpixel:false});const reference=read();
  r.autoClear=false;r.render(copy,this.camera);
  original.call(this,r,{...settings,localSubpixel:true});const fast=read();
  let total=0,above=0,maximum=0;
  for(let i=0;i<fast.length;i+=4){
   let peak=0;
   for(let j=0;j<3;j++){const error=Math.abs(fast[i+j]-reference[i+j]);total+=error;peak=Math.max(peak,error);}
   maximum=Math.max(maximum,peak);if(peak>3)above++;
  }
  result='Patch comparison · mean absolute RGB error '+(total/(3*w*h)).toFixed(3)+'/255 · '+(100*above/(w*h)).toFixed(2)+'% pixels differ by >3/255 · max '+maximum+'/255';
 };
 try{view.draw();return result;}finally{union.draw=original;renderer.autoClear=clear;material.dispose();source.dispose();}
}
async function measure(){
 document.querySelector('#run').disabled=true;
 const errors=[];
 let view,frames=0,spans={},active=false,gl,timer,queries=[],nested=false;
 const draw=StudioView.prototype.draw;
 const log=s=>{report.textContent+=s+'\n';};
 const instrument=(object,key,name)=>{
  if(!object?.[key])return;
  const prior=object[key];
  object[key]=function(...args){
   if(!active)return prior.apply(this,args);
   const t=performance.now(),gpu=timer&&!params.has('passes')&&!nested&&queries.length<240&&['union','finish','water','bounce','garden'].includes(name);
   if(gpu){nested=true;const q=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,q);queries.push([name,q]);}
   try{return prior.apply(this,args);}finally{
    if(gpu){gl.endQuery(timer.TIME_ELAPSED_EXT);nested=false;}
    spans[name]=(spans[name]??0)+performance.now()-t;
   }
  };
 };
 StudioView.prototype.draw=function(...args){
  view=this;
  const t=performance.now();draw.apply(this,args);if(active)spans.draw=(spans.draw??0)+performance.now()-t;
  frames++;
 };
 try{
  const url=new URL(location.href);url.searchParams.set('test','wetland');url.searchParams.set('seed','2187');
  history.replaceState(null,'',url);
  await startStudioApp();
  document.body.append(report);
  $('lod').value=200;$('lod').dispatchEvent(new Event('input'));
  $('play').click();
  const timeout=performance.now()+150000;
  while(!view?.activePhysics){if(performance.now()>timeout)throw Error('Physics did not start');await frame();}
  gl=view.renderer.getContext();const info=gl.getExtension('WEBGL_debug_renderer_info');
  if(params.has('resolution')){const control=$('resolution');control.value=params.get('resolution');control.dispatchEvent(new Event('input'));await new Promise(r=>setTimeout(r,500));}
  if(params.has('profile'))timer=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  log([view.canvas.width+' × '+view.canvas.height,$('lod').value+'% LOD',info&&gl.getParameter(info.UNMASKED_RENDERER_WEBGL)].join(' · '));
  if(params.has('profile'))for(const [object,key,name] of [[view.garden.fauna,'advance','animals'],[view.garden.ecology,'advanceRealSeconds','ecology'],[view.patchUnion,'draw','union'],[view.painterlyFinish,'draw','finish'],
   [view.oceanView.capture,'render','water'],[view.garden.reeds,'update','crowns'],[view.garden.fauna,'update','models'],
   [view,'applyPhysics','apply'],[view,'applyClimate','climate'],[view.shadows,'update','shadow'],[view.paintView,'update','paintUpdate'],[view.surfaceBounce,'finish','bounce'],[view.garden,'update','garden'],[view.activePhysics,'advance','physics']])instrument(object,key,name);
  if(params.has('passes')&&timer){
   const renderer=view.renderer,render=renderer.render;
   renderer.render=function(scene,cam){
    if(!active||queries.length>=600)return render.call(this,scene,cam);
    const cap=view.oceanView.capture,reed=view.garden.reeds;
    let label;
    if(scene===view.scene)label='land and sky';
    else if(scene===view.waterScene)label='water surface';
    else if(scene===reed.group)label='vegetation '+(cam===cap.camera?'mirror':reed.uniforms.reedWaterSide.value<0?'under':'above')+' '+(scene.children.find(o=>o.visible)?.material.defines?.REED_RANGE_ONLY?'depth':'color');
    else if(scene===reed.transparency.projection?.scene)label='vegetation projection';
    else if(scene===cap.copyScene)label='water composite';
    else if(scene===view.assetScene)label='placed';
    else if(cam.isOrthographicCamera)label='shadow';
    else return render.call(this,scene,cam);
    const q=gl.createQuery();gl.beginQuery(timer.TIME_ELAPSED_EXT,q);queries.push([label,q]);
    try{return render.call(this,scene,cam);}finally{gl.endQuery(timer.TIME_ELAPSED_EXT);}
   };
  }
  for(const preset of (params.get('views')||'wildlife,foredune,swale,nearshore').split(',')){
   const sel=$('transect');
   sel.value=preset;if(!sel.value)throw Error('Unknown transect '+preset);
   sel.dispatchEvent(new Event('change'));
   const warm=performance.now();
   while(performance.now()-warm<4500)await frame();
   const start=performance.now(),sim=view.activePhysics.time,first=frames;
   let previous=start,seen=frames;const intervals=[];
   spans={};active=true;
   while(performance.now()-start<6500||frames-first<12){
    if(performance.now()-start>45000||view.failed||gl.isContextLost())throw Error('Rendering stalled');
    await frame();
    const now=performance.now();
    if(frames!==seen){intervals.push(now-previous);previous=now;seen=frames;}
   }
   active=false;
   const elapsed=(performance.now()-start)/1000,count=frames-first,advanced=view.activePhysics.time-sim;
   intervals.sort((a,b)=>a-b);
   const gpu={};
   for(const [name,q] of queries){
    if(!gl.getParameter(timer.GPU_DISJOINT_EXT)&&gl.getQueryParameter(q,gl.QUERY_RESULT_AVAILABLE)){
     const t=gpu[name]??=[0,0];t[0]+=gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6;t[1]++;
    }
    gl.deleteQuery(q);
   }queries=[];
   log(preset+'  '+(count/elapsed).toFixed(1)+' FPS  '+(advanced/elapsed).toFixed(2)+'× physics  p95 '+Math.round(intervals[Math.ceil(.95*intervals.length)-1])+' ms  '+count+' frames  '+Object.entries(spans).map(([k,v])=>k+' '+(v/count).toFixed(1)).join('  '));
   if(timer)log('GPU ms '+Object.entries(gpu).map(([name,t])=>name+' '+(t[0]/t[1]).toFixed(1)).join(' · '));
  }
  if(params.has('compare'))log(comparePatch(view));
  if(gl.getError()||gl.isContextLost())errors.push('WebGL error or context loss');
  log(errors.length?errors.join('\n'):'Complete');
 }catch(e){log('Failed · '+e.message);}
 finally{StudioView.prototype.draw=draw;if(view){document.body.append(report);window.dispatchEvent(new Event('pagehide'));}}
}
document.querySelector('#run').onclick=measure;
if(params.has('run'))measure();
