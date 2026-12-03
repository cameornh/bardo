import * as T from 'three';
import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {CLOUD_PERIOD,cloudTransmission} from '../src/asset-studio/coastal-air.js';
import {cloudSkyGLSL,cloudShadowGLSL} from '../src/asset-studio/coastal-clouds.js';

function constant(v){
 const tex=new T.DataTexture(new Uint8Array([v,v,v,0]),1,1);tex.needsUpdate=true;return tex;
}

// Keep the bed capture and reflected sky fixed. Only the direct beam changes.
function checkOcean({oceanView,renderer,camera}){
 const u=oceanView.uniforms,{x:w,y:h}=u.viewport.value;
 const scene=new T.Scene(),mesh=new T.Mesh(oceanView.mesh.geometry,oceanView.mesh.material);
 mesh.position.copy(oceanView.mesh.position);mesh.frustumCulled=false;scene.add(mesh);
 const target=new T.WebGLRenderTarget(w,h),dark=constant(12),bright=constant(225);
 const prior=renderer.getRenderTarget(),shadow=u.marineShadow.value;
 function pixels(map){
  u.marineShadow.value=map;
  renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera);
  const bytes=new Uint8Array(w*h*4);
  renderer.readRenderTargetPixels(target,0,0,w,h,bytes);return bytes;
 }
 try{
  const shade=pixels(dark),sun=pixels(bright);
  let brighter=0,gain=0;
  for(let i=0;i<sun.length;i+=4){
   const delta=sun[i+1]-shade[i+1];
   gain+=delta;
   if(delta>=4)brighter++;
  }
  return {litFraction:brighter/(w*h),meanGreenGain:gain/(w*h)};
 }finally{
  u.marineShadow.value=shadow;renderer.setRenderTarget(prior);
  target.dispose();dark.dispose();bright.dispose();
 }
}

// Hold the terrain, sun, and camera fixed. Independently change incoming sky
// radiance and direct-beam transmission, measuring only exposed film pixels.
function checkSand(view){
 const {garden,renderer:r,camera}=view,u=garden.uniforms,scene=new T.Scene();
 const target=new T.WebGLRenderTarget(384,216);
 const mesh=new T.Mesh(garden.geometry,garden.terrain);mesh.frustumCulled=false;scene.add(mesh);
 const marker=new T.ShaderMaterial({vertexShader:garden.terrain.vertexShader,
  fragmentShader:garden.terrain.fragmentShader.replace('vec3 groundColor=lit;', 'vec3 groundColor=vec3(wetFilm,0.,1.);'),
  defines:garden.terrain.defines,uniforms:u});
 const dark=constant(12),bright=constant(225);
 const sky=u.marineSky.value,shadow=u.marineShadow.value,prior=r.getRenderTarget(),autoClear=r.autoClear;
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
  u.marineSky.value=sky;u.marineShadow.value=shadow;r.setRenderTarget(prior);r.autoClear=autoClear;
  bright.dispose();dark.dispose();marker.dispose();target.dispose();
 }
}

// Find a real cloud edge on the same shore, then photograph both sides from
// above. The camera moves to the patch. Neither the weather nor the map moves.
function inspectShadowBoundary(view,draw,results){
 const {garden,camera,controls,renderer}=view,volume=garden.clouds;
 const savedEye=camera.position.clone(),savedTarget=controls.target.clone();
 const drift=volume.uniforms.cloudDriftKm.value,sun=view.uniforms.sunDirection.value.toArray();
 const data=volume.noise.image.data,origin=garden.land.transectViewpoints().wildlife.target;
 const beam=(x,z)=>cloudTransmission(data,volume.column,x*.001-drift.x,z*.001-drift.y,sun);
 let best=null;
 for(let along=-2400;along<=2400;along+=40){
  const x=origin[0]+.9063*along,z=origin[2]-.4226*along;
  const left=beam(x-100*.9063,z+100*.4226),right=beam(x+100*.9063,z-100*.4226);
  const range=Math.abs(left-right);
  if(!best||range>best.range)best={x,z,range,left,right};
 }
 // From each end, look straight at the light in the rendered sky. Sky alpha
 // also contains air extinction, so compare contrast and ordering, not equality.
 const target=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
 const probe=new T.ShaderMaterial({uniforms:volume.u,depthTest:false,depthWrite:false,
  vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader:cloudSkyGLSL+cloudShadowGLSL+`uniform vec3 sunDirection,skyEyeKm;
   void main(){gl_FragColor=vec4(cloudSky(sunDirection).a,cloudBeam(1000.*skyEyeKm),0.,1.);}`});
 const scene=new T.Scene(),quad=new T.Mesh(volume.mesh.geometry,probe);quad.frustumCulled=false;scene.add(quad);
 const prior=renderer.getRenderTarget(),samples=[];
 try{
  for(const offset of [-100,100]){
   const eye=new T.Vector3(best.x+offset*.9063,volume.column.seaLevel+2,best.z-offset*.4226);
   volume.update(garden.land,garden.airClimate,view.library.world.wind,garden.weather,volume.lastTime,eye);
   renderer.setRenderTarget(target);renderer.render(scene,volume.camera);
   const pixel=new Uint8Array(4);renderer.readRenderTargetPixels(target,0,0,1,1,pixel);
   samples.push({towardSun:+(pixel[0]/255).toFixed(3),atGround:+(pixel[1]/255).toFixed(3)});
  }
  renderer.setRenderTarget(prior);
  controls.target.set(best.x,0,best.z);
  camera.position.set(best.x+110,175,best.z+190);controls.update();
  draw.call(view);
  const figure=document.createElement('figure'),img=new Image(),cap=document.createElement('figcaption');
  cap.textContent='Broken cover · a cloud edge crossing the coast';img.alt=cap.textContent;
  img.src=renderer.domElement.toDataURL();figure.append(img,cap);results.append(figure);
  controls.target.set(best.x-170,0,best.z-360);
  camera.position.copy(controls.target).add(new T.Vector3(12,80,25));controls.update();
  draw.call(view);
  return {distanceMetres:200,samples,ocean:checkOcean(view)};
 }finally{renderer.setRenderTarget(prior);probe.dispose();target.dispose();camera.position.copy(savedEye);controls.target.copy(savedTarget);controls.update();}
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
  const {garden,renderer,sea,camera}=view,land=garden.land,errors=[],rows=[];let wetSand,boundary;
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
   if(rows.length===2)boundary=inspectShadowBoundary(view,draw,results);
   await new Promise(resolve=>requestAnimationFrame(resolve));
  }
  const [a,b]=boundary.samples,groundChange=b.atGround-a.atGround,skyChange=b.towardSun-a.towardSun;
  const pass=Math.abs(groundChange)>.35&&skyChange*Math.sign(groundChange)>.20&&wetSand.wetSky>80&&wetSand.wetSun>80&&wetSand.dry>80&&wetSand.drySky===0&&!errors.length&&!renderer.getContext().isContextLost()&&rows.every(r=>r.maxTransmissionError<.055)&&rows[1].sunlit>0&&rows[1].shadowed>0&&rows[3].fogPerKm>2;
  const oceanPass=boundary.ocean.litFraction>.8&&boundary.ocean.meanGreenGain>20;
  report.textContent=JSON.stringify({pass:pass&&oceanPass,backend:'WebGL 2 volume integration · CPU column and noise',rows,wetSand,boundary,errors},null,2);
 }catch(error){report.textContent=String(error.stack||error);}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
  results.append(report);document.body.append(results);
 }
};
