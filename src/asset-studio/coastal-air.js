import {evolveCloudColumn} from './coastal-cloud-evolution.js';
// Marine boundary layer. Distances in kilometres, extinction in inverse km.
// Annual precipitation is a climate normal. Only instantaneous rain contributes
// to the low-level extinction and frontal cloud terms.
const unit = x => Math.min(1, Math.max(0, x));
// Regional convection can be visible across the Gulf even under a local
// clearing. The two tracked systems move independently of surface gusts.
// Distance is signed along the track in km. A positive radius denotes a ring.
export function horizonWeather(weather,moisture,warmth,cover){
 const regime=weather?.mode==='steady'?null:weather?.regime;
 const potential=unit((moisture-.36)*1.4+.24*warmth+.23*cover);
 const amount=potential*(weather?.mode==='auto'?1:unit(cover/.08));
 if((regime==='hurricane'||regime==='tropical-storm')&&Number.isFinite(weather.stormTrackKm)&&weather.stormRMaxKm>0){
  const radius=weather.stormRMaxKm;
  const strength=unit((2.55*radius-Math.abs(weather.stormTrackKm))/12);
  if(strength)return [amount,weather.stormTrackKm,radius,strength];
 }
 if(regime==='cold-front'){
  const distance=(weather.frontPhaseHours-.8)*32;
  const strength=unit((distance+26)/9)*unit((96-distance)/32);
  if(strength)return [amount,distance,0,strength];
 }
 return [amount,0,0,0];
}
export function condensationBaseKm(t,dewPoint,frontal,rain){
 return Math.max(.035,.125*(t-dewPoint))/(1+.52*frontal+.6*rain);
}
export function coastalAirColumn(c, solarElevation, windSpeed, weather, seaTemperature) {
 const liveWeather=weather?.mode!=='steady'?weather:null;
 const rh = unit(liveWeather?.targetRH ?? c.relativeHumidity);
 const t = liveWeather?.targetAirTemp ?? c.airTemperature;
 const gamma = Math.log(Math.max(.01, rh)) + 17.625*t/(243.04+t);
 const dewPoint = 243.04*gamma/(17.625-gamma);
 const sst = seaTemperature ?? 22.5 + 6.5*Math.cos(2*Math.PI*(c.dayOfYear-225)/365);
 const frontal = unit((1013.25-(liveWeather?.pressureHpa ?? c.surfacePressure ?? 1013.25))/21);
 const rain = unit((liveWeather?.rainRateMmHr ?? c.showerMmHr ?? weather?.rainRateMmHr ?? 0)/12);
 // Marine cold-air overturning and moist daytime convection are distinct.
 const warm = unit((sst-17)/11);
 const convective = unit(.14 + .043*(sst-t) + (.16+.54*warm*rh)*Math.max(0,solarElevation)
                         + .19*warm*rh + .26*frontal + .23*rain);
 const cover = unit((liveWeather?.cloudCover ?? c.cloudCover) + .10*frontal + .08*rain);
 const base = condensationBaseKm(t,dewPoint,frontal,rain);
 const depth = .21 + 1.7*convective + .77*frontal + .74*cover + .65*rain;
 const advectionFog = unit((dewPoint-sst+1.2)/3)*unit((rh-.74)/.24);
 const nightCooling = unit((.19-solarElevation)/.34)*Math.exp(-windSpeed/4);
 const radiationFog = unit((rh-.9)/.096)*nightCooling;
 const fog = unit(Math.max(advectionFog,radiationFog,weather?.fogDensity ?? 0));
 const middleHeight=Math.max(3.3,base+depth+.35);
 const iceHeight=Math.max(7.6,middleHeight+2.7);
 const middleCover=(!liveWeather?c.middleCover:null)??cover*unit(.15+.32*(1-warm)+.48*frontal+.19*rain+.25*rh);
 const iceCover=(!liveWeather?c.iceCover:null)??cover*unit(.33+.55*convective+.34*frontal);
 const sheetCoverage=!liveWeather && (c.iceCover!==undefined || c.middleCover!==undefined);
 return evolveCloudColumn({sheetCoverage,dewPoint,sst,base,depth,convective,cover,middleHeight,iceHeight,middleCover,iceCover,
  regional:horizonWeather(weather,rh,warm,liveWeather?cover:c.cloudCover),
  haze:.010+.071*rh**4+.07*rain,
  fog:9*fog*fog, fogHeight:.018+.095*fog+.004*Math.min(15,windSpeed),
  extinction:4.5+2*cover+4*rain, seaLevel:c.seaLevelOffset},liveWeather?.cloudLayers,liveWeather?.regime);
}

// A seeded periodic volume with independent length scales. Smooth cubic
// interpolation is baked once so sampling inside the light march is cheap.
export const CLOUD_SIDE = 48;
// Horizontal bank, lobe and erosion scales span kilometres down to tens of
// metres. The vertical profile remains independent of that horizontal scale.
export const CLOUD_PERIOD = 12;
export const CLOUD_VERTICAL_PERIOD = 36;
export function makeCloudNoise(seed) {
 let state = (seed>>>0)^0xb6a73340;
 function lattice(n) {
  const values = new Float32Array(n**3);
  for(let i=0;i<values.length;i++){
   state=(Math.imul(state,1664525)+1013904223)>>>0;
   values[i]=state/4294967296;
  }
  return values;
 }
 const grids=[5,13,24].map(n=>({n,values:lattice(n)}));
 const bytes=new Uint8Array(CLOUD_SIDE**3*4);
 for(let z=0;z<CLOUD_SIDE;z++)for(let y=0;y<CLOUD_SIDE;y++)for(let x=0;x<CLOUD_SIDE;x++){
  const o=4*(x+CLOUD_SIDE*(y+CLOUD_SIDE*z));
  for(let ch=0;ch<3;ch++){
   const {n,values}=grids[ch];
   bytes[o+ch]=Math.round(255*interpolate(values,n,1,0,(x+.5)*n/CLOUD_SIDE,(y+.5)*n/CLOUD_SIDE,(z+.5)*n/CLOUD_SIDE,true));
  }
  bytes[o+3]=255;
 }
 return bytes;
}
function interpolate(data,n,stride,ch,x,y,z,cubic=false){
 const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z);
 let u=x-ix,v=y-iy,w=z-iz;
 if(cubic){u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w);}
 const wrap=i=>((i%n)+n)%n;
 const x0=wrap(ix),x1=(x0+1)%n;
 let result=0;
 for(let k=0;k<2;k++)for(let j=0;j<2;j++){
  const row=n*(wrap(iy+j)+n*wrap(iz+k));
  result+=((1-u)*data[(row+x0)*stride+ch]+u*data[(row+x1)*stride+ch])*(j?v:1-v)*(k?w:1-w);
 }
 return result;
}
export function cloudDensity(data,c,x,y,z){
 const h=(y-c.base)/c.depth;
 if(h<=0||h>=1||c.cover<=0)return 0;
 function at(x,y,z,ch){
  const scale=CLOUD_SIDE/CLOUD_PERIOD;
  return interpolate(data,CLOUD_SIDE,4,ch,x*scale-.5,y*CLOUD_SIDE/CLOUD_VERTICAL_PERIOD-.5,z*scale-.5)/255;
 }
 const bank=at(x,1.7,z,0);
 const lobes=at(2*x,4*y,2*z,1),grain=at(5*x,8*y,5*z,2);
 // Anchor each updraft to a broad horizontal footprint. The same column
 // stays coherent from base to head while the finer lobes shape its edges.
 let lift=unit((bank-.40)/.39);lift=lift*lift*(3-2*lift);
 const top=.25+.42*bank+c.convective*(.57*lift+.37*(lobes-.5))+.18*(lobes-.5)+.115*(grain-.5);
 const mass=1.04*c.cover-.16*unit(1-c.cover/.18)**2+.87*bank+.45*lobes+.15*grain-1.23+c.convective*.28*(lift-.53);
 const bottom=.055+.15*(1-bank)+c.convective*.16*(1-lobes);
 return unit(c.cover*10)*unit(5*mass)*unit((h-bottom)*12)*unit((top-h)*10);
}
export const CLOUD_SHADOW_STEPS=14;
export function cloudTransmission(data,c,x,z,sun){
 if(sun[1]<=0||!(c.cover>0||c.middleCover>0||c.iceCover>0))return 1;
 const sy=Math.max(.065,sun[1]),ds=c.depth/(CLOUD_SHADOW_STEPS*sy);
 let tau=0;
 for(let i=0;c.cover>0&&i<CLOUD_SHADOW_STEPS;i++){
  const h=c.base+(i+.5)*ds*sy;
  tau+=cloudDensity(data,c,x+h*sun[0]/sy,h,z+h*sun[2]/sy)*ds;
 }
 const sheet=(h,kind)=>upperDeck(data,c,(x+h*sun[0]/sy)/CLOUD_PERIOD,(z+h*sun[2]/sy)/CLOUD_PERIOD,kind);
 const upper=.63*sheet(c.middleHeight,0)+.68*sheet(c.iceHeight,1);
 return Math.exp(-c.extinction*tau-upper/Math.max(.13,sun[1]));
}

// Both decks tile with the shadow field. Integer shears preserve continuity
// across its borders while giving the decks independent shapes and directions.
function upperDeck(data,c,x,z,ice){
 const sample=(u,v,w,ch)=>interpolate(data,CLOUD_SIDE,4,ch,u*CLOUD_SIDE-.5,v*CLOUD_SIDE-.5,w*CLOUD_SIDE-.5)/255;
 // Sheared ice filaments follow a slowly bending crosswind coordinate.
 const u=ice ? x+2*z+.42*(sample(x,.31,z,0)-.5) : 0;
 const shape=ice?.72*(.55*sample(u,.73,z,0)+.30*sample(u,.41,z,1)+.15*sample(2*u,.62,z,2))+.28*sample(x,.17,z,0)
  :.64*sample(x,.25,x-z,0)+.36*sample(2*x+z,.57,z,1);
 const cover=ice?c.iceCover:c.middleCover;
 const fill=c.sheetCoverage ? .2*unit((cover-.55)/.4) : 0;
 const f=unit((shape+fill-(ice?.44:.42))/(ice?.21:.32));
 return cover*f*f*(3-2*f);
}

// Inferior mirage over warm water. The geometric solar centre at last
// contact includes 34 arcminutes of refraction and 16 of solar radius.
// Separated red and green contacts span ~1–2 seconds at Gulf latitudes.
// The weather thresholds approximate the unresolved surface layer.
// https://aty.sdsu.edu/papers/Zenit/glance.html
export const solarContact = -Math.sin(50 / 60 * Math.PI / 180);
const dispersion = .000105;
function ramp(x) {
 const t = unit(x);
 return t*t*(3-2*t);
}

export function greenFlash(sunY, previousY, height, seaFetch, airDelta, wind, column) {
 const contact = sunY - solarContact;
 const prior = previousY - solarContact;
 // The fast calendar samples the sky at 10 Hz. Resolve a skipped limb
 // once, while rejecting discontinuous clock edits and day changes.
 const crossed = Math.min(contact,prior)<=0 && Math.max(contact,prior)>=dispersion && Math.abs(contact-prior)<.012;
 const phase = crossed ? .5 : contact/dispersion;
 if (!(phase>0 && phase<1)) return 0;
 const mirage = ramp((airDelta-.3)/2.2) * (1-ramp((wind-3)/7));
 // The volume resolves local gaps. Account for unresolved extinction
 // along the grazing path under a nearly closed deck as well.
 const clear = (1-ramp((column.haze+column.fog-.021)/.032)) * (1-ramp(((column.cover??0)-.72)/.26));
 const observer = ramp(height/.4)*(1-ramp((height-3)/14));
 return 4*phase*(1-phase)*mirage*clear*observer*ramp(seaFetch/250);
}
