// Exercise the live panorama and final sky pass with a fixed cloud field.
// Only this diagnostic reads GPU pixels back to the CPU.
import * as T from 'three';
import {CoastalCloudVolume,cloudSkyGLSL,cloudShadowGLSL} from '../src/asset-studio/coastal-clouds.js';
import {SeaSprayView} from '../src/asset-studio/sea-spray-view.js';
import {packetsPerSource} from '../src/asset-studio/sea-spray.js';
import {climateAtmosphere,DEFAULT_COASTAL_CLIMATE,solarGeometry,coastalSkyMaterial} from '../src/asset-studio/coastal-climate.js';
import {observationClimate} from '../src/asset-studio/photometeor-views.js';
import {DropletLight} from '../src/asset-studio/droplet-illumination.js';

const result=document.getElementById('result');
const renderer=new T.WebGLRenderer();
renderer.setSize(780,400,false);
renderer.toneMapping=T.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.05;
const v=()=>({value:new T.Vector3()});
const sky={sunDirection:v(),sunColor:v(),skyHorizon:v(),skyZenith:v(),moonDir:v(),moonParams:{value:new T.Vector4()}};
const receivers={sunDirection:v(),sunColor:v()};
const clouds=new CoastalCloudVolume(renderer,sky,receivers);
clouds.skyMaterial.defines.ISLAND_TWILIGHT=1;
clouds.enablePhotometeors({spectralBeam:true});
const u=clouds.u;
const w=1024,h=144, output=new T.WebGLRenderTarget(w,h,{type:T.FloatType,depthBuffer:false});

const dome=coastalSkyMaterial({...sky,...clouds.uniforms,upperDecks:u.upperDecks,hazeColor:v(),cloudCover:{value:0}});
dome.defines={ISLAND_HORIZON:1,DIFFRACTING_SKY:1};
const geometry=new T.SphereGeometry(500,64,32);
const scene=new T.Mesh(geometry,dome),camera=new T.PerspectiveCamera(57,780/400,.1,5000);
camera.position.set(0,1.65,0);
// Project the measured radiance difference through the same lens. One
// gain for all wavelengths preserves the relative color of the signal.
const delta=new T.DataTexture(new Uint16Array(w*h*4),w,h,T.RGBAFormat,T.HalfFloatType);
delta.magFilter=delta.minFilter=T.LinearFilter;
delta.wrapS=T.RepeatWrapping;
const isolated=new T.Mesh(geometry,new T.ShaderMaterial({
 side:T.BackSide,vertexShader:dome.vertexShader,
 uniforms:{...clouds.uniforms,marineSky:{value:delta}},
 fragmentShader:`varying vec3 worldDir;
  ${cloudSkyGLSL}
  void main(){
   vec3 d=normalize(worldDir);
   gl_FragColor=vec4(d.y>0.?cloudSky(d).rgb:vec3(0.),1.);
   #include <colorspace_fragment>
  }`
}));
const images=[[],[]],toggle=document.getElementById('isolate'),condition=document.getElementById('condition');
const views=Array.from(document.querySelectorAll('canvas'),canvas=>canvas.getContext('2d'));
function record(index,layer,mesh){
 renderer.render(mesh,camera);
 const ctx=views[index?1:0];
 ctx.drawImage(renderer.domElement,0,0);
 images[layer][index]=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height);
}
// Use the same gain for each pair with and without volcanic aerosol.
const cases=[[null,0,1],[2,0,8],[2,.28,8],[1,0,32],[1,.28,32],[.5,0,32],[.19,0,32]];
toggle.onchange=condition.onchange=()=>{
 const index=Number(condition.value);
 views.forEach((ctx,i)=>ctx.putImageData(images[+toggle.checked][i?index:0],0,0));
 document.getElementById('gain').textContent=toggle.checked?'(1× daylight, '+cases[index][2]+'× low Sun)':'';
};
const cpu=new DropletLight(null);
function compareTables(input){
 cpu.update(null,input);
 const ref=cpu.texture.image,values=new Uint16Array(ref.data.length);
 renderer.readRenderTargetPixels(clouds.droplets.target,0,0,ref.width,ref.height,values);
 let error=0;
 for(let i=0;i<values.length;i++){
  error=Math.max(error,Math.abs(T.DataUtils.fromHalfFloat(values[i])-T.DataUtils.fromHalfFloat(ref.data[i])));
 }
 return error;
}
function shadeError(rain){
 const previous=u.marineShadow.value;
 const shade=new T.DataTexture(new Uint8Array([0,0,0,255]),1,1);
 shade.needsUpdate=true;
 u.marineShadow.value=shade;
 const data=capture(rain),blank=capture(0);
 u.marineShadow.value=previous;
 shade.dispose();
 let error=0;
 for(let i=0;i<data.length;i++)error=Math.max(error,Math.abs(data[i]-blank[i]));
 return error;
}
// Isolate the other two consumers at grazing incidence. Hold the fog or
// plume geometry fixed and remove just the incident spectrum, then repeat
// both measurements with the direct light blocked.
function mistAndSpray(){
 const sun=sky.sunDirection.value,previous=u.marineShadow.value,table=u.incidentBow.value;
 const constant=value=>{
  const map=new T.DataTexture(new Uint8Array([value,value,value,255]),1,1);
  map.needsUpdate=true;
  return map;
 };
 const black=constant(0),white=constant(255);
 const plume=new T.Scene(),cam=new T.PerspectiveCamera(38,2,.1,100);
 const direction=new T.Vector3(-sun.x,0,-sun.z).normalize().applyAxisAngle(new T.Vector3(0,1,0),.71);
 const source=direction.multiplyScalar(12);
 cam.position.set(0,1.2,0);cam.lookAt(source);
 const target=new T.WebGLRenderTarget(256,128,{type:T.HalfFloatType});
 const spray=new SeaSprayView(plume,{...clouds.uniforms,sunDirection:sky.sunDirection,sunColor:v(),
  viewport:{value:new T.Vector2(256,128)},submerged:{value:0}},
  cloudShadowGLSL+'uniform vec3 sunDirection,sunColor;vec3 env(vec3 ray,float rough){return vec3(0.);}',u);
 spray.epoch=0;spray.clock.value=.55;
 spray.mesh.visible=true;spray.mesh.geometry.instanceCount=4*packetsPerSource;
 for(let i=0;i<4;i++)spray.write(i,source.x,0,source.z,i*.04,1,2,1,.18+i*.16);
 function packets(){
  renderer.setRenderTarget(target);
  renderer.render(plume,cam);
  const data=new Uint16Array(target.width*target.height*4);
  renderer.readRenderTargetPixels(target,0,0,target.width,target.height,data);
  renderer.setRenderTarget(null);
  return Float32Array.from(data,T.DataUtils.fromHalfFloat);
 }
 function measure(render,shadow){
  u.marineShadow.value=shadow;
  u.incidentBow.value=black;
  const base=render();
  u.incidentBow.value=table;
  const lit=render(),peak=[0,0,0];
  for(let i=0;i<lit.length;i+=4)for(let c=0;c<3;c++)peak[c]=Math.max(peak[c],Math.abs(lit[i+c]-base[i+c]));
  return peak;
 }
 const air=u.marineAir.value.clone();
 u.marineAir.value.y=.4;u.marineAir.value.z=.25;
 const checks=[()=>capture(0),packets].map(read=>({lit:measure(read,white),shaded:measure(read,black)}));
 u.marineAir.value.copy(air);u.marineShadow.value=previous;
 spray.dispose();target.dispose();white.dispose();black.dispose();
 return checks;
}
const full=observationClimate('bow',DEFAULT_COASTAL_CLIMATE);
const pick=alt=>{
 if(alt===null)return full;
 let a=12,b=21;
 for(let i=0;i<45;i++){
  const hour=(a+b)*.5;
  if(solarGeometry({...full,solarHour:hour}).elevationDeg>alt)a=hour;
  else b=hour;
 }
 return {...full,solarHour:(a+b)*.5};
};
const capture=(rain)=>{
  u.rainOptics.value=rain;
  clouds.mesh.material=clouds.skyMaterial;
  renderer.setRenderTarget(output);
  renderer.render(clouds.scene,clouds.camera);
  const data=new Float32Array(w*h*4);
  renderer.readRenderTargetPixels(output,0,0,w,h,data);
  renderer.setRenderTarget(null);
  return data;
};

const backend=clouds.droplets.backend;
let tableError=0,shadowError=0;
let checks;
const rows=[];
for(const [index,[alt,aod,gain]] of cases.entries()){
 const c={...pick(alt),volcanicAod:aod},atm=climateAtmosphere(c);
 sky.sunDirection.value.fromArray(atm.solar.sunDirection);
 sky.sunColor.value.fromArray(atm.sunColor);
 sky.skyHorizon.value.fromArray(atm.skyHorizon);
 sky.skyZenith.value.fromArray(atm.skyZenith);
 sky.moonDir.value.fromArray(atm.lunar.moonDirection);
 sky.moonParams.value.set(atm.lunar.illumination,atm.lunar.phase,atm.nightVis??0,0);
 receivers.sunDirection.value.fromArray(atm.keyLight.direction);
 receivers.sunColor.value.fromArray(atm.keyLight.color);
 // Keep the wind field and clock fixed. Only the Sun and aerosol vary.
 clouds.update({seed:2187},atm,{speed:2,heading:0},null,0,camera.position,0);
 const rain=u.rainOptics.value;
 if(index)condition.add(new Option(alt+'° · volcanic AOD '+aod,index));
 dome.uniforms.hazeColor.value.fromArray(atm.hazeColor);
 const look=sky.sunDirection.value.clone().negate();
 look.y=0;
 look.normalize().y=Math.tan(.48);
 camera.lookAt(look.add(camera.position));
 record(index,0,scene);
 if(!clouds.droplets.target)continue;
 tableError=Math.max(tableError,compareTables({sunY:atm.solar.sunDirection[1],pressure:atm.pressureHpa,
  haze:clouds.column.haze,volcanicAod:aod,source:atm.incidentSun}));
 if(alt===null||alt===1)shadowError=Math.max(shadowError,shadeError(rain));
 if(alt===1&&!aod)checks=mistAndSpray();
 const data=capture(rain),blank=capture(0);
 for(let i=0;i<data.length;i++)delta.image.data[i]=T.DataUtils.toHalfFloat(gain*(data[i]-blank[i]));
 delta.needsUpdate=true;
 record(index,1,isolated);
 const [sx,sy,sz]=atm.solar.sunDirection;
 const peaks=[0,0,0],second=[0,0,0];
 let green=0,all=0;
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const el=(.5*Math.PI)*((y+.5)/h)**2,az=2*Math.PI*((x+.5)/w-.5);
  const mu=-((sx*Math.cos(az)+sz*Math.sin(az))*Math.cos(el)+sy*Math.sin(el));
  const theta=180/Math.PI*Math.acos(Math.min(1,Math.max(-1,mu)));
  if(theta<38||theta>55||(theta>44&&theta<49))continue;
  const i=(y*w+x)*4;
  const channels=[0,1,2].map(k=>data[i+k]-blank[i+k]);
  for(let k=0;k<3;k++){
   const peak=theta<44?peaks:second;
   peak[k]=Math.max(peak[k],channels[k]);
  }
  if(theta<44&&Math.max(...channels)>1e-7){
   all++;
   if(channels[1]>Math.max(channels[0],channels[2]))green++;
  }
 }

 const tr=document.querySelector('tbody').insertRow();
 const fmt=rgb=>rgb.map(x=>+x.toPrecision(4)).join('  ');
 for(const value of [atm.solar.elevationDeg.toFixed(2)+'°',aod,fmt(peaks),fmt(second),green+' / '+all]){
  tr.insertCell().textContent=value;
 }
 rows.push({peaks,second,green});
}
const error=renderer.getContext().getError();
condition.onchange();
if(rows.length){
 toggle.disabled=false;
 const [day,two,hazyTwo,low,ash,half,dark]=rows;
 for(const {shaded} of checks)shadowError=Math.max(shadowError,...shaded);
 const ok=!error&&tableError<.002&&shadowError===0&&day.green>0&&!low.green&&
  checks.every(({lit:[r,g,b]})=>r>g&&r>b)&&
  ['peaks','second'].every(key=>two[key][0]>hazyTwo[key][0]&&two[key][0]>low[key][0]&&
    low[key][0]>ash[key][0]&&ash[key][0]>0&&low[key][0]>low[key][1]&&low[key][0]>half[key][0])&&
  Math.max(...dark.peaks,...dark.second)===0;
 result.textContent=(ok?'Passed':'Failed')+' · '+backend+' vs CPU · maximum table error '+tableError.toPrecision(3)
  +' · mist and spray peak red '+checks.map(({lit})=>lit[0].toPrecision(3)).join(' / ')
  +' · fully shaded difference '+shadowError+' · GL error '+error;
}else{
 result.textContent=backend+' table · float readback unavailable on this device';
}
output.dispose();
delta.dispose();
isolated.material.dispose();
cpu.dispose();
geometry.dispose();
dome.dispose();
clouds.dispose();
renderer.dispose();
