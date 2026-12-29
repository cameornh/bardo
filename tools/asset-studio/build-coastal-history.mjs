// Regenerate the regional sample after changing the food web. Chronological
// integration on the CPU, with no browser, terrain tiles or individual agents.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {pathToFileURL} from 'node:url';
import {CoastalEcologySim} from '../../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE as base,seasonalRegime} from '../../src/asset-studio/coastal-climate.js';
import {CoastalWeatherSim} from '../../src/asset-studio/coastal-weather.js';

const live={briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true,naturalOrigins:true};
export const seeds=[733,3191,842,4253],years=15;
export const first=-30,spacing=15,last=330;
export const destination=new URL('../../src/asset-studio/island-shore/coastal-history.json',import.meta.url);

// Take a copy before reopening the books. The continuous reference run
// never pays its opening stocks a second time or loses a cohort at a sample.
export function pack(snapshot){
 const copy=new CoastalEcologySim(live);
 copy.restore(snapshot);
 copy.rebaseAfterHistory();
 const state=copy.snapshot();
 delete state.fluxes; // rate diagnostics are recomputed by the first interval
 delete state.origins.rafts.field; // individual samples carry no regional mass
 const json=JSON.stringify(state,(key,v)=>{
  if(typeof v==='number')assert.ok(Number.isFinite(v),key);
  return v;
 });
 return gzipSync(json,{level:9}).toString('base64');
}

// A checkpoint comparison can seek the weather without re-integrating
// the previous years of biology. Always consume the same atmosphere stream.
export function run(seed,visit,{state,from=-365*years,until=365,airOffset=0}={}){
 const sky=new CoastalWeatherSim(seed^0x52bfb267);
 sky.setMode('auto');
 const e=new CoastalEcologySim(live);
 e.liveCalendar=true;
 const c={...base,solarHour:0,dayOfYear:1,lunarHours:-years*365*24};
 if(state)e.restore(state);
 else e.reset(seed,c);
 e.origins.rafts.field.parts.length=0;
 for(let d=-years*365;d<until;d++){
  c.dayOfYear=1+(d+years*365)%365;
  if(d>=from&&(d%365===0||d===364)){
   for(const v of [e.marineBalance(),...Object.values(e.shoreBalance())])assert.ok(Math.abs(v)<1e-6,String(v));
   console.info(seed,d,e.succession.cover);
  }
  if(d>=from)visit(d,e);
  const mean=seasonalRegime(c.dayOfYear).meanAirTempC;
  for(let h=0;h<24;h+=2){
   c.solarHour=h;
   c.lunarHours=d*24+h;
   c.airTemperature=mean-2.2*Math.cos((h-2.5)*Math.PI/12);
   sky.advanceAtmosphere(30,c,null,240);
   if(d<from)continue;
   // Apply a sensitivity experiment only after sampling the atmosphere.
   // Paired runs still receive the same storms, sunlight, wind and tides.
   const past={...c,airTemperature:sky.targetAirTemp+airOffset,relativeHumidity:sky.targetRH,cloudCover:sky.cloudCover};
   e.step(2,past,{speed:sky.windSpeed,heading:sky.windHeading},sky,{dated:true});
  }
 }
 return e;
}

export function write(samples){
 const data={years,first,spacing,seeds,samples};
 writeFileSync(destination,JSON.stringify(data,null,1)+'\n');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const samples=seeds.map(seed=>{
  const row=[];
  run(seed,(d,e)=>{
   if(d>=first&&d<=last&&(d-first)%spacing===0)row.push(pack(e.snapshot()));
  });
  return row;
 });
 write(samples);
}
