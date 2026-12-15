import {MathUtils,Vector2,Vector4} from 'three';
import {PolarLighting,polarSheets,polarShear,sheetCount} from './polar-light.js';
import {activeShowers,diamondDust,meteorAt,meteorTrack,poleward,samplePulse,spaceWeather,spriteVisibility} from './upper-atmosphere.js';

export class UpperSky{
 constructor(material,settings){
  this.settings=settings;
  this.lighting=new PolarLighting();
  this.u=material.uniforms;
  material.defines.UPPER_SKY=1;
  for(const name of ['upperAir','magnetic','burnStart','burnAxis','discharge','emission'])this.u[name]={value:new Vector4(0,0,0,0)};
  this.u.polarSheets={value:new Float32Array(sheetCount*12)};
  this.u.polarShear={value:new Vector4()};
  this.u.magneticNorth={value:new Vector2(poleward.x,poleward.z)};
 }
 update(garden,time,wind,eye){
  const altitude=eye.y??eye;
  const {airClimate:a,weather:w,land,starlight}=garden;
  if(!a)return;
  const {storm}=w,c=a.climate,u=this.u,input=this.settings;
  const active=w.mode!=='steady';
  const temp=active?w.targetAirTemp:c.airTemperature,rh=active?w.targetRH:c.relativeHumidity;
  const speed=active?w.windSpeed:(wind?.speed??c.prevailingWindSpeed);
  const ice=(input.iceFraction??1)*diamondDust(temp,rh,speed)*(1-MathUtils.smoothstep(altitude-c.seaLevelOffset,80,420))*
   (1-MathUtils.smoothstep(active?w.rainIntensity:(c.showerMmHr??0)/12,0,.15))*
   (1-MathUtils.smoothstep(active?w.cloudCover:c.cloudCover,.43,.94));
  const moon=a.lunar.illumination*MathUtils.smoothstep(a.lunar.moonDirection[1],0,.45);
  const night=MathUtils.smoothstep(-a.solar.elevationDeg,4,15)*(1-.61*moon);
  const space=spaceWeather(c,time,input);
  this.lighting.update(space,time,night,(active?w.cloudCover:c.cloudCover)??0,w.fogDensity??0,
   active?(w.rainIntensity??0):(c.showerMmHr??0)/12);
  u.upperAir.value.set(time,night,space.airglow,ice);
  if(space.aurora+space.steve>0){
   polarSheets(space,u.polarSheets.value);
   polarShear(space,time,u.polarShear.value);
  }
  u.magnetic.value.set(111*space.offset,Math.sign(space.latitude),space.aurora,space.steve);
  if(this.day!==c.dayOfYear||this.spin!==starlight.spin||this.hours!==starlight.hours||this.latitude!==c.latitude){
   this.day=c.dayOfYear;this.spin=starlight.spin;this.hours=starlight.hours;this.latitude=c.latitude;
   this.streams=activeShowers(this.day,u.equatorToSky.value);
  }
  const stream=this.streams[0];
  const track=input.burn&&stream?.rate>0?meteorTrack(stream,input.burn,input.age):
   meteorAt(this.streams,time,land.seed);
  u.burnStart.value.w=0;
  if(track){
   const {origin,tangent,theta,light}=track;
   u.burnStart.value.set(origin.x,origin.y,origin.z,light);
   u.burnAxis.value.set(tangent.x,tangent.y,tangent.z,theta);
  }
  let pulse;
  if(input.pulses)pulse=samplePulse(input.pulses,input.age-.000005,input.age+.000005);
  else if(storm){
   if(storm.preview!=null&&storm.last){
    pulse=samplePulse(storm.last.upper,storm.preview-.00005,storm.preview+.00005);
   }else if(!storm.upper.length){
    this.livePulse=null;
    this.shutter=storm.elapsed;
   }else if(this.shutter!==storm.elapsed||this.scrubbing){
    const from=this.shutter<storm.elapsed?Math.max(storm.elapsed-.5,this.shutter):storm.elapsed-.001;
    this.livePulse=samplePulse(storm.upper,from,storm.elapsed);
    this.shutter=storm.elapsed;
   }
   this.scrubbing=storm.preview!=null;
   if(!this.scrubbing)pulse=this.livePulse;
  }
  u.emission.value.z=0;
  if(pulse){
   const family={elves:1,halo:2,sprite:3,starter:4,jet:4,gigantic:4}[pulse.kind];
   const visibility=family===3?spriteVisibility(
    Math.hypot(pulse.x-(eye.x??0)*.001,pulse.z-(eye.z??0)*.001),altitude*.001,pulse.base,pulse.top):1;
   u.emission.value.set(family,pulse.phase,pulse.level*visibility,pulse.seed);
   u.discharge.value.set(pulse.x,pulse.z,pulse.base,pulse.top);
  }
  this.report={backend:'CPU events · WebGL 2 sky',...space,night,ice,shower:stream?.name,
   rate:stream?.rate??0,meteor:track?.name,discharge:pulse?.kind};
 }
}
