import {insectMass,insectCatch} from './coastal-insects.js';
import {initialCover,prepareSuccession,growPatch,recordSuccession} from './coastal-succession.js';
import {advanceHabitat,exchangeAdults,stageKeys,remainingLoss,takeStage,changeFood,recycleStage,localStock,PATCH_COUNT} from './coastal-food.js';
import {nectarGuilds,plantWindow,growthOnDay} from './coastal-phenology.js';

const sat=x=>Math.max(0,Math.min(1,x));
export const flowerHeights={'dune-sunflower':.34,'railroad-vine':.09,goldenaster:.42,'sea-rocket':.28,'gulf-lupine':.33};
export const huntingHeight=.12;
const flowers=Object.keys(flowerHeights).map(s=>({guild:nectarGuilds[s],height:flowerHeights[s],window:plantWindow(s,'bloom-')}));
const oats=plantWindow('sea-oats','spikelet-');
function flowering(day){
 let pioneer=0,foredune=0,lowPioneer=0,lowForedune=0;
 for(const f of flowers){
  const open=growthOnDay(f.window,day);
  if(f.guild==='pioneer'){
   pioneer+=open;
   if(f.height<=huntingHeight)lowPioneer+=open;
  }else{
   foredune+=open;
   if(f.height<=huntingHeight)lowForedune+=open;
  }
 }
 return {pioneer,foredune,lowPioneer,lowForedune,bloom:(pioneer+foredune)/flowers.length};
}
export const bloomAt=day=>flowering(day).bloom;
export function initialDunes(day){
 const bloom=bloomAt(day);
 return {nectar:.45*bloom,fruit:.12+.45*bloom,seeds:.64,bees:.45,mice:.47,spiders:.41,snakes:.22};
}
const plants='duneFloraVigor',cricket='sand-field-cricket.adults';
const names=Object.keys(initialDunes(180));
const pools=names.map(name=>stageKeys('dune',[name],name==='bees'?0:.006,[plants,cricket])[0]);
const brood=stageKeys('beeNest',['provisions','pupae'],0,[plants,'dune.bees','dune.nectar']);
const sources=[...pools,plants,cricket,'detritusPool',...brood];
// Biomass per unit of local stock. These are relative model weights, not counts.
export const nectarMass=.004;
const mass=[nectarMass,.02,.03,.004,.015,.003,.005,1,insectMass.adults,1];
const [nectar,fruit,seeds,bees,mice,spiders,snakes,cover,adults,litter,provisions,pupae]=sources.keys();

// The regional census includes developing tissue. Only flying adults are
// available to pollinate, migrate or be eaten. Old saves contain adults alone.
export function linkBees(eco,saved){
 const pool=eco.beeNest=saved??{bees:eco.dunes.bees,provisions:0,pupae:0};
 Object.defineProperty(eco.dunes,'bees',{enumerable:true,configurable:true,
  get(){return pool.bees+pool.provisions+pool.pupae;},
  set(value){
   const ratio=this.bees>0?value/this.bees:0;
   pool.provisions*=ratio;
   pool.pupae*=ratio;
   pool.bees=Math.max(0,value-pool.provisions-pool.pupae);
  }
 });
}

// Stable stems and scrub stand in for dry nesting cavities. The two stages
// use adult-equivalent mass, so emergence needs no new food withdrawal.
function nestSpace(p,vigor){
 return sat((p.foredune+2*p.scrub)/.8)*sat((vigor-.15)*2)*sat(1.4-1.6*p.burial);
}
function provision(row,p,gain){
 const space=nestSpace(p,row[cover]);
 const room=Math.max(0,space-row[provisions]-row[pupae]);
 return Math.min(room*mass[bees],gain*.72*space);
}
function developBees(r,p,b,dt,warm,disturbance,share){
 const space=nestSpace(p,r[cover]);
 const housed=Math.min(1,space/Math.max(1e-12,r[provisions]+r[pupae]));
 const loss=1-housed*Math.exp(-dt*(.001+.32*(1-space)**3+1.6*disturbance));
 const dead=(r[provisions]+r[pupae])*loss;
 r[provisions]*=1-loss;
 r[pupae]*=1-loss;
 const molt=r[provisions]*-Math.expm1(-dt*warm/17);
 const emerge=r[pupae]*-Math.expm1(-dt*warm*space/12);
 r[provisions]-=molt;
 r[pupae]+=molt-emerge;
 r[bees]+=emerge;
 b.mortality+=dead*mass[bees]*share;
 b.emerged=(b.emerged??0)+emerge*mass[bees]*share;
 return dead*mass[bees];
}


export function startDuneBudgets(eco){
 return Object.fromEntries(names.map((name,i)=>[name,{
  opening:eco.dunes[name]*mass[i],allocated:0,ripened:0,germinated:0,mortality:0,
  observed:{},background:{},predators:{},catches:{},respiration:0,waste:0
 }]));
}
export function duneBalance(eco,name){
 const b=eco.duneBudgets[name];
 const sum=entries=>Object.values(entries).reduce((n,v)=>n+v,0);
 const incoming=b.opening+b.allocated+sum(b.observed)+sum(b.background);
 const outgoing=b.germinated+b.mortality+b.respiration+b.waste+sum(b.predators)+sum(b.catches);
 const ripening=name==='fruit'?-b.ripened:b.ripened;
 return eco.dunes[name]*mass[names.indexOf(name)]-incoming-ripening+outgoing;
}

export function duneWithdrawal(budget,consumer,amount,observed){
 const losses=observed?budget.predators:budget.catches;
 losses[consumer]=(losses[consumer]??0)+amount;
}

// Estimated fraction of each meal spent on metabolism. The remainder after
// tissue growth and respiration is the only part available to decomposers.
const feedingCost={bees:.34,mice:.32,spiders:.16,snakes:.14};
function settleMeal(eco,meal,amount,gain,share,observed){
 if(!amount)return 0;
 const [food,consumer,,metric]=meal;
 const name=names[consumer],budget=eco.duneBudgets[name],source=sources[food];
 const intake=observed?budget.observed:budget.background;
 intake[source]=(intake[source]??0)+amount*share;
 if(food===adults)insectCatch(eco.insectBudgets['sand-field-cricket'],name,amount*share,observed);
 else duneWithdrawal(eco.duneBudgets[names[food]],name,amount*share,observed);
 const respired=amount*feedingCost[name],waste=amount-gain-respired;
 budget.respiration+=respired*share;
 budget.waste+=waste*share;
 eco.energyFlow[metric]+=amount*share;
 return waste;
}
const seedRate=.054,cricketRate=.018;
// Weight search by the relative tissue yield per unit effort. Keep the
// seasonal availability gate even when there is no grain left to gather.
export function mouseHunt(day,temp,grain,crickets){
 const available=sat((day-55)/35)*sat((275-day)/40)*sat((temp-11)/14)*sat(crickets*4);
 if(!available)return 0;
 const insectYield=cricketRate*mass[adults]*meals.mouseCricket[2];
 const grainYield=seedRate*mass[seeds]*meals.mice[2]*sat(grain*4);
 const ratio=grainYield/insectYield;
 return available/(1+ratio*ratio);
}
const meals={
 mouseCricket:[adults,mice,.25,'mouseInsects'],
 bees:[nectar,bees,.22,'pollination'],mice:[seeds,mice,.23,'seedMeals'],
 spiders:[bees,spiders,.28,'spiderMeals'],snakes:[mice,snakes,.23,'snakeMeals'],
 cricket:[adults,spiders,.28,'spiderMeals']
};
function assimilate(row,meal,amount){
 const [,consumer,efficiency]=meal;
 return Math.min(amount*efficiency*sat(1-row[consumer]/1.45),Math.max(0,1.45-row[consumer])*mass[consumer]);
}
// A successful visit transfers plant reserves into developing fruit. A bee
// carries pollen, it doesn't supply the mass of the eventual seeds.
function fertilize(row,amount,bloom){
 return Math.min(Math.max(0,row[cover]-.15),amount*4*bloom*sat(1-row[fruit]/1.6));
}
// Two daily cycles give a late catch four more dawn/dusk opportunities.
// This is a model horizon, independent of the animal's visible rest timer.
const huntingHours=48;
function huntQueue(cell){
 // Older saves carry a single quarter-hour credit. Preserve its own deadline.
 return cell.catches??=cell.paid?[{paid:cell.paid,remaining:cell.remaining}]:[];
}
function catchMouse(eco,key,portion){
 const source=sources[mice];
 const eaten=-changeFood(eco,source,key,-portion);
 if(eaten<=0)return 0;
 const cell=eco.foodPatches[source].cells[key],queue=huntQueue(cell);
 const paid=eaten*PATCH_COUNT;
 const last=queue.at(-1);
 if(last?.remaining===huntingHours)last.paid+=paid;
 else queue.push({paid,remaining:huntingHours});
 cell.paid=(cell.paid??0)+paid;
 return eaten*mass[mice];
}

function huntOffset(cell,potential,activity,h,hour,duration,temp){
 if(!cell?.paid||!activity.overlap)return 0;
 let used=0;
 for(const meal of huntQueue(cell)){
  // Each deadline covers a prefix of the same interval. Earlier catches
  // have first claim on that prefix, even if expiry cuts through a hunt.
  let eligible=activity.overlap;
  if(meal.remaining<h){
   const fraction=meal.remaining/h;
   const midpoint=hour-duration*(1-fraction)/2;
   eligible=Math.min(eligible,fraction*duneActivity(midpoint,temp,duration*fraction).overlap);
  }
  const paid=Math.min(meal.paid,Math.max(0,potential*eligible-used));
  meal.paid-=paid;
  used+=paid;
 }
 return used;
}

// One resident coachwhip per stretch. Its outstanding meal is exactly the
// surplus over maintenance: visible + background intake minus integrated
// hunting demand. Background feeding covers only the unpaid remainder.
// Once even, it can hunt again, but time away never banks extra strikes.
// Keeping this on the food cell also survives recreation of the visible site.
export function coachwhipReady(eco,key){
 return !(eco.foodPatches?.[sources[mice]]?.cells[key]?.paid>0);
}

function ageMouseCatches(field,h){
 // Even a sector pooled at the active patch limit must age its old meals.
 if(!field)return;
 for(const key of field.keys){
  const cell=field.cells[key];
  if(!cell.paid)continue;
  const queue=huntQueue(cell);
  let count=0;
  cell.paid=0;
  for(const meal of queue){
   meal.remaining-=h;
   if(meal.remaining<=1e-12||meal.paid<=0)continue;
   queue[count++]=meal;
   cell.paid+=meal.paid;
  }
  queue.length=count;
  if(!count)delete cell.catches;
  delete cell.remaining;
 }
}

// A visible mouse represents a share of the local foragers. Limit a
// feeding bout to one active hour of the same diet used offscreen.
// Keep seed and insect demand independent through the daytime rest.
function mouseDemand(food,effort,grain,hunt){
 return food===seeds?seedRate*effort*(1-hunt)*sat(grain*4):cricketRate*effort*hunt;
}
export function mouseCricketReady(eco,key){
 return !(eco.foodPatches?.[cricket]?.cells[key]?.mouseHunts?.paid>0);
}
function localFlowers(open,p){
 const pioneer=Math.min(1.6,p.pioneer/initialCover.pioneer);
 const foredune=Math.min(1.6,p.foredune/initialCover.foredune);
 const blossoms=open.pioneer*pioneer+open.foredune*foredune;
 const low=open.lowPioneer*pioneer+open.lowForedune*foredune;
 return {foredune,blossoms,exposure:blossoms?low/blossoms:0};
}
function nectarDemand(row,effort){
 return effort*.58*row[bees]*row[nectar]/(row[nectar]+.075);
}
function spiderDemand(row,food,effort){
 const rate=food===bees?.018:.009;
 return effort*rate*row[spiders]*sat(2*row[food]);
}
export function spiderReady(eco,key,kind){
 const food=meals[kind][0];
 const cell=eco.foodPatches?.[sources[food]]?.cells[key];
 return !(food===adults?cell?.hunts?.paid:cell?.paid);
}
export function duneMeal(eco,key,kind,day,temp=26){
 const meal=meals[kind], [food,consumer]=meal;
 if(consumer===spiders&&!spiderReady(eco,key,kind))return 0;
 if(consumer===bees&&eco.foodPatches?.[sources[nectar]]?.cells[key]?.paid>0)return 0;
 if(consumer===mice){
  const fed=food===seeds?eco.foodPatches?.[sources[seeds]]?.cells[key]?.paid>0:!mouseCricketReady(eco,key);
  if(fed)return 0;
 }
 const row=sources.map(k=>localStock(eco,k,key));
 if(!row[consumer]||!row[food]||(food===nectar&&!bloomAt(day)))return 0;
 let portion=(food===seeds?.00025:.002)/PATCH_COUNT;
 if(consumer===mice){
  const hunt=mouseHunt(day,temp,row[seeds],row[adults]);
  portion=Math.min(portion,mouseDemand(food,row[mice]/24,row[seeds],hunt)/PATCH_COUNT);
 }else if(consumer===bees||consumer===spiders){
  // Bound an encounter by one productive hour. Actual light, weather and
  // prey activity determine how quickly background demand absorbs it.
  const p=eco.succession.patches[key]??eco.succession.background;
  const {blossoms,exposure}=localFlowers(flowering(day),p);
  const visits=sat(blossoms)*sat((temp-10)/15);
  const hourly=consumer===bees?nectarDemand(row,visits/24):
   spiderDemand(row,food,food===bees?visits*exposure/24:1/24);
  portion=Math.min(portion,hourly/PATCH_COUNT);
 }
 if(!portion)return 0;
 const eaten=kind==='snakes'?catchMouse(eco,key,portion):
  takeStage(eco,sources[food],key,portion*mass[food],mass[food],kind==='mouseCricket'?'mouse':food===adults,24);
 if(!eaten)return 0;
 const growth=assimilate(row,meal,eaten*PATCH_COUNT)/PATCH_COUNT;
 const nest=consumer===bees?provision(row,eco.succession.patches[key]??eco.succession.background,growth*PATCH_COUNT)/PATCH_COUNT:0;
 const stored=nest?changeFood(eco,brood[0],key,nest/mass[bees])*mass[bees]:0;
 const retained=consumer===bees?growth*.28:growth;
 const gain=stored+changeFood(eco,sources[consumer],key,retained/mass[consumer])*mass[consumer];
 if(food===nectar){
  const demand=fertilize(row,eaten*PATCH_COUNT,bloomAt(day))/PATCH_COUNT;
  const set=-changeFood(eco,plants,key,-Math.min(demand,Math.max(0,5-eco.dunes.fruit)*mass[fruit]));
  changeFood(eco,sources[fruit],key,set/mass[fruit]);
  eco.duneBudgets.fruit.allocated+=set;
 }
 const waste=settleMeal(eco,meal,eaten,gain,1,true);
 const returned=changeFood(eco,'detritusPool',key,waste);
 eco.shoreBudget.stageReturns+=returned;
 eco.energyFlow.stageRecycled+=returned;
 eco.energyFlow.stageExported+=waste-returned;
 return eaten;
}

// Integrate the same daily windows for a snapshot or a midpoint-sampled
// interval. Cumulative hours handle midnight and multi-day steps alike.
function elapsed(t,start,end){
 const days=Math.floor(t/24);
 return days*(end-start)+Math.max(0,Math.min(end-start,t-days*24-start));
}
export function duneActivity(hour,temp,h=0){
 const t=hour-24*Math.floor(hour/24);
 const fraction=(start,end)=>h>0?sat((elapsed(t+h/2,start,end)-elapsed(t-h/2,start,end))/h):Number(t>=start&&t<end);
 const mice=1-fraction(7,18);
 const snakes=temp>15?fraction(6,19):0;
 // The entire mouse rest interval lies within the warm snake window.
 return {mice,snakes,overlap:temp>15?sat(snakes+mice-1):0};
}

export function duneExposure(p,vigor){
 return 1-.7*sat(vigor-.15)*sat(.3*p.pioneer+.85*p.foredune+p.scrub);
}

export function advanceDunes(eco,h,f,hour=f.solarHour??(f.marineLight?12:0),duration=h){
 const activity=duneActivity(hour,f.airTemperature,duration);
 const dt=h/24,day=f.season.day,open=flowering(day),grain=growthOnDay(oats,day);
 const warm=sat((f.airTemperature-10)/15),sun=sat(f.marineLight*4);
 const flight=warm*sun*sat((12-f.windSpeed)/7)*sat(1-f.overwashFlux);
 const disturbance=sat(f.overwashFlux+eco.externalState.sandDisturbance);
 const state=eco.succession,budgets=eco.duneBudgets;
 let drift;
 advanceHabitat(eco,sources,(r,key,share)=>{
  const p=key===null?state.background:state.patches[key];
  r[seeds]=Math.max(0,r[seeds]+(drift.get(key)??0));
  const {dead,sprouts}=growPatch(p,dt,f,eco.cycles.soilSalinity,Math.max(0,r[cover]-.15),
   Math.min(r[seeds]*mass[seeds],Math.max(0,1.85-r[cover])),warm,Math.max(0,r[litter]-.05));
  let debris=dead+developBees(r,p,budgets.bees,dt,warm,disturbance,share);
  r[seeds]-=sprouts/mass[seeds];r[cover]+=sprouts-dead;
  eco.energyFlow.germination+=sprouts*share;
  budgets.seeds.germinated+=sprouts*share;
  for(const name in state.cover)state.cover[name]+=share*p[name];
  function allocate(to,demand){
   const amount=Math.min(Math.max(0,r[cover]-.15),demand);
   r[cover]-=amount;r[to]+=amount/mass[to];
   budgets[names[to]].allocated+=amount*share;
  }
  function feed(kind,demand,offset){
   const meal=meals[kind],[food,consumer]=meal;
   // A spider catch offsets spider demand, leaving racerunner demand intact.
   if(offset===undefined){
    offset=demand-remainingLoss(eco,sources[food],key,h,demand,mass[food],kind==='mouseCricket'?'mouse':food===adults);
   }else eco.energyFlow.replacedFeeding+=offset*mass[food]*share;
   const loss=demand-offset;
   const amount=Math.min(r[food],loss)*mass[food],gain=assimilate(r,meal,amount);
   const nest=consumer===bees?provision(r,p,gain):0;
   const retained=consumer===bees?gain*.28:gain;
   r[provisions]+=nest/mass[bees];
   r[food]=Math.max(0,r[food]-amount/mass[food]);r[consumer]+=retained/mass[consumer];
   debris+=settleMeal(eco,meal,amount,retained+nest,share,false);
   // Optional sector audit. The null key closes a step with the pooled remainder.
   eco.onDuneFeeding?.(kind,key,share,amount*share,offset*mass[food]*share);
   return amount;
  }
  const green=sat(r[cover]-.15);
  // Open flowers track the vegetation that actually occupies this patch.
  const {foredune,blossoms,exposure}=localFlowers(open,p);
  const visitsPossible=flight*sat(blossoms);
  allocate(nectar,dt*.0028*green*sun*blossoms/flowers.length*sat(1-r[nectar]));
  allocate(fruit,dt*.0011*green*grain*foredune*sat(1-r[fruit]/1.6));
  // Bees concentrate on open flowers. Half the potential visits succeed
  // at an estimated 0.075 nectar stock, falling to zero at depletion.
  const visits=feed('bees',nectarDemand(r,dt*visitsPossible));
  allocate(fruit,fertilize(r,visits,open.bloom));
  const ripe=r[fruit]*mass[fruit]*dt*.048;
  eco.onDuneRipening?.(key,share,ripe*share);
  r[fruit]-=ripe/mass[fruit];r[seeds]+=ripe/mass[seeds];
  budgets.fruit.ripened+=ripe*share;
  budgets.seeds.ripened+=ripe*share;
  const search=dt*activity.mice*r[mice],hunt=mouseHunt(day,f.airTemperature,r[seeds],r[adults]);
  feed('mice',mouseDemand(seeds,search,r[seeds],hunt));
  feed('mouseCricket',mouseDemand(adults,search,r[seeds],hunt));
  feed('spiders',spiderDemand(r,bees,dt*visitsPossible*exposure));
  feed('cricket',spiderDemand(r,adults,dt*(1-.8*sun)));
  // Concentrate the former ~10 daylight hours of estimated search effort
  // into two hours of potential encounters. Actual catches depend on cover.
  const potential=dt*.205*warm*r[snakes]*sat(2*r[mice])*duneExposure(p,r[cover]);
  const credit=key && eco.foodPatches[sources[mice]].cells[key];
  const offset=huntOffset(credit,potential,activity,h,hour,duration,f.airTemperature);
  feed('snakes',potential*activity.overlap,offset);
  // Overwintering cohorts persist through short gaps in food supply.
  // Searching on a warm day without flowers consumes reserves. Dormant
  // adults and provisioned cells do not pay this foraging cost.
  const shortage=flight*(1-sat(blossoms)*r[nectar]/(r[nectar]+.075));
  const loss=[.35,.003,.003,.002+.009*open.bloom+.025*shortage,.005,.005,.002];
  for(let i=0;i<pools.length;i++){
   const dead=Math.max(i===seeds?r[i]-5:0,r[i]*sat(dt*(loss[i]+.08*disturbance)));
   r[i]-=dead;debris+=dead*mass[i];
   budgets[names[i]].mortality+=dead*mass[i]*share;
  }
  r[litter]=recycleStage(eco,r[litter],debris,share);
 },(keys,columns)=>{
  drift=prepareSuccession(state,keys,columns[seeds],dt,f.alongWind);
  const read=(i,k)=>columns[i].mean*(columns[i].f.cells[k]?.weight??columns[i].bg);
  exchangeAdults(keys,columns[bees],-.5*Math.expm1(-.006*h*flight),k=>{
   const p=state.patches[k],food=read(nectar,k);
   return sat(localFlowers(open,p).blossoms)*food/(food+.075)*nestSpace(p,read(cover,k));
  });
 });
 ageMouseCatches(eco.foodPatches[sources[mice]],h);
 recordSuccession(state,dt);
}
