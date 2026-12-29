import {searchBrood,woodlandAccess} from './woodland-foraging.js';
import {auditDiet,recordSwashMeal} from './coastal-meal-audit.js';
import {ternNestSupply,ternPrey} from './coastal-terns.js';
import {nestSupply} from './coastal-gulls.js';
import {advanceHabitat,stageKeys,paidIntake,mealChannel} from './coastal-food.js';
import {crabFeedingCost,crabYield} from './coastal-ghost-crabs.js';
import {feedWaders,localShare,waderGuilds} from './coastal-waders.js';

export const guanoShare=roost=>.45+.08*roost;
export const birdYield=.35;

// The visible nest and regional cohort share a calendar. Regional amounts are
// normalized biomass, not counts of streamed agents or real metabolic rates.
export const nests={
 'laughing-gull':{type:'nest',start:120,spread:31,eggs:24,young:43,count:3,hatch:.075,grown:.30},
 'royal-tern':{type:'nest',start:132,spread:26,eggs:30,young:31,count:1,hatch:.084,grown:.34}
};
export const seabirdSpecies={laughingGulls:'laughing-gull',royalTerns:'royal-tern'};
export const isSeabird=guild=>Object.hasOwn(seabirdSpecies,guild);
export const seabirdGuild=id=>id==='royal-tern'?'royalTerns':'laughingGulls';
export const legacyConsumer=source=>['baitfish','surfFish','reefSwaleFish','pinfish','sheepsheadMinnows','seagrassShrimp'].includes(source)?'royalTerns':'laughingGulls';

// Retain the old regional readout and intervention API without a third stock.
// Old saves used an equal mixture of the two diets and one protected floor.
export function linkSeabirds(eco){
 const n=eco.guilds,old=n.seabirds;
 delete n.seabirds;
 Object.defineProperty(n,'seabirds',{
  get(){return this.laughingGulls+(this.royalTerns-.02);},
  set(value){
   const share=this.seabirds>.02?(this.laughingGulls-.02)/(this.seabirds-.02):.5;
   const mass=Math.max(0,value-.02);
   this.laughingGulls=.02+mass*share;
   this.royalTerns=.02+mass*(1-share);
  }
 });
 if(old!==undefined)n.seabirds=old;
 if(eco.foodPatches.seabirds){
  for(const k in seabirdSpecies)eco.foodPatches[k]=structuredClone(eco.foodPatches.seabirds);
  delete eco.foodPatches.seabirds;
 }
 if(eco.mealCredits.seabirds){
  for(const [source,credit] of Object.entries(eco.mealCredits.seabirds))
   (eco.mealCredits[legacyConsumer(source)]??={})[source]=credit;
  delete eco.mealCredits.seabirds;
 }
}

const birdGuilds=[...Object.keys(seabirdSpecies),'shorebirds'];
const coastalBirds=[...birdGuilds,...waderGuilds];

// Column order shared by the two nursery integrations. Gull nests use
// the adult column for both the parents and the raiding gull population.
const EGG=0,CHICK=1,ADULT=2,CRAB=3,LITTER=4,NUTRIENTS=5,GULL=6;
const nurseryFields={},ternGrounds=Object.keys(ternPrey);
for(const k in seabirdSpecies){
 const stages=stageKeys(k,['eggs','chicks'],0,[]);
 nurseryFields[k]=[...stages,k,'ghostCrabs','detritusPool','duneNutrients'];
 if(k!=='laughingGulls')nurseryFields[k].push('laughingGulls');
}
export const birdMortality=stock=>.048*stock*stock;

export function startSeabirds(eco,prior){
 const budgets={};
 for(const k of eco.barrierWildlife && 'origins' in eco?coastalBirds:birdGuilds){
  const eggs=prior?.[k]?.eggs??0,chicks=prior?.[k]?.chicks??0;
  // Food from a raid has already entered the adult stock. The next
  // brood step still needs its provisioning signal across a checkpoint.
  const pending=eco.origins?(prior?.[k]?.pending??0):0;
  budgets[k]={opening:eco.guilds[k]-.02,openingEggs:eggs,openingChicks:chicks,
   eggs,chicks,observed:{},background:{},pending,laid:0,hatched:0,fledged:0,
   carcasses:0,sediment:0,eggsTaken:0,chicksTaken:0,eggLoss:0,chickLoss:0,respiration:0,mortality:0,predation:0,waste:0,guano:0,litter:0,overflow:0};
 }
 for(const k of ['shorebirds',...waderGuilds]){
  if(!budgets[k])continue;
  const away=prior?.[k]?.away??0;
  Object.assign(budgets[k],{openingAway:away,away,arrivals:0,departures:0,awayLoss:0});
 }
 return budgets;
}

export function seabirdRates(k,N,meals){
 const stock=Math.max(0,N[k]-.02);
 let feeding=0;
 for(const source in meals)feeding+=meals[source];
 const waste=(1-birdYield)*feeding,respiration=.004*stock,mortality=birdMortality(stock);
 return {meals,waste,feeding,respiration,mortality,growth:feeding-waste-respiration-mortality};
}

// Only settle the accepted midpoint. The individual parent's reserve is a
// condition signal, so loading a visible nest never charges regional mass twice.
export function settleSeabirds(eco,h,f,fluxes){
 for(const k of birdGuilds){
  const b=eco.seabirdBudgets[k],q=fluxes.birds[k];
  for(const prey in q.meals)b.background[prey]=(b.background[prey]??0)+h*q.meals[prey];
  b.mortality+=h*q.mortality;
  b.respiration+=h*q.respiration;
  b.waste+=h*q.waste;
  const food=h*q.feeding+b.pending;
  b.pending=0;

  if(k==='shorebirds')exchangeFlyway(eco,k,b,h,f.season.shorebirdMigration);
  else q.provision=food;
  const guano=eco._credit(eco.cycles,'duneNutrients',h*q.waste*guanoShare(f.avianRoostBoost));
  const diverted=h*(q.carrionRate??0);
  b.carcasses+=diverted;
  b.sediment+=h*(q.submergedRate??0);
  const debris=h*(q.waste+(q.litterRate??q.mortality))-guano;
  const litter=eco._credit(eco.cycles,'detritusPool',debris);
  q.retained=debris>0?litter/debris:0;
  q.yield=birdYield;
  auditDiet(eco,k,h,q,debris,litter,guano);
  q.guano=guano;
  b.guano+=guano;b.litter+=litter;b.overflow+=debris-litter;
  eco.shoreBudget.mealWaste+=litter;
  fluxes.guanoInput+=guano/h;
 }
 // Settle both species before any raids so meal timing is independent of loop order.
 for(const k in seabirdSpecies)settleBrood(eco,k,h,f,fluxes.birds[k].provision);
 for(const k of waderGuilds){
  const b=eco.seabirdBudgets[k];
  if(!b)continue;
  const before=b.guano;
  feedWaders(eco,k,h,f,birdYield,guanoShare(f.avianRoostBoost));
  fluxes.guanoInput+=(b.guano-before)/h;
  exchangeFlyway(eco,k,b,h,localShare(k,f.season.day));
 }
}

// Away is a finite flyway reserve. Outside the island we track only
// exchange and attrition, without simulating distant food or nests. Travel rates
// use the accelerated food-web clock. A vacant flyway cannot supply arrivals.
function exchangeFlyway(eco,k,b,h,share){
 const local=eco.guilds[k]-.02;
 // Compare shares of the surviving stock so a stationary calendar cannot
 // continuously export a fixed fraction into an ever-growing reserve.
 const excess=local-share*(local+b.away);
 const out=share===0 && local<1e-14 ? local : Math.max(0,excess)*-Math.expm1(-h*.055);
 const back=Math.max(0,-excess)*-Math.expm1(-h*.003);
 const loss=(b.away-back)*-Math.expm1(-h*(.00006+.00012*b.away));
 b.awayLoss+=loss;
 b.departures+=out;
 b.arrivals+=back;
 b.away+=out-back-loss;
 eco.guilds[k]+=back-out;
}

// The caller works in local units. Only the unobserved fraction of each
// predator's search can turn into another meal. Rates are simulation assumptions.
function raid(eco,row,key,share,h,source,stage,predator,rate,roost){
 const gull=predator!==CRAB,consumer=gull?'laughingGulls':'ghostCrabs';
 const pressure=Math.max(0,row[predator]-.02);
 const demand=row[stage]*-Math.expm1(-h/24*rate*pressure/(.35+pressure));
 const amount=demand-paidIntake(eco,source,key,h,demand,mealChannel(consumer));
 if(!(amount>0))return 0;
 row[stage]-=amount;
 const budget=gull?eco.seabirdBudgets.laughingGulls:eco.ghostCrabBudget;
 const gain=Math.min(amount*(gull?birdYield:crabYield(source)),Math.max(0,5-row[predator]));
 row[predator]+=gain;
 const cost=gull?0:amount*crabFeedingCost,waste=amount-gain-cost;
 const guano=gull?Math.min(Math.max(0,3.2-row[NUTRIENTS]),waste*guanoShare(roost)):0;
 const litter=Math.min(Math.max(0,3.2-row[LITTER]),waste-guano);
 row[LITTER]+=litter;row[NUTRIENTS]+=guano;
 budget.background[source]=(budget.background[source]??0)+share*amount;
 budget.waste+=share*waste;
 budget.respiration+=share*cost;
 if(gull){
  budget.pending+=share*amount;
  budget.guano+=share*guano;budget.litter+=share*litter;budget.overflow+=share*(waste-guano-litter);
 }else recordSwashMeal(budget.audit.food,source,false,share*amount,share*gain,share*cost,0,share*litter,0,share*(waste-litter));
 eco.shoreBudget.mealWaste+=share*litter;
 return share*amount;
}

function settleBrood(eco,k,h,f,food){
 const b=eco.seabirdBudgets[k],plan=nests[seabirdSpecies[k]],fields=nurseryFields[k];
 const stock=eco.guilds[k]-.02,days=h/24,age=f.season.day-plan.start;
 const regional=Math.min(1,food/Math.max(1e-12,.06*h*stock));
 const laying=age>=0&&age<plan.spread&&stock>0?Math.min(.1*food/stock,.059*plan.count*days/plan.spread):0;
 if(!laying&&!b.eggs&&!b.chicks)return;
 // Eggs and chicks stay in their stretch. New laying follows adults, and
 // fledglings rejoin the adult stock where they grew up.
 advanceHabitat(eco,fields,(row,key,share)=>{
  // A meal on a distant beach cannot sustain a locally stranded brood.
  const provision=regional*(k==='laughingGulls'?nestSupply(eco,key):ternNestSupply(eco,key));
  const laid=Math.max(0,row[ADULT]-.02)*laying*provision;
  const exposure=Math.exp(-.78*eco.foodAt('duneFloraVigor',key))*(1-.55*provision);
  b.eggsTaken+=raid(eco,row,key,share,h,fields[EGG],EGG,CRAB,.048*exposure,f.avianRoostBoost);
  b.eggsTaken+=raid(eco,row,key,share,h,fields[EGG],EGG,k==='laughingGulls'?ADULT:GULL,.032*exposure,f.avianRoostBoost);
  b.chicksTaken+=raid(eco,row,key,share,h,fields[CHICK],CHICK,CRAB,.012*exposure,f.avianRoostBoost);
  if(eco.origins&&eco.barrierWildlife){
   const effort=exposure*(f.nightSearch??0)*woodlandAccess(eco.seed,key);
   row[EGG]-=searchBrood(eco,b,key,h,share,fields[EGG],'eggs',row[EGG],effort);
   row[CHICK]-=searchBrood(eco,b,key,h,share,fields[CHICK],'chicks',row[CHICK],effort);
  }
  const ready=row[EGG]*-Math.expm1(-days/plan.eggs);
  const hatched=ready*(1-.65*Math.min(1,f.overwashFlux))*provision;
  // A witnessed loss replaces background failure, never a successful hatch.
  const missed=ready-hatched;
  const replaced=paidIntake(eco,fields[EGG],key,h,missed,'eggLoss');
  const demand=row[CHICK]*-Math.expm1(-days*(.002+.09*(1-provision)));
  const loss=demand-paidIntake(eco,fields[CHICK],key,h,demand,'chickLoss');
  const fledged=(row[CHICK]-loss)*-Math.expm1(-days/plan.young);
  row[EGG]+=laid-ready+replaced;row[CHICK]+=hatched-loss-fledged;row[ADULT]+=fledged-laid;
  b.laid+=share*laid;b.hatched+=share*hatched;b.fledged+=share*fledged;
  b.eggLoss+=share*(missed-replaced);b.chickLoss+=share*loss;
  const debris=missed-replaced+loss,litter=Math.min(Math.max(0,3.2-row[LITTER]),debris);
  row[LITTER]+=litter;b.litter+=share*litter;b.overflow+=share*(debris-litter);
  eco.shoreBudget.mealWaste+=share*litter;
 },undefined,k==='royalTerns'?ternGrounds:null);
}

export function seabirdBalance(eco,k){
 const b=eco.seabirdBudgets[k];
 const meals=[...Object.values(b.background),...Object.values(b.observed)].reduce((a,v)=>a+v,0);
 return {
  ...(b.away!=null?{away:b.away-(b.openingAway+b.departures-b.arrivals-b.awayLoss)}:{}),
  adults:eco.guilds[k]-.02-(b.opening+(b.arrivals??0)-(b.departures??0)+meals-b.waste-b.respiration-b.mortality-b.predation-b.laid+b.fledged),
  eggs:b.eggs-(b.openingEggs+b.laid-b.hatched-b.eggLoss-b.eggsTaken),
  chicks:b.chicks-(b.openingChicks+b.hatched-b.fledged-b.chickLoss-b.chicksTaken)
 };
}
