import {gulfPassages,schoolShare,bottomFood} from './gulf-cohorts.js';
export {passages,gulfPassages,schoolShare} from './gulf-cohorts.js';
import {recordMeal} from './coastal-meal-audit.js';
import {bedExposure} from './coastal-diets.js';
import {recordBaitMeal} from './coastal-baitfish.js';
import {takeYoung} from './coastal-fish-nursery.js';
import {advanceHabitat,changeFood,creditMeal,localStock,mealChannel,paidIntake,PATCH_COUNT,routeFood} from './coastal-food.js';

const routes=Object.entries(gulfPassages);
export function initialMigration(briefSquid=false){
 return Object.fromEntries(routes.filter(([id])=>briefSquid||id!=='brief-squid').map(([id])=>[id,{
  arrival:0,mass:0,imports:0,exports:0,meals:0,waste:0,visits:0,age:0,stay:0,rest:0,credit:0
 }]));
}

function redistribute(c,field,r,mean,h,encounters){
 if(!field&&!encounters)return;
 const keys=encounters?Object.keys(encounters):field.keys;
 const opening={},next={},food={};
 let free=PATCH_COUNT,count=PATCH_COUNT;
 for(const key of keys){
  if(!key.startsWith('gulf:'))continue;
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
 c.schools=next;
}

function access(eco,prey,key){
 return prey==='bayScallops'?bedExposure(eco.canopyAt(key)):1;
}

function hourlyDemand(c,stock){
 return c.mass*.0025*stock/(stock+.35);
}

// One saturating response to all encounters. Weight the part of the
// bottom that is actually accessible before sharing the search time.
function encounter(eco,r,other,key,shell,pods){
 const first=(1-other.effort)*Math.max(0,shell-.02)/r.typical*access(eco,r.prey,key);
 const second=other.effort*Math.max(0,pods-.02)/other.typical;
 return {total:first+second,first,second};
}
function available(eco,r,other,key){
 return encounter(eco,r,other,key,localStock(eco,r.prey,key),localStock(eco,other.prey,key));
}

// A strike represents a tenth of an hour of the local school's demand.
// Limit outstanding meals to half an hour even if many animals strike at once.
export function visitorStrike(eco,id,prey,request,sector,preyStage){
 const r=gulfPassages[id],c=eco.migration[id];
 if(!sector)return preyStage?0:visitorMeal(eco,id,prey,request,sector);
 const other=bottomFood(eco,r);
 if(!c.mass||(r.prey!==prey&&other?.prey!==prey))return 0;
 if(other){
  if(preyStage)return 0;
  const {total,first,second}=available(eco,r,other,sector);
  const effort=prey===r.prey?first:second;
  const rate=c.mass*.0025*schoolShare(c,sector)/(total+.35);
  const channel=mealChannel(id);
  const pending=k=>eco.foodPatches[k]?.cells[sector]?.[channel]?.paid??0;
  const room=.5*rate*total-pending(r.prey)-pending(other.prey);
  const bite=Math.min(request,.1*rate*effort/PATCH_COUNT);
  if(!(bite>0)||bite*PATCH_COUNT>room+1e-12)return 0;
  return visitorMeal(eco,id,prey,bite,sector);
 }
 const stock=(Math.max(0,localStock(eco,prey,sector)-.02)+(preyStage?localStock(eco,preyStage,sector):0))/r.typical;
 const cell=eco.foodPatches[prey]?.cells[sector];
 const share=schoolShare(c,sector);
 const local=hourlyDemand(c,stock)*share*access(eco,prey,sector);
 const pending=cell?.[mealChannel(id)]?.paid??0;
 const bite=Math.min(request,.1*local/PATCH_COUNT);
 if(!(bite>0)||pending+bite*PATCH_COUNT>.5*local+1e-12)return 0;
 return visitorMeal(eco,id,prey,bite,sector,true,preyStage);
}

export function visitorMeal(eco,id,prey,request,sector,observed=true,preyStage){
 const c=eco.migration[id],route=gulfPassages[id];
 const other=bottomFood(eco,route);
 if(!c.mass || (route.prey!==prey&&other?.prey!==prey) || !(request>0) ||
    (other&&(preyStage||!schoolShare(c,sector))))return 0;
 // Bound feeding even when many sectors are visited in one biological hour.
 const capacity=(1.15*c.arrival-c.mass)/.24;
 const pool=other?.prey===prey?eco.resources:eco.guilds;
 let amount=Math.min(request,preyStage?localStock(eco,preyStage,sector)/PATCH_COUNT:pool[prey]-.02,capacity);
 if(!(amount>0))return 0;
 if(preyStage)amount=takeYoung(eco,preyStage,sector,amount);
 else if(sector)amount=-changeFood(eco,prey,sector,-amount);
 else pool[prey]-=amount;
 if(!(amount>0))return 0;
 settleMeal(eco,id,prey,amount,sector,observed);
 return amount/request;
}

function settleMeal(eco,id,prey,amount,sector,observed){
 const c=eco.migration[id];
 if(prey==='bayScallops'){
  const ledger=eco.molluskBudgets[prey];
  const losses=observed?ledger.predators:ledger.catches;
  losses[id]=(losses[id]??0)+amount;
 }
 if(prey==='baitfish')eco.baitfishBudget.visitorMeals+=amount;
 const gain=.24*amount;
 c.mass+=gain;
 c.meals+=amount;
 c.waste+=amount-gain;
 if(observed && sector)creditMeal(eco,prey,sector,amount,24,mealChannel(id));
 else if(observed)c.credit+=amount;
 eco.energyFlow.withdrawn+=amount;
 eco.energyFlow.assimilated+=gain;
 const {recycled,overflow}=eco._distribute(amount,null,0,sector,gain,true);
 if(prey==='bayScallops')recordMeal(eco.molluskBudgets[prey].audit,id,observed,amount,gain,0,recycled,overflow);
 if(prey===gulfPassages[id].benthos?.prey){
  eco.marineBudget.bedMeals+=amount;
  const audit=eco.molluskBudgets[gulfPassages[id].prey].audit;
  recordMeal(audit.benthos??={rows:{}},id,observed,amount,gain,0,recycled,overflow);
 }
 if(prey==='baitfish')recordBaitMeal(eco,id,observed,amount,gain,0,recycled,overflow);
}

function forageBottom(eco,id,r,other,c,stock,h){
 const sources=[r.prey,other.prey],channel=mealChannel(id);
 const capacity=Math.max(0,1.15*c.arrival-c.mass)/.24;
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
  for(const key of keys)density[key]=available(eco,r,other,key).total;
  redistribute(c,eco.foodPatches[r.prey],r,stock,h,density);
 },['seagrassHealth']);
 for(let i=0;i<sources.length;i++){
  const m=meals[i];
  if(!m.amount)continue;
  const before=eco.resources.sedimentFood;
  settleMeal(eco,id,sources[i],m.amount,null,false);
  m.rest/=m.amount;
  for(const key in m.weights)m.weights[key]/=m.amount;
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
 c.mass-=amount;c.predation=(c.predation??0)+amount;
 eco.energyFlow.captures++;eco.energyFlow.withdrawn+=amount;
 eco.energyFlow.exported+=amount;
 v.consumedVisit=v.visit;v.presence=0;
 return true;
}

// Transfer existing visiting tissue. Observed strikes prepay regional demand
// so keeping a school on screen does not charge the same meal twice.
export function catchBriefSquid(eco,request,sector){
 const squid=eco?.migration?.['brief-squid'],hunter=eco?.migration?.['spanish-mackerel'];
 if(!squid?.mass||!hunter?.mass||!(request>0))return 0;
 const rate=.00025*hunter.mass*squid.mass/(.01+squid.mass);
 if(sector && (!(schoolShare(squid,sector)>0 && schoolShare(hunter,sector)>0) ||
    (hunter.squidCredit??0)>=rate*.5))return 0;
 const bite=Math.min(request,squid.mass*.5,(1.15*hunter.arrival-hunter.mass)/.24,
  sector?Math.max(0,rate*.5-(hunter.squidCredit??0)):Infinity);
 if(!(bite>0))return 0;
 squid.mass-=bite;squid.predation=(squid.predation??0)+bite;
 hunter.squidMeals=(hunter.squidMeals??0)+bite;
 if(sector){
  hunter.squidCredit=(hunter.squidCredit??0)+bite;
  eco.energyFlow.captures++;
 }
 const gain=.24*bite;
 hunter.mass+=gain;hunter.waste+=bite-gain;
 eco.energyFlow.withdrawn+=bite;eco.energyFlow.assimilated+=gain;
 eco._distribute(bite,null,0,sector,gain,true);
 return bite;
}

const minimumEntryStock=.32;
export function briefSquidSurvey(eco){
 const route=gulfPassages['brief-squid'],cohort=eco?.migration?.['brief-squid'];
 if(!cohort)return 'Brief squid survey is initializing.';
 if(cohort.mass>0)return 'A squid visit is underway. No visible school in the surveyed sectors. Try another stretch of Gulf shoreline.';
 const day=eco.season.day;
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
  const other=bottomFood(eco,r);
  const stock=other?available(eco,r,other,null).total:Math.max(0,eco.guilds[r.prey]-.02)/r.typical;
  const warm=season.day>=r.start && season.day<=r.end;
  c.rest=Math.max(0,c.rest-h);
  if(!c.mass){
   if(c.rest || !warm || waterTempC<r.temp || stock<minimumEntryStock)continue;
   // Independent of sector creation and rendering. Stagger repeat visits.
   const variation=Math.sin((c.visits+1)*2.4+r.start);
   c.mass=r.size*Math.min(1,stock)*(.95+.18*variation);
   c.arrival=c.mass;
   c.imports+=c.mass;
   c.stay=r.stay*(1-.23*variation);
   c.visits++;
   c.age=0;
  }
  c.age+=h;
  if(!warm || waterTempC<r.temp-1 || stock<.12 || c.age>=c.stay){
   for(const k of other?[r.prey,other.prey]:[r.prey]){
    const field=eco.foodPatches[k];
    if(field)for(const key of field.keys)delete field.cells[key][mealChannel(id)];
   }
   c.exports+=c.mass;
   c.mass=c.credit=0;
   if(c.squidCredit)c.squidCredit=0;
   delete c.schools;
   delete c.remainder;
   delete c.pooled;
   c.rest=r.gap*(1+.28*Math.cos(c.visits*3.7));
   continue;
  }
  if(other){forageBottom(eco,id,r,other,c,stock,h);continue;}
  const field=eco.foodPatches[r.prey];
  redistribute(c,field,r,stock,h);
  // Share the passage capacity before taking any bites. A starved school
  // cannot spend the ration of another one or charge its neighbours.
  const capacity=Math.max(0,1.15*c.arrival-c.mass)/.24;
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
  settleMeal(eco,id,r.prey,eaten,null,false);
  pending.rest/=eaten;
  for(const key in pending.weights)pending.weights[key]/=eaten;
  routeFood(eco,r.prey,'sedimentFood',eco.resources.sedimentFood-before,pending);
 }
 const predator=eco.migration['spanish-mackerel'],squid=eco.migration['brief-squid'];
 if(squid?.mass && predator?.mass && h>0){
  const demand=h*.00025*predator.mass*squid.mass/(.01+squid.mass);
  const paid=Math.min(demand,predator.squidCredit??0);
  predator.squidCredit=(predator.squidCredit??0)-paid;
  catchBriefSquid(eco,demand-paid);
 }
}
