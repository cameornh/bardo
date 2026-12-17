import {advanceHabitat,changeFood,localStock} from './coastal-food.js';

// Scrapes measure recent feeding effort. Rasped blade tissue decays
// locally and returns nutrients to the swale.
const sources=['marshScrapes','grassWounds','marshPeriwinkles','swaleFloraVigor','swaleNutrients'];
export function startMarsh(e){
 const c=e.cycles;
 c.marshScrapes??=0;
 c.grassWounds??=0;
 return {opening:c.grassWounds,rasped:0,recycled:0,overflow:0};
}

export function restoreMarsh(e){
 const b=e.molluskBudgets.marshPeriwinkles;
 if('marshFungi' in e.cycles || 'marshFungi' in e.foodPatches || b.marsh?.invaded!=null){
  // Retire old stores and pending bites. Already assimilated meals still
  // count towards the snails' lifetime mass balance.
  delete e.cycles.marshFungi;
  delete e.foodPatches.marshFungi;
  for(const meals of [b.observed,b.background]){
   if(meals.marshFungi)meals.priorMeals=(meals.priorMeals??0)+meals.marshFungi;
   delete meals.marshFungi;
  }
  b.marsh=startMarsh(e);
 }else b.marsh??=startMarsh(e);
}

export function noteScrapes(e,key,amount){
 if(key)changeFood(e,'marshScrapes',key,amount);
 else e.cycles.marshScrapes+=amount;
}

export function advanceMarsh(e,h,q,weather){
 const m=e.molluskBudgets.marshPeriwinkles.marsh;
 const pending=q.unseenMeals?.marshPeriwinkles?.benthicAlgae;
 const grazing=h*q.shellfish.marshPeriwinkles.meals.benthicAlgae;
 const algae=Math.max(0,e.resources.benthicAlgae-.02);
 const population=Math.max(1e-12,e.guilds.marshPeriwinkles-.02);
 const decay=-Math.expm1(-.085*h*Math.max(0,weather.tempFactor));
 // Bound the weighted mean even when other stretches already exceed
 // the regional nutrient ceiling following a local deposit.
 const capacity=Math.max(0,3.2-e.cycles.swaleNutrients);
 advanceHabitat(e,sources,(row,key,area)=>{
  const [paid,wounds,snails,grass,nutrients]=row;
  const mouths=Math.max(0,snails-.02),blades=Math.max(0,grass-.15);
  const share=pending?(pending.weights[key]??pending.rest):
   algae>0?Math.max(0,localStock(e,'benthicAlgae',key)-.02)/algae:0;
  // Unpaid algal meals follow the local feeding distribution. Visible
  // bites have their own location even if the snail has since moved.
  const effort=paid+grazing*share*Math.min(1,mouths/population);
  const rasped=Math.min(blades,.10*effort*Math.min(1,blades/.85));
  const mineralized=wounds*decay;
  const returned=Math.min(mineralized,capacity,Math.max(0,3.2-nutrients));
  row[0]=0;
  row[1]+=rasped-mineralized;
  row[3]-=rasped;
  row[4]+=returned;
  m.rasped+=area*rasped;
  m.recycled+=area*returned;
  m.overflow+=area*(mineralized-returned);
 },undefined,['benthicAlgae']);
}

export function marshError(e){
 const m=e.molluskBudgets.marshPeriwinkles.marsh;
 return Math.abs(m.opening+m.rasped-e.cycles.grassWounds-m.recycled-m.overflow);
}
