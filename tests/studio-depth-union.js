import * as T from 'three';
import {SceneDepthUnion,smoothUnionDistance} from '../src/asset-studio/scene-depth-union.js';
import {StudioView} from '../src/asset-studio/view.js';
import {startStudioApp} from '../src/asset-studio/main.js';

function opticalBench(){
 const r=new T.WebGLRenderer({antialias:false});
 r.setSize(96,64);r.outputColorSpace=T.LinearSRGBColorSpace;
 const camera=new T.PerspectiveCamera(48,1.5,.1,1000);
 const union=new SceneDepthUnion(r),u={mode:{value:0},shift:{value:0},angle:{value:0}};
 const material=new T.ShaderMaterial({uniforms:u,depthFunc:T.AlwaysDepth,
  vertexShader:'void main(){gl_Position=vec4(position,1.);}',
  fragmentShader:`
   uniform int mode;uniform float shift,angle;
   void main(){
    vec2 p=gl_FragCoord.xy-vec2(48.5+shift,32.5);
    p=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p;
    float a=length((p-vec2(-5.5,0.))/vec2(4.,3.)),b=length((p-vec2(5.5,0.))/vec2(4.,3.));
    if(mode==7){a=length((p-vec2(-10.,0.))/vec2(4.,3.));b=length((p-vec2(10.,0.))/vec2(4.,3.));}
    float shape=min(a,b),z=80.,color=.18;
    if(shape<1.){z=(mode==1&&b<a)?40.:20.;color=.72;}
    if(mode==2&&abs(p.x)<1.){z=5.;color=.26;}
    if(mode==3)z=20.;
    if(mode==4||mode==5){
     z=mode==4?60.:2.;color=.2+.5*(1.-smoothstep(1.,8.,length(p)));
    }
    if(mode==6){z=1000.;color=.31;}
    gl_FragDepth=(1.-.1/z)/(1.-.1/1000.);
    gl_FragColor=vec4(vec3(color),1.);
   }`});
 const marks=new T.Mesh(union.mesh.geometry,material);
 marks.frustumCulled=false;
 const gl=r.getContext(),px=new Uint8Array(4);
 const sample=(x,y)=>{gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);return px[0];};
 const settings={strength:1,radius:5,depth:1,definition:0};
 function render(mode,shift=0,x=0){
  u.mode.value=mode;u.shift.value=shift;
  union.begin(r);r.render(marks,camera);r.setRenderTarget(null);union.finish(r,camera,settings);
  return sample(48+x+shift,32);
 }
 const within=(name,value,target,tolerance=2)=>{
  if(Math.abs(value-target)>tolerance)throw Error(name+' measured '+value+', expected '+target+' ± '+tolerance);
 };
 try{
  // Both half-radius samples are inside the tips. The interpolated crossing
  // is at R/4 on each side. Compare framebuffer coverage to the CPU smooth min.
  const d=smoothUnionDistance(1.25,1.25,2.55*5);
  const t=Math.min(1,Math.max(0,(d+.75)/1.5)),coverage=1-t*t*(3-2*t);
  const joined=render(0);
  within('matched-depth join',joined,255*(.18+coverage*.54));
  within('separate depth layers',render(1),.18*255);
  within('foreground occluder',render(2),.26*255);
  within('gap wider than the footprint',render(7),.18*255);
  within('coplanar terrain marks',render(3),.72*255);
  for(const shift of [-13,-2,1,9])within('translated join',render(0,shift),joined);
  for(let i=0;i<16;i++){
   u.angle.value=Math.PI*i/16;
   const rotated=render(0);
   if(rotated<joined-20)throw Error('Rotation at '+Math.round(180*i/16)+'°: '+joined+' → '+rotated);
   within('rotated disconnected layers',render(1),.18*255);
  }
  u.angle.value=0;
  settings.strength=0;
  const distant=render(4,0,2),near=render(5,0,2);
  settings.definition=1;
  const defined=render(4,0,2);
  if(defined<=distant+2)throw Error('Distant edge did not tighten: '+distant+' → '+defined);
  within('near pigment',render(5,0,2),near);
  within('flat sky',render(6),.31*255);
  if(gl.getError()||gl.isContextLost())throw Error('GPU error on image bench');
  return 'GPU / CPU join '+joined+' / '+Math.round(255*(.18+coverage*.54))+' · separate layers, foreground, terrain, sky, pan and rotation passed · far shoulder '+distant+' → '+defined+' / 255';
 }finally{material.dispose();union.dispose();r.dispose();r.forceContextLoss();}
}

document.querySelector('#run').onclick=async function(){
 this.disabled=true;
 const panel=document.querySelector('#comparison'),report=document.querySelector('#report'),pairs=document.querySelector('#pairs');
 const draw=StudioView.prototype.draw;let view;
 try{
  const optics=opticalBench();
  report.textContent=optics+'\nLoading Shell Island…';
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true,sceneUnion:true});
  document.body.append(panel);
  for(let i=0;i<150&&!view;i++)await new Promise(requestAnimationFrame);
  const {garden,renderer,camera,controls}=view;
  const errors=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  view.beachDetail.automatic=false;view.beachDetail.distance=25;
  const saved={...view.sceneUnionSettings},gl=renderer.getContext(),fence=new Uint8Array(4),timings=[[],[]];
  const motion=[[],[]];let neutralError=0;
  const check=()=>{
   if(errors.some(Boolean)||gl.isContextLost())throw Error(errors.filter(Boolean).join('\n')||'Graphics context lost');
  };
  const set=on=>Object.assign(view.sceneUnionSettings,saved,on?{}:{strength:0,definition:0});
  const pose=(x,y,z,tx,ty,tz)=>{
   camera.position.set(x,y,z);controls.target.set(tx,ty,tz);controls.update();
  };
  const image=(label)=>{
   const fig=document.createElement('figure'),img=new Image(),cap=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();img.alt=cap.textContent=label;fig.append(img,cap);pairs.append(fig);
  };
  const pixels=()=>{
   const {width,height}=renderer.domElement,bytes=new Uint8Array(4*width*height);
   gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;
  };
  async function pair(label,pan=false){
   for(let i=0;i<18;i++){
    draw.call(view);await new Promise(requestAnimationFrame);
    if(i>2&&!garden.reeds.canopy?.pending?.size)break;
   }
   const update=garden.update;
   let changed=0;
   try{
    garden.update=()=>{};
    set(false);draw.call(view);const raw=pixels();image(label+' · off');
    set(true);view.sceneUnionSettings.compare=true;draw.call(view);const split=pixels();
    // Well clear of the split, compare the neutral route with the direct canvas
    // route after the existing contour finish. Catch accidental double grading.
    const width=renderer.domElement.width;let total=0,samples=0;
    for(let i=0;i<raw.length;i+=4){
     if(i/4%width>width*.44)continue;
     total+=Math.abs(raw[i]-split[i])+Math.abs(raw[i+1]-split[i+1])+Math.abs(raw[i+2]-split[i+2]);samples+=3;
    }
    neutralError=Math.max(neutralError,total/samples);
    if(neutralError>2)throw Error(label+' neutral route color drift '+neutralError.toFixed(2)+'/255');
    view.sceneUnionSettings.compare=false;draw.call(view);const after=pixels();image(label+' · on');
    for(let i=0;i<raw.length;i+=4){
     if(Math.max(...[0,1,2].map(k=>Math.abs(raw[i+k]-after[i+k])))>=5)changed++;
    }
    if(changed<15)throw Error(label+' had only '+changed+' changed pixels');
    if(pan){
     for(let i=0;i<8;i++){
      camera.position.x+=.12;controls.target.x+=.12;controls.update();
      for(const on of [i%2,1-i%2]){
       set(on);gl.finish();const t=performance.now();
       draw.call(view);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,fence);
       timings[on].push(performance.now()-t);
       motion[on].push(renderer.domElement.toDataURL());
      }
     }
    }
    check();
   }finally{garden.update=update;set(true);}
   return changed;
  }
  pose(-8,9,-18,18,2,29);const swale=await pair('Swale and backdune',true);
  const panSize=renderer.domElement.width+' × '+renderer.domElement.height;
  pose(-12,2,-14,21,3,30);const low=await pair('Grazing view');
  const transect=document.querySelector('#studio-transect');
  transect.value='wash';transect.dispatchEvent(new Event('change'));
  view.beachDetail.scale=.65;view.resize();view.indirectOptics=false;
  const wash=await pair('Wash line · 65% resolution, bounce off');
  const playback=document.createElement('button');
  playback.textContent='Replay camera pan';panel.insertBefore(playback,report);
  playback.onclick=()=>{
   playback.disabled=true;const images=pairs.querySelectorAll('img');
   const previous=[images[0].src,images[1].src];let frame=0;
   const timer=setInterval(()=>{
    const phase=frame%14,index=phase>7?14-phase:phase;
    for(let side=0;side<2;side++)images[side].src=motion[side][index];
    if(++frame===29){
     clearInterval(timer);images[0].src=previous[0];images[1].src=previous[1];playback.disabled=false;
    }
   },125);
  };
  const cost=timings.map(ts=>ts.sort((a,b)=>a-b)[4].toFixed(1)).join(' / ');
  report.textContent='PASS · '+optics+'\nShell Island at 25% LOD · changed ≥5/255: '+swale+', '+low+', '+wash+' pixels · neutral bypass mean error ≤'+neutralError.toFixed(2)+'/255 · 8-step pan, median GPU-fenced full frame off / on '+cost+' ms at '+panSize;
 }catch(e){document.body.append(panel);report.textContent='FAIL · '+(e.stack??e);}
 finally{if(view)window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;}
};
