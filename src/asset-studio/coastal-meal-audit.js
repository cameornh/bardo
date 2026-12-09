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

function consumers(e,prey){
 if(prey==='swimmingCrabs')return e.hunterBudgets;
 return {...e.hunterBudgets,...e.seabirdBudgets,pinfish:e.fishBudgets.pinfish,swimmingCrabs:e.swimmingCrabBudget};
}

// Shore budgets can restart independently of the hunter and bird counters.
// Preserve both starting points for older saves without inferring past yields.
export function startPreyAudit(e,prey,budget){
 const opening={};
 for(const [id,p] of Object.entries(consumers(e,prey))){
  opening[id]={observed:p.observed[prey]??0,background:p.background[prey]??0};
 }
 const {predators,catches}=budget;
 return {opening,predators:{...predators},catches:{...catches},rows:{}};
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

export function preyTransferError(e,prey,b){
 const a=b.audit,totals=consumers(e,prey);
 let error=0;
 for(const id of new Set([...Object.keys(totals),...Object.keys(b.predators),...Object.keys(b.catches),...Object.keys(a.rows)])){
  const row=a.rows[id],p=totals[id];
  if(row)error=Math.max(error,mealError(row));
  for(const mode of ['observed','background']){
   const key=mode==='observed'?'predators':'catches';
   const debit=(b[key][id]??0)-(a[key][id]??0);
   const intake=(p?.[mode][prey]??0)-(a.opening[id]?.[mode]??0);
   if(prey==='swimmingCrabs'){
    const mix=a.species?.[id]?.[mode];
    const sum=mix?mix.blue+mix.speckled+mix.unresolved:0;
    error=Math.max(error,Math.abs(debit-sum));
   }
   error=Math.max(error,Math.abs(debit-intake),Math.abs(debit-(row?.[mode]??0)));
  }
 }
 return error;
}

// Hunters share a sediment deposit with mortality and failed eggs. Birds
// deposit guano first, then share the litter pool with mortality.
export function auditDiet(e,id,h,q,debris,accepted,guano=0){
 if(!q.feeding)return;
 for(const prey of ['baitfish','seagrassShrimp','swimmingCrabs']){
  const rate=q.meals[prey];
  if(!rate)continue;
  const diet=rate/q.feeding;
  const share=debris>0?diet*(h*q.waste-guano)/debris:0;
  const budget=prey==='baitfish'?e.baitfishBudget:prey==='swimmingCrabs'?e.swimmingCrabBudget:e.shrimpBudget;
  recordMeal(budget.audit,id,false,h*rate,h*rate*q.yield,0,
   diet*guano+share*accepted,share*(debris-accepted));
 }
}

// Allocate the integrated pools' actual spill proportionally across their
// incoming deposits. Pinfish split waste between dissolved and benthic pools.
export function auditBedMeals(e,h,q,bedSpill,nutrientSpill){
 const bed=h*(q.biodeposits+.35*q.clipped),nutrients=h*q.excretion;
 const lostBed=bed>0?bedSpill/bed:0,lostDissolved=nutrients>0?nutrientSpill/nutrients:0;
 for(const id of ['swimmingCrabs','pinfish']){
  const r=id==='pinfish'?q.fish.pinfish:q.swimmers;
  const amount=h*r.meals.seagrassShrimp;
  if(!amount)continue;
  const waste=amount*(1-r.yield-r.feedingCost);
  const overflow=waste*(id==='pinfish'?.5*(lostBed+lostDissolved):lostBed);
  recordMeal(e.shrimpBudget.audit,id,false,amount,amount*r.yield,amount*r.feedingCost,waste-overflow,overflow);
 }
}
