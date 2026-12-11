import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {CLOUD_PERIOD,cloudTransmission} from '../src/asset-studio/coastal-air.js';

document.querySelector('#run').onclick=async function(){
 this.disabled=true;
 const report=document.querySelector('#report'),cases=document.querySelector('#clouds');
 const draw=StudioView.prototype.draw;
 let view;
 StudioView.prototype.draw=function(){view=this;};
 try{
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  document.body.append(report,cases);
  for(let i=0;i<180&&!view;i++)await new Promise(requestAnimationFrame);
  const {garden,renderer,camera,controls}=view,{land,weather,clouds}=garden;
  if(!weather.evolvingClouds)throw Error('Live weather model unavailable');
  const climate={...land.climate,solarHour:15,dayOfYear:205,airTemperature:29,cloudCover:.48,relativeHumidity:.72};
  const [x,,z]=land.transectViewpoints().nearshore.target;
  camera.position.set(x,4,z);
  controls.target.set(x-7,6.3,z-9);controls.update();
  const errors=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  const regime=document.querySelector('#studio-weather-regime'),manual=[];
  let peak,early,late,maxError=0;
  // Fixed solar time and camera isolate weather. Let the actual weather clock
  // advance each forcing, including advection, with no change to the main app.
  for(const [label,mode,minutes] of [
   ['Manual baseline','steady',0],['Fair afternoon','fair',90],['Convective rain','thunderstorm',90],
   ['One hour after the storm','fair',60],['Six hours after the storm','fair',300],['Manual restored','steady',0]
  ]){
   if(regime.value!==mode){regime.value=mode;regime.dispatchEvent(new Event('change'));}
   if(weather.mode!==mode)throw Error('Studio weather control did not select '+mode);
   for(let i=0;i<minutes;i++)weather.step(.1,climate,null,600);
   if(mode==='steady')weather.step(.01,climate);
   const c=mode==='steady'?climate:{...climate,relativeHumidity:weather.targetRH,airTemperature:weather.targetAirTemp,cloudCover:weather.cloudCover};
   land.setClimate(c,view.groundSurface);view.applyClimate(c,view.groundSurface,weather);
   draw.call(view);
   const col=clouds.column,ice=weather.cloudLayers?.ice??0;
   if(mode==='steady')manual.push([col.base,col.depth,col.convective,col.cover,col.iceCover,col.middleCover]);
   if(mode==='thunderstorm')peak=ice;
   if(minutes===60)early=ice;
   if(minutes===300)late=ice;
   const fig=document.createElement('figure'),img=new Image(),cap=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();img.alt=label;
   cap.textContent=label+' · base '+col.base.toFixed(2)+' km · upper ice '+col.iceCover.toFixed(2);
   fig.append(img,cap);cases.append(fig);
   const shadow=clouds.shadow,light=clouds.u.sunDirection.value.toArray(),rgba=new Uint8Array(4);
   for(const [u,v] of [[27,53],[127,191],[233,91],[340,283]]){
    renderer.readRenderTargetPixels(shadow,u,v,1,1,rgba);
    const beam=cloudTransmission(clouds.noise.image.data,col,(u+.5)*CLOUD_PERIOD/shadow.width,(v+.5)*CLOUD_PERIOD/shadow.height,light);
    maxError=Math.max(maxError,Math.abs(beam-rgba[0]/255));
   }
   await new Promise(requestAnimationFrame);
  }
  if(errors.length||renderer.getContext().isContextLost())throw Error(errors.join(' ')||'Graphics context lost');
  const restored=manual.length===2&&manual[0].every((v,i)=>v===manual[1][i]);
  const pass=peak>.5&&early>.1&&peak>early&&early>late&&late<.1&&maxError<.04&&restored;
  report.textContent=(pass?'PASS':'FAIL')+' · ice remaining '+[peak,early,late].map(v=>v.toFixed(2)).join(' → ')+' · max CPU/WebGL shadow difference '+maxError.toFixed(3)+' · manual layers '+(restored?'restored':'differ');
 }catch(e){document.body.append(report);report.textContent=String(e.stack||e);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;}
};
