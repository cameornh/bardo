import {lunarClockHours} from './coastal-astronomy.js';
import {gulfPassages} from './coastal-migration.js';

// Explicit calendar travel advances an ordinary solar day in 24 ecological hours.
export function advanceSurveyCalendar(climate,hours,seasonFraction=null){
 const solar=climate.solarHour+hours;
 const dayFraction=seasonFraction===null?solar/24:seasonFraction+hours/24;
 climate.lunarHours=lunarClockHours(climate)+hours;
 climate.dayOfYear=1+(climate.dayOfYear-1+Math.floor(dayFraction))%365;
 climate.solarHour=solar%24;
 return seasonFraction===null?0:dayFraction%1;
}

export async function seekSquidVisit({ecology,seenVisit,locate,advance,cancelled,progress}){
 const cohort=ecology.migration['brief-squid'];
 const route=gulfPassages['brief-squid'];
 let hours=0,lastYield=performance.now();
 while(!cancelled()){
  if(cohort.mass>0 && cohort.visits!==seenVisit){
   const view=locate();
   if(view)return {hours,view,visit:cohort.visits};
  }
  if(hours>=365*24)break;
  // Search at quarter-hour resolution near arrival. The regional solver also
  // substeps the longer stretches of the clock at its usual quarter-hour rate.
  const interval=cohort.mass && cohort.visits===seenVisit?cohort.stay-cohort.age:cohort.rest;
  const outsideSeason=ecology.season.day<route.start || ecology.season.day>route.end;
  let step=cohort.mass?1:.25;
  if(interval>0)step=Math.min(4,Math.ceil(interval*4)/4);
  if(outsideSeason)step=4;
  step=Math.min(365*24-hours,step);
  advance(step);
  hours+=step;
  if(performance.now()-lastYield>=32){
   progress(hours);
   await new Promise(resolve=>setTimeout(resolve,0));
   lastYield=performance.now();
  }
 }
 return {hours,cancelled:cancelled()};
}
