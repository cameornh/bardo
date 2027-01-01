import {advanceHabitat,changeFood,creditMeal,localStock,paidIntake,PATCH_COUNT,reserve} from './coastal-food.js';
import {nightActivity} from './wrack-hunt.js';

const leaf='detritusPool',green='swaleFloraVigor';
const sat=x=>Math.min(1,Math.max(0,x));
const channels=['bankRasp','bankShred'];
// On the regional grid a rising tide covers an increasing fraction
// of the rooted bank. Air breathers lose feeding area while moist
// sediment remains available to burrowers. Rates in stock units/hour.
function rate(channel,litter,cover,hour,level){
 const food=Math.max(0,litter-reserve(leaf)),bank=sat((cover-reserve(green))/.65);
 const dry=sat((.32-level)/.48);
 const activity=channel==='bankRasp'?.00024*dry*(.24+.76*nightActivity(hour)):.00016*(1-.62*dry);
 return activity*bank*food/(food+.22);
}

// Only the assimilated fraction leaves the local litter inventory.
// Fine waste stays in the same pool. The survey has open boundaries.
const uptake=.7;
function record(e,net){
 if(!(net>0))return;
 const b=e.shoreBudget;
 b.litterMeals+=net/uptake;
 b.mealWaste+=net/uptake-net;
 b.bankExport=(b.bankExport??0)+net;
 e.energyFlow.exported+=net;
}

export function advanceBankLitter(e,h,hour,level){
 if(!e.origins||!e.barrierWildlife||!(h>0))return;
 let bay=.5,total=0;
 advanceHabitat(e,[leaf,green],(row,key,share)=>{
  const bank=key?Number(key.startsWith('bay:')):bay/share;
  bay-=bank*share;
  for(const channel of channels){
   const demand=h*bank*uptake*rate(channel,row[0],row[1],hour,level);
   const loss=Math.min(Math.max(0,row[0]-reserve(leaf)),demand-paidIntake(e,leaf,key,h,demand,channel));
   row[0]-=loss;
   total+=loss*share;
  }
 });
 record(e,total);
}

// The two feeding modes have independent allowances against the same
// finite supply. A visit can resolve up to six minutes of a patch's flux.
export function takeBankLitter(e,key,channel,hour,level,h){
 if(!e?.origins||!e.barrierWildlife||!key?.startsWith('bay:')||!(h>0))return 0;
 const demand=uptake*rate(channel,localStock(e,leaf,key),localStock(e,green,key),hour,level);
 const paid=e.foodPatches[leaf]?.cells[key]?.[channel]?.paid??0;
 const debit=Math.min(.1*demand-paid,h*demand);
 if(!(debit>0))return 0;
 const net=-changeFood(e,leaf,key,-debit/PATCH_COUNT);
 if(!(net>0))return 0;
 creditMeal(e,leaf,key,net,.25,channel);
 record(e,net);
 return net/uptake;
}
