// Normalized biomass per accelerated shore hour. Search effort selects
// prey in coastal-diets. Only the paid meal can produce new tissue.
import {reserve} from './coastal-food.js';
const floor=reserve('ghostCrabs');
export const crabFeedingCost=.15;
// Fibrous wrack pays the same lower yield as a visible grazing event.
export const crabYield=source=>source==='wrack'?.28:.48;

export function startGhostCrabs(eco){
 return {opening:eco.guilds.ghostCrabs-floor,background:{},observed:{},predators:{},
  gullCatches:0,waste:0,respiration:0,mortality:0,exports:0};
}

export function ghostCrabRates(N,tf,meals,gullCatches){
 const stock=Math.max(0,N.ghostCrabs-floor);
 const tissue={};
 let feeding=0,assimilation=0;
 for(const key in meals){
  feeding+=meals[key];
  tissue[key]=meals[key]*crabYield(key);
  assimilation+=tissue[key];
 }
 const waste=feeding*(1-crabFeedingCost)-assimilation;
 const respiration=crabFeedingCost*feeding+.007*tf*stock;
 const mortality=.03*stock*stock;
 // The shared prey loop deducts gull catches once.
 return {meals,feedingCost:crabFeedingCost,tissue,assimilation,gullCatches,waste,respiration,mortality,growth:feeding-waste-respiration-mortality};
}

export function settleGhostCrabs(eco,h,q){
 const b=eco.ghostCrabBudget;
 for(const k in q.meals)b.background[k]=(b.background[k]??0)+h*q.meals[k];
 for(const k of ['gullCatches','waste','respiration','mortality'])b[k]+=h*q[k];
}

export function ghostCrabBalance(eco){
 const b=eco.ghostCrabBudget;
 let remaining=b.opening-b.gullCatches-b.waste-b.respiration-b.mortality-b.exports;
 for(const meals of [b.background,b.observed])for(const k in meals)remaining+=meals[k];
 for(const k in b.predators)remaining-=b.predators[k];
 return eco.guilds.ghostCrabs-floor-remaining;
}
