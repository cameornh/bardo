import {advanceHabitat,changeFood,localStock,creditMeal,paidIntake,PATCH_COUNT} from './coastal-food.js';
import {molluskCost,molluskYield,intertidalAccess} from './coastal-mollusks.js';

// Silliman & Newell (2003), doi:10.1073/pnas.2535227100. Rasping opens
// living blades to fungi. Rates below are simulation estimates per hour.
// Scrapes measure recent feeding effort, not a second stock of food.
const sources=['marshScrapes','grassWounds','marshFungi','marshPeriwinkles','swaleFloraVigor','swaleNutrients'];
export function startMarsh(e){
 const c=e.cycles;
 c.marshScrapes??=0;
 c.grassWounds??=0;
 c.marshFungi??=0;
 return {opening:c.grassWounds+c.marshFungi,rasped:0,invaded:0,grazed:0,respired:0,recycled:0,overflow:0};
}

export function noteScrapes(e,key,amount){
 if(key)changeFood(e,'marshScrapes',key,amount);
 else e.cycles.marshScrapes+=amount;
}

const fungalRate=(snails,fungi,activity)=>.045*activity*snails*fungi/(fungi+.025);

// An individual at the foot of a live stem can harvest the same growth
// that supports unseen snails. Reserve its paid share until the next tick.
export function grazeFungi(e,key,effort){
 if(!key || !(effort>0) || !e?.cycles?.marshFungi)return 0;
 const fungi=localStock(e,'marshFungi',key);
 const mouths=Math.max(0,localStock(e,'marshPeriwinkles',key)-.02);
 const rate=fungalRate(mouths,fungi,intertidalAccess('marshPeriwinkles',e.tide));
 const paid=e.foodPatches.marshFungi?.cells[key]?.meal?.paid??0;
 const limit=Math.min(rate*effort,.25*rate-paid,(5-e.guilds.marshPeriwinkles)*PATCH_COUNT/molluskYield);
 if(!(limit>0))return 0;
 const eaten=-changeFood(e,'marshFungi',key,-limit/PATCH_COUNT);
 if(!(eaten>0))return 0;
 creditMeal(e,'marshFungi',key,eaten,24);
 const gain=changeFood(e,'marshPeriwinkles',key,eaten*molluskYield);
 const cost=eaten*molluskCost,waste=eaten-gain-cost;
 const returned=changeFood(e,'swaleNutrients',key,waste);
 const b=e.molluskBudgets.marshPeriwinkles,m=b.marsh;
 b.observed.marshFungi=(b.observed.marshFungi??0)+eaten;
 b.respiration+=cost;
 b.waste+=waste;
 m.grazed+=eaten;
 m.recycled+=returned;
 m.respired+=cost;
 m.overflow+=waste-returned;
 e.energyFlow.withdrawn+=eaten;
 e.energyFlow.assimilated+=gain;
 e.energyFlow.recycled+=returned;
 e.energyFlow.exported+=cost+waste-returned;
 return eaten;
}

export function advanceMarsh(e,h,q,weather){
 const b=e.molluskBudgets.marshPeriwinkles,m=b.marsh;
 const pending=q.unseenMeals?.marshPeriwinkles?.benthicAlgae;
 const grazing=h*q.shellfish.marshPeriwinkles.meals.benthicAlgae;
 const algae=Math.max(0,e.resources.benthicAlgae-.02);
 const population=Math.max(1e-12,e.guilds.marshPeriwinkles-.02);
 const activity=intertidalAccess('marshPeriwinkles',weather.tide);
 const warmth=Math.max(0,weather.tempFactor);
 const colonized=-Math.expm1(-.085*h*warmth);
 const decay=-Math.expm1(-.028*h*warmth);
 // Bound the weighted mean even when other stretches already exceed
 // the regional nutrient ceiling following a local deposit.
 const capacity=Math.max(0,3.2-e.cycles.swaleNutrients);
 advanceHabitat(e,sources,(row,key,area)=>{
  const [paid,wounds,fungi,snails,grass,nutrients]=row;
  const mouths=Math.max(0,snails-.02),blades=Math.max(0,grass-.15);
  const share=pending?(pending.weights[key]??pending.rest):
   algae>0?Math.max(0,localStock(e,'benthicAlgae',key)-.02)/algae:0;
  // Unpaid algal meals follow the local feeding distribution. Visible
  // bites have their own location even if the snail has since moved.
  const effort=paid+grazing*share*Math.min(1,mouths/population);
  const rasped=Math.min(blades,.10*effort*Math.min(1,blades/.85));
  const invaded=Math.min(blades-rasped,.045*h*warmth*fungi*blades/(blades+.3));
  const converted=wounds*colonized;
  const lost=fungi*decay;
  const demand=h*fungalRate(mouths,fungi,activity);
  const prepaid=paidIntake(e,'marshFungi',key,h,demand);
  const eaten=Math.min(fungi-lost,demand-prepaid,
   Math.max(0,5-snails)/molluskYield);
  const waste=eaten*(1-molluskYield-molluskCost);
  const mineralized=.45*converted+lost+waste;
  const returned=Math.min(mineralized,capacity,Math.max(0,3.2-nutrients));
  row[0]=0;
  row[1]+=rasped+invaded-converted;
  row[2]+=.55*converted-lost-eaten;
  row[3]+=molluskYield*eaten;
  row[4]-=rasped+invaded;
  row[5]+=returned;
  m.rasped+=area*rasped;
  m.invaded+=area*invaded;
  m.grazed+=area*eaten;
  m.recycled+=area*returned;
  m.overflow+=area*(mineralized-returned);
  m.respired+=area*eaten*molluskCost;
  b.background.marshFungi=(b.background.marshFungi??0)+area*eaten;
  b.respiration+=area*eaten*molluskCost;
  b.waste+=area*waste;
 },undefined,['benthicAlgae']);
}

export function marshError(e){
 const b=e.molluskBudgets.marshPeriwinkles,m=b.marsh;
 return Math.max(Math.abs(m.opening+m.rasped+m.invaded-e.cycles.grassWounds-e.cycles.marshFungi-
  m.grazed*molluskYield-m.respired-m.recycled-m.overflow),
  Math.abs(m.grazed-(b.background.marshFungi??0)-(b.observed.marshFungi??0)));
}
