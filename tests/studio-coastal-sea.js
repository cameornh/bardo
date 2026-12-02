import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {waveHeight} from '../src/asset-studio/wave-surface.js';

function checkLevels(view){
 const r=view.renderer,rt=new T.WebGLRenderTarget(64,1),scene=new T.Scene();
 const mat=new T.ShaderMaterial({uniforms:view.oceanView.uniforms,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:waveHeight+`void main(){float i=floor(gl_FragCoord.x);
   float h=elevation(vec2(-8.-.49*i,-45.-.22*i)),v=floor(clamp((h+4.)/8.,0.,1.)*65535.+.5);
   gl_FragColor=vec4(floor(v/256.)/255.,mod(v,256.)/255.,0.,1.);}`});
 const geo=new T.PlaneGeometry(2,2),mesh=new T.Mesh(geo,mat);mesh.frustumCulled=false;scene.add(mesh);
 r.setRenderTarget(rt);r.render(scene,view.camera);const data=new Uint8Array(256);r.readRenderTargetPixels(rt,0,0,64,1,data);
 let error=0;
 for(let i=0;i<64;i++)error=Math.max(error,Math.abs(8*(256*data[i*4]+data[i*4+1])/65535-4-view.sea.baseHeight(-8-.49*i,-45-.22*i)));
 r.setRenderTarget(null);rt.dispose();geo.dispose();mat.dispose();return error;
}

document.querySelector('#start').onclick=async function(){
 this.disabled=true;const original=StudioView.prototype.draw,results=document.createElement('section'),report=document.createElement('pre');
 results.id='results';let view;const errors=[];
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<120&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {renderer:r,sea,camera,garden}=view,land=garden.land,u=view.oceanView.uniforms,capture=view.oceanView.capture;
  r.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  const [x,,z]=land.transectViewpoints().nearshore.target;
  camera.position.set(x+9,2.1,z+4);view.controls.target.set(x-2,.0,z-3);view.controls.update();
  function climate(day,hour){
   land.setClimate({...land.climate,dayOfYear:day,solarHour:hour},view.groundSurface);
   view.applyClimate(land.climate,view.groundSurface);
  }
  function image(label){
   const fig=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
   img.src=r.domElement.toDataURL();img.alt=label;caption.textContent=label;fig.append(img,caption);results.append(fig);
  }
  function bulk(bloom){
   const saved=u.seaLife.value.x;u.seaLife.value.x=bloom;
   const target=capture.bulk,px=new Uint8Array(target.width*target.height*4),visible=view.oceanView.parcels.mesh.visible;
   view.oceanView.parcels.mesh.visible=false;r.setRenderTarget(target);r.autoClear=true;r.render(view.waterScene,camera);
   r.readRenderTargetPixels(target,0,0,target.width,target.height,px);r.setRenderTarget(null);
   view.oceanView.parcels.mesh.visible=visible;u.seaLife.value.x=saved;return px;
  }
  function bluePixels(){
   const a=bulk(u.seaLife.value.x),b=bulk(0);let count=0,max=0;
   for(let i=2;i<a.length;i+=4){const d=a[i]-b[i];if(d>3)count++;max=Math.max(max,d);}
   return {count,max};
  }
  // The calendar and the interactive surface are the production ones.
  let peak=1;const {bloomConcentration}=await import('../src/asset-studio/coastal-sea.js');
  for(let d=2;d<=365;d++)if(bloomConcentration(land.seed,d,22)>bloomConcentration(land.seed,peak,22))peak=d;
  climate(155,10);sea.setWind(8,55);
  for(let i=0;i<=108;i++)sea.sampleTime(i/12);
  original.call(view);image('Daylight · crossing swell, white tips and trailing foam');
  const levelError=checkLevels(view);
  climate(155,22);original.call(view);image('Ordinary night');const ordinary=bluePixels();
  climate(peak,22);original.call(view);image('Bloom night · breaking water');const surf=bluePixels();
  sea.setWind(0,55);sea.sampleTime(10);original.call(view);const quiet=bluePixels();
  sea.ripple(x,z,.23);sea.sampleTime(10.21);original.call(view);image('Calm bloom night · one local disturbance');const splash=bluePixels();
  const pass=!ordinary.count&&!quiet.count&&surf.count>30&&splash.count>0&&levelError<.012&&!errors.length&&!r.getContext().isContextLost();
  report.textContent=JSON.stringify({pass,seed:land.seed,dayOfYear:peak,ordinary,surf,quiet,splash,maximumHeightErrorMetres:levelError,errors},null,2);
 }catch(e){report.textContent=String(e.stack||e);}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=original;
  results.append(report);document.body.append(results);
 }
};
