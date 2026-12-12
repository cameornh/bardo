import * as T from 'three';
import {PatchUnion} from '../src/asset-studio/patch-union.js';
import {smoothMinimum} from '../src/asset-studio/color-patches.js';
import {StudioView} from '../src/asset-studio/view.js';
import {startStudioApp} from '../src/asset-studio/main.js';

const $=id=>document.getElementById(id),panel=$('study');
function figure(parent,element,label){
 const f=document.createElement('figure'),cap=document.createElement('figcaption');
 cap.textContent=label;f.append(element,cap);parent.append(f);return element;
}
const w=248,h=178;
function bitmap(){
 const c=document.createElement('canvas');c.width=w;c.height=h;return c;
}
const source=figure($('shapes'),bitmap(),'Original pixels'),ideal=figure($('shapes'),bitmap(),'Analytic circle and rectangle SDF');
const result=figure($('shapes'),bitmap(),'Union from connected pixels');
const r=new T.WebGLRenderer({canvas:result,antialias:false,preserveDrawingBuffer:true});
r.setSize(w,h,false);
const union=new PatchUnion(),scene=new T.Scene(),camera=new T.Camera();
const tex=new T.CanvasTexture(source);tex.minFilter=tex.magFilter=T.NearestFilter;tex.generateMipmaps=false;
const mat=new T.ShaderMaterial({uniforms:{frame:{value:tex}},vertexShader:'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position,1.);}',
 fragmentShader:'varying vec2 v;uniform sampler2D frame;void main(){gl_FragColor=texture2D(frame,v);}',depthTest:false,depthWrite:false});
const tri=new T.Mesh(union.mesh.geometry,mat);tri.frustumCulled=false;scene.add(tri);
const gl=r.getContext(),after=new Uint8Array(4*w*h);
const bg=[17,25,36],blue=[104,145,178],gold=[211,157,92];
function drawShapes(kind,radius,tolerance=12){
 const inp=new ImageData(w,h),target=new ImageData(w,h),distance=new Float32Array(w*h);
 const cy=kind==='touching'?83:kind==='far'?12:55;
 const angle=(kind==='rotated'||kind==='rotatedBox') ? 0.43 : 0;
 const co=Math.cos(angle),si=Math.sin(angle);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const xx=124+co*(x-124)+si*(y-89),yy=89-si*(x-124)+co*(y-89);
  let a=Math.hypot(xx-82,yy-120)-39;const dx=Math.abs(xx-153)-41,dy=Math.abs(yy-cy)-26;
  let b=kind==='circle'?1e5:Math.hypot(Math.max(0,dx),Math.max(0,dy))+Math.min(0,Math.max(dx,dy));
  if(kind==='rotatedBox')a=1e5;
  if(kind==='slit'){a=x-116;b=128-x;}
  const joined=smoothMinimum(a,b,radius),inside=Math.min(a,b)<=0;
  let ink=kind==='colors'&&b<a?gold:blue;
  if(kind==='bands'&&a<b)ink=blue.map(channel=>channel+8*(Math.floor(x/12)%4));
  const i=4*(x+y*w);
  inp.data.set(inside?ink:bg,i);inp.data[i+3]=255;
  target.data.set(joined<=0?ink:bg,i);target.data[i+3]=255;distance[i/4]=joined;
 }
 source.getContext('2d').putImageData(inp,0,0);ideal.getContext('2d').putImageData(target,0,0);
 tex.needsUpdate=true;r.render(scene,camera);union.draw(r,{tolerance,radius});
 gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,after);
 let common=0,either=0,gained=0,expected=0,correctNeck=0,interior=0,stray=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=(y*w+x)*4,j=((h-y-1)*w+x)*4;
  const own=inp.data[i]>50,goal=target.data[i]>50;
  const red=after[j],green=after[j+1],blu=after[j+2];
  const distanceTo=c=>(red-c[0])**2+(green-c[1])**2+(blu-c[2])**2;
  const filled=distanceTo(bg)>Math.min(distanceTo(blue),distanceTo(gold));
  if(goal&&filled)common++;if(goal||filled)either++;
  if(!own&&filled)gained++;if(!own&&goal){expected++;if(filled)correctNeck++;}
  if(own&&[0,1,2].some(k=>inp.data[i+k]!==after[j+k]))interior++;
  if(filled&&distance[i/4]>1.6)stray++;
 }
 return {iou:common/Math.max(either,1),gained,expected,recall:correctNeck/Math.max(expected,1),interior,stray};
}
function runReference(){
 const rows=[];
 for(const kind of ['separate','touching','rotated','far','circle','rotatedBox','slit','colors']){
  const a=drawShapes(kind,44);
  const pass=a.iou>.99&&(a.expected?a.recall>.95:a.gained===0)&&a.interior===0&&a.stray===0;
  rows.push((pass?'PASS':'FAIL')+' '+kind+' '+(100*a.iou).toFixed(2)+'% mask overlap, '+a.gained+'/'+a.expected+' added pixels, '+a.interior+' interior changes, '+a.stray+' stray');
 }
 if(union.gpuExpansion){
  const cpu=union.patches.expand(),gpu=new Uint32Array(cpu.length);
  r.setRenderTarget(union.target);
  gl.readPixels(0,0,w,h,gl.RGBA_INTEGER,gl.UNSIGNED_INT,gpu);
  r.setRenderTarget(null);
  let errors=0;for(let i=0;i<gpu.length;i++)if(gpu[i]!==cpu[i])errors++;
  rows.push((errors?'FAIL':'PASS')+' GPU contour map · '+errors+' mismatched integers out of '+cpu.length);
 }else rows.push('CPU contour preparation fallback');
 const passed=rows.filter(line=>line.startsWith('PASS')).length;
 $('checks').querySelector('summary').textContent='Silhouette and GPU checks · '+passed+'/'+rows.length+' passed';
 $('check').textContent=rows.join('\n');
}
function refresh(){
 const radius=+$('radius').value,tolerance=+$('tolerance').value;
 $('value').textContent=radius+' px';$('tolValue').textContent=tolerance+' / 255';
 drawShapes($('shape').value,radius,tolerance);
 $('count').textContent=radius?new Set(union.patches.labels).size+' color patches':'';
}
runReference();refresh();$('shape').onchange=refresh;$('radius').oninput=refresh;$('tolerance').oninput=refresh;
$('beachRun').onclick=async function(){
 this.disabled=true;const draw=StudioView.prototype.draw,report=$('report'),gallery=$('beach');let view;
 try{
  report.textContent='Rendering Shell Island…';StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true,patchUnion:true});
  document.body.append(panel);
  for(let i=0;i<90&&!view;i++)await new Promise(requestAnimationFrame);
  const {renderer,camera,controls,garden,patchUnionSettings:settings}=view;
  const gl=renderer.getContext(),fence=new Uint8Array(4),costs=[[],[]],changes=[],topologyMs=[],resolveMs=[];
  settings.radius=18;view.beachDetail.automatic=false;view.beachDetail.distance=25;
  function snap(label){
   const img=new Image();img.src=renderer.domElement.toDataURL();img.alt=label;figure(gallery,img,label);
  }
  async function pair(name){
   for(let i=0;i<20;i++){draw.call(view);await new Promise(requestAnimationFrame);if(i>2&&!garden.reeds.canopy?.pending?.size)break;}
   const update=garden.update,frame=renderer.domElement,n=frame.width*frame.height;
   try{
    garden.update=()=>{};settings.radius=0;draw.call(view);
    snap(name+' · original');const original=new Uint8Array(4*n);
    gl.readPixels(0,0,frame.width,frame.height,gl.RGBA,gl.UNSIGNED_BYTE,original);
    settings.radius=18;
    const effect=view.patchUnion??=new PatchUnion();
    const build=effect.patches.build;
    effect.patches.build=function(...args){
     const start=performance.now();const result=build.apply(this,args);
     topologyMs.push(performance.now()-start);return result;
    };
    const start=performance.now();
    try{effect.draw(renderer,settings);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,fence);}
    finally{effect.patches.build=build;}
    resolveMs.push(performance.now()-start);
    snap(name+' · color patch union');const reshaped=new Uint8Array(4*n);
    gl.readPixels(0,0,frame.width,frame.height,gl.RGBA,gl.UNSIGNED_BYTE,reshaped);
    let changed=0;for(let i=0;i<4*n;i+=4){if([0,1,2].some(k=>original[i+k]!==reshaped[i+k]))changed++;}
    changes.push((100*changed/n).toFixed(1)+'%');
    for(let i=0;i<3;i++){
     camera.position.x+=.10;controls.target.x+=.10;controls.update();
     for(const on of [i%2,1-i%2]){
      settings.radius=on?18:0;gl.finish();const t=performance.now();draw.call(view);
      gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,fence);costs[on].push(performance.now()-t);
     }
    }
    if(changed===0||gl.isContextLost())throw Error('No silhouette changes or lost WebGL context');
   }finally{garden.update=update;settings.radius=18;}
  }
  camera.position.set(-8,9,-18);controls.target.set(18,2,29);controls.update();await pair('Swale and backdune');
  const wash=document.querySelector('#studio-transect');wash.value='wash';wash.dispatchEvent(new Event('change'));await pair('Wash line');
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)].toFixed(1);
  report.textContent='PASS · changed '+changes.join(' / ')+' of displayed pixels · CPU connected components, '+(view.patchUnion.gpuExpansion?'GPU':'CPU')+' contour preparation, WebGL2 distance fields · median frozen full-frame off / on '+costs.map(median).join(' / ')+' ms at '+renderer.domElement.width+' × '+renderer.domElement.height+' · isolated pass '+resolveMs.map(v=>v.toFixed(1)).join(' / ')+' ms, including CPU labeling and runs '+topologyMs.map(v=>v.toFixed(1)).join(' / ')+' ms';
 }catch(e){document.body.append(panel);report.textContent='FAIL · '+(e.stack??e);}
 finally{if(view)window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;}
};
