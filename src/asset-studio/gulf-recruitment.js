import {drifterFeedingCost,recordBaitMeal} from './coastal-baitfish.js';
import {pelagicStages} from './coastal-fish-nursery.js';
import {advanceHabitat,paidIntake,recycleStage,remainingLoss,stageKeys} from './coastal-food.js';
// Offshore supply, growth and loss in the nearshore population. This is
// evaluated once for the island, independent of streamed visual sectors.
// Seasonal peaks from Robinson & Graham (2013), doi:10.4319/lo.2013.58.1.0235.
// Rates and normalized stock equivalents are illustrative.
import {advanceShelf,drifterWindage,drifterSpecies as species} from './gulf-offshore.js';
export {initialDrifters} from './gulf-offshore.js';
const cohorts=new Map(species.map(id=>[id,stageKeys(id,['young','adult'],0,[id==='portuguese-man-o-war'?'baitfish':'plankton'])]));
// Relative encounters per unit biomass, in order of decreasing vulnerability
// to capture. A single clearance budget covers plankton, eggs and swimming fry.
const clearance={'moon-jelly':[9,3,.3],'sea-nettle':[18,12,1.5]};
function filterPrey(row,weights,capacity,n,share){
 let density=Math.max(0,row[0]-.02);
 for(let i=0;i<weights.length;i++)density+=weights[i]*row[i+4];
 const volume=capacity/(.4+density);
 let fish=0;
 for(let i=0;i<weights.length;i++){
  const meal=row[i+4]*Math.min(1,volume*weights[i]);
  row[i+4]-=meal;
  n[i===0?'eggPredation':'caught']+=share*meal;
  fish+=meal;
 }
 return {plankton:Math.max(0,row[0]-.02)*Math.min(1,volume),fish};
}
// Exchange alongshore only across known boundaries. Use opening stocks
// for both neighbours so a pulse cannot cross two stretches in one step.
// Small wave-driven mixing persists in calm water. Wind favours downwind
// exchange. The effective travel time includes nearshore retention and
// is an estimate, independent of the rendered visitor's frame clock.
function transport(keys,column,h,wind,id){
 if(!keys.size||!column.mean)return;
 const cells=column.f.cells;
 const drift=wind*drifterWindage(id);
 const down=-.5*Math.expm1(-h*(.012+Math.abs(drift)));
 const up=-.5*Math.expm1(-h*.012);
 for(const key of keys){
  const c=cells[key];
  if(c)c.next=c.weight;
 }
 for(const key of keys){
  const c=cells[key];
  if(!c||!keys.has(c.right))continue;
  const right=cells[c.right];
  if(!right)continue;
  const gradient=c.weight-right.weight;
  const moved=gradient*(gradient*drift>0?down:up);
  c.next-=moved;
  right.next+=moved;
 }
 for(const key of keys)if(cells[key])cells[key].weight=cells[key].next;
}

export function advanceDrifters(eco,h,f){
 const dt=h/24;
 for(const [id,stages] of cohorts){
  const sailing=id==='portuguese-man-o-war';
  const shelf=eco.offshore[id];
  const offer=advanceShelf(shelf,id,dt,f,sailing?eco.guilds.baitfish:eco.resources.plankton);
  let incomingYoung=0,incomingAdult=0,outgoing=0;
  const stranding=Math.max(0,f.onshoreWindMs)*(sailing?.008:.002);
  const nursery=eco.baitfishBudget?.young;
  const weights=nursery&&clearance[id];
  const fields=[sailing?'baitfish':'plankton',...stages,'detritusPool'];
  if(weights)fields.push(...pelagicStages);
  advanceHabitat(eco,fields,(row,key,share)=>{
   const [prey,young,adult,litter]=row;
   const edible=Math.max(0,prey-.02);
   const abundance=.3*young+adult;
   const demand=.004*dt*abundance;
   const paid=paidIntake(eco,stages[0],key,h,.004*dt*.3*young)
    +paidIntake(eco,stages[1],key,h,.004*dt*adult);
   const remaining=Math.max(0,demand-paid);
   const catchMix=weights?filterPrey(row,weights,remaining*(1.12-.24*f.daylight),nursery,share):null;
   const primary=catchMix?.plankton??Math.min(edible,remaining*edible/(.4+edible)*(sailing?1:1.12-.24*f.daylight));
   const intake=primary+(catchMix?.fish??0);
   const food=demand>0?Math.min(1,(paid+intake)/demand):0;
   // An observed catch already paid for tissue and waste at contact.
   // It relieves hunger but cannot fund a second gain in body mass.
   const growth=Math.min(.11*dt*food*young,.35*intake/(.02-.006),young);
   const respiration=drifterFeedingCost*intake;
   const waste=intake-respiration-(.02-.006)*growth;
   const recruits=offer.young/.006*Math.max(0,1-young);
   const immigrants=offer.adult/.02*Math.max(0,1-adult);
   const deaths=.012+.034*(1-food);
   const small=remainingLoss(eco,stages[0],key,h,dt*stranding*young,.006);
   const large=remainingLoss(eco,stages[1],key,h,dt*stranding*adult,.02);
   const lostYoung=Math.min(young-growth,small+dt*deaths*young);
   const lostAdult=Math.min(adult,large+dt*(deaths+.038)*adult);
   const beached=.006*Math.min(small,lostYoung)+.02*Math.min(large,lostAdult);
   // Separate adult return flow from beach mortality and stranding.
   const returning=Math.min(Math.max(0,lostAdult-large),dt*.025*adult);
   const nextYoung=young+recruits-growth-lostYoung;
   const nextAdult=adult+growth+immigrants-lostAdult;
   const excess=.006*Math.max(0,nextYoung-1)+.02*Math.max(0,nextAdult-1);
   row[0]-=primary;
   row[1]=Math.min(1,Math.max(0,nextYoung));
   row[2]=Math.min(1,Math.max(0,nextAdult));
   const debris=.006*lostYoung+.02*(lostAdult-returning)+waste;
   row[3]=recycleStage(eco,litter,debris,share);
   incomingYoung+=share*.006*recruits;
   incomingAdult+=share*.02*immigrants;
   outgoing+=share*.02*returning;
   eco.energyFlow.drifterRespiration+=share*respiration;
   eco.energyFlow.drifterEmigration+=share*excess;
   const fish=sailing?intake:catchMix?.fish??0;
   if(fish>0){
    eco.baitfishBudget.drifterMeals+=share*fish;
    const retained=debris>0?Math.min(1,(row[3]-litter)/debris):0;
    const fraction=share*(fish/intake);
    recordBaitMeal(eco,id,false,share*fish,fraction*(.02-.006)*growth,fraction*respiration,
     fraction*waste*retained,fraction*waste*(1-retained));
   }
   if(!sailing)eco.marineBudget.drifterIntake+=share*primary;
   eco.energyFlow.drifterFeeding+=share*intake;
   eco.energyFlow.drifterStranding+=share*beached;
  },(keys,columns)=>{
   for(const column of [columns[1],columns[2]])transport(keys,column,h,f.alongWind??0,id);
  });
  shelf.young=Math.max(0,shelf.young-incomingYoung);
  shelf.adult=Math.max(0,shelf.adult-incomingAdult)+outgoing;
  shelf.landward+=incomingYoung+incomingAdult;
  shelf.seaward+=outgoing;
  eco.energyFlow.drifterArrivals+=incomingYoung+incomingAdult;
  eco.energyFlow.drifterEmigration+=outgoing;
 }
}
