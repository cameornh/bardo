// Regional nutrient equivalents. The .02 solver reserve is never a fish.
// Rates are accelerated model parameters, shared by all streamed sectors.
import {reserve} from './coastal-food.js';
export const baitFeedingCost=.18,baitYield=.67;
export const baitMortality=stock=>.08*stock*stock;
const floor=reserve('baitfish');
export function startBaitfish(eco,shelf=1,eggs=0){
 return {opening:eco.guilds.baitfish-floor,openingShelf:shelf,openingEggs:eggs,
  shelf,eggs,observed:0,feeding:0,waste:0,overflow:0,respiration:0,mortality:0,spawn:0,hatch:0,failed:0,
  residentMeals:0,visibleMeals:0,visitorMeals:0,drifterMeals:0,arrivals:0,departures:0};
}

export function baitfishBalance(eco){
 const b=eco.baitfishBudget;
 const stock=b.opening+b.feeding-b.waste-b.respiration-b.mortality-b.spawn+b.hatch
  -b.residentMeals-b.visibleMeals-b.visitorMeals-b.drifterMeals+b.arrivals-b.departures;
 return {fish:eco.guilds.baitfish-floor-stock,eggs:b.eggs-(b.openingEggs+b.spawn-b.hatch-b.failed),
  shelf:b.shelf-(b.openingShelf+b.departures-b.arrivals)};
}

export function firstFeeding(plankton,oxygen){
 const prey=Math.max(0,plankton-.02);
 return Math.min(1,1.5*prey/(.42+prey))*Math.min(1,Math.max(0,oxygen-.02)/.42);
}

// Evaluate both midpoint stages without posting either to the ledger.
export function baitfishRates(N,f,feeding){
 const stock=Math.max(0,N.baitfish-floor);
 const respiration=baitFeedingCost*feeding+.033*f.waterTempFactor*stock;
 const mortality=baitMortality(stock);
 const waste=(1-baitFeedingCost-baitYield)*feeding;
 return {yield:baitYield,feeding,respiration,mortality,waste,growth:feeding-respiration-mortality-waste};
}

export function settleBaitfish(eco,h,f,q){
 const b=eco.baitfishBudget;
 for(const k of ['feeding','waste','respiration','mortality'])b[k]+=h*q[k];
 b.residentMeals+=h*q.predation;
 // Egg biomass is separate until first feeding. The individual nurseries
 // illustrate this population, so streaming a nest never charges it again.
 const dt=h/24,day=f.season.day;
 const ready=b.eggs*-Math.expm1(-dt);
 const hatch=ready*firstFeeding(eco.resources.plankton,eco.resources.marineOxygen);
 const stock=eco.guilds.baitfish-floor;
 const spawn=day>=113 && day<=251 ? Math.min(stock*.003*dt,(h*q.feeding+(q.paid??0))*.04) : 0;
 b.spawn+=spawn;
 b.hatch+=hatch;
 b.failed+=ready-hatch;
 b.eggs+=spawn-ready;
 // Water-column exchange redistributes a finite stock. Overflow goes
 // offshore as well, including any that cannot fit after a hatch.
 const local=stock+hatch-spawn;
 const net=Math.min(5-floor-local,(b.shelf-local)*.5*-Math.expm1(-.024*h));
 b.shelf-=net;
 b.arrivals+=Math.max(0,net);
 b.departures+=Math.max(0,-net);
 eco.guilds.baitfish=floor+local+net;
 const returns=h*(q.waste+q.mortality)+ready-hatch;
 const accepted=eco._credit(eco.resources,'sedimentFood',returns);
 eco.marineBudget.biodeposits+=accepted;
 b.overflow+=returns-accepted;
}
