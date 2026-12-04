import {insectMass,insectCatch} from './coastal-insects.js';
import {prepareSuccession,growPatch,recordSuccession} from './coastal-succession.js';
import {advanceHabitat,stageKeys,remainingLoss,takeStage,changeFood,recycleStage,localStock,PATCH_COUNT} from './coastal-food.js';
import {plantWindow,growthOnDay} from './coastal-phenology.js';

const sat=x=>Math.max(0,Math.min(1,x));
const flowers=['dune-sunflower','railroad-vine','goldenaster','sea-rocket','gulf-lupine'].map(s=>plantWindow(s,'bloom-'));
const oats=plantWindow('sea-oats','spikelet-');
export const bloomAt=day=>flowers.reduce((n,w)=>n+growthOnDay(w,day),0)/flowers.length;
export function initialDunes(day){
 const bloom=bloomAt(day);
 return {nectar:.45*bloom,fruit:.12+.45*bloom,seeds:.64,bees:.45,mice:.47,spiders:.41,snakes:.22};
}
const plants='duneFloraVigor',cricket='sand-field-cricket.adults';
const names=Object.keys(initialDunes(180));
const pools=stageKeys('dune',names,.006,[plants,cricket]);
const sources=[...pools,plants,cricket,'detritusPool'];
// Biomass per unit of local stock. These are relative model weights, not counts.
export const nectarMass=.004;
const mass=[nectarMass,.02,.03,.004,.015,.003,.005,1,insectMass.adults,1];
const [nectar,fruit,seeds,bees,mice,spiders,snakes,cover,adults,litter]=mass.keys();
// Warm nights and scarce grain favor hunting. Search effort competes with seed gathering.
export function mouseHunt(day,temp,seeds,crickets){
 return sat((day-55)/35)*sat((275-day)/40)*sat((temp-11)/14)*sat(crickets*4)*(.12+.38*sat(1-seeds*2));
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
export function duneMeal(eco,key,kind,day){
 const meal=meals[kind], [food,consumer,,metric]=meal;
 const row=sources.map(k=>localStock(eco,k,key));
 if(!row[consumer]||!row[food]||(food===nectar&&!bloomAt(day)))return 0;
 const eaten=takeStage(eco,sources[food],key,(food===seeds?.00025:.002)*mass[food]/PATCH_COUNT,mass[food],kind==='mouseCricket'?'mouse':food===adults);
 if(!eaten)return 0;
 if(food===adults)insectCatch(eco.insectBudgets['sand-field-cricket'],names[consumer],eaten,true);
 const gain=changeFood(eco,sources[consumer],key,assimilate(row,meal,eaten)/mass[consumer])*mass[consumer];
 if(food===nectar){
  const set=-changeFood(eco,plants,key,-fertilize(row,eaten*PATCH_COUNT,bloomAt(day))/PATCH_COUNT);
  changeFood(eco,sources[fruit],key,set/mass[fruit]);
 }
 const returned=changeFood(eco,'detritusPool',key,eaten-gain);
 eco.shoreBudget.stageReturns+=returned;
 eco.energyFlow.stageRecycled+=returned;
 eco.energyFlow.stageExported+=eaten-gain-returned;
 eco.energyFlow[metric]+=eaten;
 return eaten;
}

export function advanceDunes(eco,h,f){
 const dt=h/24,day=f.season.day,bloom=bloomAt(day),grain=growthOnDay(oats,day);
 const warm=sat((f.airTemperature-10)/15),sun=sat(f.marineLight*4);
 const flight=warm*sun*sat((12-f.windSpeed)/7)*sat(1-f.overwashFlux);
 const disturbance=sat(f.overwashFlux+eco.externalState.sandDisturbance);
 const state=eco.succession;
 let drift;
 advanceHabitat(eco,sources,(r,key,share)=>{
  const p=key===null?state.background:state.patches[key];
  r[seeds]=Math.max(0,r[seeds]+(drift.get(key)??0));
  const {dead,sprouts}=growPatch(p,dt,f,eco.cycles.soilSalinity,Math.max(0,r[cover]-.15),
   Math.min(r[seeds]*mass[seeds],Math.max(0,1.85-r[cover])),warm,Math.max(0,r[litter]-.05));
  let debris=dead;
  r[seeds]-=sprouts/mass[seeds];r[cover]+=sprouts-dead;
  eco.energyFlow.germination+=sprouts*share;
  for(const name in state.cover)state.cover[name]+=share*p[name];
  function allocate(to,demand){
   const amount=Math.min(Math.max(0,r[cover]-.15),demand);
   r[cover]-=amount;r[to]+=amount/mass[to];
  }
  function feed(kind,demand){
   const meal=meals[kind],[food,consumer,,metric]=meal;
   // A spider catch offsets spider demand, leaving racerunner demand intact.
   const loss=remainingLoss(eco,sources[food],key,h,demand,mass[food],kind==='mouseCricket'?'mouse':food===adults);
   const amount=Math.min(r[food],loss)*mass[food],gain=assimilate(r,meal,amount);
   r[food]=Math.max(0,r[food]-amount/mass[food]);r[consumer]+=gain/mass[consumer];
   debris+=amount-gain;
   if(food===adults)insectCatch(eco.insectBudgets['sand-field-cricket'],names[consumer],amount*share,false);
   eco.energyFlow[metric]+=amount*share;
   return amount;
  }
  const green=sat(r[cover]-.15);
  allocate(nectar,dt*.0028*green*bloom*sun*Math.min(1.6,p.pioneer/.22)*sat(1-r[nectar]));
  allocate(fruit,dt*.0011*green*grain*Math.min(1.6,p.foredune/.46)*sat(1-r[fruit]/1.6));
  const visits=feed('bees',dt*.58*flight*r[bees]*sat(3*r[nectar]));
  allocate(fruit,fertilize(r,visits,bloom));
  const ripe=r[fruit]*mass[fruit]*dt*.048;
  r[fruit]-=ripe/mass[fruit];r[seeds]+=ripe/mass[seeds];
  const search=dt*(1-.94*sun)*r[mice],hunt=mouseHunt(day,f.airTemperature,r[seeds],r[adults]);
  feed('mice',.054*search*(1-hunt)*sat(r[seeds]*4));
  feed('mouseCricket',.018*search*hunt);
  feed('spiders',dt*.018*flight*r[spiders]*sat(2*r[bees]));
  feed('cricket',dt*.009*(1-.8*sun)*r[spiders]*sat(2*r[adults]));
  feed('snakes',dt*.041*warm*sun*r[snakes]*sat(2*r[mice])*(1-.48*green));
  // Overwintering cohorts persist through short gaps in food supply.
  const loss=[.35,.003,.003,.002+.009*bloom,.005,.005,.002];
  for(let i=0;i<pools.length;i++){
   const dead=Math.max(i===seeds?r[i]-5:0,r[i]*sat(dt*(loss[i]+.08*disturbance)));
   r[i]-=dead;debris+=dead*mass[i];
  }
  r[litter]=recycleStage(eco,r[litter],debris,share);
 },(keys,columns)=>{drift=prepareSuccession(state,keys,columns[seeds],dt,f.alongWind);});
 recordSuccession(state,dt);
}
