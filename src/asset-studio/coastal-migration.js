import {changeFood,creditMeal,localStock,mealChannel,PATCH_COUNT,routeFood} from './coastal-food.js';
import {localOffset} from './coastal-diets.js';

// Open Gulf boundary. Mass uses the same normalized units as regional prey.
// Passage durations and fluxes are simulation parameters, not census estimates.
export const passages={
 'cownose-ray':{prey:'bayScallops',start:72,end:311,temp:18,stay:156,gap:95,size:.065,typical:.8/3},
 'spanish-mackerel':{prey:'baitfish',start:64,end:324,temp:21,stay:126,gap:138,size:.045,typical:.25}
};
const routes=Object.entries(passages);
export function initialMigration(){
 return Object.fromEntries(routes.map(([id])=>[id,{
  arrival:0,mass:0,imports:0,exports:0,meals:0,waste:0,visits:0,age:0,stay:0,rest:0,credit:0
 }]));
}

function hourlyDemand(c,stock){
 return c.mass*.0025*stock/(stock+.35);
}

// A strike represents a tenth of an hour of the local school's demand.
// Limit outstanding meals to half an hour even if many animals strike at once.
export function visitorStrike(eco,id,prey,request,sector){
 const r=passages[id],c=eco.migration[id];
 if(!sector)return visitorMeal(eco,id,prey,request,sector);
 if(!c.mass||r.prey!==prey)return 0;
 const stock=Math.max(0,eco.guilds[prey]-.02)/r.typical;
 const cell=eco.foodPatches[prey]?.cells[sector];
 const share=stock>0?(localStock(eco,prey,sector)-.02)/(stock*r.typical):0;
 const local=hourlyDemand(c,stock)*share;
 const pending=cell?.[mealChannel(id)]?.paid??0;
 const bite=Math.min(request,.1*local/PATCH_COUNT);
 if(!(bite>0)||pending+bite*PATCH_COUNT>.5*local+1e-12)return 0;
 return visitorMeal(eco,id,prey,bite,sector);
}

export function visitorMeal(eco,id,prey,request,sector,observed=true){
 const c=eco.migration[id],route=passages[id];
 if(!c.mass || route.prey!==prey || !(request>0))return 0;
 // Bound feeding even when many sectors are visited in one biological hour.
 const capacity=(1.15*c.arrival-c.mass)/.24;
 let amount=Math.min(request,eco.guilds[prey]-.02,capacity);
 if(!(amount>0))return 0;
 if(sector)amount=-changeFood(eco,prey,sector,-amount);
 else eco.guilds[prey]-=amount;
 if(!(amount>0))return 0;
 if(prey==='bayScallops'){
  const ledger=eco.molluskBudgets[prey];
  const losses=observed?ledger.predators:ledger.catches;
  losses[id]=(losses[id]??0)+amount;
 }
 if(prey==='baitfish')eco.baitfishBudget.visitorMeals+=amount;
 const gain=.24*amount;
 c.mass+=gain;
 c.meals+=amount;
 c.waste+=amount-gain;
 if(observed && sector)creditMeal(eco,prey,sector,amount,24,mealChannel(id));
 else if(observed)c.credit+=amount;
 eco.energyFlow.withdrawn+=amount;
 eco.energyFlow.assimilated+=gain;
 eco._distribute(amount,null,0,sector,gain,true);
 return amount/request;
}

export function advanceMigration(eco,h,{season,waterTempC}){
 for(const [id,r] of routes){
  const c=eco.migration[id],stock=Math.max(0,eco.guilds[r.prey]-.02)/r.typical;
  const warm=season.day>=r.start && season.day<=r.end;
  c.rest=Math.max(0,c.rest-h);
  if(!c.mass){
   if(c.rest || !warm || waterTempC<r.temp || stock<.32)continue;
   // Independent of sector creation and rendering. Stagger repeat visits.
   const variation=Math.sin((c.visits+1)*2.4+r.start);
   c.mass=r.size*Math.min(1,stock)*(.95+.18*variation);
   c.arrival=c.mass;
   c.imports+=c.mass;
   c.stay=r.stay*(1-.23*variation);
   c.visits++;
   c.age=0;
  }
  c.age+=h;
  if(!warm || waterTempC<r.temp-1 || stock<.12 || c.age>=c.stay){
   const field=eco.foodPatches[r.prey];
   if(field)for(const key of field.keys)delete field.cells[key][mealChannel(id)];
   c.exports+=c.mass;
   c.mass=c.credit=0;
   c.rest=r.gap*(1+.28*Math.cos(c.visits*3.7));
   continue;
  }
  // Older saves and unlocated meals may still carry a regional credit.
  const demand=Math.min(h*hourlyDemand(c,stock),Math.max(0,1.15*c.arrival-c.mass)/.24,stock*r.typical);
  const paid=Math.min(demand,c.credit);
  c.credit-=paid;
  const flows={},remaining=demand-paid;
  if(remaining<=0)continue;
  const local=localOffset(eco,id,r.prey,h,remaining,true,flows);
  const before=eco.resources.sedimentFood;
  visitorMeal(eco,id,r.prey,remaining-local,null,false);
  // Recycle only accepted waste where the unseen animals actually ate.
  routeFood(eco,r.prey,'sedimentFood',eco.resources.sedimentFood-before,flows.unseenMeals?.[id]?.[r.prey]);
 }
}
