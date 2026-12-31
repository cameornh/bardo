import {reserve} from './coastal-food.js';

// Model coefficients in normalized biomass per accelerated hour. The live
// capture and regional feeding paths use the same tissue and respiration shares.
export const troughFish={baitfish:24,surfFish:4};
export const bedMouths={baitfish:troughFish.baitfish,seagrassShrimp:14,swimmingCrabs:3,pinfish:9,sheepsheadMinnows:10,bayScallops:6,coquinaClams:14,marshPeriwinkles:8};
export function countBedGrazer(counts,a){
 if(!bedMouths[a.guild]||a.guild==='swimmingCrabs'||a.guild==='seagrassShrimp')return;
 let bed=counts.get(a.foodSector);
 if(!bed)counts.set(a.foodSector,bed={});
 bed[a.guild]=(bed[a.guild]??0)+1;
}
export const shrimpYield=.45, shrimpFeedingCost=.16, shrimpDissolvedShare=.5;
export function bedCrowding(guild,grass){
 return guild==='swimmingCrabs'?.105:.026/(.18+.82*Math.max(0,grass-.15));
}
export function grassShrimpRates(N,temperature,grass,meals,catches){
 // Fewer blades concentrate the same animals in less nursery space.
 const rates=crabRates('seagrassShrimp',N,temperature,meals,catches,shrimpYield,shrimpFeedingCost,.009,bedCrowding('seagrassShrimp',grass));
 rates.dissolved=rates.waste*shrimpDissolvedShare;
 return rates;
}

export const swimmerYield=.45, swimmerFeedingCost=.16;
export function swimmingCrabRates(N,temperature,meals,catches){
 return crabRates('swimmingCrabs',N,temperature,meals,catches,swimmerYield,swimmerFeedingCost,.012,bedCrowding('swimmingCrabs'));
}

export function crabRates(guild,N,temperature,meals,catches,efficiency,cost,maintenance,crowding){
 const stock=Math.max(0,N[guild]-reserve(guild));
 let intake=0;
 for(const key in meals)intake+=meals[key];
 const waste=intake*(1-efficiency-cost);
 const respiration=cost*intake+maintenance*temperature*stock;
 const mortality=crowding*stock*stock;
 // The common prey loop already deducts all background catches.
 return {meals,catches,feedingCost:cost,yield:efficiency,waste,respiration,mortality,growth:intake-waste-respiration-mortality};
}

export function startCrabBudget(eco,guild){
 return {opening:eco.guilds[guild]-reserve(guild),background:{},observed:{},catches:{},predators:{},
  waste:0,respiration:0,mortality:0,exports:0};
}

export function settleCrabs(b,h,q){
 for(const k in q.meals)b.background[k]=(b.background[k]??0)+h*q.meals[k];
 for(const k in q.catches)b.catches[k]=(b.catches[k]??0)+h*q.catches[k];
 for(const k of ['waste','respiration','mortality'])b[k]+=h*q[k];
}

export function crabBalance(eco,guild,b){
 let remaining=b.opening-b.waste-b.respiration-b.mortality-b.exports;
 // Drifting cohorts have left the edible bed but are still in the system.
 if(b.larvae)for(const cohort of b.larvae)remaining-=cohort.mass;
 for(const meals of [b.background,b.observed])for(const k in meals)remaining+=meals[k];
 for(const losses of [b.catches,b.predators])for(const k in losses)remaining-=losses[k];
 return eco.guilds[guild]-reserve(guild)-remaining;
}

export const shoreMouths={fiddlerCrabs:16,hermitCrabs:7};
export const shoreCrabs=['fiddlerCrabs','hermitCrabs'];
export const isShoreCrab=k=>k==='fiddlerCrabs'||k==='hermitCrabs';
export const shoreYield=.32, shoreCost=.15;
export const startShoreCrabs=eco=>Object.fromEntries(shoreCrabs.map(k=>[k,startCrabBudget(eco,k)]));
export function shoreCrabRates(k,N,temp,meals,catches){
 // Burrow space limits dense colonies. Hermits compete for shells.
 return crabRates(k,N,temp,meals,catches,shoreYield,shoreCost,.014,k==='fiddlerCrabs'?.078:.065);
}

// Approximate the fraction of a regional flat exposed across its range of
// elevations. Live crabs additionally test the actual ground and burrow lip.
export function fiddlerAccess(tide,food){
 const water=tide?.effectiveDatumM??0;
 const flooded=Math.min(1,Math.max(0,(water-.1)/.52));
 // Higher wrack lines stay available longer than algal films on the mud.
 // The regional ration includes elevated and disconnected swale margins.
 if(food==='swaleFloraVigor')return Math.min(1,Math.max(0,(.40-water)/.33));
 if(food==='wrack')return 1-.35*Math.min(1,Math.max(0,(water-.4)/.25));
 if(food==='benthicAlgae')return 1-.6*flooded;
 // Blue crabs can reach the advancing edge, then lose access as holes seal.
 const reach=Math.min(1,Math.max(0,(water+.25)/.25));
 const sealed=Math.min(1,Math.max(0,(water-.4)/.25));
 return reach*(1-sealed);
}
