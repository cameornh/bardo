import {isFlier,fliers} from './coastal-fliers.js';
import {isDuneHunter,duneHunters} from './coastal-dune-hunters.js';
import {isShoreCrab,shoreCrabs} from './coastal-crab-budget.js';
// One cumulative row per predator, independent of the number of encounters.
// Maintenance is already charged against stock. Only digestion belongs here.
export function recordMeal(audit,id,observed,amount,gain,respiration,recycled,overflow){
 if(!amount)return;
 const row=audit.rows[id]??={observed:0,background:0,gain:0,respiration:0,recycled:0,overflow:0};
 row[observed?'observed':'background']+=amount;
 row.gain+=gain;
 row.respiration+=respiration;
 row.recycled+=recycled;
 row.overflow+=overflow;
}

export function mealError(row){
 return Math.max(Math.abs(row.observed+row.background-row.gain-row.respiration-row.recycled-row.overflow),
  -row.gain,-row.respiration,-row.recycled,-row.overflow);
}

// Hopper saves predate the common shore budget. Expose the same view
// without storing a second set of cumulative counters.
function hopperView(b){
 return {audit:b.audit,predators:b.observed,catches:b.background,waste:b.waste,mortality:b.mortality,
  observed:{wrack:b.observedFood,carrion:b.scavenged??0},background:{wrack:b.wrack,carrion:b.backgroundScavenged??0}};
}


export function strandBudget(e,k){
 if(isFlier(k))return e.flierBudgets[k];
 if(isDuneHunter(k))return e.duneHunterBudgets[k];
 if(k==='ghostCrabs')return e.ghostCrabBudget;
 if(k==='beachHoppers')return e.hopperBudget;
 return e.shoreCrabBudgets[k];
}
const strandConsumer=k=>isFlier(k)||isShoreCrab(k)||k==='beachHoppers'||k==='ghostCrabs'||isDuneHunter(k);
function shoreView(k,b){
 if(k==='beachHoppers')return hopperView(b);
 if(k==='ghostCrabs')return {...b,catches:{laughingGulls:b.gullCatches}};
 return b;
}

function birdConsumer(e,guild){
 const bird=e.seabirdBudgets[guild];
 return bird?{[guild]:bird}:{};
}
function consumers(e,prey){
 if(prey==='dragonlets')return {};
 if(isFlier(prey))return {...e.duneHunterBudgets,ghostCrabs:e.ghostCrabBudget,dragonlets:e.flierBudgets.dragonlets};
 if(prey==='racerunners')return e.origins?{snakes:e.duneBudgets.snakes}:{};
 if(prey==='tigerBeetles')return {ghostCrabs:e.ghostCrabBudget,racerunners:e.duneHunterBudgets.racerunners};
 if(prey==='ghostCrabs')return {laughingGulls:e.seabirdBudgets.laughingGulls};
 if(prey==='beachHoppers')return {ghostCrabs:e.ghostCrabBudget,...e.duneHunterBudgets,
  shorebirds:e.seabirdBudgets.shorebirds,laughingGulls:e.seabirdBudgets.laughingGulls,
  ...birdConsumer(e,'wilsonsPlovers'),...birdConsumer(e,'snowyPlovers'),...birdConsumer(e,'ruddyTurnstones'),...birdConsumer(e,'semipalmatedPlovers')};
 if(prey==='swimmingCrabs')return e.hunterBudgets;
 if(prey==='hermitCrabs')return {swimmingCrabs:e.swimmingCrabBudget,surfFish:e.hunterBudgets.surfFish,laughingGulls:e.seabirdBudgets.laughingGulls};
 if(prey==='fiddlerCrabs')return {swimmingCrabs:e.swimmingCrabBudget,...birdConsumer(e,'wilsonsPlovers'),...birdConsumer(e,'willets')};
 if(prey==='marshPeriwinkles')return {laughingGulls:e.seabirdBudgets.laughingGulls,swimmingCrabs:e.swimmingCrabBudget};
 if(prey==='bayScallops')return {rays:e.hunterBudgets.rays,swimmingCrabs:e.swimmingCrabBudget,
  ...birdConsumer(e,'oystercatchers')};
 if(prey==='moleCrabs')return {...e.hunterBudgets,...e.seabirdBudgets,ghostCrabs:e.ghostCrabBudget,swimmingCrabs:e.swimmingCrabBudget};
 const stars=prey==='coquinaClams'&&e.origins?{'live-sea-star':e.origins.bed['live-sea-star']}:null;
 return {...stars,...e.hunterBudgets,...e.seabirdBudgets,pinfish:e.fishBudgets.pinfish,swimmingCrabs:e.swimmingCrabBudget};
}

// Shore budgets can restart independently of the hunter and bird counters.
// Preserve both starting points for older saves without inferring past yields.
export function startPreyAudit(e,prey,budget){
 budget=shoreView(prey,budget);
 const opening={};
 for(const [id,p] of Object.entries(consumers(e,prey))){
  opening[id]={observed:p.observed[prey]??0,background:p.background[prey]??0};
 }
 if(prey==='bayScallops'){
  const {meals,waste,imports,exports,mass,predation}=e.migration['cownose-ray'];
  opening['cownose-ray']={meals,waste,imports,exports,mass};
  if(predation!=null)opening['cownose-ray'].predation=predation;
 }
 const {predators,catches}=budget;
 const audit={opening,predators:{...predators},catches:{...catches},rows:{}};
 if(isFlier(prey)){
  const {young,eggs,emerged,nurseryIntake}=budget;
  audit.nursery={young,eggs,emerged,nurseryIntake,deaths:0,rows:{}};
 }
 if(prey==='racerunners'){
  audit.clutch={opening:pendingMass(budget),laid:0,hatched:0,lost:0,exported:0};
 }
 if(strandConsumer(prey)){
  audit.food={rows:{},observed:{...budget.observed},background:{...budget.background},waste:budget.waste};
  audit.loss={opening:budget.mortality,sediment:0,litter:0,carrion:0,overflow:0};
 }
 return audit;
}

// Keep species totals separate for strikes and background demand. Open
// habitat has no known species mix. Never assign it an invented ratio.
export function recordCrabMix(audit,id,mode,amount,blue=0,speckled=0){
 if(!amount)return;
 const mix=(audit.species??={})[id]??={};
 const row=mix[mode]??={blue:0,speckled:0,unresolved:0};
 row.blue+=blue;
 row.speckled+=speckled;
 row.unresolved+=Math.max(0,amount-blue-speckled);
}

// Swash catches cross the waterline. Track accepted deposits separately
// so moving a fish meal into beach litter cannot pass a total-mass check.
export function recordSwashMeal(audit,id,observed,amount,gain,cost,bed,litter,guano,overflow){
 if(!amount)return;
 recordMeal(audit,id,observed,amount,gain,cost,bed+litter+guano,overflow);
 const row=audit.rows[id];
 row.sediment=(row.sediment??0)+bed;
 row.litter=(row.litter??0)+litter;
 row.guano=(row.guano??0)+guano;
}

function pendingMass(b){
 return (b.larvae??[]).reduce((total,brood)=>total+brood.mass,0);
}

export function preyTransferError(e,prey,b){
 b=shoreView(prey,b);
 const a=b.audit,totals=consumers(e,prey);
 let error=0;
 if(a.clutch){
  const c=a.clutch;
  error=Math.abs(c.opening+c.laid-c.hatched-c.lost-c.exported-pendingMass(b));
 }
 const consumersToCheck=new Set([...Object.keys(totals),...Object.keys(b.predators),...Object.keys(b.catches),...Object.keys(a.rows)]);
 if(prey==='bayScallops')consumersToCheck.add('cownose-ray');
 for(const id of consumersToCheck){
  const row=a.rows[id],p=totals[id];
  if(row)error=Math.max(error,mealError(row));
  if(row && (strandConsumer(prey)||prey==='moleCrabs'||prey==='coquinaClams'||prey==='marshPeriwinkles')){
   const marine=e.hunterBudgets[id] || id==='swimmingCrabs'||id==='live-sea-star';
   error=Math.max(error,Math.abs(row.recycled-row.sediment-row.litter-row.guano),
    marine?row.litter:row.sediment,e.seabirdBudgets[id]?0:row.guano,
    -row.sediment,-row.litter,-row.guano);
  }
  // Visitors accumulate tissue during a passage and export it on departure.
  // Compare changes since the audit began, including saves made mid-visit.
  const visitor=prey==='bayScallops' && id==='cownose-ray';
  if(visitor){
   const c=e.migration[id],o=a.opening[id];
   const other=a.benthos?.rows[id];
   const combined=k=>(row?.[k]??0)+(other?.[k]??0);
   const lost=(c.predation??0)-(o.predation??0);
   error=Math.max(error,other?mealError(other):0,Math.abs(c.meals-o.meals-combined('observed')-combined('background')),
    Math.abs(c.waste-o.waste-combined('recycled')-combined('overflow')),
    Math.abs(c.mass-o.mass+c.exports-o.exports-c.imports+o.imports+lost-combined('gain')));
  }
  for(const mode of ['observed','background']){
   const key=mode==='observed'?'predators':'catches';
   const debit=(b[key][id]??0)-(a[key][id]??0);
   const intake=(p?.[mode][prey]??0)-(a.opening[id]?.[mode]??0);
   if(prey==='swimmingCrabs'){
    const mix=a.species?.[id]?.[mode];
    const sum=mix?mix.blue+mix.speckled+mix.unresolved:0;
    error=Math.max(error,Math.abs(debit-sum));
   }
   error=Math.max(error,visitor?0:Math.abs(debit-intake),Math.abs(debit-(row?.[mode]??0)));
  }
 }
 if(strandConsumer(prey)){
  const {food,loss}=a;
  let waste=b.waste-food.waste;
  if(a.nursery){
   const n=a.nursery,row=n.rows[prey==='kelpFlies'?'wrack':'swaleLarvae'];
   const young=n.young+(b.eggs-n.eggs)+(row?.gain??0)-(b.emerged-n.emerged)-n.deaths;
   error=Math.max(error,Math.abs(young-b.young),Math.abs(b.nurseryIntake-n.nurseryIntake-(row?.background??0)));
   if(row){
    waste-=row.overflow+row.recycled;
    error=Math.max(error,mealError(row));
   }
  }
  for(const id of new Set([...Object.keys(b.observed),...Object.keys(b.background),...Object.keys(food.rows)])){
   const row=food.rows[id];
   for(const mode of ['observed','background']){
    error=Math.max(error,Math.abs((b[mode][id]??0)-(food[mode][id]??0)-(row?.[mode]??0)));
   }
   if(!row)continue;
   waste-=row.overflow+row.recycled;
   error=Math.max(error,mealError(row),Math.abs(row.recycled-row.litter),row.sediment,row.guano);
  }
  error=Math.max(error,Math.abs(waste),Math.abs(b.mortality-loss.opening-loss.sediment-loss.litter-loss.carrion-loss.overflow));
 }
 return error;
}

// Hunters share a sediment deposit with mortality and failed eggs. Birds
// deposit guano first, then share the litter pool with mortality.
export function auditDiet(e,id,h,q,debris,accepted,guano=0){
 if(!q.feeding)return;
 for(const prey of ['baitfish','seagrassShrimp','swimmingCrabs','moleCrabs','coquinaClams','bayScallops','marshPeriwinkles','hermitCrabs','beachHoppers','ghostCrabs']){
  const rate=q.meals[prey];
  if(!rate)continue;
  const diet=rate/q.feeding;
  const share=debris>0?diet*(h*q.waste-guano)/debris:0;
  if(prey==='moleCrabs'||prey==='coquinaClams'||prey==='marshPeriwinkles'||strandConsumer(prey)){
   const budget=prey==='moleCrabs'?e.moleCrabBudget:e.molluskBudgets[prey]??strandBudget(e,prey);
   const bird=e.seabirdBudgets[id];
   recordSwashMeal(budget.audit,id,false,h*rate,h*rate*q.yield,0,bird?0:share*accepted,
    bird?share*accepted:0,diet*guano,share*(debris-accepted));
   continue;
  }
  const budget=prey==='bayScallops'?e.molluskBudgets[prey]:prey==='baitfish'?e.baitfishBudget:prey==='swimmingCrabs'?e.swimmingCrabBudget:e.shrimpBudget;
  recordMeal(budget.audit,id,false,h*rate,h*rate*q.yield,0,
   diet*guano+share*accepted,share*(debris-accepted));
 }
}

// Allocate the integrated pools' actual spill proportionally across their
// incoming deposits. Pinfish split waste between dissolved and benthic pools.
export function auditBedMeals(e,h,q,bedSpill,nutrientSpill,litterLoss){
 const bed=h*(q.biodeposits+.35*q.clipped),nutrients=h*q.excretion;
 const lostBed=bed>0?bedSpill/bed:0,lostDissolved=nutrients>0?nutrientSpill/nutrients:0;
 // Ghost crabs digest wrack and prey differently. Use the tissue
 // actually produced by this meal, excluding maintenance and mortality.
 const ghost=q.crabs,swimmer=q.swimmers;
 const shore=h*ghost.meals.moleCrabs;
 const tissue=h*ghost.tissue.moleCrabs;
 const litter=shore*(1-ghost.feedingCost)-tissue;
 recordSwashMeal(e.moleCrabBudget.audit,'ghostCrabs',false,shore,tissue,shore*ghost.feedingCost,
  0,litter*(1-litterLoss),0,litter*litterLoss);
 for(const id of ['ghostCrabs','tigerBeetles','racerunners','dragonlets']){
  const predator=id==='ghostCrabs'?ghost:q.dune[id]??q.flight.rates[id];
  predator.retained=1-litterLoss;
  for(const prey of ['beachHoppers','tigerBeetles','kelpFlies','sandGnats']){
   const amount=h*predator.meals[prey];
   if(!amount)continue;
   const gain=predator.tissue?h*predator.tissue[prey]:amount*predator.yield;
   const cost=amount*predator.feedingCost,waste=amount-gain-cost;
   recordSwashMeal(strandBudget(e,prey).audit,id,false,amount,gain,cost,0,waste*predator.retained,0,waste*litterLoss);
  }
 }
 for(const guild of ['beachHoppers','ghostCrabs',...fliers,...duneHunters,...shoreCrabs]){
  const f=guild==='beachHoppers'?q.hoppers:guild==='ghostCrabs'?ghost:q.dune[guild]??q.flight.rates[guild]??q.intertidal[guild];
  const {food,loss}=strandBudget(e,guild).audit;
  f.retained=1-litterLoss;
  f.bedRetained=1-lostBed;
  for(const id in f.meals){
   const amount=h*f.meals[id],gain=f.tissue?h*f.tissue[id]:amount*f.yield;
   const waste=amount*(1-f.feedingCost)-gain;
   recordSwashMeal(food,id,false,amount,gain,amount*f.feedingCost,0,waste*f.retained,0,waste*litterLoss);
  }
  if(isFlier(guild)){
   // Immature tissue has its own conversion efficiency and food source.
   const nursery=e.flierBudgets[guild].audit.nursery;
   const amount=h*f.nurseryIntake,waste=amount*(1-f.feedingCost-f.nurseryYield);
   nursery.deaths+=h*f.youngMortality;
   recordSwashMeal(nursery,f.nursery,false,amount,amount*f.nurseryYield,amount*f.feedingCost,0,waste*f.retained,0,waste*litterLoss);
  }
  if(isDuneHunter(guild)||isFlier(guild)){
   loss.litter+=h*f.mortality*f.retained;
   loss.overflow+=h*f.mortality*litterLoss;
   continue;
  }
  loss.sediment+=h*f.submergedRate*f.bedRetained;
  loss.litter+=h*f.litterRate*f.retained;
  loss.carrion+=h*f.carrionRate;
  loss.overflow+=h*(f.litterRate*litterLoss+f.submergedRate*lostBed);
 }
 for(const prey of ['moleCrabs','coquinaClams','marshPeriwinkles',...shoreCrabs]){
  const budget=prey==='moleCrabs'?e.moleCrabBudget:e.molluskBudgets[prey]??e.shoreCrabBudgets[prey];
  const sea=h*swimmer.meals[prey];
  const sediment=sea*(1-swimmer.feedingCost-swimmer.yield);
  recordSwashMeal(budget.audit,'swimmingCrabs',false,sea,sea*swimmer.yield,sea*swimmer.feedingCost,
   sediment*(1-lostBed),0,0,sediment*lostBed);
 }
 q.shellfish.marshPeriwinkles.retained=1-lostBed;
 q.shellfish.coquinaClams.retained=1-lostBed;
 q.shellfish.bayScallops.retained=1-lostBed;
 const shells=h*swimmer.meals.bayScallops;
 const waste=shells*(1-swimmer.feedingCost-swimmer.yield);
 recordMeal(e.molluskBudgets.bayScallops.audit,'swimmingCrabs',false,shells,
  shells*swimmer.yield,shells*swimmer.feedingCost,waste*(1-lostBed),waste*lostBed);
 q.swimmers.retained=1-lostBed;
 q.crabs.retained=1-litterLoss;
 for(const id of ['swimmingCrabs','pinfish']){
  const r=id==='pinfish'?q.fish.pinfish:q.swimmers;
  const amount=h*r.meals.seagrassShrimp;
  if(!amount)continue;
  const waste=amount*(1-r.yield-r.feedingCost);
  const overflow=waste*(id==='pinfish'?.5*(lostBed+lostDissolved):lostBed);
  recordMeal(e.shrimpBudget.audit,id,false,amount,amount*r.yield,amount*r.feedingCost,waste-overflow,overflow);
 }
}
