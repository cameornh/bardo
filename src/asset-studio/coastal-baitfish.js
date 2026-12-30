import {gulfPassages} from './gulf-cohorts.js';
import {recordMeal,mealError} from './coastal-meal-audit.js';
// Regional nutrient equivalents. The .02 solver reserve is never a fish.
// Rates are accelerated model parameters, shared by all streamed sectors.
import {creditMeal,localStock,mealChannel,PATCH_COUNT,reserve} from './coastal-food.js';
import {nurseryErrors,openNursery,pelagicStages,progressNursery,schoolRation,schoolTurnover} from './coastal-fish-nursery.js';
export const baitFeedingCost=.18,baitYield=.67;
export const baitMortality=stock=>.08*stock*stock;
const floor=reserve('baitfish');
export function startBaitfish(eco,shelf=1,eggs=0,prior){
 const b={audit:startBaitAudit(eco),opening:eco.guilds.baitfish-floor,openingShelf:shelf,openingEggs:eggs,
  shelf,eggs,observed:0,feeding:0,waste:0,overflow:0,respiration:0,mortality:0,spawn:0,hatch:0,failed:0,
  residentMeals:0,visibleMeals:0,visitorMeals:0,drifterMeals:0,arrivals:0,departures:0};
 if('origins' in eco)openNursery(b,prior);
 return b;
}

export function baitfishBalance(eco){
 const b=eco.baitfishBudget;
 const n=b.young;
 // Predator accounts include all life stages. Only post-recruit removals
 // came from the school, so exclude the catches already paid by the nursery.
 const schoolInput=n?n.recruited+n.caught+n.eggPredation+n.observedDeaths:b.hatch;
 const stock=b.opening+b.feeding-b.waste-b.respiration-b.mortality-b.spawn+schoolInput
  -b.residentMeals-b.visibleMeals-b.visitorMeals-b.drifterMeals+b.arrivals-b.departures;
 return {...(n?nurseryErrors(b):{}),fish:eco.guilds.baitfish-floor-stock,eggs:b.eggs-(b.openingEggs+b.spawn-b.hatch-b.failed-(n?.eggPredation??0)),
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

// Schooling fish can intercept microscopic eggs in their own stretch.
// Never treat the adult school as its own food, or remove a visible fry
// on the strength of a patch average. The nursery handles unseen losses.
export function pickEggs(eco,key,length,effort){
 if(!key||!(effort>0)||!eco?.baitfishBudget?.young||!eco.baitfishBudget.eggs)return 0;
 const [eggs,first,last]=pelagicStages,stock=k=>localStock(eco,k,key);
 const school=stock('baitfish')-floor;
 if(!(school>0))return 0;
 const {egg}=schoolRation(length,stock(eggs),stock(first),stock(last),stock('plankton'),stock('marineOxygen'));
 const hourly=school*schoolTurnover*egg;
 if(!(hourly>0))return 0;
 const channel=mealChannel('baitfish');
 const pending=eco.foodPatches[eggs]?.cells[key]?.[channel];
 const share=Math.min(effort,1-(pending?.paid??0)/hourly);
 const bite=hourly*share/PATCH_COUNT;
 if(!(bite>0))return 0;
 const fraction=eco.transfer('baitfish','baitfish',bite,baitYield,eggs,key);
 if(fraction>0)creditMeal(eco,eggs,key,bite*fraction,.25,channel);
 return egg*fraction*(share/effort);
}

export function settleBaitfish(eco,h,f,q){
 const b=eco.baitfishBudget;
 for(const k of ['feeding','waste','respiration','mortality'])b[k]+=h*q[k];
 b.residentMeals+=h*q.predation;
 // Egg biomass is separate until first feeding. The individual nurseries
 // illustrate this population, so streaming a nest never charges it again.
 const dt=h/24,day=f.season.day;
 const stock=eco.guilds.baitfish-floor;
 const spawn=day>=113 && day<=251 ? Math.min(stock*.003*dt,(h*q.feeding+(q.paid??0))*.04) : 0;
 let local,returns=h*(q.waste+q.mortality);
 if(b.young){
  // Even a depleted patch cannot free up time already spent feeding in
  // the midpoint step or by individual fish, including prepaid plankton.
  const effort=h*schoolTurnover;
  const remaining=stock*effort>0?Math.max(0,1-(h*q.feeding+(q.paid??0))/(stock*effort)):0;
  const school={effort,remaining,yield:baitYield,cost:baitFeedingCost,eaten:0,returned:0};
  progressNursery(eco,h,f.waterTempFactor,spawn,school);
  const {eaten,returned}=school;
  if(eaten){
   const gain=eaten*baitYield,cost=eaten*baitFeedingCost;
   const waste=eaten*(1-baitYield-baitFeedingCost),overflow=Math.max(0,waste-returned);
   b.residentMeals+=eaten;
   b.feeding+=eaten;b.respiration+=cost;b.waste+=waste;b.overflow+=overflow;
   eco.marineBudget.biodeposits+=returned;
   recordBaitMeal(eco,'baitfish',false,eaten,gain,cost,returned,overflow);
  }
  local=eco.guilds.baitfish-floor;
 }else{
  // Preserve the original one-step hatch for historical beaches.
  const ready=b.eggs*-Math.expm1(-dt);
  const hatch=ready*firstFeeding(eco.resources.plankton,eco.resources.marineOxygen);
  b.spawn+=spawn;
  b.hatch+=hatch;
  b.failed+=ready-hatch;
  b.eggs+=spawn-ready;
  local=stock+hatch-spawn;
  returns+=ready-hatch;
 }
 // Water-column exchange redistributes a finite stock. Overflow goes
 // offshore as well, including any that cannot fit after a hatch.
 const net=Math.min(5-floor-local,(b.shelf-local)*.5*-Math.expm1(-.024*h));
 b.shelf-=net;
 b.arrivals+=Math.max(0,net);
 b.departures+=Math.max(0,-net);
 eco.guilds.baitfish=floor+local+net;
 const accepted=eco._credit(eco.resources,'sedimentFood',returns);
 eco.marineBudget.biodeposits+=accepted;
 b.overflow+=returns-accepted;
}

// Open at the current counters after seasonal warmup or when loading a
// pre-audit save. Historical totals cannot tell us where waste was deposited.
const visitingFishHunters=Object.keys(gulfPassages).filter(id=>gulfPassages[id].prey==='baitfish');
const visitorTotal=eco=>visitingFishHunters.reduce((sum,id)=>sum+(eco.migration?.[id]?.meals??0),0);
export function startBaitAudit(eco,b={}){
 const opening={};
 for(const [id,p] of Object.entries({...eco.hunterBudgets,...eco.seabirdBudgets})){
  opening[id]={observed:p.observed.baitfish??0,background:p.background.baitfish??0};
 }
 return {opening,visitor:visitorTotal(eco),rows:{},
  residentMeals:b.residentMeals??0,visibleMeals:b.visibleMeals??0,
  visitorMeals:b.visitorMeals??0,drifterMeals:b.drifterMeals??0};
}

export const drifterFeedingCost=.45;
export function recordBaitMeal(eco,...meal){
 recordMeal(eco.baitfishBudget.audit,...meal);
}

export function baitTransferError(eco){
 const b=eco.baitfishBudget,a=b.audit;
 let visible=b.visibleMeals-a.visibleMeals,resident=b.residentMeals-a.residentMeals;
 let visitors=b.visitorMeals-a.visitorMeals,drifters=b.drifterMeals-a.drifterMeals;
 let error=Math.abs(visitors-(visitorTotal(eco)-a.visitor));
 for(const [id,base] of Object.entries(a.opening)){
  const p=eco.hunterBudgets[id]??eco.seabirdBudgets[id];
  for(const mode of ['observed','background']){
   error=Math.max(error,Math.abs((p[mode].baitfish??0)-base[mode]-(a.rows[id]?.[mode]??0)));
  }
 }
 for(const [id,row] of Object.entries(a.rows)){
  const intake=row.observed+row.background;
  error=Math.max(error,mealError(row));
  if(visitingFishHunters.includes(id))visitors-=intake;
  else if(eco.drifters[id])drifters-=intake;
  else {visible-=row.observed;resident-=row.background;}
 }
 return Math.max(error,Math.abs(visible),Math.abs(resident),Math.abs(visitors),Math.abs(drifters));
}
