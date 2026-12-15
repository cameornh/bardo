// Atmospheric inputs and event clocks are independent of the viewer. Distances
// in the upper atmosphere are km, times seconds, angles degrees unless noted.
import {Matrix3,Vector3,MathUtils} from 'three';
import {northAngle} from './coastal-astronomy.js';

const rad=Math.PI/180, smooth=MathUtils.smoothstep, mix=MathUtils.lerp;
export const poleward=new Vector3(Math.sin(northAngle),0,Math.cos(northAngle));
function random(n){
 n=Math.imul(n^(n>>>16),0x7feb352d);
 n=Math.imul(n^(n>>>15),0x846ca68b);
 return ((n^(n>>>16))>>>0)/4294967296;
}
function drift(t,seed){
 const n=Math.floor(t);
 return mix(random(n+seed),random(n+seed+1),smooth(t-n,0,1));
}

// Centered dipole approximation. An explicit magnetic latitude can replace
// this coarse geographic conversion, independently of temperature and humidity.
export function magneticLatitude(lat,lon=-85.73){
 const p=80.8*rad,b=lat*rad;
 return Math.asin(Math.sin(b)*Math.sin(p)+Math.cos(b)*Math.cos(p)*Math.cos((lon+72.7)*rad))/rad;
}
export function spaceWeather(c,seconds,inputs={}){
 const latitude=inputs.magneticLatitude??c.magneticLatitude??magneticLatitude(c.latitude,c.longitude);
 const t=(c.dayOfYear-1)*24+c.solarHour+seconds/3600;
 // Synthetic activity only. Kp varies over hours, substorm flow over minutes.
 const kp=inputs.kp??c.kp??(.6+2.6*drift(t/3,481)+4.4*smooth(drift(t/9,93),.79,1));
 const flow=inputs.flow??c.substormFlow??smooth(drift(t*2,257),.72,.98);
 const boundary=66-2*kp,offset=boundary-Math.abs(latitude);
 const nightSide=.5+.5*Math.cos((c.solarHour-23)*Math.PI/12);
 const aurora=smooth(offset,-16,-7)*(1-smooth(offset,3,8))*(.19+.09*kp)*nightSide;
 const steve=smooth(kp,2,4)*smooth(flow,.55,.95)*smooth(offset,1,3)*(1-smooth(offset,6,8.5))*nightSide;
 const phase=6.28*drift(t/4,812);
 return {latitude,kp,flow,aurora,steve,offset,phase,airglow:(.65+.45*drift(t/2,144))*(inputs.glowGain??1)};
}

// Saturation over ice from relative humidity with respect to liquid water.
// Below -10 C a shallow, calm saturated layer can sustain diamond dust.
export function diamondDust(temp,rh,wind){
 if(temp>=-10||wind>=5||rh<=0)return 0;
 const iceRH=rh*Math.exp(17.625*temp/(243.04+temp)-22.587*temp/(273.86+temp));
 return smooth(-temp,10,19)*smooth(iceRH,.99,1.08)*(1-smooth(wind,1.4,5));
}

// Additional clear-air extinction on the way to a sprite. Approximate the
// slant column through an exponential atmosphere, limited by Earth curvature.
// The cloud renderer handles local cloud opacity separately. The upper
// limit includes a visibility allowance for a short, deep-red flash.
export function spriteVisibility(rangeKm,eyeKm,base,top){
 const height=base+.64*(top-base)-eyeKm-rangeKm*rangeKm/12742;
 const distance=Math.max(.001,Math.hypot(rangeKm,height));
 const slope=height/distance;
 const column=Math.exp(-Math.max(0,eyeKm)/6.5)/Math.sqrt(slope*slope+.0025);
 // Looking up the streamers foreshortens the luminous columns. Retain
 // a faint unresolved crown, and fade as we rise through the emitting layer.
 const projected=.12+.88*rangeKm/distance;
 return .145*projected*Math.exp(-.34*column)*(1-smooth(eyeKm,base,top));
}

// Horizontal hexagonal plates. Minimum deviation of the vertical side faces
// uses the effective index. A basal/side path exists on one side of the
// critical angle only. Return sin(elevation) for arcs, radians for sundogs.
export function plateAngles(s,n=1.31){
 const q=n*n-s*s,k=.5*Math.sqrt(q/Math.max(.000001,1-s*s));
 return {dog:k<1?2*Math.asin(k)-Math.PI/3:null,
  zenith:n*n-1+s*s<=1?Math.sqrt(n*n-1+s*s):null,horizontal:q<=1?Math.sqrt(1-q):null};
}

// IMO 2026 table 5. Peak day, RA, declination, speed (km/s), ZHR,
// representative half-width (days). The last column is a smooth approximation.
export const showers=[
 ['Quadrantids',3,230,49,41,80,.55],['Lyrids',112,271,34,49,18,1.6],
 ['Eta Aquariids',126,338,-1,66,50,4.5],['Southern Delta Aquariids',212,340,-16,41,25,5],
 ['Perseids',225,48,58,59,100,2.2],['Orionids',294,95,16,66,20,3],
 ['Leonids',321,152,22,71,15,1.4],['Geminids',348,112,33,35,150,1.65],
 ['Ursids',356,217,76,33,10,1.3]
];
export function activeShowers(day,matrix){
 const streams=[];
 for(const [name,peak,ra,dec,speed,zhr,width] of showers){
  const delta=(day-peak+547.5)%365-182.5;
  const rate=zhr*2**(-Math.abs(delta/width));
  if(rate<.25)continue;
  const a=ra*rad,b=dec*rad;
  const radiant=new Vector3(Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b))
   .applyMatrix3(matrix instanceof Matrix3?matrix:new Matrix3().fromArray(matrix));
  streams.push({name,speed,radiant,rate:rate*Math.max(0,radiant.y)});
 }
 return streams.sort((a,b)=>b.rate-a.rate);
}

// Generate the burn in a plane through the radiant. Its apparent angular
// velocity falls near the radiant and on longer, low-elevation slant paths.
export function meteorTrack(stream,seed,age){
 const {radiant,speed}=stream;
 const axis=new Vector3().crossVectors(radiant,Math.abs(radiant.y)>.99?new Vector3(1,0,0):new Vector3(0,1,0)).normalize();
 axis.applyAxisAngle(radiant,random(seed+1)*2*Math.PI);
 const a=.22+random(seed+2)*1.13;
 // Keep both ascending and descending trails. Only reflect a path whose
 // initial burn would be below the horizon.
 if(radiant.y*Math.cos(a)+axis.y*Math.sin(a)<0)axis.negate();
 const origin=radiant.clone().multiplyScalar(Math.cos(a)).addScaledVector(axis,Math.sin(a));
 const tangent=axis.multiplyScalar(Math.cos(a)).addScaledVector(radiant,-Math.sin(a));
 const duration=(16+random(seed+3)*18)/speed;
 const distance=100/Math.sqrt(.03+origin.y**2);
 const end=Math.min(age,duration)*speed;
 const theta=Math.atan2(end*Math.sin(a),distance-end*Math.cos(a));
 const light=smooth(age,0,.035)*(1-smooth(age,duration*.78,duration+.28));
 return {origin,tangent,theta,light:light*(.45+random(seed+4)**4*2.5),duration,name:stream.name};
}
export function meteorAt(streams,seconds,seed){
 // One independent opportunity per stream and two-second bin. Keep the
 // previous bin for trails across the boundary, even at low frame rates.
 let brightest=null;
 for(const s of streams){
  if(s.rate<=0)continue;
  for(let i=Math.floor(seconds/2)-1;i<=Math.floor(seconds/2);i++){
   const id=Math.imul(i,7321)+Math.imul(seed,2377)+s.name.charCodeAt(0)*311+s.speed;
   if(random(id)>=s.rate/1800)continue;
   const age=seconds-i*2-random(id+5)*2;
   if(age<0||age>1.35)continue;
   const track=meteorTrack(s,id,age);
   if(track.light>(brightest?.light??0))brightest=track;
  }
 }
 return brightest;
}

// Separate the EMP (peak current), quasi-electrostatic response (charge
// moment) and upward escape (mixed-phase convection). Source height,
// branching odds and luminosity are proxies, not a resolved plasma model.
export function upperPulses(bolt,weather){
 const pulses=[],seed=bolt.id*1193+Math.round(bolt.x*.3+bolt.z*.7);
 const add=(kind,time,duration,base,top)=>pulses.push({kind,time,duration,base,top,
  x:bolt.x*.001,z:bolt.z*.001,seed:random(seed+17)*40});
 if(bolt.kind==='cloud'){
  const lift=smooth(weather.windTurbulence??0,.28,.85)*smooth(weather.rainIntensity??0,.20,.8);
  const escape=bolt.escape??random(seed);
  if(escape>=.065*lift)return pulses;
  const top=escape<.002*lift?88:escape<.028*lift?42:24;
  add(top===88?'gigantic':top===42?'jet':'starter',bolt.attachment,top===88?.47:top===42?.29:.13,12+4*lift,top);
  return pulses;
 }
 for(const s of bolt.strokes)if(s.peak>=85000)add('elves',s.time+.00030,.001,88,92);
 const last=bolt.strokes.at(-1);
 // Only a minority of the existing ground flashes sample an upper positive
 // reservoir. This does not change current or charge delivered at the ground.
 const height=bolt.sourceKm??(random(seed+9)<.12?10.5:bolt.cloudY*.001);
 const c=bolt.continuing;
 const fast=last.charge??0;
 const moment=height*(fast+(c?c.amps*c.duration:0));
 for(const [kind,threshold,lag,duration,base,top] of [['halo',230,.001,.006,73,83],['sprite',390,.005,.065,43,88]]){
  if(moment<threshold)continue;
  const delay=c?Math.max(0,threshold/height-fast)/c.amps:0;
  add(kind,last.time+delay+lag,duration,base,top);
 }
 return pulses;
}
export function samplePulse(pulses,from,to){
 let result=null;
 for(const pulse of pulses){
  const a=Math.max(from,pulse.time),b=Math.min(to,pulse.time+pulse.duration);
  if(b<a||a>=pulse.time+pulse.duration)continue;
  const phase=((a+b)*.5-pulse.time)/pulse.duration;
  // Integrate short flashes over the shutter. A mild perceptual compression
  // preserves their visibility without extending their simulated lifetime.
  const level=Math.sqrt(Math.min(1,(b-a)/Math.max(.00000001,to-from)))*
   smooth(phase,0,.09)*(1-smooth(phase,.52,1));
  if(level>(result?.level??0))result={...pulse,phase,level};
 }
 return result;
}
