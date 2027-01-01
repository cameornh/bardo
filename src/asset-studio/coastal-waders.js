import {advanceHabitat,feedingResponse,localStock,mealChannel,paidIntake,PATCH_COUNT} from './coastal-food.js';
import {recordMeal,recordSwashMeal,strandBudget} from './coastal-meal-audit.js';

// The local and distant shares form one finite population. Only a fraction
// of the oystercatchers use distant breeding grounds. The timing, turnover
// and relative densities are model parameters, not survey counts.
export const waders={
 // Flying birds search a wet strip without needing a foothold. The
 // shorter winter days limit visual search, but a trailing blade can
 // encounter fish in the dark as well.
 leastTerns:{diet:{baitfish:1},length:.22,flat:-.36,minDepth:.04,aerial:true,
  winter:0,summer:1,spring:64,autumn:218,search:.018,maintenance:.00035,crowding:.005},
 blackSkimmers:{diet:{baitfish:1},length:.45,flat:-.29,minDepth:.06,aerial:true,tactile:true,
  winter:.75,summer:1,spring:67,autumn:235,search:.0045,maintenance:.00033,crowding:.005},
 greatBlueHerons:{diet:{baitfish:1},length:1.16,flat:-.22,minDepth:.025,wade:.356,
  winter:1,summer:.82,spring:70,autumn:240,search:.017,maintenance:.00031,crowding:.005},
 // Winter visitors pick surface prey on the wash and wrack lines. The
 // summer fraction represents birds remaining on their winter grounds.
 ruddyTurnstones:{diet:{beachHoppers:1},length:.225,flat:.50,halfBand:.49,minDepth:-1.08,wade:.17,shore:'gulf',
  winter:1,summer:.12,spring:101,autumn:199,search:.064,maintenance:.00084,crowding:.021},
 willets:{diet:{fiddlerCrabs:1},length:.36,flat:.12,minDepth:-.23,wade:.16,
  winter:1,summer:.62,spring:65,autumn:211,search:.115,maintenance:.0011,crowding:.014},
 snowyEgrets:{diet:{seagrassShrimp:1},length:.61,flat:-.10,minDepth:.012,wade:.32,
  winter:.58,summer:1,spring:57,autumn:254,search:.14,maintenance:.00019,crowding:.004},
 // The upper part of the strand remains accessible through shallower
 // floods. Some wintering birds leave the surveyed beach to breed.
 snowyPlovers:{diet:{beachHoppers:1},length:.158,flat:.132,minDepth:-.295,wade:.21,
  winter:1,summer:.78,spring:48,autumn:210,search:.116,maintenance:.00072,crowding:.027},
 wilsonsPlovers:{diet:{fiddlerCrabs:.65,beachHoppers:.35},length:.18,flat:.07,
  winter:0,summer:1,spring:50,autumn:234,search:.12,maintenance:.0018,crowding:.016},
 oystercatchers:{diet:{coquinaClams:.70,bayScallops:.30},length:.42,flat:-.035,
  winter:1,summer:.55,spring:44,autumn:248,search:.16,maintenance:.0008,crowding:.006},
 // Migrants run the wet lower margin on either side of the island.
 semipalmatedPlovers:{diet:{beachHoppers:1},length:.176,flat:.05,minDepth:-.155,wade:.18,
  winter:1,summer:0,spring:102,autumn:199,search:.143,maintenance:.00063,crowding:.023}
};
export const waderGuilds=Object.keys(waders);
export const waderOccupancy=stock=>Math.max(0,(stock-.02)/.49);
export function inTerritory(eco,a){
 if(!waders[a.guild]||!eco?.seabirdBudgets?.[a.guild])return true;
 const share=waderOccupancy(eco.foodAt(a.guild,a.sectorKey));
 return share>0&&share>=(a.rank??0);
}
export const waderLoss=(guild,stock)=>waders[guild].crowding*stock*stock;
const saturate=x=>Math.max(0,Math.min(1,x));
function passage(day,start,duration){
 const t=saturate((day-start)/duration);
 return t*t*(3-2*t);
}
export function localShare(k,day){
 const p=waders[k];
 return p.winter+(p.summer-p.winter)*(passage(day,p.spring,38)-passage(day,p.autumn,52));
}

// Within the survey tolerance of the preferred flat, integrate the fraction
// reachable by a standing bird. Live birds additionally test the actual bed.
export function flatAccess(p,tide){
 const water=tide?.effectiveDatumM??0;
 if(p.aerial){
  const half=p.halfBand??.16;
  return saturate((water-p.minDepth-p.flat+half)/(2*half));
 }
 const edge=water-(p.wade??.29)*p.length;
 if(p.minDepth==null)return saturate((p.flat+.16-edge)/.32);
 const half=p.halfBand??.16,top=Math.min(p.flat+half,water-p.minDepth);
 return saturate((top-Math.max(p.flat-half,edge))/(2*half));
}
function encounter(p,source,stock,key){
 if(p.shore&&key&&!key.startsWith(p.shore+':'))return 0;
 if(key?.startsWith('gulf:')&&(source==='fiddlerCrabs'||source==='bayScallops'))return 0;
 return p.search*(p.diet[source]??0)*feedingResponse(Math.max(0,stock-.02));
}
export function waderRation(eco,k,source,key){
 const p=waders[k],birds=Math.max(0,localStock(eco,k,key)-.02);
 return birds*flatAccess(p,eco.tide)*encounter(p,source,localStock(eco,source,key),key)/PATCH_COUNT;
}

const menus=Object.fromEntries(waderGuilds.map(k=>[k,[k,...Object.keys(waders[k].diet),'detritusPool','duneNutrients']]));

// The regional light field retains an ambient floor at midnight.
// Visual search fades through twilight even when that floor is nonzero.
export function fishingLight(p,daylight,night=0){
 return p.tactile?1:saturate(2*daylight)*(1-night);
}

// Settle local catches before pooling. Food already carried away in a bill
// offsets only this consumer, prey and stretch. Tissue lost to crowding
// enters litter. The guano share applies only to unassimilated food.
export function feedWaders(eco,k,h,f,yieldShare,guanoShare){
 const p=waders[k],b=eco.seabirdBudgets[k],menu=menus[k],channel=mealChannel(k);
 const nutrients=menu.length-1,debrisPool=nutrients-1;
 const light=p.aerial?fishingLight(p,f.daylight,f.nightSearch):saturate(f.daylight*2);
 const clarity=p.aerial&&!p.tactile?Math.exp(-1.5*(eco.cycles.waterTurbidity??0)):1;
 const effort=h*flatAccess(p,f.tide)*light*clarity;
 const paid=eco.mealCredits[k];
 advanceHabitat(eco,menu,(row,key,area)=>{
  const stock=Math.max(0,row[0]-.02);
  const cost=Math.min(stock,h*p.maintenance*stock);
  const hazard=Math.min(stock-cost,h*waderLoss(k,stock));
  const loss=hazard-paidIntake(eco,k,key,h,hazard,'birdLoss');
  let intake=0;
  for(let i=1;i<debrisPool;i++){
   const source=menu[i],demand=stock*effort*encounter(p,source,row[i],key);
   const prior=paidIntake(eco,source,key,h,demand,channel);
   const credit=paid?.[source];
   const covered=credit?Math.min(demand-prior,credit.amount/area):0;
   if(credit)credit.amount=Math.max(0,credit.amount-area*covered);
   const meal=Math.min(Math.max(0,row[i]-.02),demand-prior-covered);
   row[i]-=meal;
   intake+=meal;
   const amount=meal*area;
   if(!amount)continue;
   const prey=source==='baitfish'?eco.baitfishBudget:source==='seagrassShrimp'?eco.shrimpBudget:eco.molluskBudgets[source]??strandBudget(eco,source);
   if(source==='baitfish')prey.residentMeals+=amount;
   else {
    const catches=source==='beachHoppers'?prey.background:prey.catches;
    catches[k]=(catches[k]??0)+amount;
   }
   b.background[source]=(b.background[source]??0)+amount;
   const gain=amount*yieldShare,waste=amount-gain;
   const guano=Math.min(waste*guanoShare,area*Math.max(0,3.2-row[nutrients]));
   const litter=Math.min(waste-guano,area*Math.max(0,3.2-row[debrisPool]));
   const overflow=waste-guano-litter;
   row[debrisPool]+=litter/area;row[nutrients]+=guano/area;
   b.litter+=litter;b.guano+=guano;b.overflow+=overflow;b.waste+=waste;
   eco.shoreBudget.mealWaste+=litter;
   if(source==='baitfish'||source==='bayScallops'||source==='seagrassShrimp')recordMeal(prey.audit,k,false,amount,gain,0,guano+litter,overflow);
   else recordSwashMeal(prey.audit,k,false,amount,gain,0,0,litter,guano,overflow);
  }
  row[0]+=yieldShare*intake-cost-loss;
  const debris=Math.min(loss,Math.max(0,3.2-row[debrisPool]));
  row[debrisPool]+=debris;
  b.respiration+=area*cost;b.mortality+=area*loss;
  b.litter+=area*debris;b.overflow+=area*(loss-debris);
  eco.shoreBudget.mealWaste+=area*debris;
 });
 if(paid)for(const source in paid){
  const credit=paid[source];
  credit.remaining-=h;
  if(credit.remaining<=0||credit.amount<=1e-14)delete paid[source];
 }
}
