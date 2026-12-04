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

export function startSeabirds(eco,prior){
 const budgets={};
 for(const k of birdGuilds){
  const eggs=prior?.[k]?.eggs??0,chicks=prior?.[k]?.chicks??0;
  budgets[k]={opening:eco.guilds[k]-.02,openingEggs:eggs,openingChicks:chicks,
   eggs,chicks,observed:{},background:{},pending:0,laid:0,hatched:0,fledged:0,
   eggsTaken:0,chicksTaken:0,eggLoss:0,chickLoss:0,respiration:0,mortality:0,predation:0,waste:0,guano:0,litter:0,overflow:0};
 }
 const away=prior?.shorebirds?.away??0;
 Object.assign(budgets.shorebirds,{openingAway:away,away,arrivals:0,departures:0,awayLoss:0});
 return budgets;
}

export function seabirdRates(k,N,meals){
 const stock=Math.max(0,N[k]-.02);
 let feeding=0;
 for(const source in meals)feeding+=meals[source];
 const waste=(1-birdYield)*feeding,respiration=.004*stock,mortality=.048*stock*stock;
 return {meals,waste,feeding,respiration,mortality,growth:feeding-waste-respiration-mortality};
}

// Only settle the accepted midpoint. The individual parent's reserve is a
// condition signal, so loading a visible nest never charges regional mass twice.
export function settleSeabirds(eco,h,f,fluxes){
 for(const k of birdGuilds){
  const b=eco.seabirdBudgets[k],q=fluxes.birds[k],plan=nests[seabirdSpecies[k]];
  for(const prey in q.meals)b.background[prey]=(b.background[prey]??0)+h*q.meals[prey];
  b.mortality+=h*q.mortality;
  b.respiration+=h*q.respiration;
  b.waste+=h*q.waste;
  const food=h*q.feeding+b.pending;
  b.pending=0;
  let broodLoss=0;
  if(k==='shorebirds')moveSanderlings(eco,b,h,f.season.shorebirdMigration);
  else broodLoss=settleBrood(eco,k,b,h,f,food,plan);
  const guano=eco._credit(eco.cycles,'duneNutrients',h*q.waste*guanoShare(f.avianRoostBoost));
  const debris=h*(q.waste+q.mortality)+broodLoss-guano;
  const litter=eco._credit(eco.cycles,'detritusPool',debris);
  q.retained=debris>0?litter/debris:0;
  q.guano=guano;
  q.broodLoss=broodLoss;
  q.yield=birdYield;
  b.guano+=guano;b.litter+=litter;b.overflow+=debris-litter;
  eco.shoreBudget.mealWaste+=litter;
  fluxes.guanoInput+=guano/h;
 }
}

// Away is a finite flyway reserve. Outside the island we track only
// exchange and attrition, without simulating distant food or nests. Travel rates
// use the accelerated food-web clock. No local nests or automatic recruits.
function moveSanderlings(eco,b,h,winter){
 const local=eco.guilds.shorebirds-.02;
 // Compare shares of the surviving stock so a stationary calendar cannot
 // continuously export a fixed fraction into an ever-growing reserve.
 const excess=local-winter*(local+b.away);
 const out=winter===0 && local<1e-14 ? local : Math.max(0,excess)*-Math.expm1(-h*.055);
 const back=Math.max(0,-excess)*-Math.expm1(-h*.003);
 const loss=(b.away-back)*-Math.expm1(-h*(.00006+.00012*b.away));
 b.awayLoss+=loss;
 b.departures+=out;
 b.arrivals+=back;
 b.away+=out-back-loss;
 eco.guilds.shorebirds+=back-out;
}

function settleBrood(eco,k,b,h,f,food,plan){
  const stock=eco.guilds[k]-.02,days=h/24,age=f.season.day-plan.start;
  const provision=Math.min(1,food/Math.max(1e-12,.06*h*stock));
  const laid=age>=0 && age<plan.spread ?
   Math.min(.1*food,stock*.059*plan.count*days/plan.spread)*provision:0;
  const ready=b.eggs*-Math.expm1(-days/plan.eggs);
  const hatched=ready*(1-.65*Math.min(1,f.overwashFlux))*provision;
  const loss=b.chicks*-Math.expm1(-days*(.002+.09*(1-provision)));
  const fledged=(b.chicks-loss)*-Math.expm1(-days/plan.young);
  b.laid+=laid;b.hatched+=hatched;b.fledged+=fledged;
  b.eggLoss+=ready-hatched;b.chickLoss+=loss;
  b.eggs+=laid-ready;
  b.chicks+=hatched-loss-fledged;
  eco.guilds[k]+=fledged-laid;

  return ready-hatched+loss;
}

export function seabirdBalance(eco,k){
 const b=eco.seabirdBudgets[k];
 const meals=[...Object.values(b.background),...Object.values(b.observed)].reduce((a,v)=>a+v,0);
 return {
  ...(k==='shorebirds'?{away:b.away-(b.openingAway+b.departures-b.arrivals-b.awayLoss)}:{}),
  adults:eco.guilds[k]-.02-(b.opening+(b.arrivals??0)-(b.departures??0)+meals-b.waste-b.respiration-b.mortality-b.predation-b.laid+b.fledged),
  eggs:b.eggs-(b.openingEggs+b.laid-b.hatched-b.eggLoss-b.eggsTaken),
  chicks:b.chicks-(b.openingChicks+b.hatched-b.fledged-b.chickLoss-b.chicksTaken)
 };
}
