import {auditDiet} from './coastal-meal-audit.js';
import {hunterSpecies} from './coastal-predators.js';
import {firstFeeding} from './coastal-baitfish.js';
import {openShelfNursery,shelfNurseryErrors,shelfNurseries} from './coastal-fish-nursery.js';
import {reserve} from './coastal-food.js';

// Approximate spawning windows from FWC Regional Holistic Fisheries Management
// and TPWD Southern Flounder. Accelerated rates in normalized stock units.
// The offshore compartment covers seasonal movement, not a second food web.
// These two stocks exchange residents with adjacent waters. No egg or
// plankton-dependent larval stage. Keep their existing crab encounter rate.
const residents={
 rays:{maintenance:.006,crowding:.024,winter:3},
 coastalSharks:{maintenance:.005,crowding:.022,winter:16}
};
const life={
 ...residents,
 redDrum:{start:213,end:365,maintenance:.0021,crowding:.0042},
 spottedSeatrout:{start:60,end:334,maintenance:.0024,crowding:.0044},
 // Juveniles forage in the surf. Offshore adults supply eggs and a delayed
 // nursery cohort (Weirich et al., doi:10.1111/jwas.12809).
 surfFish:{start:121,end:304,maintenance:.0022,crowding:.007,offshore:true,nurseryDays:shelfNurseries.surfFish.days},
 // Approximate the 30–45 day pelagic interval with three successive pools.
 // NC 2018 Southern Flounder Stock Assessment, p. 18. Timing is a mean.
 southernFlounder:{start:305,end:59,maintenance:.0023,crowding:.0042,offshore:true,nurseryDays:shelfNurseries.southernFlounder.days}
};
const stocks=[...hunterSpecies,{guild:'surfFish'},...Object.keys(residents).map(guild=>({guild,winter:residents[guild].winter}))];
export const hunterTurnover=guild=>Object.hasOwn(residents,guild)?.19:.04;
export const isHunter=guild=>Object.hasOwn(life,guild);
export const hunterMortality=(guild,stock)=>life[guild].crowding*stock*stock;
export const hunterYield=.35;

export function startHunters(eco,prior,restoring=false){
 const budgets={};
 for(const {guild} of stocks){
  const shelf=prior?.[guild]?.shelf??(restoring && Object.hasOwn(residents,guild)?0:.45),eggs=prior?.[guild]?.eggs??0;
  const larvae=prior?.[guild]?.larvae??0;
  budgets[guild]={opening:eco.guilds[guild]-reserve(guild),openingShelf:shelf,openingEggs:eggs,
   ...(guild==='southernFlounder'?{early:prior?.[guild]?.early??0,middle:prior?.[guild]?.middle??0}:{}),
   shelf,eggs,larvae,openingLarvae:larvae,recruits:0,background:{baitfish:0},observed:{baitfish:0},respiration:0,mortality:0,predation:0,waste:0,
   predators:{},catches:{},assimilated:0,sediment:0,carcasses:0,
   arrivals:0,departures:0,spawn:0,hatch:0,failed:0,overflow:0};
  if('origins' in eco)openShelfNursery(guild,budgets[guild],prior?.[guild]);
 }
 return budgets;
}

export function hunterBalance(eco,guild){
 const b=eco.hunterBudgets[guild];
 const meals=[...Object.values(b.background),...Object.values(b.observed)].reduce((a,v)=>a+v,0);
 const losses=[...Object.values(b.predators),...Object.values(b.catches)].reduce((a,v)=>a+v,0);
 const offshore=life[guild].offshore?b.spawn:0;
 const fish=b.opening+meals-b.waste-b.respiration-b.mortality-b.predation
  +b.arrivals-b.departures+b.recruits-(b.spawn-offshore);
 // Check each visitor species independently. A fish misbooked as a crab
 // would leave both the total food and the total digestion in balance.
 let visitors=0;
 for(const [id,v] of Object.entries(eco.origins?.rafts.visitors??{})){
  const receipt=(b.observed[id]??0)-(v.priorCatches?.[guild]??0);
  visitors=Math.max(visitors,Math.abs(receipt-(v.predators?.[guild]??0)));
 }
 return {visitors,catches:b.predation-losses-(b.priorPredation??0),
  digestion:meals-b.assimilated-b.waste,
  returns:b.waste+b.mortality+b.failed-b.sediment-b.overflow-b.carcasses-(b.priorReturns??0),
  fish:eco.guilds[guild]-reserve(guild)-fish,
  shelf:b.shelf-(b.openingShelf+b.departures-b.arrivals-offshore),
  larvae:b.larvae-(b.openingLarvae+b.hatch-b.recruits+(b.young?b.young.assimilated-b.young.mortality:0)),
  ...(b.young?shelfNurseryErrors(b):{}),
  eggs:b.eggs-(b.openingEggs+b.spawn-b.failed-b.hatch)};
}

// Both RK stages see only unpaid demand. Only the accepted stage posts transfers.
export function hunterRates(guild,N,f,grassHab,meals){
 const stock=Math.max(0,N[guild]-reserve(guild));
 const p=life[guild];
 const cover=guild==='spottedSeatrout'?grassHab:1;
 const respiration=p.maintenance*f.waterTempFactor*stock/cover;
 const mortality=hunterMortality(guild,stock);
 let feeding=0;
 for(const prey in meals)feeding+=meals[prey];
 const waste=feeding*(1-hunterYield);
 return {meals,feeding,yield:hunterYield,waste,respiration,mortality,growth:feeding-waste-respiration-mortality};
}

export function settleHunters(eco,h,f,rates){
 const day=f.season.day,dt=h/24;
 const survival=firstFeeding(eco.resources.plankton,eco.resources.marineOxygen);
 const warm=1/(1+Math.exp((20-f.waterTempC)/1.6));
 const winter=.5+.5*Math.cos((day-10)*2*Math.PI/365.25);
 for(const {guild,winter:range} of stocks){
  const b=eco.hunterBudgets[guild],q=rates[guild],p=life[guild];
  for(const prey in q.meals)b.background[prey]=(b.background[prey]??0)+h*q.meals[prey];
  for(const predator in q.catches)b.catches[predator]=(b.catches[predator]??0)+h*q.catches[predator];
  b.predation+=h*q.predation;
  b.assimilated+=h*q.feeding*q.yield;
  b.respiration+=h*q.respiration;
  b.mortality+=h*q.mortality;
  b.waste+=h*q.waste;
  const floor=reserve(guild),stock=eco.guilds[guild]-floor;
  const season=p.start!==undefined && (p.start<=p.end?day>=p.start && day<=p.end:day>=p.start || day<=p.end);
  // Shore juvenile meals cannot pay for offshore adult reproduction.
  const potential=season?(p.offshore?b.shelf:stock)*.002*dt:0;
  const spawn=p.nurseryDays?potential:Math.min(potential,(h*q.feeding+(q.paid??0))*.04);
  // On the live coast, the common nursery has already processed the
  // opening eggs and returned survivors. Only today's spawn is new.
  const ready=b.young?0:b.eggs*-Math.expm1(-dt/2),hatch=ready*survival;
  b.spawn+=spawn;
  b.eggs+=spawn-ready;
  b.failed+=ready-hatch;
  b.hatch+=hatch;
  if(p.offshore)b.shelf-=spawn;
  // Historical scenes retain their fixed transit times. The common nursery
  // has already moved feeding cohorts into the mobile stock above.
  const transit=p.nurseryDays&&!b.young;
  let recruits=hatch;
  if(transit&&guild==='southernFlounder'){
   // early and middle are subsets of larvae. Only the last stage can settle.
   const pass=-Math.expm1(-3*dt/p.nurseryDays);
   const early=b.early??0,middle=b.middle??0;
   recruits=Math.max(0,b.larvae-early-middle)*pass;
   b.middle=middle*(1-pass)+early*pass;
   b.early=early*(1-pass)+hatch;
  }else if(transit)recruits=b.larvae*-Math.expm1(-dt/p.nurseryDays);
  if(transit)b.larvae+=hatch-recruits;
  b.recruits+=recruits;
  const local=stock+recruits-(p.offshore?0:spawn);
  // Follow the same seasonal shift as the visible patrols. No external refill.
  const offshoreShare=guild==='surfFish' ? .26+.54*(1-warm) : .24+.018*range*winter;
  const net=Math.min(5-floor-local,(b.shelf*(1-offshoreShare)-local*offshoreShare)*-Math.expm1(-.012*h));
  b.shelf-=net;
  b.arrivals+=Math.max(0,net);
  b.departures+=Math.max(0,-net);
  eco.guilds[guild]=floor+local+net;
  const returns=h*(q.waste+q.mortality)+ready-hatch;
  const accepted=eco._credit(eco.resources,'sedimentFood',returns);
  eco.marineBudget.biodeposits+=accepted;
  b.sediment+=accepted;
  q.retained=returns>0?accepted/returns:0;
  auditDiet(eco,guild,h,q,returns,accepted);
  b.overflow+=returns-accepted;
 }
}
