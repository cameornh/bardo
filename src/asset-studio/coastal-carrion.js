import {driftCarrion} from './immersed-body.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {recordSwashMeal} from './coastal-meal-audit.js';
import {FAUNA_SECTOR_M,advanceHabitat,habitatExposure,trackHabitat,carrionBins,routeFood,localStock,changeFood,paidIntake,creditMeal,PATCH_COUNT,reserve} from './coastal-food.js';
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

const microbialLoss=.004; // portions per active second
function portions(car,eco){
 if(car.portions)return car.portions;
 const shares={};
 let total=microbialLoss*(car.litterActivity??1);
 for(const guild of scavengers){
  shares[guild]=demand(guild,eco.foodAt(guild,car.foodSector));
  total+=shares[guild];
 }
 const scale=total>0?Math.min(1,car.nutrition/total):0;
 for(const guild of scavengers)shares[guild]*=scale;
 car.portions=shares;
 return shares;
}

export function terrainBasis(land, x, z, dx = 1, dz = 0) {
 if (!land?.height) return {h: 0, nx: 0, ny: 1, nz: 0, t1x: dx, t1y: 0, t1z: dz, t2x: -dz, t2y: 0, t2z: dx};
 const e = 0.16;
 const h = land.height(x, z);
 const dhx = (land.height(x + e, z) - land.height(x - e, z)) / (2 * e);
 const dhz = (land.height(x, z + e) - land.height(x, z - e)) / (2 * e);
 const invN = 1 / Math.hypot(-dhx, 1, -dhz);
 const nx = -dhx * invN, ny = invN, nz = -dhz * invN;
 const dot = dx * nx + dz * nz;
 let t1x = dx - nx * dot, t1y = -ny * dot, t1z = dz - nz * dot;
 let t1L = Math.hypot(t1x, t1y, t1z);
 if (t1L < 1e-5) { t1x = 1 - nx * nx; t1y = -ny * nx; t1z = -nz * nx; t1L = Math.hypot(t1x, t1y, t1z) || 1; }
 t1x /= t1L; t1y /= t1L; t1z /= t1L;
 const t2x = ny * t1z - nz * t1y;
 const t2y = nz * t1x - nx * t1z;
 const t2z = nx * t1y - ny * t1x;
 return {h, nx, ny, nz, t1x, t1y, t1z, t2x, t2y, t2z};
}

// Exposed remains shrink as scavengers and microbes remove tissue.
// These are the same semi-axes used to draw the strand carcass.
export function strandAxes(car){
 const n=Math.min(1,Math.max(.08,car.nutrition??.5));
 return {
  hl:Math.max(.018,(car.len||.10)*.42*(.55+.45*n)),
  hw:Math.max(.014,(car.width||.07)*.42*(.55+.45*n)),
  ht:Math.max(.008,(car.height||.04)*.34*(.5+.5*n))
 };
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
 if(sim.ecology?.foodPatches && car.foodSector)trackHabitat(sim.ecology,car.subtidal?'sedimentFood':'wrack',car.foodSector);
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

function advancePile(car,eco,dt,hours,activity){
 if(activity!=null)car.litterActivity=activity;
 // A batched ecology tick can include time already advanced by animation.
 const oldLead=car.clockLead??0;
 car.clockLead=oldLead+dt-hours/.08;
 const elapsed=Math.max(0,dt+Math.max(0,-car.clockLead)-Math.max(0,-oldLead));
 if(activity===0&&car.film)car.film*=Math.exp(-elapsed*.27);
 car.ttl-=elapsed;
 car.pendingTime=(car.pendingTime??0)+elapsed+Math.min(0,car.ttl);
 while(car.pendingTime>=1-1e-9 && car.nutrition>0){
  car.pendingTime-=1;
  if(!car.subtidal && eco?.consumeRemains && eco.foodAt){
   const shares=portions(car,eco);
   for(const guild of scavengers)if(shares[guild]>0)eco.consumeRemains(car,shares[guild],guild);
   delete car.portions;
  }
  const decay=microbialLoss*(car.litterActivity??1);
  const before=car.nutrition;
  if(car.subtidal&&eco?.decompose)eco.decompose(car.foodSector,decay*(car.unitMass??.008),car,true);
  else if(eco?.consumeRemains)eco.consumeRemains(car,decay);
  else car.nutrition=Math.max(0,car.nutrition-decay);
  // The microbial share already went through the mass ledger. Film
  // coverage tracks that consumption, never a second withdrawal.
  if(activity>0&&car.nutrition<before)
   car.film=1-(1-(car.film??0))*Math.exp(-23*(before-car.nutrition));
 }
 if(car.ttl>1e-9 && car.nutrition>1e-12)return true;
 recycle(car,eco);
 return false;
}

// Keep peaks until the fauna clock catches up. Half a feeding interval per
// bucket bounds storage even with tiny steps. A carcass expires after 9.6 h.
export function noteShoreLevel(eco,tide){
 if(!(eco.energyFlow.carrion>0))return;
 const peaks=eco.carrionBudget.peaks;
 const time=eco.ecoHours,level=tide.effectiveDatumM,last=peaks.at(-1);
 if(last && time-last.time<.04)last.level=Math.max(last.level,level);
 else if(peaks.length<242)peaks.push({time,level});
}

export function advanceRemains(sim,dt,hours,level=sim.ecology?.tide?.effectiveDatumM,activity,water){
 const visible=sim.carcasses, reserve=sim.hiddenRemains;
 const eco=sim.ecology,peaks=eco?.carrionBudget?.peaks;
 if(!visible.length && !reserve.length && !peaks?.length)return;
 function survives(car){
  const bed=Number.isFinite(car.x)&&Number.isFinite(car.z)&&sim.land?.height
   ?sim.land.height(car.x,car.z):undefined;
  if(!car.subtidal && Number.isFinite(bed) && eco?.consumeRemains){
   const peak=peaks?.find(p=>p.level>bed+.02);
   if(peak || level>bed+.02){
    // A batched tide can rise and fall before the next visit. Settle
    // only meals preceding first contact, including any earlier expiry.
    const before=peak?Math.max(0,Math.min(hours,peak.time-(eco.ecoHours-hours))):hours;
    if(before && !advancePile(car,eco,0,before,activity))return false;
    eco.consumeRemains(car,car.nutrition,null,true);
    car.nutrition=0;
    delete car.portions;
    return false;
   }
  }
  let covered=1;
  if(car.subtidal&&Number.isFinite(level-bed)&&car.nutrition>0){
   covered=driftCarrion(car,Math.min(dt,car.ttl),water??{land:sim.land,seaLevel:level});
   const band=car.foodSector?.split?.(':')[0];
   if(band==='bay'||band==='gulf'){
    const k=Math.floor((car.x*ALONG_DIR_X+car.z*ALONG_DIR_Z)/FAUNA_SECTOR_M);
    const key=band+':'+k;
    if(key!==car.foodSector){
     car.foodSector=key;
     if(eco?.foodPatches)trackHabitat(eco,'sedimentFood',key);
    }
   }
  }
  return advancePile(car,eco,dt,hours,car.subtidal?(activity??0)*covered:activity);
 }
 for(const list of [visible,reserve]){
  for(let i=list.length-1;i>=0;i--)if(!survives(list[i]))list.splice(i,1);
 }
 if(peaks)peaks.length=0;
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
 const b={washed:0,peaks:[],elevations:old?.elevations??emptyElevations(),cursor:old?.cursor??0,elapsed:old?.elapsed??0,input:0,eaten:0,decayed:0,expired:0,overflow:0};
 for(const k of carrionBins)b[k]=old?.[k]??0;
 b.opening=stock(b);
 return b;
}
export function carrionBalance(b){
 return stock(b)-(b.opening+b.input-b.eaten-(b.visitorExport??0)-b.decayed-b.expired-(b.washed??0));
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

// A bounded elevation histogram for each age group. Integrate the same
// habitat CDF used at death over dry slices. Use the upper edge so a
// stationary tide never washes away freshly exposed tissue.
const low=-.2,step=.025,count=Math.ceil((Math.max(...Object.values(habitats).map(v=>v[1]))+.02-low)/step);
const levels=Array.from({length:count},(_,i)=>low+(i+1)*step);
const profiles=Object.fromEntries(Object.keys(habitats).map(k=>[k,
 levels.map(effectiveDatumM=>submergedShare(k,{effectiveDatumM}))]));
const emptyElevations=()=>carrionBins.map(()=>Array(count).fill(0));
function strand(b,k,mass,tide,submerged){
 if(!(mass>0))return;
 const bins=b.elevations[b.cursor];
 let prev=submerged;
 const scale=mass/(1-prev);
 for(let i=0;i<count && prev<1;i++){
  if(levels[i]<=tide.effectiveDatumM)continue;
  const next=profiles[k][i];
  bins[i]+=scale*(next-prev);
  prev=next;
 }
}

// Only unpaid losses enter the regional pools. Divert flooded tissue directly
// to the seabed before the remaining land share splits into remains and litter.
export function reserveCarrion(eco,h,flux,tide=eco.tide){
 const b=eco.carrionBudget,bin=carrionBins[b.cursor];
 flux.submergedRate=0;
 function deposit(k,q){
  const submerged=submergedShare(k,tide);
  q.submergedRate=q.mortality*submerged;
  flux.submergedRate+=q.submergedRate;
  q.carrionRate=(q.mortality-q.submergedRate)*exposedShare(k);
  q.litterRate=q.mortality-q.submergedRate-q.carrionRate;
  const amount=h*q.carrionRate;
  strand(b,k,amount,tide,submerged);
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

// Flecks of stranded animal tissue caught among the weed. Softening
// exposes more of an older cohort. The same fraction controls encounters
// and loss to open visitors on both loaded and unvisited stretches.
function accessibility(b,i){
 const age=((b.cursor-i+carrionBins.length)%carrionBins.length)*interval+b.elapsed;
 return .18+.82*(1-Math.exp(-age/2.4));
}
const trapped=available=>Math.min(1,Math.max(0,available)/.31);
const localCover=(e,key)=>trapped(localStock(e,'wrack',key)-reserve('wrack'));
export function edibleScraps(e,key){
 if(!e?.origins||!e.barrierWildlife)return 0;
 const cover=localCover(e,key);
 let supply=0;
 for(let i=0;i<carrionBins.length;i++)
  supply+=accessibility(e.carrionBudget,i)*localStock(e,carrionBins[i],key);
 return cover*supply;
}

const visitorRate=.0024; // fraction of exposed scraps per ecological hour
function exportScraps(e,amount){
 if(!(amount>0))return;
 const b=e.carrionBudget;
 b.visitorExport=(b.visitorExport??0)+amount;
 e.energyFlow.stageExported+=amount;
}

// Observed mouth contact can bring up to six minutes of local loss
// forward. The elevation histogram describes the same mass as the bins.
export function takeScraps(e,key,h){
 if(!e?.origins||!e.barrierWildlife||!key||!(h>0))return 0;
 const b=e.carrionBudget,rate=visitorRate*localCover(e,key);
 let meal=0;
 for(let i=0;i<carrionBins.length;i++){
  const name=carrionBins[i],before=b[name];
  if(!before)continue;
  const hourly=rate*accessibility(b,i)*localStock(e,name,key);
  const paid=e.foodPatches[name]?.cells[key]?.meal?.paid??0;
  const debit=Math.min(h*hourly,.1*hourly-paid);
  if(!(debit>0))continue;
  const amount=-changeFood(e,name,key,-debit/PATCH_COUNT);
  if(!(amount>0))continue;
  creditMeal(e,name,key,amount);
  const bins=b.elevations[i];
  for(let j=0;j<bins.length;j++)bins[j]*=b[name]/before;
  meal+=amount;
 }
 exportScraps(e,meal);
 return meal;
}

const fields=[...carrionBins,...scavengers,'detritusPool','duneNutrients'];
const first=carrionBins.length,litter=fields.indexOf('detritusPool'),nutrients=fields.indexOf('duneNutrients');
const costs={ghostCrabs:crabFeedingCost,beachHoppers:feedingCost,hermitCrabs:shoreCost,kelpFlies:flightCost,laughingGulls:0};

const floodedFields=[...fields,'sedimentFood'];
export function advanceCarrion(eco,h,roost,tide=eco.tide,activity=1){
 const b=eco.carrionBudget;
 b.elapsed+=h;
 // Both the live and regional steps are shorter than one age class.
 const retiring=b.elapsed>=interval-1e-10?(b.cursor+1)%first:-1;
 const budgets={ghostCrabs:eco.ghostCrabBudget,beachHoppers:eco.hopperBudget,
  hermitCrabs:eco.shoreCrabBudgets.hermitCrabs,kelpFlies:eco.flierBudgets.kelpFlies,laughingGulls:eco.seabirdBudgets.laughingGulls};
 const requests=[];
 const flood=[],remaining=[];
 let wet=false;
 for(let i=0;i<first;i++){
  const bins=b.elevations[i];
  let washed=0;
  for(let j=0;j<count && levels[j]<=tide.effectiveDatumM;j++){
   washed+=bins[j];
   bins[j]=0;
  }
  const mass=b[carrionBins[i]];
  flood[i]=mass>0?Math.min(1,washed/mass):0;
  remaining[i]=Math.max(0,mass-washed);
  wet ||= flood[i]>0;
 }
 const sources=wet?floodedFields:fields;
 const supply=eco.resources.wrack-reserve('wrack');
 const cover=eco.origins&&eco.barrierWildlife&&habitatExposure(eco,sources,'wrack',weight=>trapped(supply*weight));
 const exposed=cover&&carrionBins.map((_,i)=>accessibility(b,i));
 advanceHabitat(eco,sources,(row,key,share)=>{
  // Competing hazards against a representative .6-portion carcass. All
  // mouths see the same initial stock and none can draw past exhaustion.
  const microbial=microbialLoss*activity;
  let rate=microbial;
  for(let i=0;i<scavengers.length;i++)rate+=(requests[i]=demand(scavengers[i],row[first+i]));
  const fraction=-Math.expm1(-h*rate/(.08*.6));
  let loss=0,washed=0;
  const contact=cover?h*visitorRate*(cover.values.get(key)??cover.rest):0;
  for(let i=0;i<first;i++){
   const transfer=row[i]*flood[i];
   washed+=transfer;
   row[i]-=transfer;
   if(cover){
    const lossToVisitors=row[i]*contact*exposed[i];
    const exported=Math.min(row[i],lossToVisitors-paidIntake(eco,carrionBins[i],key,h,lossToVisitors));
    row[i]-=exported;
    exportScraps(eco,exported*share);
   }
   const removed=row[i]*fraction;
   row[i]-=removed;
   loss+=removed;
  }
  if(washed>0){
   const bed=fields.length;
   const kept=Math.min(washed,Math.max(0,5-row[bed]));
   row[bed]+=kept;
   eco.marineBudget.biodeposits+=share*kept;
   b.washed+=share*washed;
   b.overflow+=share*(washed-kept);
  }
  const expired=retiring<0?0:row[retiring];
  if(retiring>=0)row[retiring]=0;
  const decay=rate?loss*microbial/rate:0;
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
   const guild=scavengers[i],budget=budgets[guild],meal=rate?loss*requests[i]/rate:0;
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
   }else{
    const kept=recycle(waste);
    if(guild==='hermitCrabs'||guild==='beachHoppers'||guild==='ghostCrabs'||guild==='kelpFlies')recordSwashMeal(budget.audit.food,'carrion',false,
     share*meal,share*gain,share*respiration,0,share*kept,0,share*(waste-kept));
   }
  }
 },null,cover?['wrack']:undefined);
 // Apply the actual aggregate survival after local feeding and decay.
 for(let i=0;i<first;i++){
  const bins=b.elevations[i],mass=b[carrionBins[i]];
  if(!mass || !remaining[i])bins.fill(0);
  else{
   const survival=Math.min(1,mass/remaining[i]);
   for(let j=0;j<count;j++)bins[j]*=survival;
  }
 }
 if(retiring>=0){
  b.cursor=retiring;
  b.elapsed=Math.max(0,b.elapsed-interval);
 }
}
