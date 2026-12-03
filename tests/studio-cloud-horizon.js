import * as T from 'three';
import {CoastalCloudVolume} from '../src/asset-studio/coastal-clouds.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';

document.querySelector('button').onclick=async function(){
 this.disabled=true;
 const main=document.querySelector('main'),out=document.querySelector('pre');
 const renderer=new T.WebGLRenderer();
 const vector=(...args)=>({value:new T.Vector3(...args)});
 const sun=vector(1,.015,0);
 const clouds=new CoastalCloudVolume(renderer,{sunDirection:sun,sunColor:vector(.74,.33,.15),
  skyHorizon:vector(.63,.36,.23),skyZenith:vector(.075,.08,.21)});
 const weather=new CoastalWeatherSim(2187),eye=new T.Vector3(0,1.6,0);
 const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:215,airTemperature:27,relativeHumidity:.72,cloudCover:0,surfacePressure:1015};
 Object.assign(weather,{targetRH:.72,targetAirTemp:27,cloudCover:0,windSpeed:8,pressureHpa:1015});
 const {width:w,height:h,texture}=clouds.sky;
 const half=texture.type===T.HalfFloatType;
 function capture(label){
  clouds.update(weather,{solar:{sunDirection:sun.value.toArray()},climate},{speed:8,heading:0},weather,0,eye);
  const values=half?new Uint16Array(w*h*4):new Uint8Array(w*h*4);
  renderer.readRenderTargetPixels(clouds.sky,0,0,w,h,values);
  const a=Float32Array.from(values,v=>half?T.DataUtils.fromHalfFloat(v):v/255);
  const canvas=document.createElement('canvas');
  canvas.width=1440;canvas.height=72;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(1440,72);
  for(let y=0;y<72;y++)for(let x=0;x<1440;x++){
   const i=4*(Math.floor((.25+x/2880)*w)+w*Math.floor(h*Math.sqrt((71.5-y)/720)));
   for(let k=0;k<3;k++)image.data[(y*1440+x)*4+k]=255*Math.sqrt(a[i+k]+a[i+3]*[.63,.36,.23][k]);
   image.data[(y*1440+x)*4+3]=255;
  }
  ctx.putImageData(image,0,0);main.append(label,canvas);
  return a;
 }
 try{
  const clear=capture('Manual clear sky');
  weather.setMode('auto');
  const stats=[];
  let prior=clear;
  for(const minutes of [0,15,30]){
   await new Promise(requestAnimationFrame);
   weather.airXKm=minutes*60*.008;
   const sky=capture('Automatic weather · '+minutes+' min');
   let top=0,changed=0,area=0;
   for(let i=3;i<sky.length;i+=4){
    if(Math.abs(sky[i]-prior[i])>.02)changed++;
    if(clear[i]-sky[i]>.02){
     top=Math.max(top,90*((Math.floor(i/(4*w))+.5)/h)**2);area++;
    }
   }
   stats.push({minutes,topDegrees:+top.toFixed(2),area,changed});
   prior=sky;
  }
  out.textContent=JSON.stringify({pass:stats.every(s=>s.changed>0&&s.area>0&&s.topDegrees<4),stats},null,2);
 }catch(e){out.textContent=e.stack;}finally{clouds.dispose();renderer.dispose();}
};
