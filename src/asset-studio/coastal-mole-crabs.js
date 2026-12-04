import {reserve} from './coastal-food.js';

// Normalized biomass per accelerated shore hour. Both plankton pools
// support tissue growth. Rejected material settles back onto the bed.
const floor=reserve('moleCrabs');
export const moleYield=.55,moleFeedingCost=.15;

// The narrow swash zone intercepts only a fraction of regional suspended sediment.
export const swashClearing=.72*.08;

export function startMoleCrabs(eco){
 return {opening:eco.guilds.moleCrabs-floor,background:{},observed:{},catches:{},predators:{},
  waste:0,respiration:0,mortality:0,exports:0};
}

export function moleCrabRates(N,temperature,meals,catches){
 const stock=Math.max(0,N.moleCrabs-floor);
 const intake=meals.phytoplankton+meals.plankton;
 const waste=intake*(1-moleYield-moleFeedingCost);
 const respiration=moleFeedingCost*intake+.008*temperature*stock;
 const mortality=.075*stock*stock;
 // The shared prey loop debits catches for all predators together.
 return {meals,catches,yield:moleYield,waste,respiration,mortality,growth:intake-waste-respiration-mortality};
}

export function settleMoleCrabs(eco,h,q){
 const b=eco.moleCrabBudget;
 for(const k in q.meals)b.background[k]=(b.background[k]??0)+h*q.meals[k];
 for(const k in q.catches)b.catches[k]=(b.catches[k]??0)+h*q.catches[k];
 for(const k of ['waste','respiration','mortality'])b[k]+=h*q[k];
}

export function moleCrabBalance(eco){
 const b=eco.moleCrabBudget;
 let remaining=b.opening-b.waste-b.respiration-b.mortality-b.exports;
 for(const meals of [b.background,b.observed])for(const k in meals)remaining+=meals[k];
 for(const losses of [b.catches,b.predators])for(const k in losses)remaining-=losses[k];
 return eco.guilds.moleCrabs-floor-remaining;
}
