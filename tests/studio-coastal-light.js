import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {solarGeometry,lunarGeometry} from '../src/asset-studio/coastal-climate.js';
import {WebGLRenderTarget} from 'three';

// Freeze both incoming images. Only the wave-focused beam in the water
// column differs between these two composites.
function measureShafts(view){
 const {renderer,camera}=view,capture=view.oceanView.capture,u=capture.u;
 const target=new WebGLRenderTarget(240,136);
 const viewport=u.viewport.value.clone(),focus=u.columnFocus.value,prior=renderer.getRenderTarget(),auto=renderer.autoClear;
 function sample(gain){
  u.columnFocus.value=gain;renderer.render(capture.copyScene,camera);
  const pixels=new Uint8Array(4*target.width*target.height);
  renderer.readRenderTargetPixels(target,0,0,target.width,target.height,pixels);
  return pixels;
 }
 try{
  u.viewport.value.set(target.width,target.height);renderer.setRenderTarget(target);renderer.autoClear=true;
  const off=sample(0),on=sample(focus);let changed=0,peak=0;
  for(let i=1;i<on.length;i+=4){
   const delta=Math.abs(on[i]-off[i]);changed+=delta>=1;peak=Math.max(peak,delta);
  }
  return {changed,peak};
 }finally{
  u.viewport.value.copy(viewport);u.columnFocus.value=focus;renderer.setRenderTarget(prior);
  renderer.autoClear=auto;target.dispose();
 }
}

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,results=document.createElement('section'),report=document.createElement('pre');
 results.id='results';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<150&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {garden,renderer,camera,sea,controls}=view,land=garden.land;
  const climate={...land.climate,dayOfYear:290,solarHour:12,cloudCover:.16,relativeHumidity:.73,airTemperature:24};
  const errors=[],rows=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  const setClimate=()=>{land.setClimate(climate,view.groundSurface);view.applyClimate(land.climate,view.groundSurface);};
  const [sx,,sz]=land.transectViewpoints().nearshore.target;
  const x=sx-.422618*73,z=sz-.906308*73;
  function capture(label){
   controls.update();draw.call(view);
   const source=renderer.domElement,figure=document.createElement('figure'),canvas=document.createElement('canvas');
   canvas.width=source.width;canvas.height=source.height;
   const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0);
   const pix=ctx.getImageData(0,0,canvas.width,canvas.height).data;
   const hist=new Uint32Array(256);let mean=0;
   for(let i=0;i<pix.length;i+=4){const y=Math.round(.213*pix[i]+.715*pix[i+1]+.072*pix[i+2]);hist[y]++;mean+=y;}
   const quantile=f=>{let n=0;for(let i=0;i<256;i++)if((n+=hist[i])>=pix.length*.25*f)return i;};
   rows.push({label,submerged:!!view.oceanView.uniforms.submerged.value,low:quantile(.05),high:quantile(.95),mean:+(mean/(pix.length/4)).toFixed(2)});
   const img=new Image(),caption=document.createElement('figcaption');caption.textContent=img.alt=label;
   img.src=canvas.toDataURL();figure.append(img,caption);results.append(figure);
   return pix;
  }
  if(new URLSearchParams(location.search).has('moon')){
   camera.fov=18;camera.updateProjectionMatrix();
   camera.position.set(x,sea.seaLevel+4,z);
   for(const [dayOfYear,solarHour] of [[3,15],[22,9],[11,0],[22,0]]){
    Object.assign(climate,{dayOfYear,solarHour,cloudCover:0,relativeHumidity:.45});
    delete climate.lunarHours;
    setClimate();
    const moon=lunarGeometry(climate),[dx,dy,dz]=moon.moonDirection;
    controls.target.set(x+6*dx,camera.position.y+6*Math.abs(dy),z+6*dz);
    const pixels=capture(moon.phaseLabel+' · '+solarHour+':00 · '+moon.elevationDeg.toFixed(1)+'° altitude');
    const {width,height}=renderer.domElement;
    // A bright star can beat a crescent in peak intensity but covers very few pixels.
    const row=rows.at(-1);let bright=0,samples=0;
    for(let y=Math.floor(height*.39);y<height*.61;y++)for(let x=Math.floor(width*.44);x<width*.56;x++){
     const i=4*(y*width+x);
     if(.213*pixels[i]+.715*pixels[i+1]+.072*pixels[i+2]>row.mean+30)bright++;
     samples++;
    }
    row.brightFraction=+(bright/samples).toFixed(4);
   }
   const pass=rows.slice(0,3).every(r=>r.brightFraction>.045)&&rows[3].brightFraction<.01;
   report.textContent=JSON.stringify({pass:pass&&!errors.length&&!renderer.getContext().isContextLost(),rows,errors},null,2);
   return;
  }
  if(new URLSearchParams(location.search).has('lowSun')){
   sea.setWind(1.8,48);sea.sampleTime(5);
   camera.fov=23;camera.updateProjectionMatrix();
   for(const [elevation,cover,rh] of [[2,.42,.77],[2,.64,.84],[.5,.53,.77],[-2,.61,.83],[32,.42,.77]]){
    Object.assign(climate,{relativeHumidity:rh,cloudCover:cover,surfacePressure:1012});
    let lo=12,hi=21;
    for(let k=0;k<16;k++){
     climate.solarHour=(lo+hi)/2;
     if(solarGeometry(climate).elevationDeg>elevation)lo=climate.solarHour;else hi=climate.solarHour;
    }
    setClimate();
    const sun=solarGeometry(climate).sunDirection;
    camera.position.set(x-180,sea.seaLevel+5,z-360);
    controls.target.copy(camera.position).addScaledVector(camera.up,.68);
    controls.target.x+=sun[0]*6;controls.target.z+=sun[2]*6;
    const pixels=capture(elevation+'° · '+Math.round(cover*100)+'% cloud · '+Math.round(rh*100)+'% humidity');
    // Compare the sunward strip with both flanks at the same elevation.
    const {width,height}=renderer.domElement;
    function warmth(top,bottom,offset){
     let total=0,count=0;
     for(let y=Math.floor(height*top);y<height*bottom;y++)for(let x=0;x<width;x++){
      if(Math.abs(Math.abs((x+.5)/width-.5)-offset)>.04)continue;
      const i=4*(y*width+x);total+=pixels[i]-pixels[i+2];count++;
     }
     return total/count;
    }
    const contrast=(a,b)=>Math.round(warmth(a,b,0)-warmth(a,b,.35));
    Object.assign(rows.at(-1),{skyWarmth:contrast(.65,.76),waterWarmth:contrast(.8,.93)});
   }
   const reflected=rows.slice(0,3).some(row=>row.skyWarmth>20&&row.waterWarmth>12);
   report.textContent=JSON.stringify({pass:reflected&&!errors.length&&!renderer.getContext().isContextLost()&&rows.every(r=>r.high-r.low>12),rows,errors},null,2);
   return;
  }
  setClimate();sea.setWind(2.5,48);
  for(let j=0;j<=60;j++)sea.sampleTime(j/12);
  const [lx,,lz]=solarGeometry(climate).sunDirection;
  camera.position.set(x,sea.seaLevel-1.6,z);controls.target.set(x+lx*4,sea.seaLevel+.48,z+lz*4);
  sea.organicLoad=.04;const clear=capture('Just below the surface · clear water');
  sea.organicLoad=.87;const rich=capture('Same light and viewpoint · high organic load');
  const shafts=measureShafts(view);
  let delta=0;for(let i=0;i<clear.length;i+=4)delta+=Math.abs(clear[i+1]-rich[i+1]);
  delta/=clear.length/4;
  camera.position.y=land.height(x,z)+.6;controls.target.set(x+lx*5,camera.position.y+.75,z+lz*5);
  capture('Looking out from the bottom');
  for(const evening of [false,true]){
   climate.relativeHumidity=.83;climate.airTemperature=21;climate.cloudCover=.61;climate.surfacePressure=1001;
   let best=Infinity;
   for(let h=evening?16:4;h<(evening?21:8);h+=.025){
    const err=Math.abs(solarGeometry({...climate,solarHour:h}).elevationDeg+2.0);
    if(err<best){best=err;climate.solarHour=h;}
   }
   setClimate();
   const sun=solarGeometry(climate).sunDirection;
   camera.position.set(x,sea.seaLevel+1.8,z);
   controls.target.set(x+sun[0]*6,camera.position.y+1.42,z+sun[2]*6);
   capture(evening?'Storm banks at dusk':'Layered clouds at dawn');
  }
  const pass=rows.every((r,i)=>r.submerged===(i<3)&&r.high-r.low>12)&&delta>1&&shafts.changed>100&&shafts.peak>=2&&!errors.length&&!renderer.getContext().isContextLost();
  report.textContent=JSON.stringify({pass,organicGreenDelta:+delta.toFixed(2),shafts,rows,errors},null,2);
 }catch(e){report.textContent=String(e.stack||e);}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
  results.append(report);document.body.append(results);
 }
};
