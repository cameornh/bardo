import * as T from 'three';
import {PainterlyFinish} from '../src/asset-studio/painterly-finish.js';
import {GpuPatchUnion} from '../src/asset-studio/gpu-patch-union.js';
import {PatchUnion} from '../src/asset-studio/patch-union.js';
import {StudioView} from '../src/asset-studio/view.js';
import {startStudioApp} from '../src/asset-studio/main.js';

const $=id=>document.getElementById(id),panel=$('study');
const off={anisotropy:0,flowRadius:6,kuwahara:0,sectorRadius:3,brush:0,brushSize:9};
function referenceChecks(){
 const w=96,h=72,r=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true});
 r.setSize(w,h,false);
 const errors=[],lines=[];
 r.debug.onShaderError=(gl,program,vs,fs)=>errors.push(gl.getProgramInfoLog(program),gl.getShaderInfoLog(vs),gl.getShaderInfoLog(fs));
 function check(name,ok,detail){lines.push((ok?'PASS':'FAIL')+' '+name+' · '+detail);}
 const camera=new T.PerspectiveCamera(55,w/h,.1,500);
 camera.updateMatrixWorld();
 const gpu=new GpuPatchUnion(),cpu=new PatchUnion(),finish=new PainterlyFinish(),gl=r.getContext();
 const data=new Uint8Array(w*h*4),tex=new T.DataTexture(data,w,h);
 const depth=new T.WebGLRenderTarget(w,h,{depthTexture:new T.DepthTexture(w,h,T.UnsignedIntType)});
 const material=new T.ShaderMaterial({uniforms:{image:{value:tex},split:{value:true},dim:{value:new T.Vector2(w,h)}},
  vertexShader:'void main(){gl_Position=vec4(position,1.);}',
  fragmentShader:`uniform sampler2D image;uniform bool split;uniform vec2 dim;
   void main(){vec2 p=gl_FragCoord.xy/dim;gl_FragColor=texture2D(image,p);
   float z=split&&p.x<.5?3.:55.;gl_FragDepth=(1.-.1/z)/(1.-.1/500.);}`,
  depthTest:true,depthFunc:T.AlwaysDepth,depthWrite:true,toneMapped:false});
 const mesh=new T.Mesh(cpu.mesh.geometry,material);mesh.frustumCulled=false;
 function pixels(){const out=new Uint8Array(data.length);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,out);return out;}
 function different(a,b){let n=0;for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2])n++;return n;}
 function input(fn){for(let y=0,p=0;y<h;y++)for(let x=0;x<w;x++,p+=4){data.set(fn(x,y),p);data[p+3]=255;}tex.needsUpdate=true;}
 function render(){r.setRenderTarget(null);r.render(mesh,camera);}
 function apply(settings,split=true){material.uniforms.split.value=split;r.setRenderTarget(depth);r.render(mesh,camera);render();
  finish.draw(r,camera,{...off,...settings},depth.depthTexture);return pixels();}
 function unionCheck(name,tolerance){
  render();cpu.draw(r,{radius:25,tolerance});const expected=pixels();
  render();gpu.draw(r,{radius:25,tolerance});const actual=pixels();
  const map=new Uint32Array(data.length);r.setRenderTarget(gpu.rowMap);
  gl.readPixels(0,0,w,h,gl.RGBA_INTEGER,gl.UNSIGNED_INT,map);r.setRenderTarget(null);
  const ref=cpu.patches.expand(),owners=new Map([[0,0]]),referenceIds=new Set(ref.filter((v,i)=>i%4===0));let errors=0;
  for(let i=0;i<map.length;i+=4)owners.set(map[i],ref[i]);
  for(let i=0;i<map.length;i+=4)if(owners.get(map[i])!==ref[i]||owners.get(map[i+1])!==ref[i+1]||map[i+2]!==ref[i+2]||map[i+3]!==ref[i+3])errors++;
  const changes=different(expected,actual);
  check(name,!errors&&!changes&&owners.size===referenceIds.size+1,errors+' contour mismatches, '+changes+' output pixel mismatches');
 }
 try{
  input((x,y)=>Math.hypot(x-33,y-24)<19||x>48&&x<78&&y>40&&y<60?[91,137,163]:[22,29,41]);
  unionCheck('Circle and rectangle',12);
  input((x,y)=>[(y%4===0||(y%4===1&&x===(y%8===1?0:w-1))||y%4===2||x%11===0)?40:115,80+(x%10)*2,55]);
  unionCheck('Thin paths and transitive colors',2);
  input((x,y)=>[40+85*Number((x*37+y*11+(x%13)*(y%7))%5<3)+(x%3),77,44]);
  unionCheck('Disconnected islands and narrow connections',3);
  // Exercise integer-only counting even on machines supporting float blending.
  gpu.freeTargets();gpu.image=null;
  const hasExtension=r.extensions.has;
  r.extensions.has=function(name){return name==='EXT_float_blend'?false:hasExtension.call(this,name);};
  try{unionCheck('Portable GPU area counts',2);}finally{r.extensions.has=hasExtension;}
  input((x,y)=>{const j=((x*17+y*31+x*y*3)%31)-15;return x<w/2?[155+j,66+j,31+j]:[35+j,80+j,162+j];});
  render();const original=pixels();
  check('All strengths zero',!different(original,apply({})),'identity');
  const flow=apply({anisotropy:100}),kuw=apply({kuwahara:100}),oil=apply({brush:100}),repeat=apply({brush:100}),flat=apply({brush:100},false);
  let error=0,intra=0,smoothed=0,leaks=0;
  for(let y=4;y<h-4;y++)for(let x=4;x<w-4;x++){
   const p=4*(x+y*w),sums=[0,0,0];let total=0;
   for(const sy of [-1,1])for(const sx of [-1,1]){
    const m=[0,0,0],v=[0,0,0];
    for(let j=0;j<=3;j++)for(let i=0;i<=3;i++)for(let k=0;k<3;k++){
     const c=original[4*(x+sx*i+(y+sy*j)*w)+k]/255;m[k]+=c/16;v[k]+=c*c/16;
    }
    const variance=v.reduce((a,e,k)=>a+Math.max(0,e-m[k]*m[k]),0),weight=1/(1+(1800*variance)**2);
    total+=weight;for(let k=0;k<3;k++)sums[k]+=m[k]*weight;
   }
   for(let k=0;k<3;k++)error=Math.max(error,Math.abs(Math.round(255*sums[k]/total)-kuw[p+k]));
   if(x<w/2-1||x>w/2){intra+=Math.abs(original[p]-original[p-4]);smoothed+=Math.abs(flow[p]-flow[p-4]);}
   if(x<w/2?oil[p]<oil[p+2]:oil[p]>oil[p+2])leaks++;
  }
  check('Anisotropic smoothing',smoothed<intra,'interior variation '+(smoothed/intra*100).toFixed(1)+'% of input');
  check('Kuwahara versus CPU kernel',error<=1,'maximum channel error '+error+'/255');
  const moved=different(flat,oil);
  check('Oil strokes respond to depth',moved>100&&leaks===0,moved+' pixels respond, '+leaks+' cross-silhouette pigment leaks');
  check('Oil strokes at rest',!different(repeat,oil)&&different(oil,original)>100,'repeat-frame differences '+different(repeat,oil));
  const stacked=apply({anisotropy:100,kuwahara:100,brush:100});
  check('Stacked passes',different(stacked,oil)>100&&different(stacked,kuw)>100,'distinct from individual passes');
  const err=gl.getError();check('WebGL programs',!errors.length&&err===0,errors.filter(Boolean).join('\n')||'GL error '+err);
 }finally{$('checks').textContent=lines.join('\n');gpu.dispose();cpu.dispose();finish.dispose();depth.dispose();material.dispose();tex.dispose();r.dispose();}
}
try{referenceChecks();}catch(e){$('checks').textContent+='\nFAIL '+e.stack;}

$('compare').onclick=async function(){
 this.disabled=true;const report=$('report'),gallery=$('gallery'),draw=StudioView.prototype.draw;let view;
 try{
  report.textContent='Loading Shell Island…';StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true,patchUnion:true,painterly:true});
  document.body.append(panel);
  for(let i=0;i<100&&!view;i++)await new Promise(requestAnimationFrame);
  const {renderer,camera,controls,garden}=view,gl=renderer.getContext();
  $('studio-full-pause').click();view.beachDetail.automatic=false;view.beachDetail.distance=25;
  const originalBounce=view.indirectOptics;view.indirectOptics=true;
  camera.position.set(-8,9,-18);controls.target.set(18,2,29);controls.update();
  view.patchUnionSettings.radius=0;
  for(let i=0;i<20;i++){draw.call(view);await new Promise(requestAnimationFrame);if(i>3&&!garden.reeds.canopy?.pending?.size)break;}
  const fence=new Uint8Array(4);
  const combined={anisotropy:60,kuwahara:65,sectorRadius:5,brush:90};
  const modes=[['Original',{}],['Anisotropic smoothing',{anisotropy:100,flowRadius:9}],['Kuwahara',{kuwahara:100,sectorRadius:6}],
   ['Depth-guided oil paint',{brush:100,brushSize:12}],['All three',combined],['Color patch union and all three',combined,18]];
  const frame=renderer.domElement,gardenUpdate=garden.update;
  const costs=modes.map(()=>[]),captions=[];
  function mode(index){
   const [,settings,radius=0]=modes[index];Object.assign(view.painterlySettings,off,settings);view.patchUnionSettings.radius=radius;
   draw.call(view);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,fence);
  }
  try{
   garden.update=()=>{};
   for(let i=0;i<modes.length;i++){
    const name=modes[i][0];report.textContent='Rendering '+name+'…';await new Promise(requestAnimationFrame);
    mode(i);
    const img=new Image();img.src=frame.toDataURL();img.alt=name;
    const fig=document.createElement('figure'),caption=document.createElement('figcaption');
    caption.textContent=name;captions.push(caption);fig.append(img,caption);gallery.append(fig);
   }
   report.textContent='Measuring full frames…';
   for(let round=0;round<5;round++){
    await new Promise(requestAnimationFrame);
    for(let j=0;j<modes.length;j++){
     const i=(round+j)%modes.length;mode(i);
     const t=performance.now();mode(i);costs[i].push(performance.now()-t);
    }
   }
   costs.forEach((times,i)=>{captions[i].textContent+=' · '+times.sort((a,b)=>a-b)[2].toFixed(1)+' ms';});
   // Compare the same frozen display samples at beach resolution. CPU readback
   // is confined to this test. Both union implementations read the same input.
   mode(0);
   const raw=new Uint8Array(4*frame.width*frame.height),painted=new Uint8Array(raw.length);
   const capture=pixels=>gl.readPixels(0,0,frame.width,frame.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
   const source=new T.FramebufferTexture(frame.width,frame.height);
   renderer.copyFramebufferToTexture(source);
   const reference=new PatchUnion(),comparisonUnion=new GpuPatchUnion();
   const restore=new T.Mesh(reference.mesh.geometry,new T.ShaderMaterial({
    uniforms:{source:{value:source}},toneMapped:false,depthTest:false,depthWrite:false,
    vertexShader:'void main(){gl_Position=vec4(position,1.);}',
    fragmentShader:'uniform sampler2D source;void main(){gl_FragColor=texelFetch(source,ivec2(gl_FragCoord.xy),0);}'
   }));
   restore.frustumCulled=false;
   let mismatched=0;
   try{
    const settings={radius:18,tolerance:12};
    reference.draw(renderer,settings);capture(raw);
    renderer.render(restore,camera);comparisonUnion.draw(renderer,settings);capture(painted);
    for(let k=0;k<raw.length;k+=4)if(raw[k]!==painted[k]||raw[k+1]!==painted[k+1]||raw[k+2]!==painted[k+2])mismatched++;
   }finally{source.dispose();restore.material.dispose();reference.dispose();comparisonUnion.dispose();}
   view.indirectOptics=false;
   mode(0);capture(raw);
   Object.assign(view.painterlySettings,off,{brush:.001});draw.call(view);capture(painted);
   let neutralError=0;
   for(let i=0;i<raw.length;i++)if(i%4!==3)neutralError+=Math.abs(raw[i]-painted[i]);
   neutralError/=3*frame.width*frame.height;
   mode(3);capture(painted);
   let changed=0;for(let k=0;k<raw.length;k+=4)if(Math.abs(raw[k]-painted[k])>2)changed++;
   if(!changed||!view.painterlyFinish?.frame?.depthTexture)throw Error('Missing independent scene depth');
   report.textContent=frame.width+' × '+frame.height+' · median of five interleaved, synchronized full-scene draws per setting · WebGL2';
   report.textContent+='\n'+(mismatched?'FAIL':'PASS')+' beach union matches CPU reference · '+mismatched+' differing pixels';
   report.textContent+='\n'+(neutralError<=1?'PASS':'FAIL')+' independent scene depth · neutral mean error '+neutralError.toFixed(2)+'/255 · oil paint changed '+changed+' pixels with bounce disabled';
   if(gl.isContextLost()||gl.getError())throw Error('WebGL error during beach comparison');
  }finally{garden.update=gardenUpdate;view.indirectOptics=originalBounce;}
 }catch(e){document.body.append(panel);report.textContent='FAIL '+e.stack;}
 finally{if(view)window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;}
};
