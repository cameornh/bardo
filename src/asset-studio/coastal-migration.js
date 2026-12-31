import {gulfPassages,schoolShare,secondaryFood,accessiblePrey} from './gulf-cohorts.js';
export {passages,gulfPassages,schoolShare} from './gulf-cohorts.js';
import {recordMeal,mealError} from './coastal-meal-audit.js';
import {openShelf,advanceShelfStock,arrive,shelfError,tissueYield} from './island-shore/passage-shelf.js';
import {bedExposure} from './coastal-diets.js';
import {recordBaitMeal} from './coastal-baitfish.js';
import {takeYoung} from './coastal-fish-nursery.js';
import {advanceHabitat,changeFood,creditMeal,localStock,mealChannel,paidIntake,PATCH_COUNT,routeFood,trackHabitat} from './coastal-food.js';

const routes=Object.entries(gulfPassages);
const feedingCapacity=c=>Math.max(0,1.15*c.arrival-c.mass)/tissueYield;
export function initialMigration(briefSquid=false,bedWildlife=false){
 return Object.fromEntries(routes.filter(([id,r])=>r.probing||r.grazing||r.suspension||r.ambush||r.pursuit?bedWildlife:briefSquid||id!=='brief-squid').map(([id])=>[id,{
  arrival:0,mass:0,imports:0,exports:0,meals:0,waste:0,visits:0,age:0,stay:0,rest:0,credit:0
 }]));
}

export function openPassages(migration){
 for(const [id,c] of Object.entries(migration))if(!c.shelf)openShelf(id,c);
 for(const [id,c] of Object.entries(migration)){
  const r=gulfPassages[id];
  if(r.probing||r.grazing)c.bed??={rows:{}};
  if(r.suspension)c.filtered??={rows:{}};
 }
 const squid=migration['brief-squid'];
 if(squid&&!squid.audit){
  squid.audit={rows:{},openingLoss:squid.predation??0,external:0,
   openingMeals:migration['spanish-mackerel'].squidMeals??0};
 }
}

export function passageError(eco){
 const m=eco.migration;
 let error=0;
 for(const c of Object.values(m)){
  const meals=c.meals+(c.squidMeals??0);
  const audit=c.bed??c.filtered;
  if(audit){
   let total=0;
   for(const row of Object.values(audit.rows)){
    total+=row.background+row.observed;
    error=Math.max(error,mealError(row));
   }
   error=Math.max(error,Math.abs(c.meals-total));
  }
  error=Math.max(error,shelfError(c),-c.mass,
   Math.abs(c.imports+meals-c.waste-c.mass-c.exports-(c.predation??0)),
   Math.abs(meals*(1-tissueYield)-c.waste));
  if(c.shelf&&c.mass&&c.schools){
   const w=Object.values(c.schools),rest=c.pooled??1;
   const total=w.reduce((sum,x)=>sum+x,(PATCH_COUNT-w.length)*rest);
   error=Math.max(error,-Math.min(rest,...w),c.mass*Math.abs(1-total/PATCH_COUNT));
  }
 }
 const squid=m['brief-squid'],audit=squid?.audit;
 if(!audit)return error;
 const row=audit.rows['spanish-mackerel'];
 const eaten=row?row.observed+row.background:0;
 return Math.max(error,row?mealError(row):0,Math.abs((row?.gain??0)-eaten*tissueYield),
  Math.abs((squid.predation??0)-audit.openingLoss-audit.external-eaten),
  Math.abs((m['spanish-mackerel'].squidMeals??0)-audit.openingMeals-eaten));
}

function redistribute(c,field,r,mean,h,encounters){
 if(!field&&!encounters)return;
 const keys=encounters?Object.keys(encounters):field.keys;
 const opening={},next={},food={};
 let free=PATCH_COUNT,count=PATCH_COUNT;
 for(const key of keys){
  if(!key.startsWith('gulf:')){
   if(c.shelf)count--;
   continue;
  }
  const value=c.schools?.[key];
  if(value!==undefined){free-=value;count--;}
 }
 c.remainder=Math.max(0,free/count);
 for(const key of keys){
  if(!key.startsWith('gulf:')){next[key]=0;continue;}
  opening[key]=next[key]=schoolShare(c,key);
  const stock=encounters?encounters[key]:field.cells[key].weight*mean;
  food[key]=stock/(stock+.35);
 }
 // Search more quickly in open water than over a scallop bed. A single
 // step can send at most half the opening share to either neighbour.
 const rate=-.5*Math.expm1(-h/(r.prey==='baitfish'?1.5:4));
 for(const key in opening){
  const right=field?.cells[key]?.right??'gulf:'+(Number(key.slice(5))+1);
  if(opening[right]===undefined)continue;
  const moved=rate*(opening[key]*food[right]-opening[right]*food[key]);
  next[key]-=moved;
  next[right]+=moved;
 }
 // A resolved bay cell carries no Gulf visitors. Its former share stays
 // offshore in the unresolved Gulf, without reducing total feeding effort.
 let unassigned=PATCH_COUNT;
 for(const key in next)unassigned-=next[key];
 c.pooled=Math.max(0,unassigned/(PATCH_COUNT-keys.length));
 if(c.shelf)c.remainder=c.pooled;
 c.schools=next;
}

// A local gain or loss changes the mean, but does not instantly spread
// tissue to other schools. Batch changes use the same spatial weights as
// sediment returns. A single encounter is resolved in its own stretch.
function changeSchool(c,delta,key,distribution){
 const mass=c.mass+delta;
 if(c.shelf&&mass>0&&(key||distribution)){
  const shares=c.schools??={};
  if(key&&shares[key]===undefined){
   // Visible catches can cross many cells before the next regional
   // update. Pool the least distinct school when the map is full.
   const keys=Object.keys(shares);
   if(keys.length>=PATCH_COUNT/2){
    const rest=c.pooled??1;
    const nearest=keys.reduce((a,b)=>Math.abs(shares[a]-rest)<=Math.abs(shares[b]-rest)?a:b);
    delete shares[nearest];
   }
   shares[key]=schoolShare(c,key);
  }
  let free=PATCH_COUNT,count=PATCH_COUNT;
  for(const k in shares){
   const weight=key?(k===key?PATCH_COUNT:0):distribution.weights[k]??distribution.rest;
   shares[k]=Math.max(0,(c.mass*shares[k]+delta*weight)/mass);
   free-=shares[k];
   count--;
  }
  c.remainder=c.pooled=Math.max(0,free/count);
 }
 c.mass=mass;
}

function access(eco,prey,key){
 return prey==='bayScallops'?bedExposure(eco.canopyAt(key)):1;
}

function hourlyDemand(c,stock){
 return c.mass*.0025*stock/(stock+.35);
}

// Share one saturating response between two particle classes or two
// benthic foods. Only bottom probes have a finite burial reach.
function encounter(eco,r,other,key,shell,pods){
 const first=(1-other.effort)*Math.max(0,shell-.02)/r.typical*access(eco,r.prey,key)*accessiblePrey(r,r);
 const second=other.effort*Math.max(0,pods-.02)/other.typical*accessiblePrey(r,other);
 return {total:first+second,first,second};
}
export function bottomEncounter(eco,r,other,key){
 return encounter(eco,r,other,key,localStock(eco,r.prey,key),localStock(eco,other.prey,key));
}

// A discrete strike represents a tenth of an hour of local demand.
// Continuous filtration supplies exposure from the swept water volume.
// Limit outstanding meals to half an hour even if many animals strike at once.
export function visitorStrike(eco,id,prey,request,sector,preyStage,exposureHours=.1){
 const r=gulfPassages[id],c=eco.migration[id];
 if(!sector)return preyStage?0:visitorMeal(eco,id,prey,request,sector);
 const other=secondaryFood(eco,r);
 if(!c.mass||(r.prey!==prey&&other?.prey!==prey))return 0;
 if(other){
  if(preyStage)return 0;
  const {total,first,second}=bottomEncounter(eco,r,other,sector);
  const effort=prey===r.prey?first:second;
  const rate=c.mass*.0025*schoolShare(c,sector)/(total+.35);
  const channel=mealChannel(id);
  const pending=k=>eco.foodPatches[k]?.cells[sector]?.[channel]?.paid??0;
  const room=.5*rate*total-pending(r.prey)-pending(other.prey);
  const bite=Math.min(request,exposureHours*rate*effort/PATCH_COUNT);
  if(!(bite>0)||bite*PATCH_COUNT>room+1e-12)return 0;
  return visitorMeal(eco,id,prey,bite,sector);
 }
 const stock=(Math.max(0,localStock(eco,prey,sector)-.02)+(preyStage?localStock(eco,preyStage,sector):0))/r.typical;
 const cell=eco.foodPatches[prey]?.cells[sector];
 const share=schoolShare(c,sector);
 const local=hourlyDemand(c,stock)*share*access(eco,prey,sector);
 const pending=cell?.[mealChannel(id)]?.paid??0;
 const bite=Math.min(request,exposureHours*local/PATCH_COUNT);
 if(!(bite>0)||pending+bite*PATCH_COUNT>.5*local+1e-12)return 0;
 return visitorMeal(eco,id,prey,bite,sector,true,preyStage);
}

export function visitorMeal(eco,id,prey,request,sector,observed=true,preyStage){
 const c=eco.migration[id],route=gulfPassages[id];
 const other=secondaryFood(eco,route);
 if(!c.mass || (route.prey!==prey&&other?.prey!==prey) || !(request>0) ||
    (other&&preyStage)||((other||c.shelf)&&!schoolShare(c,sector)))return 0;
 // Bound feeding even when many sectors are visited in one biological hour.
 const capacity=feedingCapacity(c);
 const pool=Object.hasOwn(eco.resources,prey)?eco.resources:eco.guilds;
 let amount=Math.min(request,preyStage?localStock(eco,preyStage,sector)/PATCH_COUNT:pool[prey]-.02,capacity);
 if(!(amount>0))return 0;
 if(preyStage)amount=takeYoung(eco,preyStage,sector,amount);
 else if(sector)amount=-changeFood(eco,prey,sector,-amount);
 else pool[prey]-=amount;
 if(!(amount>0))return 0;
 settleMeal(eco,id,prey,amount,sector,observed);
 return amount/request;
}

function settleMeal(eco,id,prey,amount,sector,observed,distribution){
 const c=eco.migration[id];
 if(prey==='bayScallops'){
  const ledger=eco.molluskBudgets[prey];
  const losses=observed?ledger.predators:ledger.catches;
  losses[id]=(losses[id]??0)+amount;
 }
 if(prey==='baitfish')eco.baitfishBudget.visitorMeals+=amount;
 const gain=tissueYield*amount;
 changeSchool(c,gain,sector,distribution);
 c.meals+=amount;
 c.waste+=amount-gain;
 if(observed && sector)creditMeal(eco,prey,sector,amount,24,mealChannel(id));
 else if(observed)c.credit+=amount;
 eco.energyFlow.withdrawn+=amount;
 eco.energyFlow.assimilated+=gain;
 const {recycled,overflow}=eco._distribute(amount,null,0,sector,gain,true);
 if(prey==='bayScallops')recordMeal(eco.molluskBudgets[prey].audit,id,observed,amount,gain,0,recycled,overflow);
 if(c.bed||c.filtered){
  if(c.filtered)eco.marineBudget.filterFeeding+=amount;
  else eco.marineBudget.bedMeals+=amount;
  recordMeal(c.bed??c.filtered,prey,observed,amount,gain,0,recycled,overflow);
 }else if(prey===gulfPassages[id].benthos?.prey){
  eco.marineBudget.bedMeals+=amount;
  const audit=eco.molluskBudgets[gulfPassages[id].prey].audit;
  recordMeal(audit.benthos??={rows:{}},id,observed,amount,gain,0,recycled,overflow);
 }
 if(prey==='baitfish')recordBaitMeal(eco,id,observed,amount,gain,0,recycled,overflow);
}

function forageMixture(eco,id,r,other,c,stock,h){
 const sources=[r.prey,other.prey],channel=mealChannel(id);
 const capacity=feedingCapacity(c);
 const credit=Math.min(c.credit,capacity,h*hourlyDemand(c,stock));
 c.credit-=credit;
 const meals=sources.map(()=>({amount:0,weights:{},rest:0}));
 advanceHabitat(eco,sources,(row,key,area)=>{
  const {total,first,second}=encounter(eco,r,other,key,row[0],row[1]);
  const share=key===null?(c.pooled??1):schoolShare(c,key);
  const demand=share*Math.max(0,Math.min(capacity,h*hourlyDemand(c,total))-credit);
  // A recent strike of either kind has already satisfied part of this
  // school's ration, even when the last available prey was just caught.
  let remaining=demand;
  for(const k of sources)remaining-=paidIntake(eco,k,key,h,remaining,channel);
  for(let i=0;i<sources.length;i++){
   const bite=total>0?Math.min(Math.max(0,row[i]-.02),remaining*(i?second:first)/total):0;
   row[i]-=bite;
   const m=meals[i];
   m.amount+=area*bite;
   if(key===null)m.rest=bite;
   else m.weights[key]=bite;
  }
 },keys=>{
  const density={};
  for(const key of keys)density[key]=bottomEncounter(eco,r,other,key).total;
  redistribute(c,eco.foodPatches[r.prey],r,stock,h,density);
 },r.suspension?undefined:['seagrassHealth']);
 for(let i=0;i<sources.length;i++){
  const m=meals[i];
  if(!m.amount)continue;
  const before=eco.resources.sedimentFood;
  m.rest/=m.amount;
  for(const key in m.weights)m.weights[key]/=m.amount;
  settleMeal(eco,id,sources[i],m.amount,null,false,m);
  routeFood(eco,sources[i],'sedimentFood',eco.resources.sedimentFood-before,m);
 }
}

// A predator leaving with tissue across the open Gulf boundary removes
// one member of the visiting school. Use the local share of the cohort
// and the number of animals in the passage, never the camera's draw count.
export function removeVisitor(eco,v){
 const c=eco?.migration?.[v.speciesId];
 if(!c?.mass||v.visit!==c.visits||v.consumedVisit===v.visit)return false;
 const amount=c.mass*Math.min(1,schoolShare(c,v.foodSector)/PATCH_COUNT)/(v.schoolSize??1);
 if(!(amount>0))return false;
 if(c.shelf&&v.foodSector)trackHabitat(eco,gulfPassages[v.speciesId].prey,v.foodSector);
 changeSchool(c,-amount,v.foodSector);
 c.predation=(c.predation??0)+amount;
 if(c.audit)c.audit.external+=amount;
 eco.energyFlow.captures++;eco.energyFlow.withdrawn+=amount;
 eco.energyFlow.exported+=amount;
 v.consumedVisit=v.visit;v.presence=0;
 return true;
}

const squidChannel='squidCatch';
const squidRate=(predator,prey)=>.00025*predator*prey/(.01+prey);

function squidTransfer(eco,hunter,squid,bite,sector,distribution){
 const gain=tissueYield*bite;
 changeSchool(squid,-bite,sector,distribution);
 squid.predation=(squid.predation??0)+bite;
 hunter.squidMeals=(hunter.squidMeals??0)+bite;
 changeSchool(hunter,gain,sector,distribution);
 hunter.waste+=bite-gain;
 if(sector)eco.energyFlow.captures++;
 eco.energyFlow.withdrawn+=bite;eco.energyFlow.assimilated+=gain;
 const {recycled,overflow}=eco._distribute(bite,null,0,sector,gain,true);
 if(squid.audit)recordMeal(squid.audit,'spanish-mackerel',!!sector,bite,gain,0,recycled,overflow);
 if(distribution)routeFood(eco,'baitfish','sedimentFood',recycled,distribution);
 return bite;
}

// Squid and mackerel share a map of feeding grounds. A strike uses
// only the local school's appetite and prepays only its own next search.
export function catchBriefSquid(eco,request,sector){
 const squid=eco?.migration?.['brief-squid'],hunter=eco?.migration?.['spanish-mackerel'];
 if(!squid?.mass||!hunter?.mass||!(request>0))return 0;
 if(squid.shelf){
  if(!sector)return 0;
  const prey=squid.mass*schoolShare(squid,sector),predator=hunter.mass*schoolShare(hunter,sector);
  if(!(prey>0&&predator>0))return 0;
  const rate=squidRate(predator,prey);
  const paid=eco.foodPatches.baitfish?.cells[sector]?.[squidChannel]?.paid??0;
  const bite=Math.min(request,feedingCapacity(hunter),prey/PATCH_COUNT,(.5*rate-paid)/PATCH_COUNT);
  if(!(bite>0))return 0;
  trackHabitat(eco,'baitfish',sector);
  creditMeal(eco,'baitfish',sector,bite,.5,squidChannel);
  return squidTransfer(eco,hunter,squid,bite,sector);
 }
 const rate=squidRate(hunter.mass,squid.mass);
 if(sector && (!(schoolShare(squid,sector)>0 && schoolShare(hunter,sector)>0) ||
    (hunter.squidCredit??0)>=rate*.5))return 0;
 const bite=Math.min(request,squid.mass*.5,feedingCapacity(hunter),
  sector?Math.max(0,rate*.5-(hunter.squidCredit??0)):Infinity);
 if(!(bite>0))return 0;
 if(sector)hunter.squidCredit=(hunter.squidCredit??0)+bite;
 return squidTransfer(eco,hunter,squid,bite,sector);
}

function huntSquid(eco,hunter,squid,h){
 const keys=eco.foodPatches.baitfish?.keys??[];
 const catchment={weights:{}};
 let total=0;
 function local(key){
  const prey=squid.mass*schoolShare(squid,key),predator=hunter.mass*schoolShare(hunter,key);
  const demand=Math.min(prey,h*squidRate(predator,prey));
  return demand-paidIntake(eco,'baitfish',key,h,demand,squidChannel);
 }
 for(const k of keys){
  const taken=local(k);
  catchment.weights[k]=taken;
  total+=taken/PATCH_COUNT;
 }
 catchment.rest=local(null);
 total+=catchment.rest*(PATCH_COUNT-keys.length)/PATCH_COUNT;
 if(!total)return;
 // Old saves may have a final unlocated payment. Spend it once.
 const paid=Math.min(total,hunter.squidCredit??0);
 if(paid)hunter.squidCredit-=paid;
 const bite=Math.min(feedingCapacity(hunter),total-paid);
 if(!bite)return;
 catchment.rest/=total;
 for(const k of keys)catchment.weights[k]/=total;
 squidTransfer(eco,hunter,squid,bite,null,catchment);
}

const minimumEntryStock=.32;
export function briefSquidSurvey(eco){
 const route=gulfPassages['brief-squid'],cohort=eco?.migration?.['brief-squid'];
 if(!cohort)return 'Brief squid survey is initializing.';
 if(cohort.mass>0)return 'A squid visit is underway. No visible school in the surveyed sectors. Try another stretch of Gulf shoreline.';
 const day=eco.season.day;
 if(cohort.shelf&&!cohort.shelf.mass)return 'No brief squid remain on this route.';
 if(day<route.start || day>route.end)return 'Brief squid are offshore. The arrival season runs from day '+route.start+' to '+route.end+'. Current day '+Math.floor(day)+'.';
 if(eco.waterTempC<route.temp)return 'Brief squid are offshore. Gulf water is '+eco.waterTempC.toFixed(1)+' °C. Arrivals need at least '+route.temp+' °C.';
 if(cohort.rest>0)return 'Between squid visits. The next school can arrive in about '+Math.ceil(cohort.rest)+' ecological hours if water and baitfish remain suitable.';
 if(eco.guilds[route.prey]<.02+minimumEntryStock*route.typical)return 'Too few baitfish for a new brief squid school.';
 return 'Conditions allow brief squid to arrive on the next ecology update.';
}

export function advanceMigration(eco,h,{season,waterTempC}){
 for(const [id,r] of routes){
  const c=eco.migration[id];
  if(!c)continue;
  if(c.shelf)advanceShelfStock(id,c.shelf,h);
  const other=secondaryFood(eco,r);
  const stock=other?bottomEncounter(eco,r,other,null).total:Math.max(0,eco.guilds[r.prey]-.02)/r.typical;
  const warm=season.day>=r.start && season.day<=r.end;
  c.rest=Math.max(0,c.rest-h);
  if(!c.mass){
   if(c.rest || !warm || waterTempC<r.temp || stock<minimumEntryStock)continue;
   if(c.shelf){
    if(!(c.shelf.mass>0))continue;
    arrive(c,r,stock);
   }else{
    // The historical open-boundary experiment used independent arrivals.
    const variation=Math.sin((c.visits+1)*2.4+r.start);
    c.mass=r.size*Math.min(1,stock)*(.95+.18*variation);
    c.stay=r.stay*(1-.23*variation);
   }
   c.arrival=c.mass;
   c.imports+=c.mass;
   c.visits++;
   c.age=0;
  }
  c.age+=h;
  if(!warm || waterTempC<r.temp-1 || stock<.12 || c.age>=c.stay){
   for(const k of other?[r.prey,other.prey]:[r.prey]){
    const field=eco.foodPatches[k];
    if(field)for(const key of field.keys){
     delete field.cells[key][mealChannel(id)];
     if(k==='baitfish')delete field.cells[key][squidChannel];
    }
   }
   c.exports+=c.mass;
   if(c.shelf)c.shelf.mass+=c.mass;
   c.mass=c.credit=0;
   if(c.squidCredit)c.squidCredit=0;
   delete c.schools;
   delete c.remainder;
   delete c.pooled;
   c.rest=c.shelf?r.gap:r.gap*(1+.28*Math.cos(c.visits*3.7));
   continue;
  }
  if(other){forageMixture(eco,id,r,other,c,stock,h);continue;}
  const field=eco.foodPatches[r.prey];
  redistribute(c,field,r,stock,h);
  // Share the passage capacity before taking any bites. A starved school
  // cannot spend the ration of another one or charge its neighbours.
  const capacity=feedingCapacity(c);
  const credit=Math.min(c.credit,capacity,h*hourlyDemand(c,stock));
  c.credit-=credit;
  const pending={weights:{},rest:0};
  let eaten=0;
  advanceHabitat(eco,[r.prey],(row,key,area)=>{
   const edible=Math.max(0,row[0]-.02);
   const share=key===null?(c.pooled??1):schoolShare(c,key);
   const demand=share*Math.max(0,Math.min(capacity,h*hourlyDemand(c,edible/r.typical)*access(eco,r.prey,key))-credit);
   const paid=paidIntake(eco,r.prey,key,h,demand,mealChannel(id));
   const bite=Math.min(edible,demand-paid);
   row[0]-=bite;
   eaten+=area*bite;
   if(key===null)pending.rest=bite;
   else pending.weights[key]=bite;
  },undefined,r.prey==='bayScallops'?['seagrassHealth']:undefined);
  if(!eaten)continue;
  const before=eco.resources.sedimentFood;
  pending.rest/=eaten;
  for(const key in pending.weights)pending.weights[key]/=eaten;
  settleMeal(eco,id,r.prey,eaten,null,false,pending);
  routeFood(eco,r.prey,'sedimentFood',eco.resources.sedimentFood-before,pending);
 }
 const predator=eco.migration['spanish-mackerel'],squid=eco.migration['brief-squid'];
 if(squid?.mass && predator?.mass && h>0){
  if(squid.shelf)return huntSquid(eco,predator,squid,h);
  const demand=h*.00025*predator.mass*squid.mass/(.01+squid.mass);
  const paid=Math.min(demand,predator.squidCredit??0);
  predator.squidCredit=(predator.squidCredit??0)-paid;
  catchBriefSquid(eco,demand-paid);
 }
}
