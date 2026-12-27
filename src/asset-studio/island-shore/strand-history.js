import {coastalDatum,gulfTideState,normalizeClimate,seasonalRegime} from '../coastal-climate.js';
import {CoastalWeatherSim} from '../coastal-weather.js';
import {gulfWaves,swellAmplitude,swellProfile,WAVE_BANDS} from '../ocean.js';
import {unit} from './grain-bridges.js';

export function timberAir(humidity,temperature,speed,rainRate){
 const rain=Math.max(0,rainRate)/3600;
 // kg/m²/s. Ambient heat and mass reservoirs, as for exposed sand.
 const loss=.00019*(1-unit(humidity))*(1+.10*Math.min(speed,24))
  *Math.exp(Math.max(-2,Math.min(1,.055*(temperature-293.15))));
 return {rain,loss};
}

// A regional boundary condition, shared by all the wood on the strand.
// The spectrum may not yet exist when the beach is built. Reconstruct the
// principal Gulf trains in isolation, without seeking the live sea.
export function incidentSwell(seed){
 const {angle,metres}=WAVE_BANDS[1];
 return gulfWaves({metres,cos:Math.cos(angle),sin:Math.sin(angle)},seed);
}
export function waveHeight(waves,speed,time){
 let sum=0;
 for(const w of waves)sum+=w.weight*swellProfile(w.phase-w.omega*time);
 return swellAmplitude(speed)*sum;
}

// Include the full storm season and winter lows. Use the diurnal
// clock (15 simulation seconds/hour). Finish with the selected conditions
// on the current day. Automatic weather has its own stream so this cannot
// advance the next storm, a lightning discharge, or the world calendar.
export function visitShoreWeather(land,visit){
 const c=normalizeClimate(land.climate),past={...c};
 const sky=new CoastalWeatherSim(land.seed^0x52bfb267);
 sky.setMode('auto');
 const wind={speed:c.prevailingWindSpeed,heading:c.prevailingWindHeading};
 const day=c.dayOfYear,secondsPerHour=15;
 // Anchor the daily random draws to the calendar. Asking for an earlier
 // hour of the same world must not draw a new year of storms.
 for(let d=-365-Math.floor(day-1);d<=0;d++){
  past.dayOfYear=1+((day-1+d)%365+365)%365;
  const until=d?24:c.solarHour;
  const mean=seasonalRegime(past.dayOfYear).meanAirTempC;
  if(!d)sky.setMode('steady');
  // Resolve the recent film more finely than the older seasonal envelope.
  // During overwash, a single wave sample can miss the whole surge.
  const step=d < -30 ? 2 : d < -4 ? 1 : d < -1 ? .5 : 1/24;
  let interval=step;
  let hour=0;
  while(hour<until-1e-9){
   const hours=Math.min(interval,until-hour),dt=secondsPerHour*hours;
   past.solarHour=hour;
   hour+=hours;
   past.airTemperature=d?mean-2.2*Math.cos((past.solarHour-2.5)*Math.PI/12):c.airTemperature;
   sky.advanceAtmosphere(dt,past,wind,3600/secondsPerHour);
   const offset=24*d+past.solarHour+hours/2-c.solarHour;
   const motion={speed:sky.windSpeed,heading:sky.windHeading};
   const tide=gulfTideState(c,offset,motion,sky.pressureHpa);
   interval=tide.overwashRisk>.5?Math.min(step,.125):step;
   if(d>=-365)visit(d,past,hours,sky,motion,tide,offset);
  }
 }
}

export function strandHistory(land,waves=incidentSwell(land.seed)){
 const history=[];
 visitShoreWeather(land,(day,past,hours,sky,motion,tide,offset)=>{
  // Clip the oldest interval to one year before arrival.
  const length=Math.min(hours,365*24+offset+hours/2);
  if(length<=0)return;
  const env=timberAir(sky.targetRH,sky.targetAirTemp+273.15,sky.windSpeed,sky.rainRateMmHr);
  const wave=waveHeight(waves,motion.speed,(offset+(hours-length)/2)*15);
  history.push({dt:length*15,level:coastalDatum(tide),wave,env});
 });
 return history;
}
