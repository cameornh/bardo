import {crabRates,startCrabBudget} from './coastal-crab-budget.js';

export const residentFish=['pinfish','sheepsheadMinnows'];
export const isResidentFish=k=>residentFish.includes(k);
export const fishYield=.45, fishCost=.16;
export const startFish=eco=>Object.fromEntries(residentFish.map(k=>[k,startCrabBudget(eco,k)]));

// Estimated responses in normalized oxygen and biomass units. A fish can
// leave the bed to breathe before prolonged oxygen shortage becomes lethal.
// The marine stock tracks bottom oxygen with a much wider daily swing
// than the well-mixed swale. These are separate model indices.
export const feedingCapacity=(k,o)=>Math.min(1,Math.max(0,(o-(k==='pinfish'?.10:.45))/.25));
export function residentFishRates(k,N,temp,space,oxygen,meals,catches){
 const crowding=(k==='pinfish'?.08:.31)/(.3+.7*space);
 const q=crabRates(k,N,temp,meals,catches,fishYield,fishCost,.013,crowding);
 q.hypoxia=.1*Math.max(0,1-oxygen/(k==='pinfish'?.10:.38))*Math.max(0,N[k]-.02);
 q.mortality+=q.hypoxia;
 q.growth-=q.hypoxia;
 return q;
}

// Old saves averaged the two diets equally. Preserve the edible total and
// patch weights, and route already-paid meals by habitat.
export function linkResidentFish(eco){
 const n=eco.guilds, old=n.reefSwaleFish;
 delete n.reefSwaleFish;
 Object.defineProperty(n,'reefSwaleFish',{
  get(){return this.pinfish+(this.sheepsheadMinnows-.02);},
  set(value){
   const total=this.reefSwaleFish-.02;
   const fraction=total>0?(this.pinfish-.02)/total:.5;
   const edible=Math.max(0,value-.02);
   this.pinfish=.02+edible*fraction;
   this.sheepsheadMinnows=.02+edible*(1-fraction);
  }
 });
 if(old===undefined)return;
 for(const k of residentFish){
  n[k]=.02+Math.max(0,old-.02)/2;
  if(eco.foodPatches.reefSwaleFish)eco.foodPatches[k]=structuredClone(eco.foodPatches.reefSwaleFish);
 }
 delete eco.foodPatches.reefSwaleFish;
 const credits=eco.mealCredits;
 for(const [food,credit] of Object.entries(credits.reefSwaleFish??{})){
  const k=food==='swaleLarvae'?'sheepsheadMinnows':'pinfish';
  (credits[k]??={})[food]=credit;
 }
 delete credits.reefSwaleFish;
}
