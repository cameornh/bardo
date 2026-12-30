import {gunzipSync,strFromU8} from 'three/addons/libs/fflate.module.js';
import {randomSequence} from '../family.js';
import {lunarClockHours} from '../coastal-astronomy.js';
import {intervalClimate} from '../coastal-ecology.js';
import {normalizeClimate} from '../coastal-climate.js';
import {driftField} from '../pelagic-drift.js';
import {restoreWrackBudget} from '../wrack-stock.js';
import {shoreSketches} from '../sketch-fauna/residents.js';
import {visitShoreWeather} from './strand-history.js';
import archive from './coastal-history.json' with {type:'json'};

// One joint observation of the regional food web. Choose the trajectory
// independently of the local weather stream. Calendar zero is Jan 1 at
// midnight, so a negative checkpoint is in the preceding December.
function regionalState(seed,index){
 const {samples}=archive;
 const region=Math.floor(randomSequence(seed^0xd148c92b)()*samples.length);
 const bytes=Uint8Array.from(atob(samples[region][index]),c=>c.charCodeAt(0));
 return JSON.parse(strFromU8(gunzipSync(bytes)));
}

// A legacy save may lack an entire population. Use its own regional
// trajectory at the closest calendar phase, without replaying its past.
function insectHistory(seed,day){
 const {first,spacing,samples}=archive;
 let best=0,error=Infinity;
 for(let i=0;i<samples[0].length;i++){
  const offset=Math.abs((day-1-first-i*spacing)%365);
  const distance=Math.min(offset,365-offset);
  if(distance<error){error=distance;best=i;}
 }
 return regionalState(seed,best).insects;
}

export function regionalSample(seed,dayOfYear){
 const {first,spacing}=archive;
 const index=Math.floor((dayOfYear-1)%365/spacing);
 const state=regionalState(seed,index);
 restoreWrackBudget(state);
 return {state,days:Math.floor((dayOfYear-1)%365)-first-index*spacing};
}

// Called only when creating the live beach. A save or a worker transfer
// already has these stocks, including any subsequent local disturbances.
export function establishEcology(eco,seed,climate,wind,weather,history=visitShoreWeather,tissue){
 eco.insectHistory=insectHistory;
 const arrival=normalizeClimate(climate);
 arrival.lunarHours=lunarClockHours(arrival);
 const {state,days}=regionalSample(seed,arrival.dayOfYear);
 state.seed=seed>>>0;
 if(!eco.sketchWildlife)for(const {guild} of shoreSketches)delete state.guilds[guild];
 eco.restore(state);
 eco.liveCalendar=true;
 // Offshore supply, landings and loss run throughout. Resolve the
 // massless local sample of floating fronds over the last four days.
 const rafts=eco.origins.rafts;
 rafts.field.parts.length=0;
 const dawn=intervalClimate(arrival,-arrival.solarHour);
 history({seed,climate:arrival},(day,past,hours,sky,motion)=>{
  if(day < -days || day>=0)return;
  if(day===-4&&past.solarHour===0)rafts.field=driftField(seed,undefined,tissue);
  let hour=past.solarHour;
  if(day===-1&&hours<.125){
   // The timber film resolves individual waves. Sample its atmosphere
   // at the middle of each quarter hour for the regional food web.
   const start=Math.floor((hour+1e-8)*4)/4;
   if(hour>=start+.125-1e-8||hour+hours<start+.125-1e-8)return;
   hour=start;
   hours=.25;
  }
  const c=intervalClimate(dawn,day*24+hour);
  c.airTemperature=sky.targetAirTemp;
  c.relativeHumidity=sky.targetRH;
  c.cloudCover=sky.cloudCover;
  // Hourly integration on older ordinary days. Resolve strong winds
  // and the recent shore at the normal quarter hour or finer.
  eco.step(hours,c,motion,sky,{dated:true,regionalHistory:day < -4&&motion.speed<15});
 });
 eco.step(arrival.solarHour,dawn,wind,weather,{dated:true});
 eco.setBoundary(eco.forcing(arrival,wind,0,weather));
 // The last paid meal describes who can still graze at this instant.
 // Carry it through the opening of the new ledger without billing it twice.
 const meals=eco.insectBudgets;
 eco.rebaseAfterHistory();
 for(const [kind,b] of Object.entries(meals))if(b.rations)eco.insectBudgets[kind].rations=b.rations;
}
