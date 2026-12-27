import {crabRates,startCrabBudget} from './coastal-crab-budget.js';

export const duneHunters=['tigerBeetles','racerunners'];
export const isDuneHunter=k=>k==='tigerBeetles'||k==='racerunners';
export const duneYield=.4,duneCost=.16;
export const racerunnerActivityFloor=.25;
// The same exposed foraging window governs a lizard chasing prey and
// another hunter encountering it in the open.
export function racerunnerForaging(air,sand,activity){
 return air>=21.5&&sand<=43&&activity>=racerunnerActivityFloor;
}
export function racerunnerExposed(eco,air,animal){
 const sand=eco&&Math.abs((eco.airTempC??air)-air)<2?eco.sandTempC:air+3;
 return racerunnerForaging(air,sand,animal.activity??1);
}
export const startDuneHunters=eco=>Object.fromEntries(duneHunters.map(k=>[k,startCrabBudget(eco,k)]));

// Estimated hourly rates in normalized biomass units. Activity limits search,
// while maintenance continues through sheltering and overnight rest.
export function duneRates(k,N,temp,meals,catches={}){
 const beetle=k==='tigerBeetles';
 return crabRates(k,N,temp,meals,catches,duneYield,duneCost,beetle?.005:.004,beetle?.036:.024);
}

// The old stock did not distinguish species. Split its edible portion and
// pending meals equally. Only beetles were exposed to hunting by ghost crabs.
export function migrateDuneHunters(eco){
 const {guilds,foodPatches,mealCredits}=eco;
 if(guilds.dunePredators===undefined)return;
 for(const k of duneHunters){
  guilds[k]=.02+.5*Math.max(0,guilds.dunePredators-.02);
  if(foodPatches.dunePredators)foodPatches[k]=structuredClone(foodPatches.dunePredators);
  for(const [source,credit] of Object.entries(mealCredits.dunePredators??{})){
   (mealCredits[k]??={})[source]={...credit,amount:credit.amount*.5};
  }
 }
 const crab=mealCredits.ghostCrabs;
 if(crab?.dunePredators){
  crab.tigerBeetles=crab.dunePredators;
  delete crab.dunePredators;
 }
 delete guilds.dunePredators;
 delete foodPatches.dunePredators;
 delete mealCredits.dunePredators;
}
