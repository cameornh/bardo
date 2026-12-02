import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {CLOUD_PERIOD,cloudTransmission} from '../src/asset-studio/coastal-air.js';

// Hold the terrain, sun, and camera fixed. Independently change incoming sky
// radiance and direct-beam transmission, measuring only exposed film pixels.
function checkSand(view){
 const {garden,renderer:r,camera}=view,u=garden.uniforms,scene=new T.Scene();
 const target=new T.WebGLRenderTarget(384,216);
 const mesh=new T.Mesh(garden.geometry,garden.terrain);mesh.frustumCulled=false;scene.add(mesh);
 const marker=new T.ShaderMaterial({vertexShader:garden.terrain.vertexShader,
  fragmentShader:garden.terrain.fragmentShader.replace('vec3 groundColor=lit;', 'vec3 groundColor=vec3(wetFilm,0.,1.);'),
  defines:garden.terrain.defines,uniforms:u});
 function constant(v){
  const tex=new T.DataTexture(new Uint8Array([v,v,v,0]),1,1);tex.needsUpdate=true;return tex;
 }
 const dark=constant(12),bright=constant(225);
 const sky=u.marineSky.value,shadow=u.marineShadow.value,prior=r.getRenderTarget();
 function pixels(){
  const bytes=new Uint8Array(4*target.width*target.height);
  r.setRenderTarget(target);r.autoClear=true;r.render(scene,camera);
  r.readRenderTargetPixels(target,0,0,target.width,target.height,bytes);return bytes;
 }
 try{
  u.marineSky.value=dark;u.marineShadow.value=bright;const a=pixels();
  u.marineSky.value=bright;const b=pixels();
  u.marineShadow.value=dark;const c=pixels();
  mesh.material=marker;const film=pixels();
  let wet=0,wetSky=0,wetSun=0,dry=0,drySky=0;
  for(let i=0;i<a.length;i+=4){
   if(film[i+2]!==255||film[i+1]!==0)continue;
   if(film[i]>150){
    wet++;wetSky+=b[i]-a[i]>=2;wetSun+=b[i]-c[i]>=2;
   }else if(film[i]===0){dry++;drySky+=Math.abs(b[i]-a[i])>1;}
  }
  return {wet,wetSky,wetSun,dry,drySky};
 }finally{
  u.marineSky.value=sky;u.marineShadow.value=shadow;r.setRenderTarget(prior);
  bright.dispose();dark.dispose();marker.dispose();target.dispose();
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
  const {garden,renderer,sea,camera}=view,land=garden.land,errors=[],rows=[];let wetSand;
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  const [x,,z]=land.transectViewpoints().wildlife.target;
  camera.position.set(x+2,2.25,z+3);view.controls.target.set(x-23,4.45,z-9);view.controls.update();
  for(const [label,day,hour,temp,rh,cover,speed] of [
   ['Dry air · light wind',156,15,27,.48,.06,3],
   ['Broken marine clouds · wind-driven surf',247,15,25,.85,.54,13],
   ['Layered overcast · stronger breakers',119,16,23,.86,.84,16],
   ['Warm moist air over cool water · sea fog',43,9,24,.985,.45,5],
   ['Humid night',211,23,26,.84,.58,8]
  ]){
   const climate={...land.climate,dayOfYear:day,solarHour:hour,airTemperature:temp,relativeHumidity:rh,cloudCover:cover,prevailingWindSpeed:speed};
   land.setClimate(climate,view.groundSurface);view.library.world.wind.speed=speed;
   view.applyClimate(land.climate,view.groundSurface);sea.setWind(speed,65);
   for(let t=0;t<=36;t++)sea.sampleTime(6+t/12);
   draw.call(view);
   if(rows.length===1)wetSand=checkSand(view);
   const volume=garden.clouds,sun=view.uniforms.sunDirection.value.toArray();
   const {width,height}=volume.shadow,px=new Uint8Array(4*width*height);
   renderer.readRenderTargetPixels(volume.shadow,0,0,width,height,px);
   let maxError=0,dark=0,lit=0;
   for(let j=6;j<height;j+=13)for(let i=5;i<width;i+=13){
    const expected=cloudTransmission(volume.noise.image.data,volume.column,(i+.5)*CLOUD_PERIOD/width,(j+.5)*CLOUD_PERIOD/height,sun);
    const sample=px[4*(j*width+i)]/255;
    maxError=Math.max(maxError,Math.abs(expected-sample));
    dark+=sample<.3;lit+=sample>.75;
   }
   const fig=document.createElement('figure'),img=new Image(),cap=document.createElement('figcaption');
   img.alt=cap.textContent=label;img.src=renderer.domElement.toDataURL();fig.append(img,cap);results.append(fig);
   rows.push({label,maxTransmissionError:+maxError.toFixed(4),shadowed:dark,sunlit:lit,baseMetres:Math.round(1000*volume.column.base),fogPerKm:+volume.column.fog.toFixed(2)});
   await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  const pass=wetSand.wetSky>80&&wetSand.wetSun>80&&wetSand.dry>80&&wetSand.drySky===0&&!errors.length&&!renderer.getContext().isContextLost()&&rows.every(r=>r.maxTransmissionError<.055)&&rows[1].sunlit>0&&rows[1].shadowed>0&&rows[3].fogPerKm>2;
  report.textContent=JSON.stringify({pass,backend:'WebGL 2 volume integration · CPU column and noise',rows,wetSand,errors},null,2);
 }catch(error){report.textContent=String(error.stack||error);}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
  results.append(report);document.body.append(results);
 }
};
