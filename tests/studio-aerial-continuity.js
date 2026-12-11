import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {DataUtils,HalfFloatType} from 'three';

document.querySelector('button').onclick=async function(){
 this.disabled=true;
 const report=document.querySelector('#report'),cases=document.querySelector('#compares');
 const draw=StudioView.prototype.draw;
 let view;
 StudioView.prototype.draw=function(){view=this;};
 try{
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  document.body.append(report,cases);
  for(let i=0;i<180&&!view;i++)await new Promise(requestAnimationFrame);
  const {garden,camera,controls,renderer}=view;
  const {weather,clouds,reeds,land}=garden;
  const errors=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  view.beachDetail.automatic=false;view.beachDetail.distance=25;
  const c={...land.climate,solarHour:6.4,dayOfYear:77,cloudCover:0};
  function climate(hour,cover){
   for(const [key,value] of Object.entries({dayOfYear:77,solarHour:hour,cloudCover:cover})){
    const field=document.querySelector('#studio-climate-'+key);
    field.value=value;field.dispatchEvent(new Event('input'));field.dispatchEvent(new Event('change'));
   }
   Object.assign(c,land.climate);
   if(c.solarHour!==hour||c.cloudCover!==cover||c.dayOfYear!==77)throw Error('Climate controls did not apply');
  }
  function pose(x,y,z,tx,ty,tz){
   camera.position.set(x,y,z);controls.target.set(tx,ty,tz);controls.update();
  }
  const buffer=document.createElement('canvas'),ctx=buffer.getContext('2d',{willReadFrequently:true});
  function capture(label){
   draw.call(view);
   if(errors.length)throw Error(errors.filter(Boolean).join(' '));
   const active=garden.airClimate.climate;
   if(active.solarHour!==c.solarHour||active.cloudCover!==c.cloudCover)throw Error('Scene climate changed during capture');
   const img=new Image(),fig=document.createElement('figure'),cap=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();img.alt=label;
   cap.textContent=label+' · sun '+garden.airClimate.solar.elevationDeg.toFixed(1)+'°';fig.append(img,cap);cases.append(fig);
   buffer.width=renderer.domElement.width;buffer.height=renderer.domElement.height;
   ctx.drawImage(renderer.domElement,0,0);
   return ctx.getImageData(0,0,buffer.width,buffer.height).data;
  }
  const changed=(a,b)=>{
   let count=0;
   for(let i=0;i<a.length;i+=4)if(Math.max(...[0,1,2].map(k=>Math.abs(a[i+k]-b[i+k])))>=5)count++;
   return count;
  };
  async function settle(){
   for(let i=0;i<22;i++){
    draw.call(view);await new Promise(requestAnimationFrame);
    if(i>2&&!reeds.canopy?.pending?.size)break;
   }
  }
  climate(14,.32);
  pose(-8,9,-18,18,2,29);await settle();
  const update=garden.update;
  const frameCosts=[[],[]];
  const fencePixel=new Uint8Array(4);
  function measureFrame(strength){
   view.beachDetail.patchBlend=strength;
   const gl=renderer.getContext();
   gl.finish();const begin=performance.now();
   draw.call(view);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,fencePixel);
   frameCosts[strength].push(performance.now()-begin);
  }
  function meanEdge(data){
   let total=0;
   for(let y=0;y<buffer.height;y++)for(let x=1;x<buffer.width;x++){
    const i=4*(y*buffer.width+x);
    total+=Math.abs(data[i+1]-data[i-3]);
   }
   return total/(buffer.height*(buffer.width-1));
  }
  let diff,airDiff,contrast;
  try{
   garden.update=()=>{};
   view.beachDetail.patchBlend=0;
   const raw=capture('Low LOD · foliage blend off');
   view.beachDetail.patchBlend=1;
   diff=changed(raw,capture('Low LOD · foliage blend 100%'));
   for(let i=0;i<8;i++){measureFrame(i%2);measureFrame(1-i%2);}
   garden.update=update;
   view.beachDetail.patchBlend=0;
   climate(6.4,0);pose(-200,3800,-200,20,0,200);await settle();garden.update=()=>{};
   const legacy=reeds.transparency.coastal;
   const terrain=garden.terrain,original=terrain.fragmentShader;
   let old;
   try{
    terrain.fragmentShader=original.replace('aerialVeil(camDist,hazeDensity)','smoothstep(4500.,9600.,camDist)');
    terrain.needsUpdate=true;
    reeds.transparency.coastal=null;reeds.uniforms.coastalResolveAir.value=false;
    old=capture('Clear dawn · previous distance haze');
   }finally{
    terrain.fragmentShader=original;terrain.needsUpdate=true;reeds.transparency.coastal=legacy;
   }
   const corrected=capture('Clear dawn · shared atmospheric scattering');
   airDiff=changed(old,corrected);contrast=meanEdge(corrected)/meanEdge(old);
  }finally{garden.update=update;}
  climate(5.6,.92);
  pose(0,3200,0,300,3160,1200);await settle();
  capture('Above the deck · dawn, 92% cover');
  climate(18.4,.92);capture('Above the deck · dusk, 92% cover');
  climate(13,.54);capture('Above the deck · daylight');
  pose(-8,2,-18,40,6,80);climate(5.6,.92);capture('Shoreline · dawn');
  // Read the published environment between volume solves. Compare a midpoint
  // to both neighbouring maps in linear light at exactly the same texels.
  climate(11,.52);draw.call(view);
  const {width,height,texture}=clouds.sky;
  function skyPixels(){
   const data=texture.type===HalfFloatType?new Uint16Array(width*height*4):new Uint8Array(width*height*4);
   renderer.readRenderTargetPixels(clouds.sky,0,0,width,height,data);
   return data;
  }
  const value=(a,i)=>a instanceof Uint16Array?DataUtils.fromHalfFloat(a[i]):a[i]/255;
  const wind={speed:8,heading:20};
  const tick=(t)=>clouds.update(land,garden.airClimate,wind,weather,t,camera.position,c.seaLevelOffset);
  const t=clouds.lastBake+2;
  tick(t);weather.advect(1.26,12,4);tick(t+1.26);
  const a=skyPixels();clouds.presentSky(t+1.26+.625);const b=skyPixels();
  clouds.presentSky(t+1.26+1.25);const d=skyPixels();
  let err=0,count=0;
  for(let i=0;i<a.length;i+=12){
   const x=value(a,i),y=value(b,i),z=value(d,i);
   if(Math.abs(x-z)>.004){err=Math.max(err,Math.abs(y-(x+z)*.5));count++;}
  }
  // Request a second volume solve partway through a wind-driven transition.
  // The output on the solve boundary must equal the last displayed column.
  weather.advect(1.3,12,4);tick(t+2.56);
  const interruptedAt=t+2.96;clouds.presentSky(interruptedAt);
  const previous=skyPixels();weather.advect(2,18,4);tick(interruptedAt);
  const next=skyPixels();
  let jump=0;
  for(let i=0;i<next.length;i+=12)jump=Math.max(jump,Math.abs(value(previous,i)-value(next,i)));
  if(renderer.getContext().isContextLost())throw Error('Graphics context lost');
  const pass=diff>80&&airDiff>80&&contrast<.8&&count>10&&err<.012&&jump<.008;
  const costs=frameCosts.map(times=>times.sort((a,b)=>a-b)[4].toFixed(1)).join(' / ');
  report.textContent=(pass?'PASS':'FAIL')+' · foliage changed '+diff+' pixels · aerial scattering changed '+airDiff+
   ' pixels · aerial edge contrast '+Math.round(100*contrast)+'% of previous · '+count+
   ' moving sky samples · midpoint error '+err.toFixed(4)+' · interrupted update jump '+jump.toFixed(4)+
   ' · frozen scene frame cost, blend off / on '+costs+' ms at '+buffer.width+' × '+buffer.height;
 }catch(e){document.body.append(report);report.textContent=String(e.stack??e);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;}
};
