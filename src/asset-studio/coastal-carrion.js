// One second of fauna time is .08 ecological hours. Allocate each interval
// once, so a crowd of visible mouths can't also eat the offscreen ration.
const rates={ghostCrabs:.0014,beachHoppers:.0008,hermitCrabs:.0007,kelpFlies:.00035,laughingGulls:.0011};
const scavengers=Object.keys(rates);
const visibleLimit=24, reserveLimit=96;

// Keep the number of bites independent of the stock mass represented by an animal.
export function carcassPortions(request,paid){
 return {nutrition:request,unitMass:.008*paid/request};
}

function portions(car,eco){
 if(car.portions)return car.portions;
 const shares={};
 let total=.004; // microbial loss in portions per second
 for(const guild of scavengers){
  const stock=Math.max(0,eco.foodAt(guild,car.foodSector)-.02);
  shares[guild]=rates[guild]*2*stock/(.98+stock);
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
