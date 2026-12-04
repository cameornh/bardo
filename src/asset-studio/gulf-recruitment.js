import {advanceHabitat,paidIntake,recycleStage,remainingLoss,stageKeys} from './coastal-food.js';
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
   const paid=paidIntake(eco,stages[0],key,h,.004*dt*.3*young)
    +paidIntake(eco,stages[1],key,h,.004*dt*adult);
   const intake=Math.min(edible,Math.max(0,demand-paid)*edible/(.4+edible)*(sailing?1:1.12-.24*f.daylight));
   const food=demand>0?Math.min(1,(paid+intake)/demand):0;
   // An observed catch already paid for tissue and waste at contact.
   // It relieves hunger but cannot fund a second gain in body mass.
   const growth=Math.min(.11*dt*food*young,.35*intake/(.02-.006),young);
   const respiration=.45*intake;
   const waste=intake-respiration-(.02-.006)*growth;
   const recruits=.06*dt*arrivals*Math.max(0,1-young);
   const immigrants=.035*dt*arrivals*Math.max(0,1-adult);
   const deaths=.012+.034*(1-food);
   const small=remainingLoss(eco,stages[0],key,h,dt*stranding*young,.006);
   const large=remainingLoss(eco,stages[1],key,h,dt*stranding*adult,.02);
   const lostYoung=Math.min(young-growth,small+dt*deaths*young);
   const lostAdult=Math.min(adult,large+dt*(deaths+.038)*adult);
   const beached=.006*Math.min(small,lostYoung)+.02*Math.min(large,lostAdult);
   const nextYoung=young+recruits-growth-lostYoung;
   const nextAdult=adult+growth+immigrants-lostAdult;
   const excess=.006*Math.max(0,nextYoung-1)+.02*Math.max(0,nextAdult-1);
   row[0]-=intake;
   row[1]=Math.min(1,Math.max(0,nextYoung));
   row[2]=Math.min(1,Math.max(0,nextAdult));
   row[3]=recycleStage(eco,litter,.006*lostYoung+.02*lostAdult+waste,share);
   eco.energyFlow.drifterArrivals+=share*(.006*recruits+.02*immigrants);
   eco.energyFlow.drifterRespiration+=share*respiration;
   eco.energyFlow.drifterEmigration+=share*excess;
   if(!sailing)eco.marineBudget.drifterIntake+=share*intake;
   eco.energyFlow.drifterFeeding+=share*intake;
   eco.energyFlow.drifterStranding+=share*beached;
  });
 }
}
