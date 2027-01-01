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
 return graze(eco,source,key,channel,ration);
}

function graze(eco,source,key,channel,ration){
 const eaten=-changeFood(eco,source,key,-ration);
 if(!(eaten>0))return 0;
 const waste=changeFood(eco,sink,key,.3*eaten);
 creditMeal(eco,source,key,eaten,.25,channel);
 account(eco,channel,eaten,waste);
 return eaten;
}

// Open visitors draw on existing tissue. Rhizomes share the live grass
// stock. Its rooted area and winter passage limit accessible biomass.
// Integrate the same saturating intake in a survey and on an unseen coast.
const grazers={
 rooting:{food:'seagrassHealth',half:.23,rate:.00041,bay:true},
 sieving:{food:'plankton',half:.19,rate:.00053,bay:false}
};
function availability(profile,stock){
 const x=Math.max(0,stock-reserve(profile.food));
 return x/(x+profile.half);
}
function pressure(profile,eco,day){
 return profile.rate*(profile.bay?winterPassage(day)*eco.meadowCover:1);
}
export function meadowFood(eco,key,channel){
 const profile=grazers[channel];
 if(!key||profile.bay&&!key.startsWith('bay:'))return 0;
 return availability(profile,localStock(eco,profile.food,key));
}
export function grazeMeadow(eco,key,channel,day,exposure){
 const profile=grazers[channel];
 if(!eco?.origins||!eco.barrierWildlife||!key||!(exposure>0))return 0;
 const rate=pressure(profile,eco,day)*meadowFood(eco,key,channel);
 if(!(rate>0))return 0;
 // Many mouths can sample a single patch in one ecology interval.
 const paid=eco.foodPatches[profile.food]?.cells[key]?.[channel]?.paid??0;
 const remaining=.1*rate-paid;
 if(!(remaining>0))return 0;
 return graze(eco,profile.food,key,channel,Math.min(remaining,exposure*rate)/PATCH_COUNT);
}
export function advanceMeadowVisits(eco,h,day){
 if(!eco.origins||!eco.barrierWildlife||!(h>0))return;
 const roots=grazers.rooting,school=grazers.sieving;
 const demand=[h*pressure(roots,eco,day),h*pressure(school,eco,day)];
 let bay=.5;
 advanceHabitat(eco,[roots.food,school.food,sink],(row,key,share)=>{
  const sheltered=key?Number(key.startsWith('bay:')):bay/share;
  bay-=sheltered*share;
  for(let i=0;i<2;i++){
   const channel=i?'sieving':'rooting',profile=grazers[channel];
   const gross=demand[i]*availability(profile,row[i])*(profile.bay?sheltered:1);
   const unpaid=gross-paidIntake(eco,profile.food,key,h,gross,channel);
   const eaten=Math.min(row[i]-reserve(profile.food),unpaid);
   if(!(eaten>0))continue;
   const waste=Math.min(.3*eaten,Math.max(0,3.2-row[2]));
   row[i]-=eaten;row[2]+=waste;
   account(eco,channel,share*eaten,share*waste);
  }
 });
}
