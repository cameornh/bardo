import {stageKeys,advanceHabitat,habitatExposure} from './coastal-food.js';
import {startCrabBudget,crabRates,settleCrabs,crabBalance} from './coastal-crab-budget.js';

export const gnatsPerSector=22,fliesPerSector=12,dragonletsPerSector=4;
export const fliers=['sandGnats','kelpFlies','dragonlets'];
export const isFlier=k=>k==='sandGnats'||k==='kelpFlies'||k==='dragonlets';
export const adultCrowding=k=>k==='dragonlets'?.026:.054;
export const flightCost=.16;
export const flightYield=k=>k==='dragonlets'?.4:.32;

// Only adults are accessible to aerial hunters. Keep immature biomass
// separate across spin-up, and start legacy worlds without invented young.
export function startFliers(eco,previous,initial=0){
 return Object.fromEntries(fliers.map(k=>{
  const young=previous?.[k].young??initial;
  return [k,{...startCrabBudget(eco,k),young,openingYoung:young,emerged:0,eggs:0,nurseryIntake:0}];
 }));
}

export function flightRates(N,R,C,f,h,meals,catches,removed,budgets,first,habitats){
 const rates={};
 let returns=0;
 for(const k of fliers){
  const dragon=k==='dragonlets',gnat=k==='sandGnats';
  const adults=Math.max(0,N[k]-.02);
  const young=budgets[k].young+.5*h*(first?.[k].youngGrowth??0);
  const q=rates[k]=crabRates(k,N,f.tempFactor,meals[k]??{},catches[k]??{},flightYield(k),flightCost,.01,adultCrowding(k));
  // Gnats recruit from the shared swale larvae pool. Dragonlet nymphs
  // consume larvae there, while kelp fly maggots develop in stranded wrack.
  const source=q.nursery= k==='kelpFlies'?'wrack':'swaleLarvae';
  const food=Math.max(0,R[source]-.02);
  // The freshwater lens responds slowly to rain and evaporation. A dry
  // margin pauses development before it kills all remaining juveniles.
  const wet=gnat?Math.min(1,Math.max(0,(C.freshwaterLens-.48)/.32)):1;
  const growth=source==='wrack'?f.tempFactor:wet*f.waterTempFactor*C.swaleDO/(.24+C.swaleDO);
  const access=food/(food+.82);
  const [nursery,laying]=habitats[k]?.means??[1,1];
  const draw=q.nurseryIntake=growth*access*nursery*(gnat?.23*adults:dragon?.14*young:.38*young);
  removed[source]=(removed[source]??0)+draw;
  const retained=gnat?.82:flightYield(k);
  q.eggs=(dragon?.015:.038)*adults*growth*laying;
  q.emerged=(dragon?.065:.17)*young*growth*nursery;
  q.starved=.09*young*(1-nursery);
  const losses=q.starved+young*(.012+.09*(1-wet)+.042*young+.003*Math.max(0,f.windSpeed-14));
  q.youngGrowth=q.eggs+retained*draw-q.emerged-losses;
  q.growth+=q.emerged-q.eggs;
  q.waste+=draw*(1-retained-flightCost);
  q.respiration+=draw*flightCost;
  q.youngMortality=losses;
  q.mortality+=losses;
  returns+=q.mortality+q.waste;
 }
 return {rates,returns};
}

export function settleFliers(budgets,h,flight){
 for(const k of fliers){
  const b=budgets[k],q=flight.rates[k];
  settleCrabs(b,h,q);
  b.young+=h*q.youngGrowth;
  for(const key of ['eggs','emerged','nurseryIntake'])b[key]+=h*q[key];
 }
}

export function flightBalance(eco,k){
 const b=eco.flierBudgets[k];
 return crabBalance(eco,k,b)+b.young-b.openingYoung-b.nurseryIntake;
}


// Eggs and larvae remain in their natal stretch. The regional midpoint
// solver already paid for all stage changes, so only redistribute shares.
const [gnatYoung]=stageKeys('sandGnats',['young'],0,['sandGnats']);
const stages=[gnatYoung,'sandGnats'];
export function distributeGnats(eco,h,q){
 const b=eco.flierBudgets.sandGnats,adults=eco.guilds.sandGnats-.02;
 if(!eco.foodPatches.sandGnats && !eco.foodPatches[gnatYoung])return;
 const newYoung=Math.min(b.young,h*(q.eggs+.82*q.nurseryIntake));
 const emerged=h*q.emerged;
 const incoming=Math.min(adults,emerged);
 advanceHabitat(eco,stages,(row,key)=>{
  const immature=b.young>0?row[0]/b.young:0;
  const adult=adults>0?(row[1]-.02)/adults:0;
  // A completely new cohort has no previous spatial distribution.
  const origin=newYoung>=b.young?adult:immature;
  row[0]=(b.young-newYoung)*immature+newYoung*adult;
  row[1]=.02+(adults-incoming)*adult+incoming*origin;
  const cell=key && eco.foodPatches[gnatYoung].cells[key];
  if(cell)cell.emerged=(cell.emerged??(b.emerged-emerged))+emerged*origin;
 });
}

const [maggots]=stageKeys('kelpFlies',['young'],0,['kelpFlies','wrack']);
const [nymphs]=stageKeys('dragonlets',['young'],0,['dragonlets','swaleLarvae']);
const flyStages=[maggots,'kelpFlies'],dragonStages=[nymphs,'dragonlets'];
const unit=x=>Math.min(1,Math.max(0,x));

export function flightHabitats(eco){
 const {freshwaterLens,swaleDO}=eco.cycles;
 // Regional water and oxygen indices gate development. Below the
 // survival threshold, nymphs lose tissue even if prey remains abundant.
 const water=unit((freshwaterLens-.44)/.28)*unit((swaleDO-.16)/.30);
 const prey=Math.max(0,eco.resources.swaleLarvae-.02);
 return {
  kelpFlies:wrackNursery(eco),
  dragonlets:habitatExposure(eco,dragonStages,'swaleLarvae',weight=>water*unit(prey*weight/.45))
 };
}
function wrackNursery(eco){
 // A scattering of fragments offers little shelter. A continuous deposit
 // permits both egg laying and development, up to the normal rate.
 const mass=Math.max(0,eco.resources.wrack-.02);
 // Use regional conditions within normal landing variation so resolving
 // individual cells on a visit cannot itself depress productivity. Bare
 // margins and exceptional deposits override that estimate locally.
 const season=Math.min(1,Math.max(0,(mass-.10)/.35));
 return habitatExposure(eco,flyStages,'wrack',weight=>{
  const stripped=Math.min(1,Math.max(0,(weight-.10)/.30));
  const deposit=Math.min(1,Math.max(0,(mass*(weight-2)-.10)/.35));
  return Math.max(season*stripped,deposit);
 });
}

export function distributeFliers(eco,h,q,habitat,guild){
 if(!habitat.values.size)return;
 const b=eco.flierBudgets[guild],adults=eco.guilds[guild]-.02;
 const [nursery,laying]=habitat.means;
 const stages=guild==='dragonlets'?dragonStages:flyStages;
 advanceHabitat(eco,stages,(row,key)=>{
  const cover=habitat.values.get(key)??habitat.rest;
  const larva=b.young>0?row[0]/b.young:0;
  const adult=adults>0?(row[1]-.02)/adults:0;
  const fed=nursery>0?larva*cover/nursery:0;
  const eggs=laying>0?adult*cover/laying:0;
  const hungry=nursery<1?larva*(1-cover)/(1-nursery):0;
  // Replace proportional settlement with local shares of the very same
  // midpoint transfers. Young feed where they hatched, adults can move.
  row[0]+=h*(q.eggs*(eggs-larva)+(flightYield(guild)*q.nurseryIntake-q.emerged)*(fed-larva)-q.starved*(hungry-larva));
  row[1]+=h*(q.emerged*(fed-adult)-q.eggs*(eggs-adult));
  const cell=key && eco.foodPatches[stages[0]].cells[key];
  if(cell)cell.emerged=(cell.emerged??(b.emerged-h*q.emerged))+h*q.emerged*fed;
 },null,[q.nursery]);
}

export function localEmergence(eco,key,guild){
 return eco?.foodPatches?.[guild+'.young']?.cells[key]?.emerged??eco?.flierBudgets?.[guild]?.emerged??0;
}

// The solver has already moved the tissue into the adult pool. Spend each
// emergence once, retaining only a fractional individual between checks.
export function emergeFliers(sim,key,c,guild,field){
 const dragon=guild==='dragonlets',fly=guild==='kelpFlies';
 const density=dragon?dragonletsPerSector:fly?fliesPerSector:gnatsPerSector;
 const eco=sim.ecology,state=(c.rec??c)[field];
 if(!state || !eco?.flierBudgets)return;
 const current=localEmergence(eco,key,guild);
 const stock=Math.max(0,eco.foodAt(guild,key)-.02);
 const capacity=Math.min(c.sites.length,Math.round(stock*density));
 state.credit+=Math.max(0,current-state.seen)*density;
 state.seen=current;
 while(state.credit>=1 && c.residents.length<capacity){
  const site=c.sites.find(s=>!c.residents.some(a=>a.slot===s.slot));
  if(!site)break;
  const {slot,homeAlong,len,width,height,sex}=site;
  const rank=(slot+.25)/c.sites.length;
  c.residents.push({speciesId:site.speciesId,guild,sectorKey:key,band:c.band,sectorIdx:c.sectorIdx,
   slot,homeAlong,len,width,height,sex,rank,age:0,
   ...(dragon?{color:site.color,accent:site.accent}:{}),maxAge:(dragon?105:fly?32:22)*24*(.8+.4*rank),lifeStage:'adult',
   growth:1,sizeScale:1,energy:.65,satiation:.6,movedHour:sim.bioHours});
  state.credit--;
  eco.recordBirth(guild,true);
 }
 if(c.residents.length>=capacity)state.credit=0;
}
