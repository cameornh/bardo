import {startCrabBudget,crabRates,settleCrabs,crabBalance} from './coastal-crab-budget.js';

export const gnatsPerSector=22,fliesPerSector=12;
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

export function flightRates(N,R,C,f,h,meals,catches,removed,budgets,first){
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
  const growth=source==='wrack'?f.tempFactor:f.waterTempFactor*C.swaleDO/(.24+C.swaleDO);
  const access=food/(food+.82);
  const draw=q.nurseryIntake=growth*access*(gnat?.23*adults:dragon?.14*young:.38*young);
  removed[source]=(removed[source]??0)+draw;
  const retained=gnat?.82:flightYield(k);
  q.eggs=(dragon?.015:.038)*adults*growth;
  q.emerged=(dragon?.065:.17)*young*growth;
  const losses=young*(.012+.042*young+.003*Math.max(0,f.windSpeed-14));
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
