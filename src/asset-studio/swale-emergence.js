import {advanceHabitat,changeFood,creditMeal,localStock,paidIntake,PATCH_COUNT,reserve} from './coastal-food.js';

// Model an open population of adult surface hunters. Only the fraction
// of the larval stock emerging through the film is exposed. The same
// pressure acts on unresolved water, including while a sector is away.
const sat=x=>Math.max(0,Math.min(1,x));
const source='swaleLarvae',sink='swaleNutrients',channel='surfaceHunt';
const exposed=(c,stock)=>sat((c.freshwaterLens-.42)/.4)*sat((c.swaleDO-.18)/.45)*
 sat((.32-c.swaleSalinity)/.16)*Math.max(0,stock-reserve(source));
export function surfaceSupply(eco,key){
 if(!eco?.origins)return 0;
 const x=exposed(eco.cycles,localStock(eco,source,key));
 return x/(x+.44);
}
const demand=(c,stock,h)=>{
 const x=exposed(c,stock);
 return .004*h*x/(x+.44);
};
function account(eco,amount,recycled,seen){
 const b=eco.origins.surfaceHunt??={observed:0,background:0,recycled:0,exported:0};
 b[seen?'observed':'background']+=amount;
 b.recycled+=recycled;
 b.exported+=amount-recycled;
 eco.energyFlow.stageRecycled+=recycled;
 eco.energyFlow.stageExported+=amount-recycled;
}

export function advanceSurfaceHunt(eco,h){
 if(!eco.origins||!eco.barrierWildlife||!(h>0))return;
 advanceHabitat(eco,[source,sink],(row,key,share)=>{
  const gross=demand(eco.cycles,row[0],h);
  const eaten=Math.min(Math.max(0,row[0]-reserve(source)),gross-paidIntake(eco,source,key,h,gross,channel));
  if(!eaten)return;
  const waste=Math.min(.28*eaten,Math.max(0,3.2-row[1]));
  row[0]-=eaten;row[1]+=waste;
  account(eco,eaten*share,waste*share,false);
 });
}

// A resolved feeding bout prepays at most one tenth of an ecological
// hour. A second insect cannot claim that same patch's ration.
export function skimEmergence(eco,key){
 if(!eco?.origins||!eco.barrierWildlife||!key||eco.foodPatches[source]?.cells[key]?.[channel]?.paid)return 0;
 const ration=demand(eco.cycles,localStock(eco,source,key),.1)/PATCH_COUNT;
 if(!(ration>0))return 0;
 const eaten=-changeFood(eco,source,key,-ration);
 if(!(eaten>0))return 0;
 const waste=changeFood(eco,sink,key,.28*eaten);
 creditMeal(eco,source,key,eaten,.25,channel);
 account(eco,eaten,waste,true);
 return eaten;
}
