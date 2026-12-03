import {advanceHabitat,recycleStage,remainingLoss,stageKeys} from './coastal-food.js';
// Offshore supply, growth and loss in the nearshore population. This is
// evaluated once for the island, independent of streamed visual sectors.
// Seasonal peaks from Robinson & Graham (2013), doi:10.4319/lo.2013.58.1.0235.
// Rates and normalized stock equivalents are illustrative.
const species=['moon-jelly','sea-nettle','portuguese-man-o-war'];
function supply(id,day,onshore){
 if(id==='portuguese-man-o-war')return .15+.65*Math.min(1,Math.max(0,onshore)/9);
 const angle=(day-(id==='moon-jelly'?301:168))*2*Math.PI/365;
 return .09+.91*Math.exp(2.2*(Math.cos(angle)-1));
}
export function initialDrifters(day){
 return Object.fromEntries(species.map(id=>{
  const n=supply(id,day,2);
  return [id,{young:.45*n,adult:n}];
 }));
}
const cohorts=new Map(species.map(id=>[id,stageKeys(id,['young','adult'],.45,[id==='portuguese-man-o-war'?'baitfish':'plankton'])]));
export function advanceDrifters(eco,h,f){
 const dt=h/24;
 for(const [id,stages] of cohorts){
  const sailing=id==='portuguese-man-o-war';
  const arrivals=supply(id,f.season.day,f.onshoreWindMs);
  const stranding=Math.max(0,f.onshoreWindMs)*(sailing?.008:.002);
  advanceHabitat(eco,[sailing?'baitfish':'plankton',...stages,'detritusPool'],(row,key,share)=>{
   const [prey,young,adult,litter]=row;
   const edible=Math.max(0,prey-.02);
   const abundance=.3*young+adult;
   const demand=.004*dt*abundance;
   const intake=Math.min(edible,demand*edible/(.4+edible)*(sailing?1:1.12-.24*f.daylight));
   const food=demand>0?Math.min(1,intake/demand):0;
   const growth=.11*food*young;
   const deaths=.012+.034*(1-food);
   const small=remainingLoss(eco,stages[0],key,h,dt*stranding*young,.006);
   const large=remainingLoss(eco,stages[1],key,h,dt*stranding*adult,.02);
   const beached=.006*small+.02*large;
   const debris=beached+.02*dt*(deaths*abundance+.038*adult);
   row[0]-=intake;
   row[1]=Math.max(0,Math.min(1,young+dt*(.06*arrivals*(1-young)-growth-deaths*young)-small));
   row[2]=Math.max(0,Math.min(1,adult+dt*(growth+.035*arrivals-(deaths+.038)*adult)-large));
   row[3]=recycleStage(eco,litter,debris,share);
   if(!sailing)eco.marineBudget.drifterIntake+=share*intake;
   eco.energyFlow.drifterFeeding+=share*intake;
   eco.energyFlow.drifterStranding+=share*beached;
  });
 }
}
