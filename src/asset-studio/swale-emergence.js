import {advanceHabitat,changeFood,creditMeal,localStock,paidIntake,PATCH_COUNT,reserve} from './coastal-food.js';

// Model an open population of adult surface hunters. Only the fraction
// of the larval stock emerging through the film is exposed. The same
// pressure acts on unresolved water, including while a sector is away.
const sat=x=>Math.max(0,Math.min(1,x));
const source='swaleLarvae',sink='swaleNutrients';
// A fall passage, winter visitors and a spring return. The open flyway
// supplies visits, not breeding pairs. These are model windows in days.
export function tealSeason(day){
 const winter=sat((132-day)/34)+sat((day-225)/33);
 const peak=Math.max(0,1-Math.min(Math.abs(day-83),Math.abs(day-265))/40);
 return winter*(.58+.42*peak);
}
const exposed=(c,stock)=>sat((c.freshwaterLens-.42)/.4)*sat((c.swaleDO-.18)/.45)*
 sat((.32-c.swaleSalinity)/.16)*Math.max(0,stock-reserve(source));
export function surfaceSupply(eco,key){
 if(!eco?.origins)return 0;
 const x=exposed(eco.cycles,localStock(eco,source,key));
 return x/(x+.44);
}
// Surface insects and dabbling birds draw from the same larvae. Each
// keeps a distinct prepayment so one cannot cancel the other's intake.
const skim={channel:'surfaceHunt',supply(c,stock){
 const x=exposed(c,stock);return .004*x/(x+.44);
}};
function shallowFood(c,stock){
 const x=sat((c.freshwaterLens-.26)/.43)*sat((.52-c.swaleSalinity)/.29)*Math.max(0,stock-reserve(source));
 return x/(x+.45);
}
const dabble={channel:'dabbling',supply(c,stock,day){
 return .003*tealSeason(day)*shallowFood(c,stock);
}};
export function dabblingSupply(eco,key){
 return eco?.origins&&eco.barrierWildlife?shallowFood(eco.cycles,localStock(eco,source,key)):0;
}
function account(eco,channel,amount,recycled,seen){
 const b=eco.origins[channel]??={observed:0,background:0,recycled:0,exported:0};
 b[seen?'observed':'background']+=amount;
 b.recycled+=recycled;
 b.exported+=amount-recycled;
 eco.energyFlow.stageRecycled+=recycled;
 eco.energyFlow.stageExported+=amount-recycled;
}

// Aquatic development needs a continuous freshwater interval. Before
// the dated weather history assume the initial boundary persisted.
// Store only the longest development time that still affects arrivals.
const longest=75*24;
export function pondDuration(eco,h){
 const c=eco.cycles;
 const usable=c.freshwaterLens>.45&&c.swaleSalinity<.24&&c.swaleDO>.23;
 return usable?Math.min(longest,(eco.origins?.freshHours??longest)+h):0;
}

// Each cohort samples a separate time to metamorphosis. Its source is
// the wider pond, outside the census of free-ranging terrestrial frogs.
export function emergingFrog(day,freshHours,duration){
 const laid=(day-duration+365)%365;
 return freshHours>=24*duration&&laid>=61&&laid<=208;
}
export function advanceSurfaceHunt(eco,h,day=eco.season?.day??155){
 if(!eco.origins||!eco.barrierWildlife||!(h>0))return;
 eco.origins.freshHours=pondDuration(eco,h);
 advanceHabitat(eco,[source,sink],(row,key,share)=>{
  for(const {channel,supply} of [skim,dabble]){
   const gross=h*supply(eco.cycles,row[0],day);
   const eaten=Math.min(Math.max(0,row[0]-reserve(source)),gross-paidIntake(eco,source,key,h,gross,channel));
   if(!eaten)continue;
   const waste=Math.min(.28*eaten,Math.max(0,3.2-row[1]));
   row[0]-=eaten;row[1]+=waste;
   account(eco,channel,eaten*share,waste*share,false);
  }
 });
}

// A resolved feeding bout prepays at most one tenth of an ecological
// hour. A second hunter cannot claim that same patch's ration.
function take(eco,key,{channel,supply},day){
 if(!eco?.origins||!eco.barrierWildlife||!key||eco.foodPatches[source]?.cells[key]?.[channel]?.paid)return 0;
 const ration=.1*supply(eco.cycles,localStock(eco,source,key),day)/PATCH_COUNT;
 if(!(ration>0))return 0;
 const eaten=-changeFood(eco,source,key,-ration);
 if(!(eaten>0))return 0;
 const waste=changeFood(eco,sink,key,.28*eaten);
 creditMeal(eco,source,key,eaten,.25,channel);
 account(eco,channel,eaten,waste,true);
 return eaten;
}
export const skimEmergence=(eco,key)=>take(eco,key,skim);
export const siftLarvae=(eco,key,day)=>take(eco,key,dabble,day);
