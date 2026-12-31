import {sketchById,sketchDiets} from './sketch-fauna/residents.js';
import {schoolTurnover,youngStage,fishLength} from './coastal-fish-nursery.js';
import {bedExposure,bottomEncounter} from './coastal-bed-life.js';
import {bottomFood,gulfPassages} from './gulf-cohorts.js';
import {barrierDiets} from './barrier-residents.js';
import {shellProtection,bayHermit,bladeAccess} from './coastal-hermits.js';
import {ternDiet,ternPrey,ternVisibility} from './coastal-terns.js';
import {strandDiet,gullDiet,gullCarrion} from './coastal-gulls.js';
import {marshAccess} from './coastal-periwinkles.js';
import {isDuneHunter} from './coastal-dune-hunters.js';
import {isFlier} from './coastal-fliers.js';
import {strandMouths} from './coastal-hoppers.js';
import {fiddlerAccess,isShoreCrab,bedMouths,troughFish} from './coastal-crab-budget.js';
import {isResidentFish,feedingCapacity} from './coastal-resident-fish.js';
import {intertidalAccess,filtrationCapacity,isBivalve,isMollusk,mollusks} from './coastal-mollusks.js';
import {isSeabird,seabirdSpecies} from './coastal-seabirds.js';
import {isHunter,hunterTurnover} from './coastal-hunter-budget.js';
import {predators,hunterSpecies,fitsGape} from './coastal-predators.js';
import {nectarMass} from './coastal-dunes.js';
import {crabMealMix,swimmingSpecies,finiteColony,trackHabitat,localStock,mealChannel,paidIntake,PATCH_COUNT,feedingResponse as response} from './coastal-food.js';
// Relative diet shares. Species sharing a regional stock can use different foods.
// Each species in a shared group contributes equally to the regional average.
const diets = {
 ...Object.fromEntries(hunterSpecies.map(p=>[p.guild,p.diet])),
 moleCrabs:{phytoplankton:.75,plankton:.25}, beachHoppers:{wrack:1},
 ghostCrabs:{beachHoppers:.40,moleCrabs:.35,wrack:.17,kelpFlies:.04,sandGnats:.02,tigerBeetles:.02},
 fiddlerCrabs:{benthicAlgae:.55,wrack:.45},
 hermitCrabs:{wrack:.52,benthicAlgae:.48},
 seagrassShrimp:{epiphytes:.65,sedimentFood:.15,plankton:.20},
 tigerBeetles:{beachHoppers:.32,kelpFlies:.43,sandGnats:.25},
 racerunners:{beachHoppers:.52,kelpFlies:.21,sandGnats:.07,tigerBeetles:.20},
 swimmingCrabs:{moleCrabs:.28,benthicAlgae:.22,fiddlerCrabs:.14,bayScallops:.08,coquinaClams:.04,marshPeriwinkles:.04,seagrassShrimp:.14,hermitCrabs:.06},
 sandGnats:{'dune.nectar':1}, kelpFlies:{wrack:1},
 dragonlets:{sandGnats:.6,kelpFlies:.4}, baitfish:{plankton:1},
 surfFish:{baitfish:.075,moleCrabs:.55,coquinaClams:.225,hermitCrabs:.05,seagrassShrimp:.10},
 shorebirds:{moleCrabs:.36,bedWorms:.10,beachHoppers:.39,coquinaClams:.15},

 coastalSharks:{swimmingCrabs:.8,seagrassShrimp:.2}
};
const specialists = {
 rays:{'atlantic-stingray':{bayScallops:.30,coquinaClams:.10,bedWorms:.15,swimmingCrabs:.25,seagrassShrimp:.20}},
 reefSwaleFish:{pinfish:{benthicAlgae:.42,epiphytes:.33,bedWorms:.19,seagrassShrimp:.06},killifish:{swaleLarvae:1}},
 benthicMollusks:{'bay-scallop':{phytoplankton:1},'coquina-clam':{phytoplankton:1},'marsh-periwinkle':{benthicAlgae:1}},
 seabirds:{
  'laughing-gull':strandDiet,
  'royal-tern':ternPrey
 }
};
for(const [guild,group] of Object.entries(specialists)){
 const mean=diets[guild]={}, members=Object.values(group);
 for(const member of members)for(const [source,weight] of Object.entries(member))
  mean[source]=(mean[source]??0)+weight/members.length;
}
for(const [guild,id] of Object.entries(seabirdSpecies))diets[guild]=specialists.seabirds[id];
diets.pinfish=specialists.reefSwaleFish.pinfish;
diets.sheepsheadMinnows=specialists.reefSwaleFish.killifish;
diets.bayScallops=specialists.benthicMollusks['bay-scallop'];
diets.coquinaClams=specialists.benthicMollusks['coquina-clam'];
diets.marshPeriwinkles=specialists.benthicMollusks['marsh-periwinkle'];
export function splitPreyCredits(eco){
 for(const [consumer,meals] of Object.entries(eco.mealCredits)){
  const fish=meals.reefSwaleFish;
  if(fish){
   const diet=diets[consumer];
   const share=(diet?.sheepsheadMinnows??0)/((diet?.pinfish??0)+(diet?.sheepsheadMinnows??0)||1);
   meals.pinfish={...fish,amount:fish.amount*(1-share)};
   if(share)meals.sheepsheadMinnows={...fish,amount:fish.amount*share};
   delete meals.reefSwaleFish;
  }
  const c=meals.benthicMollusks;
  if(!c)continue;
  const diet=diets[consumer],total=mollusks.reduce((sum,k)=>sum+(diet?.[k]??0),0);
  for(const k of mollusks)if(diet?.[k])meals[k]={...c,amount:c.amount*diet[k]/total};
  delete meals.benthicMollusks;
 }
}
const regional=Object.entries(diets).filter(([guild])=>guild!=='reefSwaleFish' && guild!=='seabirds' && guild!=='benthicMollusks');
// Passage meals are settled separately from resident feeding rates.
diets['gulf-menhaden']={phytoplankton:1,plankton:1};
diets.spot={clamWorms:1};
diets['atlantic-croaker']={clamWorms:1};
diets['cownose-ray']={bayScallops:1};
diets['spanish-mackerel']={baitfish:1};
diets['brief-squid']={baitfish:1};
diets['gulf-flounder']={baitfish:1};
diets.bluefish={baitfish:1};
// The same finite banks support deposit feeders and grass cutters.
// Partition the regional search effort. Actual cutters must reach a stem.
const leafShare=.085;
const bankDiet={benthicAlgae:(1-leafShare)*diets.fiddlerCrabs.benthicAlgae,
 wrack:(1-leafShare)*diets.fiddlerCrabs.wrack,swaleFloraVigor:leafShare};
const bankRation=eco=>eco?.origins&&eco.barrierWildlife?bankDiet:diets.fiddlerCrabs;
const foodAboveReserve=(stock,key)=>Math.max(0,stock-(key==='swaleFloraVigor'?.15:.02));
// Small subtidal grazers share the regional hermit biomass. Allocate
// a fraction of its search time to seagrass without adding more mouths.
const bladeShare=.06;
const mixedHermits={wrack:(1-bladeShare)*diets.hermitCrabs.wrack,
 benthicAlgae:(1-bladeShare)*diets.hermitCrabs.benthicAlgae,epiphytes:bladeShare};
const hermitDiet=eco=>eco?.origins&&eco.barrierWildlife?mixedHermits:diets.hermitCrabs;
// A grazer on a specific blade can only take the attached film.
// Individual choices still spend the existing regional guild ration.
const residents={'marsh-tree-crab':{swaleFloraVigor:1},'purple-marsh-crab':{swaleFloraVigor:1},[bayHermit.id]:bayHermit.diet,'arrow-shrimp':{epiphytes:1}};
export const dietFor=(guild,id)=>residents[id]??sketchDiets[guild]??barrierDiets[guild]??specialists[guild]?.[id]??diets[guild];
const edible=stock=>Math.max(0,stock-.02);
const gnatTurnover=.0005;
const flightTurnover={kelpFlies:.12,dragonlets:.32};
const shoreTurnover={swaleFloraVigor:.35,wrack:.44,benthicAlgae:.57};
const dietShare=(diet,key,x,total)=>diet[key]*(total>0 && key!=='tigerBeetles'?.05+.95*(1-diet.tigerBeetles)*x/total:1);
export {hourlyLocalMeal as hourlyFlightMeal};
function swashAccess(guild,key,x){
 if(guild==='ghostCrabs')return 1;
 if(key==='beachHoppers')return x/(x+.12);
 if(key==='moleCrabs')return x/(x+(guild==='shorebirds'?.015:.075));
 return 1;
}
export const acceptsPrey=(guild,source)=>!!(guild==='hermitCrabs'?mixedHermits:guild==='fiddlerCrabs'?bankDiet:diets[guild])?.[source] || (guild==='laughingGulls' && source==='baitfish');
export function bedMeal(guild,source){
 return !!bedMouths[guild] || ((isHunter(guild)||isSeabird(guild)) && acceptsPrey(guild,source));
}
// Partial canopy approximates the interface of blades and exposed sand.
// The predator can hide beside an opening. Prey retain their blade refuge.
export function meadowEdge(grass){
 const cover=Math.min(1,Math.max(0,(grass-.15)/.85));
 return 4*cover*(1-cover);
}
export const ambushAccess=grass=>1+.45*meadowEdge(grass);
// Visual hunters must first find an occupied stretch before spending time
// hunting in the trough. Approximate sparse encounters by Poisson occupancy
// at the survey density. An actual sighting already establishes presence.
export function troughEncounter(stock,count){
 return -Math.expm1(-count*edible(stock)/.98);
}
function preyAccess(guild,key,stock,grass,eco){
 const access=guild==='southernFlounder'?ambushAccess(grass):1;
 if(eco?.origins&&troughFish[key])return access*troughEncounter(stock,troughFish[key]);
 return access*exposure(guild,key,stock,grass);
}
function exposure(guild,key,stock,grass){
 if(key==='seagrassShrimp')return shrimpExposure(stock,grass,guild);
 if(key==='swimmingCrabs')return swimmerExposure(stock,grass);
 const x=edible(stock);
 if(key==='bayScallops')return bedExposure(grass)*x/(x+.06);
 if(key==='pinfish')return bedExposure(grass)*x/(x+.04);
 if(key==='sheepsheadMinnows')return x/(x+.04);
 if(isShoreCrab(key)||key==='ghostCrabs'||isMollusk(key))return x/(x+.06);
 return swashAccess(guild,key,x);
}
// Redirect part of a failed search to prey still available. The rest is
// lost probing poor habitat. Use the same shares for birds and pooled meals.
// Receding water exposes buried prey. The upper wrack stays accessible
// through an ordinary flood tide, but not when the berm is overtopped.
export function swashWindow(key,tide){
 const exposed=1-.9*Math.min(1,tide?.overwashRisk??0);
 if(key==='beachHoppers')return exposed;
 const rate=tide?.tideRateMPerHr??0;
 const flow=Math.sign(rate)*Math.max(0,Math.abs(rate)-.012);
 return exposed*(1-.46*Math.tanh(flow/.035));
}
export function sanderlingDiet(eco,sector,R=eco?.resources,N=eco?.guilds){
 return switchPrey(diets.shorebirds,.3,eco,sector,R,N);
}
export function drumDiet(eco,sector,R=eco?.resources,N=eco?.guilds){
 return switchPrey(diets.redDrum,.55,eco,sector,R,N,.025);
}
export function patrolDiet(guild,eco,sector,R,N){
 if(guild==='royalTerns')return ternDiet(eco,sector,R,N);
 if(guild==='laughingGulls')return gullDiet(eco,sector,R,N);
 if(guild==='rays'||guild==='coastalSharks'){
  // Reallocate part of an unsuccessful crab search to smaller benthic prey.
  const base=diets[guild];
  const crabs=(sector?eco?.foodAt?.('swimmingCrabs',sector):undefined)??N?.swimmingCrabs??eco?.guilds?.swimmingCrabs??1;
  const spare=.35*base.swimmingCrabs*Math.max(0,1-edible(crabs)/.25);
  if(!spare)return base;
  if(guild==='coastalSharks')return {swimmingCrabs:base.swimmingCrabs-spare,seagrassShrimp:base.seagrassShrimp+spare};
  return {...base,swimmingCrabs:base.swimmingCrabs-spare,
   seagrassShrimp:base.seagrassShrimp+.6*spare,bedWorms:base.bedWorms+.4*spare};
 }
 if(guild==='redDrum')return drumDiet(eco,sector,R,N);
 if(guild==='spottedSeatrout'){
  // Failed school searches free up some time to hunt around the bed.
  // Retain the cost of searching for missing secondary prey.
  const base=diets[guild];
  const stock=(sector?eco?.foodAt?.('baitfish',sector):undefined)??N?.baitfish??eco?.guilds?.baitfish??1;
  const effort=.6*base.baitfish*Math.max(0,1-edible(stock)/.35);
  if(!effort)return base;
  const scale=1+effort/(1-base.baitfish);
  return {baitfish:base.baitfish-effort,surfFish:base.surfFish*scale,
   pinfish:base.pinfish*scale,seagrassShrimp:base.seagrassShrimp*scale};
 }
 return diets[guild];
}
function switchPrey(base,effort,eco,sector,R,N,halfStock=.08){
 const weights={};
 let sum=0;
 for(const k in base){
  const stock=(sector?eco?.foodAt?.(k,sector):undefined)??R?.[k]??N?.[k]??1;
  const x=edible(stock);
  weights[k]=base[k]*x/(x+halfStock);
  sum+=weights[k];
 }
 if(!sum)return base;
 for(const k in base)weights[k]=(1-effort)*base[k]+effort*weights[k]/sum;
 return weights;
}
function aquaticTurnover(guild,key){
 if(guild==='baitfish')return schoolTurnover;
 if(guild==='surfFish')return .105;
 if(isHunter(guild))return hunterTurnover(guild);
 if(key==='plankton'||key==='phytoplankton')return .65;
 return key==='swaleLarvae'?.66:shoreTurnover[key]??.19;
}
// Redirect some search effort to the other aerial prey as one thins
// out. Keep scouting both, and still charge the actual encounter rate.
function dragonletShare(source,gnats,flies){
 const base=diets.dragonlets.sandGnats;
 const scarce=x=>Math.max(0,1-edible(x)/.12);
 const share=base+.65*((1-base)*scarce(flies)-base*scarce(gnats));
 return source==='sandGnats'?share:1-share;
}

export function hourlyLocalMeal(eco,guild,source,key,preyStage){
 const stock=guild==='swimmingCrabs' && blueOnlyPrey(source)?eco.foodAt('blue-crab',key):localStock(eco,guild,key);
 const adults=edible(stock),x=foodAboveReserve(localStock(eco,source,key),source)+(preyStage?localStock(eco,preyStage,key):0);
 if(guild==='moleCrabs'||guild==='shorebirds'||bedMeal(guild,source)){
  const grass=bedMouths[source]||guild==='southernFlounder'?eco.canopyAt(key):1;
  let access=preyAccess(guild,source,x+.02,grass,eco)*intertidalAccess(guild,eco.tide);
  if(guild==='shorebirds')access*=swashWindow(source,eco.tide);
  if(guild==='marshPeriwinkles' || (guild==='swimmingCrabs' && source==='marshPeriwinkles'))
   access*=marshAccess(eco,key,eco.tide,guild==='swimmingCrabs');
  if(source==='fiddlerCrabs')access*=fiddlerAccess(eco.tide);
  if(isResidentFish(guild))access*=feedingCapacity(guild,guild==='pinfish'?localStock(eco,'marineOxygen',key):eco.cycles.swaleDO);
  if(guild==='royalTerns')access*=ternVisibility(eco.cycles.waterTurbidity);
  if(isBivalve(guild))access*=filtrationCapacity(localStock(eco,'marineOxygen',key));
  const diet=guild==='shorebirds'?sanderlingDiet(eco,key):patrolDiet(guild,eco,key);
  return adults*aquaticTurnover(guild,source)*(diet[source]??0)*response(x)*access/PATCH_COUNT;
 }
 if(isDuneHunter(guild)){
  const access=source==='tigerBeetles'?x/(x+.17):isFlier(source)?x/(x+.35):1;
  return adults*.55*diets[guild][source]*response(x)*access*preyAccess(guild,source,x+.02,1)/PATCH_COUNT;
 }
 if(guild==='beachHoppers')return adults*.62*response(x)/PATCH_COUNT;
 if(guild==='ghostCrabs'){
  const diet=diets[guild];
  let total=0;
  for(const k in diet)if(k!=='tigerBeetles')total+=diet[k]*edible(localStock(eco,k,key));
  const access=source==='tigerBeetles'?x/(x+.17):1;
  return adults*(shoreTurnover[source]??.19)*dietShare(diet,source,x,total)*response(x)*access/PATCH_COUNT;
 }
 if(guild==='hermitCrabs'){
  const share=hermitDiet(eco)[source]??0;
  const access=source==='epiphytes'?bladeAccess(eco.canopyAt(key)):1;
  return adults*aquaticTurnover(guild,source)*share*response(x)*access/PATCH_COUNT;
 }
 const access=guild==='fiddlerCrabs'?fiddlerAccess(eco.tide,source):isFlier(source)?x/(x+.35):1;
 const share=guild==='fiddlerCrabs'?bankRation(eco)[source]??0:guild==='dragonlets'?dragonletShare(source,localStock(eco,'sandGnats',key),localStock(eco,'kelpFlies',key)):diets[guild][source]??0;
 return adults*(flightTurnover[guild]??shoreTurnover[source])*share*response(x)*access/PATCH_COUNT;
}

export const blueOnlyPrey=source=>source==='marshPeriwinkles'||source==='fiddlerCrabs';

// Only inhabited stretches spend their ration. Normalize the remaining
// prey and the resulting tissue gain separately, using the opening shares.
// A patch containing only speckled crabs has no marsh predator.
function absent(colonies,k,guild,source){
 const c=colonies.cells[k];
 return c?.weight===0 || (guild==='swimmingCrabs' && blueOnlyPrey(source) && c?.blueShare===0);
}
function vacantMealOffset(eco,guild,source,field,colonies,h,demand,settle,flows,channel){
 // Give a newly empty stretch a distinct prey balance while room remains.
 if(settle)for(const k of colonies.keys){
  if(!absent(colonies,k,guild,source) || field?.cells[k] || (field?.keys.length??0)+3>PATCH_COUNT/2)continue;
  trackHabitat(eco,source,k);
  field=eco.foodPatches[source];
 }
 const restCount=PATCH_COUNT-(field?.keys.length??0);
 const rest=(PATCH_COUNT-(field?.sum??0))/restCount;
 let emptyPooled=0;
 for(const k of colonies.keys)if(absent(colonies,k,guild,source) && !field?.cells[k])emptyPooled++;
 const pooled=demand*rest*(restCount-emptyPooled);
 let consumed=pooled/PATCH_COUNT;
 const meals=settle?{}:null;
 for(const k of field?.keys??[]){
  const cell=field.cells[k],ration=demand*cell.weight;
  const paid=settle?paidIntake(eco,source,k,h,ration,channel):Math.min(ration,cell[channel]?.paid??0);
  const meal=absent(colonies,k,guild,source)?0:ration-paid;
  consumed+=meal/PATCH_COUNT;
  if(settle)meals[k]=meal;
 }
 if(settle && field && consumed>0){
  // Regional credits are spent by feed() after the local offsets.
  // They reduce the debit proportionally across all remaining meals.
  const net=Math.max(0,consumed-(eco.mealCredits?.[guild]?.[source]?.amount??0));
  const mean=foodAboveReserve(localStock(eco,source),source);
  field.sum=0;
  for(const k of field.keys){
   const cell=field.cells[k];
   meals[k]/=consumed;
   if(mean>demand)cell.weight=(mean*cell.weight-net*meals[k])/(mean-net);
   field.sum+=cell.weight;
  }
  const routes=flows.unseenMeals??={};
  (routes[guild]??={})[source]={weights:meals,rest:pooled/(restCount*consumed)};
 }
 return Math.max(0,demand-consumed);
}

// The background debit normally scales every stretch by its share of the
// food. Restore the prepaid part only where the animal already took it.
const shoreFeeder=k=>k==='kelpFlies'||isShoreCrab(k)||k==='beachHoppers'||k==='ghostCrabs'||isDuneHunter(k);

export function localOffset(eco,guild,source,h,demand,settle,flows,channel=mealChannel(guild)){
 const field=eco.foodPatches?.[source];
 const colonies=finiteColony(guild) && eco.foodPatches?.[guild];
 // Keep the opening ration fixed while offsetting visible shore crab bites.
 // Restoring the food first would give a fully paid patch a second meal.
 const feedingFlat=(shoreFeeder(guild)||shoreFeeder(source)) && field?.keys.some(k=>field.cells[k][channel]?.paid>0);
 if(colonies && (feedingFlat || colonies.keys.some(k=>absent(colonies,k,guild,source)))){
  return vacantMealOffset(eco,guild,source,field,colonies,h,demand,settle,flows,channel);
 }
 if(!field)return 0;
 const mean=foodAboveReserve(localStock(eco,source),source);
 // Feeding already reduced the stock. Reconstruct the opening shares
 // before distributing background demand, including in nearly bare beds.
 const left=Math.max(1e-12,mean);
 let paid=0;
 for(const key of field.keys){
  const cell=field.cells[key];
  if(!cell[channel])continue;
  const local=demand*cell.weight;
  const used=settle?paidIntake(eco,source,key,h,local,channel):Math.min(local,cell[channel].paid);
  paid+=used/PATCH_COUNT;
  if(settle&&used>0){
   // The visible consumer already grew here. Route only the unobserved
   // share of each stretch's feeding when the regional step adds tissue.
   if(guild===source||isDuneHunter(guild)||guild==='beachHoppers'||guild==='ghostCrabs'||guild==='moleCrabs'||bedMouths[guild]||isHunter(guild)||isSeabird(guild)||guild==='shorebirds'||eco.migration?.[guild]){
    const routes=(flows.unseenMeals??={})[guild]??={};
    const pending=routes[source]??={weights:{}};
    pending.weights[key]=used;
   }
   cell.weight+=used/left;
  }
 }
 if(settle&&paid>0){
  const pending=flows.unseenMeals?.[guild]?.[source];
  const scale=left/(left+paid);
  const remaining=Math.max(1e-12,demand-paid);
  if(pending)pending.rest=(PATCH_COUNT-field.sum)/(PATCH_COUNT-field.keys.length)*scale*demand/remaining;
  field.sum=0;
  for(const key of field.keys){
   const cell=field.cells[key];
   cell.weight*=scale;
   if(pending)pending.weights[key]=Math.max(0,demand*cell.weight-(pending.weights[key]??0))/remaining;
   field.sum+=cell.weight;
  }
 }
 return paid;
}

export function hourlyNectar(eco,key){
 return edible(localStock(eco,'sandGnats',key))*gnatTurnover*response(localStock(eco,'dune.nectar',key))/PATCH_COUNT;
}

// Resolve the same flower patches as the bees. Only the accepted midpoint
// spends prepaid sips and updates patch shares. The caller debits the mean.
function gnatRate(eco,mouths,activity,h,settle){
 const field=eco.foodPatches['dune.nectar'],mean=eco.dunes.nectar;
 const adults=edible(eco.guilds.sandGnats);
 let total=0,remaining=PATCH_COUNT;
 function graze(key,stock,weight,share){
  const demand=weight*mouths*gnatTurnover*h*activity*response(stock);
  const paid=settle?paidIntake(eco,'dune.nectar',key,h,demand):
   Math.min(demand,key?field.cells[key].meal?.paid??0:0);
  const taken=Math.min(stock*nectarMass,demand-paid);
  total+=taken*share;
  if(settle)eco.onDuneFeeding?.('gnats',key,share,taken*share,paid*share);
  return Math.max(0,stock-taken/nectarMass);
 }
 for(const key of field.keys){
  const cell=field.cells[key];
  const weight=adults?edible(localStock(eco,'sandGnats',key))/adults:1;
  remaining-=weight;
  const left=graze(key,mean*cell.weight,weight,1/PATCH_COUNT);
  if(settle)cell.weight=left;
 }
 const count=PATCH_COUNT-field.keys.length;
 graze(null,mean*Math.max(0,PATCH_COUNT-field.sum)/count,Math.max(0,remaining)/count,count/PATCH_COUNT);
 if(settle){
  const next=mean-total/nectarMass;
  field.sum=0;
  for(const key of field.keys){
   const cell=field.cells[key];
   cell.weight=next>0?cell.weight/next:1;
   field.sum+=cell.weight;
  }
 }
 return mouths>0?total/(h*mouths*gnatTurnover):0;
}
export const availability=stock=>response(edible(stock))/response(.98);

export {bedExposure};
// Pinfish lose much of their advantage as soon as blades provide refuge.
// Big Lagoon experiments, https://www.int-res.com/articles/meps_oa/m393p037.pdf
export function shrimpCover(grass,guild){
 const blades=Math.max(0,grass-.15);
 return guild==='pinfish'?1-.55*blades/(blades+.12):bedExposure(grass);
}
export function shrimpExposure(stock,grass,guild){
 const x=edible(stock);
 return shrimpCover(grass,guild)*x/(x+.025+.09*Math.max(0,grass-.15));
}
export function swimmerExposure(stock,grass){
 const x=edible(stock);
 return bottomEncounter(x,.055*grass);
}
// Ghost crabs switch effort among strandline foods. Beetles are incidental
// encounters. Keep 5% of strandline search time for scouting sparse patches.
function feed(R,N,guild,diet,removed,eco,sector,h,settle,grass,flows,turbidity=0,swaleDO=eco?.cycles?.swaleDO??1){
 if(removed&&guild==='fiddlerCrabs')diet=bankRation(eco);
 if(removed&&guild==='hermitCrabs')diet=hermitDiet(eco);
 if(guild==='shorebirds')diet=sanderlingDiet(eco,sector,R,N);
 if(isSeabird(guild)||guild==='coastalSharks'||guild==='rays'||guild==='redDrum'||guild==='spottedSeatrout')diet=patrolDiet(guild,eco,sector,R,N);
 const capacity=guild==='pinfish'?feedingCapacity(guild,(sector?localStock(eco,'marineOxygen',sector):R.marineOxygen)??1)
  :guild==='sheepsheadMinnows'?feedingCapacity(guild,swaleDO):1;
 const credits=removed && eco?.mealCredits?.[guild];
 let intake=0, total=0;
 if(guild==='ghostCrabs')for(const key in diet)if(key!=='tigerBeetles')total+=diet[key]*edible((sector?localStock(eco,key,sector):R[key])??N[key]);
 for(const key in diet){
  const nectar=key==='dune.nectar';
  const stock=key==='swaleFloraVigor'?(flows?.swale??localStock(eco,key,sector)):
   nectar?(eco?localStock(eco,key,sector):R[key])??0:(sector?localStock(eco,key,sector):R[key])??N[key];
  const x=nectar?stock:foodAboveReserve(stock,key);
  const share=guild==='dragonlets'?dragonletShare(key,sector?localStock(eco,'sandGnats',sector):N.sandGnats,
   sector?localStock(eco,'kelpFlies',sector):N.kelpFlies):dietShare(diet,key,x,total);
  let rate=share*response(x)*capacity;
  if(guild==='hermitCrabs'&&key==='epiphytes')rate*=bladeAccess(grass);
  if(isFlier(key) && guild!=='ghostCrabs')rate*=x/(x+.35);
  if(guild==='dragonlets' && flows)rate*=flows.flightActivity;
  if((isDuneHunter(guild)||nectar) && flows)rate*=flows.duneActivity?.[guild]??1;
  // The active fraction estimates exposed beetles when individuals are unloaded.
  if(key==='tigerBeetles')rate*=x/(x+.17)*(flows?.duneActivity?.tigerBeetles??1);
  // Sparse hoppers can shelter beneath stranded vegetation between encounters.
  // Ghost crabs already reduce search effort in proportion to abundance.
  // Probing sanderlings can still reach shallow burrows in sparse beds.
  rate*=preyAccess(guild,key,stock,grass,eco);
  if(guild==='shorebirds')rate*=swashWindow(key,flows?.tide??eco?.tide);
  if(flows && (guild==='fiddlerCrabs'||key==='fiddlerCrabs'))rate*=fiddlerAccess(flows.tide,key);
  if(guild==='marshPeriwinkles' || (guild==='swimmingCrabs' && key==='marshPeriwinkles'))
   rate*=marshAccess(eco,sector,flows?.tide??eco?.tide,guild==='swimmingCrabs');
  if(isMollusk(guild))rate*=intertidalAccess(guild,flows?.tide??eco?.tide);
  if(guild==='royalTerns')rate*=ternVisibility(turbidity);
  if(key==='phytoplankton' && (isBivalve(guild)||guild==='benthicMollusks')){
   const oxygen=(sector?localStock(eco,'marineOxygen',sector):R.marineOxygen)??1;
   rate*=filtrationCapacity(oxygen);
  }
  if(removed){
   // Stocks are normalized indices with different turnover rates.
   // These sparse predators represent fewer mouths per stock unit.
   const turnover=isDuneHunter(guild)?.55:nectar?gnatTurnover:flightTurnover[guild]??(guild==='beachHoppers'?.62:aquaticTurnover(guild,key));
   const mouths=isDuneHunter(guild)||isFlier(guild)||isShoreCrab(guild)||isResidentFish(guild)||isMollusk(guild)||guild==='seagrassShrimp'||guild==='swimmingCrabs'||guild==='moleCrabs'||guild==='beachHoppers'||guild==='ghostCrabs'||guild==='baitfish'||isHunter(guild)||isSeabird(guild)||guild==='shorebirds'?edible(N[guild]):N[guild];
   // Old saves may still have a short-lived regional credit.
   if(nectar&&h>0&&eco?.foodPatches?.[key]&&!credits?.[key]){
    rate=gnatRate(eco,mouths,flows.duneActivity?.[guild]??1,h,settle);
   }
   if((isDuneHunter(guild)||flightTurnover[guild]||isShoreCrab(guild)||strandMouths[guild]||bedMeal(guild,key))&&h>0&&eco){
    const gross=h*mouths*rate*turnover;
    const paid=localOffset(eco,guild,key,h,gross,settle,flows);
    if(guild==='baitfish')flows.baitPaid=paid;
    if(isHunter(guild)&&paid>0){
     const totals=flows.hunterPaid??={};
     totals[guild]=(totals[guild]??0)+paid;
    }
    if(gross>0)rate*=Math.max(0,1-paid/gross);
   }
   const demand=mouths*rate*turnover;
   const credit=credits?.[key];
   if(credit && h>0){
    // Offset only the same predator-food pair. Both RK stages see the
    // same balance, but only the accepted midpoint spends it.
    const paid=Math.min(credit.amount,h*demand);
    if(demand>0)rate*=1-paid/(h*demand);
    if(settle){
     eco.energyFlow.replacedFeeding+=paid;
     credit.amount-=paid;
     credit.remaining-=h;
     if(credit.amount<=1e-14||credit.remaining<=0)delete credits[key];
    }
   }
   const meal=mouths*rate*turnover;
   if(nectar&&settle&&(!eco?.foodPatches?.[key]||credit))eco?.onDuneFeeding?.('gnats',null,1,h*meal,0);
   if(isDuneHunter(guild))(flows.duneMeals[guild]??={})[key]=meal;
   if(isDuneHunter(key))(flows.duneCatches[key]??={})[guild]=meal;
   if(isFlier(guild))(flows.flightMeals[guild]??={})[key]=meal;
   if(isFlier(key))(flows.flightCatches[key]??={})[guild]=meal;
   if(isShoreCrab(guild))(flows.shoreMeals[guild]??={})[key]=meal;
   if(isShoreCrab(key))(flows.shoreCatches[key]??={})[guild]=meal;
   if(isResidentFish(guild))(flows.fishMeals[guild]??={})[key]=meal;
   if(isResidentFish(key))(flows.fishCatches[key]??={})[guild]=meal;
   if(isBivalve(guild))flows.filtered+=meal;
   if(isMollusk(guild))(flows.molluskMeals[guild]??={})[key]=meal;
   if(isMollusk(key))(flows.molluskCatches[key]??={})[guild]=meal;
   if(guild==='seagrassShrimp')flows.shrimpMeals[key]=meal;
   if(key==='seagrassShrimp')flows.shrimpCatches[guild]=meal;
   if(guild==='swimmingCrabs')flows.swimmerMeals[key]=meal;
   if(key==='swimmingCrabs'){
    flows.swimmerCatches[guild]=meal;
    const field=eco?.foodPatches?.swimmingCrabs;
    if(settle && meal && field){
     (flows.swimmerMix??={})[guild]=crabMealMix(field,flows.unseenMeals?.[guild]?.swimmingCrabs);
    }
   }
   if(guild==='moleCrabs')flows.moleMeals[key]=meal;
   if(key==='moleCrabs')flows.moleCatches[guild]=meal;
   if(guild==='ghostCrabs')flows.crabMeals[key]=meal;
   if(guild==='beachHoppers')flows.hopperIntake+=meal;
   if(key==='beachHoppers')flows.hopperCatches[guild]=meal;
   if(guild==='baitfish')flows.baitIntake+=meal;
   if(isSeabird(guild)||guild==='shorebirds')(flows.birdMeals[guild]??={})[key]=meal;
   if(isHunter(key))(flows.hunterCatches[key]??={})[guild]=meal;
   if(isHunter(guild))(flows.hunterMeals[guild]??={})[key]=meal;
   removed[key]=(removed[key]??0)+meal;
  }
  intake+=rate;
 }
 return intake;
}

export function feedingRates(R,N,eco,h,settle=false,grass=eco?.cycles?.seagrassHealth??1,turbidity=eco?.cycles?.waterTurbidity??0,swaleDO=eco?.cycles?.swaleDO??1,flightActivity=1,duneActivity,tide=eco?.tide,swale=eco?.cycles?.swaleFloraVigor){
 const intake={},removed={},flows={tide,swale,duneActivity,duneMeals:{},duneCatches:{},flightActivity,flightMeals:{},flightCatches:{},shoreMeals:{},shoreCatches:{},fishMeals:{},fishCatches:{},molluskMeals:{},molluskCatches:{},shrimpMeals:{},shrimpCatches:{},swimmerMeals:{},swimmerCatches:{},moleMeals:{},moleCatches:{},crabMeals:{},hopperIntake:0,hopperCatches:{},filtered:0,baitIntake:0,hunterMeals:{},hunterCatches:{},birdMeals:{}};
 for(const [guild,diet] of regional)intake[guild]=feed(R,N,guild,diet,removed,eco,null,h,settle,grass,flows,turbidity,swaleDO);
 return {intake,removed,...flows};
}

export function foodSupply(eco,guild,id,sector,canopy){
 if(!eco)return 1;
 const diet=dietFor(guild,id);
 const resident=guild==='seagrassShrimp'||id==='bay-scallop'||id===bayHermit.id;
 const needsCover=resident||diet?.seagrassShrimp||diet?.bayScallops;
 const grass=needsCover && eco.cycles ? canopy??eco.canopyAt?.(sector)??localStock(eco,'seagrassHealth',sector)??1 : 1;
 const supply=feed(eco.resources,eco.guilds,guild,diet,null,eco,sector,0,false,grass,null,eco.cycles?.waterTurbidity)/response(.98);
 if(guild==='laughingGulls')return supply+gullCarrion(eco,sector);
 if(guild==='sandGnats')return .55+Math.min(.45,supply);
 if(resident)return supply*Math.min(1.08,.55+.45*grass);
 // Separate stage stocks already pay for background predation in advanceInsects.
 if(!isDuneHunter(guild)||!eco.insects)return supply;
 const prey=(guild==='racerunners'?localStock(eco,'sand-field-cricket.adults',sector):0)+localStock(eco,'sand-field-cricket.nymphs',sector)
  +localStock(eco,'marsh-conehead.nymphs',sector);
 return .9*supply+.1*response(prey)/response(.98);
}

const hiddenGhost=a=>a.guild==='ghostCrabs' && (a.alertStage===3||a.state==='burrowed'||a.burrowDepth>0);

export function canHunt(a,p,eco){
 if(hiddenGhost(a)||hiddenGhost(p))return false;
 if(a.speciesId==='brief-squid' && (p.len??0)*(p.sizeScale??1)>1.15*a.size)return false;
 if((p.guild==='kelpFlies'||p.guild==='sandGnats') && (p.state==='sheltering'||p.lifeStage==='juvenile'))return false;
 if(a.guild==='dragonlets' && (p.lifeStage==='juvenile'||p.state==='alighted'||p.state==='sheltering'))return false;
 if(isDuneHunter(a.guild)||a.guild==='ghostCrabs'){
  if(p.guild==='tigerBeetles' && (p.airborne||p.state==='wind-sheltering'||p.state==='resting'||p.state==='burrowed'))return false;
  if(a.guild!=='racerunners' && isFlier(p.guild) && p.y-a.y>(a.guild==='tigerBeetles'?.035:.12))return false;
 }
 const profile=predators[a.speciesId];
 if(profile&&(!p.guild||!fitsGape(a,p,profile)))return false;
 if(p.guild==='hermitCrabs' && shellProtection(p)>=1)return false;
 if(p.guild==='marshPeriwinkles' && a.speciesId==='speckled-crab')return false;
 if(p.guild==='fiddlerCrabs' && (a.speciesId==='speckled-crab'||p.alertStage===3||p.burrowDepth>0))return false;
 if((p.guild==='fiddlerCrabs' && p.state==='burrowed')||p.isPlaced||p.carried||p.alive===false)return false;
 if(p.kind && eco?.insects?.[p.kind])
  return (a.guild==='racerunners'||(a.guild==='tigerBeetles' && !p.adult)) && p.present && !p.sheltered && !p.hop && p.y>=p.bed && p.y-p.bed<.09 && localStock(eco,p.kind+(p.adult?'.adults':'.nymphs'),p.foodSector)>0;
 if(!p.guild || !a.guild)return true;
 const prey=p.guild==='benthicMollusks'?'bayScallops':p.guild;
 const stockKey=prey==='swimmingCrabs' && swimmingSpecies(p.speciesId)?p.speciesId:prey;
 const stage=youngStage(eco,p),key=p.foodSector??p.sectorKey;
 const stock=stage?eco.foodAt(stage,key):eco?.foodAt?.(stockKey,key)??eco?.guilds?.[prey]??1;
 const available=stock>(stage?0:.02);

 // Occasional live catches sit outside the open-water schooling ration.
 // A plunge feeder can only swallow a small enough shelled swimmer.
 if(a.guild==='royalTerns'&&sketchById.get(p.speciesId)?.swims)
  return available&&!p.ashore&&p.width*(p.sizeScale??1)<.175*a.len*(a.sizeScale??1);
 if(a.guild==='laughingGulls' && prey==='baitfish')return available && !!gullDiet(eco,p.foodSector??a.foodSector)?.baitfish;
 const route=gulfPassages[a.guild];
 const strike=route?.ambush??route?.pursuit;
 if(strike&&!(fishLength(p)<=2*a.size*(a.sizeScale??1)*strike.gape))return false;
 return available&&(!!dietFor(a.guild,a.speciesId)?.[prey]||!!route&&bottomFood(eco,route)?.prey===prey);
}
