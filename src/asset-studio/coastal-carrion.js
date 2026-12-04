import {advanceHabitat,trackHabitat,carrionBins,routeFood} from './coastal-food.js';
import {guanoShare} from './coastal-seabirds.js';
import {crabFeedingCost} from './coastal-ghost-crabs.js';
import {feedingCost} from './coastal-hoppers.js';
import {shoreCost} from './coastal-crab-budget.js';
import {flightCost} from './coastal-fliers.js';

// One second of fauna time is .08 ecological hours. Allocate each interval
// once, so a crowd of visible mouths can't also eat the offscreen ration.
const rates={ghostCrabs:.0014,beachHoppers:.0008,hermitCrabs:.0007,kelpFlies:.00035,laughingGulls:.0011};
const scavengers=Object.keys(rates);
const visibleLimit=24, reserveLimit=96;

// Keep the number of bites independent of the stock mass represented by an animal.
export function carcassPortions(request,paid){
 return {nutrition:request,unitMass:.008*paid/request};
}

function demand(guild,available){
 const stock=Math.max(0,available-.02);
 return rates[guild]*2*stock/(.98+stock);
}

function portions(car,eco){
 if(car.portions)return car.portions;
 const shares={};
 let total=.004; // microbial loss in portions per second
 for(const guild of scavengers){
  shares[guild]=demand(guild,eco.foodAt(guild,car.foodSector));
  total+=shares[guild];
 }
 const scale=Math.min(1,car.nutrition/total);
 for(const guild of scavengers)shares[guild]*=scale;
 car.portions=shares;
 return shares;
}

export function takeBite(eco,car,guild,request){
 if(!eco.foodAt || car.ttl==null)return eco.consumeRemains(car,request,guild);
 if(!(car.ttl>0 && car.nutrition>0 && Object.hasOwn(rates,guild)))return 0;
 const shares=portions(car,eco);
 const bite=eco.consumeRemains(car,Math.min(request,shares[guild]),guild);
 shares[guild]-=bite;
 return bite;
}

function recycle(car,eco){
 if(eco?.consumeRemains)eco.consumeRemains(car,car.nutrition);
 // Retire stale references, including crumbs below the precision of the pool.
 car.nutrition=0;
}

export function prioritizeRemains(sim){
 const visible=sim.carcasses, reserve=sim.hiddenRemains;
 for(let i=0;i<reserve.length;i++){
  if(!sim.loadedSectors.has(reserve[i].foodSector))continue;
  const slot=visible.findIndex(car=>!sim.loadedSectors.has(car.foodSector));
  if(slot<0)break;
  [visible[slot],reserve[i]]=[reserve[i],visible[slot]];
 }
}

export function addRemains(sim,car){
 if(sim.ecology?.foodPatches && car.foodSector)trackHabitat(sim.ecology,'wrack',car.foodSector);
 car.deathOrder=sim.ecology?.energyFlow?.deaths??0;
 if(sim.carcasses.length<visibleLimit){
  sim.carcasses.push(car);
  return;
 }
 // Keep the same individual clock and mass beyond the drawing budget.
 sim.hiddenRemains.push(car);
 // Even under exceptional mortality, retire the earliest expiry across
 // both lists. A change of viewer must not protect a carcass from decay.
 if(sim.hiddenRemains.length>reserveLimit){
  let list=sim.carcasses,oldest=0;
  for(const group of [sim.carcasses,sim.hiddenRemains]){
   for(let i=0;i<group.length;i++){
    const a=group[i],b=list[oldest];
    if(a.ttl<b.ttl || (a.ttl===b.ttl && (a.deathOrder??0)<(b.deathOrder??0))){
     list=group;
     oldest=i;
    }
   }
  }
  recycle(list.splice(oldest,1)[0],sim.ecology);
  if(list===sim.carcasses)list.push(sim.hiddenRemains.shift());
 }
 prioritizeRemains(sim);
}

function advancePile(car,eco,dt,hours){
 // A batched ecology tick can include time already advanced by animation.
 const oldLead=car.clockLead??0;
 car.clockLead=oldLead+dt-hours/.08;
 const elapsed=Math.max(0,dt+Math.max(0,-car.clockLead)-Math.max(0,-oldLead));
 car.ttl-=elapsed;
 car.pendingTime=(car.pendingTime??0)+elapsed+Math.min(0,car.ttl);
 while(car.pendingTime>=1-1e-9 && car.nutrition>0){
  car.pendingTime-=1;
  if(eco?.consumeRemains && eco.foodAt){
   const shares=portions(car,eco);
   for(const guild of scavengers)if(shares[guild]>0)eco.consumeRemains(car,shares[guild],guild);
   delete car.portions;
  }
  if(eco?.consumeRemains)eco.consumeRemains(car,.004);
  else car.nutrition=Math.max(0,car.nutrition-.004);
 }
 if(car.ttl>1e-9 && car.nutrition>1e-12)return true;
 recycle(car,eco);
 return false;
}

export function advanceRemains(sim,dt,hours){
 const visible=sim.carcasses, reserve=sim.hiddenRemains;
 if(!visible.length && !reserve.length)return;
 for(const list of [visible,reserve]){
  for(let i=list.length-1;i>=0;i--)if(!advancePile(list[i],sim.ecology,dt,hours))list.splice(i,1);
 }
 if(reserve.length && visible.length<visibleLimit){
  while(reserve.length && visible.length<visibleLimit)visible.push(reserve.shift());
  prioritizeRemains(sim);
 }
}

// Four age classes keep regional memory bounded even during mass losses.
// The visible carcass clock runs for 120 seconds (9.6 ecological hours).
const interval=120*.08/carrionBins.length;
const stock=b=>carrionBins.reduce((sum,k)=>sum+b[k],0);
export function startCarrion(old){
 const b={cursor:old?.cursor??0,elapsed:old?.elapsed??0,input:0,eaten:0,decayed:0,expired:0,overflow:0};
 for(const k of carrionBins)b[k]=old?.[k]??0;
 b.opening=stock(b);
 return b;
}
export function carrionBalance(b){
 return stock(b)-(b.opening+b.input-b.eaten-b.decayed-b.expired);
}

// Approximate the distribution of bed elevations under each guild in metres.
// The low and high ends bracket spawn positions on both coasts. Offshore
// foragers can be over deep water even at low tide. These are simulation
// estimates, not measured strandings. A loaded animal uses its actual bed.
const habitats={
 //                 low, high, offshore, recoverable on land
 beachHoppers:     [.12,1.16,0,.25],
 ghostCrabs:       [.32,1.52,0,.3],
 fiddlerCrabs:     [-.09,.59,0,.3],
 hermitCrabs:      [-.19,.56,0,.3],
 shorebirds:       [-.2,.61,.04,.8],
 laughingGulls:    [-.08,.83,.06,.8],
 royalTerns:       [-.14,.68,.55,.8],
};
export function exposedShare(guild){
 return habitats[guild]?.[3];
}
export function submergedShare(guild,tide){
 const habitat=habitats[guild];
 if(!habitat)return 0;
 const [low,high,offshore]=habitat;
 const x=Math.max(0,Math.min(1,(tide.effectiveDatumM-.02-low)/(high-low)));
 return offshore+(1-offshore)*x*x*(3-2*x);
}

// Only unpaid losses enter the regional pools. Divert flooded tissue directly
// to the seabed before the remaining land share splits into remains and litter.
export function reserveCarrion(eco,h,flux,tide=eco.tide){
 const b=eco.carrionBudget,bin=carrionBins[b.cursor];
 flux.submergedRate=0;
 function deposit(k,q){
  q.submergedRate=q.mortality*submergedShare(k,tide);
  flux.submergedRate+=q.submergedRate;
  q.carrionRate=(q.mortality-q.submergedRate)*exposedShare(k);
  q.litterRate=q.mortality-q.submergedRate-q.carrionRate;
  const amount=h*q.carrionRate;
  b[bin]+=amount;
  b.input+=amount;
  routeFood(eco,k,bin,amount,q.unseenLoss);
  return q.carrionRate+q.submergedRate;
 }
 let diverted=deposit('beachHoppers',flux.hoppers)+deposit('ghostCrabs',flux.crabs);
 for(const k in flux.intertidal)diverted+=deposit(k,flux.intertidal[k]);
 // Birds settle their own litter separately.
 for(const k in flux.birds)deposit(k,flux.birds[k]);
 return diverted;
}

const fields=[...carrionBins,...scavengers,'detritusPool','duneNutrients'];
const first=carrionBins.length,litter=fields.indexOf('detritusPool'),nutrients=fields.indexOf('duneNutrients');
const costs={ghostCrabs:crabFeedingCost,beachHoppers:feedingCost,hermitCrabs:shoreCost,kelpFlies:flightCost,laughingGulls:0};

export function advanceCarrion(eco,h,roost){
 const b=eco.carrionBudget;
 b.elapsed+=h;
 // Ecology substeps are at most a quarter hour.
 const retiring=b.elapsed>=interval-1e-10?(b.cursor+1)%first:-1;
 const budgets={ghostCrabs:eco.ghostCrabBudget,beachHoppers:eco.hopperBudget,
  hermitCrabs:eco.shoreCrabBudgets.hermitCrabs,kelpFlies:eco.flierBudgets.kelpFlies,laughingGulls:eco.seabirdBudgets.laughingGulls};
 const requests=[];
 advanceHabitat(eco,fields,(row,key,share)=>{
  // Competing hazards against a representative .6-portion carcass. All
  // mouths see the same initial stock and none can draw past exhaustion.
  const microbial=.004;
  let rate=microbial;
  for(let i=0;i<scavengers.length;i++)rate+=(requests[i]=demand(scavengers[i],row[first+i]));
  const fraction=-Math.expm1(-h*rate/(.08*.6));
  let loss=0;
  for(let i=0;i<first;i++){
   const removed=row[i]*fraction;
   row[i]-=removed;
   loss+=removed;
  }
  const expired=retiring<0?0:row[retiring];
  if(retiring>=0)row[retiring]=0;
  const decay=loss*microbial/rate;
  b.expired+=share*expired;
  b.decayed+=share*decay;
  b.eaten+=share*(loss-decay);
  function recycle(amount){
   const kept=Math.min(amount,Math.max(0,3.2-row[litter]));
   row[litter]+=kept;
   eco.shoreBudget.mealWaste+=share*kept;
   b.overflow+=share*(amount-kept);
   return kept;
  }
  recycle(expired+decay);
  for(let i=0;i<scavengers.length;i++){
   const guild=scavengers[i],budget=budgets[guild],meal=loss*requests[i]/rate;
   if(!(meal>0))continue;
   const gain=Math.min(.32*meal,Math.max(0,5-row[first+i]));
   row[first+i]+=gain;
   const respiration=meal*costs[guild],waste=meal-gain-respiration;
   budget.respiration+=share*respiration;
   budget.waste+=share*waste;
   if(guild==='beachHoppers')budget.backgroundScavenged=(budget.backgroundScavenged??0)+share*meal;
   else budget.background.carrion=(budget.background.carrion??0)+share*meal;
   if(guild==='laughingGulls'){
    const guano=Math.min(waste*guanoShare(roost),Math.max(0,3.2-row[nutrients]));
    row[nutrients]+=guano;
    const kept=recycle(waste-guano);
    budget.pending+=share*meal;
    budget.guano+=share*guano;
    budget.litter+=share*kept;
    budget.overflow+=share*(waste-guano-kept);
   }else recycle(waste);
  }
 });
 if(retiring>=0){
  b.cursor=retiring;
  b.elapsed=Math.max(0,b.elapsed-interval);
 }
}
