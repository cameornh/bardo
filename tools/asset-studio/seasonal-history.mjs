// Regional control for finding 17. Match the final four days exactly.
// Compare different lengths of the preceding growing season without
// traversing a discontinuous loop of the same tidal day.
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE as base,gulfTideState,seasonalRegime} from '../../src/asset-studio/coastal-climate.js';

const live={briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true,naturalOrigins:true};
function sample(seed,day,age,storm){
 const e=new CoastalEcologySim(live);
 function past(back){
  const dayOfYear=(day-1-back+365)%365+1;
  const temp=seasonalRegime(back>4?dayOfYear:day).meanAirTempC;
  return {...base,dayOfYear,lunarHours:(day-1-back)*24+base.solarHour,airTemperature:temp};
 }
 e.reset(seed,past(age-4));
 e.liveCalendar=true;
 for(let back=age-4;back>0;back--){
  // Vary the age of an earlier overwash event with all subsequent
  // boundary conditions held identical. No edits to cover or food.
  const wind=back===storm?{speed:25,heading:65}:null;
  e.step(24,past(back),wind,null,{dated:true});
 }
 assert.ok(Math.abs(e.tide.effectiveDatumM-gulfTideState(past(0)).effectiveDatumM)<1e-10);
 const {pioneer,scrub}=e.succession.cover;
 const {bedWorms,epiphytes}=e.resources;
 const {hermitCrabs}=e.guilds;
 const {freshwaterLens}=e.cycles;
 const stocks={pioneer,scrub,bedWorms,hermitCrabs,epiphytes,freshwaterLens};
 for(const k in stocks){
  assert.ok(Number.isFinite(stocks[k]));
  stocks[k]=+stocks[k].toFixed(4);
 }
 return {day,seed,age,storm,...stocks};
}
console.log('CPU · continuous solar and tidal days · storm in days before arrival (0 for none)');
for(const [seed,day] of [[2187,12],[9031,155],[504,295]]){
 const rows=[[4,0],[34,0],[64,0],[64,30],[64,7]];
 console.table(rows.map(([age,storm])=>sample(seed,day,age,storm)));
}
