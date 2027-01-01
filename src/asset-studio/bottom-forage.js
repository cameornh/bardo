import {advanceHabitat,changeFood,creditMeal,localStock,paidIntake,PATCH_COUNT,reserve} from './coastal-food.js';
import {nightActivity} from './wrack-hunt.js';

const source='sandAmphipods',sink='sedimentFood';
const sat=x=>Math.max(0,Math.min(1,x));
export const winterPassage=day=>sat((102-day)/44)+sat((day-280)/48);
function response(stock){
 const x=Math.max(0,stock-reserve(source));
 return x/(x+.032);
}
export const bottomPrey=(eco,key)=>response(localStock(eco,source,key));
function intensity(day,hour){
 return {sifting:.00036*nightActivity(hour),diving:.00054*winterPassage(day)};
}

// The open nursery and flyway export assimilated prey. Feces stay on
// the bed, subject to its finite storage. All fluxes use nutrient units.
function account(eco,channel,eaten,waste){
 const b=eco.marineBudget;
 b.meals+=eaten-waste;
 b[channel]=(b[channel]??0)+eaten;
 b.bottomReturn=(b.bottomReturn??0)+waste;
}
export function advanceBottomHunt(eco,h,day,hour){
 if(!eco.origins||!eco.barrierWildlife||!(h>0)||eco.resources[source]===undefined)return;
 const rates=intensity(day,hour);
 // The coast represents equal areas of bay and Gulf. Keep that split
 // when resolving individual stretches out of the regional mean.
 let bay=.5;
 advanceHabitat(eco,[source,sink],(row,key,share)=>{
  const sheltered=key?Number(key.startsWith('bay:')):bay/share;
  bay-=sheltered*share;
  for(const channel of ['sifting','diving']){
   const gross=h*rates[channel]*response(row[0])*(channel==='diving'?sheltered:1);
   const unpaid=gross-paidIntake(eco,source,key,h,gross,channel);
   const eaten=Math.min(Math.max(0,row[0]-reserve(source)),unpaid);
   if(!(eaten>0))continue;
   const waste=Math.min(.3*eaten,Math.max(0,3.2-row[1]));
   row[0]-=eaten;row[1]+=waste;
   account(eco,channel,share*eaten,share*waste);
  }
 });
}

// A physical contact resolves one tenth of an ecological hour's local
// consumption. Only the matching background pressure can spend its credit.
export function takeBottomPrey(eco,key,channel,day,hour){
 if(!eco?.origins||!eco.barrierWildlife||!key||eco.foodPatches[source]?.cells[key]?.[channel]?.paid)return 0;
 if(channel==='diving'&&!key.startsWith('bay:'))return 0;
 const ration=.1*intensity(day,hour)[channel]*bottomPrey(eco,key)/PATCH_COUNT;
 if(!(ration>0))return 0;
 const eaten=-changeFood(eco,source,key,-ration);
 if(!(eaten>0))return 0;
 const waste=changeFood(eco,sink,key,.3*eaten);
 creditMeal(eco,source,key,eaten,.25,channel);
 account(eco,channel,eaten,waste);
 return eaten;
}
