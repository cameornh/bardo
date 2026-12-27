// Compare generation with a longer, quarter-hour CPU replay. End on the
// same lunar and solar clocks. The January control starts in the preceding
// December on the same trajectory, without crossing into a different year.
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE as base,seasonalRegime} from '../../src/asset-studio/coastal-climate.js';
import {regionalSample,establishEcology} from '../../src/asset-studio/island-shore/ecology-history.js';
import {visitShoreWeather} from '../../src/asset-studio/island-shore/strand-history.js';
import {residuals} from '../coastal-recovery.mjs';

const live={briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true,naturalOrigins:true};
const world=()=>new CoastalEcologySim(live);
const worst=e=>Math.max(...Object.values(residuals(e)));
function read(e){
 const {bedWorms,sedimentFood,epiphytes}=e.resources;
 return {...e.succession.cover,bedWorms,hermits:e.guilds.hermitCrabs,sedimentFood,epiphytes,
  lens:e.cycles.freshwaterLens,seeds:e.dunes.seeds,mice:e.dunes.mice,lizards:e.guilds.racerunners,
  bees:e.dunes.bees,beeAdults:e.beeNest.bees,provisions:e.beeNest.provisions,pupae:e.beeNest.pupae,
  snakes:e.dunes.snakes,snakeAdults:e.coachwhipNest.snakes,clutch:e.coachwhipNest.eggs,young:e.coachwhipNest.young};
}
function generate(seed,c,storm=0){
 const e=world();
 establishEcology(e,seed,c,null,null,(land,visit)=>{
  visitShoreWeather(land,(day,past,h,sky,motion)=>{
   // The only intervention is the wind. The ordinary equations determine
   // surge, export, sediment disturbance and any mortality.
   if(storm&&day===-storm)motion={speed:25,heading:65};
   visit(day,past,h,sky,motion);
  });
 });
 return read(e);
}
function control(seed,c,extraDays){
 const e=world();
 assert.ok(c.dayOfYear>extraDays);
 const {state,days}=regionalSample(seed,c.dayOfYear-extraDays);
 state.seed=seed;
 e.restore(state);
 // The local pelagic markers have no feedback to the food web.
 e.origins.rafts.field.parts.length=0;
 let elapsed=0;
 visitShoreWeather({seed,climate:c},(day,past,h,sky,motion)=>{
  if(day>=0||day < -days-extraDays)return;
  const p={...past,airTemperature:sky.targetAirTemp,relativeHumidity:sky.targetRH,cloudCover:sky.cloudCover,
   lunarHours:(c.dayOfYear-1+day)*24+past.solarHour};
  e.step(h,p,motion,sky,{dated:true});
  elapsed+=h;
 });
 assert.ok(Math.abs(elapsed-24*(days+extraDays))<1e-8);
 e.step(c.solarHour,{...c,solarHour:0},null,null,{dated:true});
 assert.ok(worst(e)<1e-7);
 return read(e);
}
function stats(values,first,second){
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const x=values.map(v=>v[first]),y=values.map(v=>v[second]);
 const sd=a=>Math.sqrt(mean(a.map(v=>(v-mean(a))**2)));
 const scale=sd(x)*sd(y);
 return {first,mean:mean(x),sd:sd(x),second,otherMean:mean(y),otherSD:sd(y),
  correlation:scale?mean(x.map((v,i)=>(v-mean(x))*(y[i]-mean(y))))/scale:null};
}
function compare(a,b){
 const pairs=[['bedWorms','hermits'],['bees','provisions'],['snakes','lizards'],['mice','snakes']];
 console.table(pairs.flatMap(keys=>[{path:'load',...stats(a,...keys)},{path:'long',...stats(b,...keys)}]));
}
const generated=[],reference=[],previous=[];
for(const dayOfYear of [31,155,295]){
 const c={...base,dayOfYear,airTemperature:seasonalRegime(dayOfYear).meanAirTempC};
 const results=[];
 for(const seed of [2187,9031,1,6]){
  const a=generate(seed,c),b=control(seed,c,30);
  const raw=world();
  raw.liveCalendar=true;
  raw.reset(seed,c);
  previous.push(read(raw));
  generated.push(a);reference.push(b);
  results.push({seed,path:'load',...a},{seed,path:'long',...b});
  if(seed===2187){
   const same=control(seed,c,0);
   results.push({seed,path:'fine',...same});
   for(const storm of [7,30])results.push({seed,path:'storm '+storm,...generate(seed,c,storm)});
  }
 }
 console.log('Day',dayOfYear);
 compare(generated.slice(-4),reference.slice(-4));
 console.table(results.map(r=>Object.fromEntries(Object.entries(r).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(5):v]))));
}
compare(generated,reference);
const errors={};
for(const k of Object.keys(generated[0])){
 const diffs=group=>group.map((r,i)=>Math.abs(r[k]-reference[i][k]));
 const mean=group=>diffs(group).reduce((s,x)=>s+x,0)/group.length;
 errors[k]={previousMean:mean(previous),generatedMean:mean(generated),largest:Math.max(...diffs(generated))};
}
console.log('Absolute differences from the longer replay');
console.table(errors);
for(const key of ['pioneer','foredune','scrub','bedWorms','hermits','bees','snakes']){
 assert.ok(errors[key].generatedMean<errors[key].previousMean,key);
}
