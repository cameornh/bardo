import {wrackLoad} from './coastal-detritus.js';
import {referenceWeedShare,changeWrack,settleWrack} from './wrack-stock.js';

// The regional index represents 128 equivalent stretches of coast. Keep at
// most half explicit, with the remainder pooled as open habitat. Each weight
// is a multiple of mean edible stock. Regional growth scales all shares.
export const PATCH_COUNT=128;
export const FAUNA_SECTOR_M=48;
export const feedingResponse=x=>x/(.82+x);
const mixing={marshScrapes:0,grassWounds:0,wrack:.12,plankton:1.4,phytoplankton:1.6,marineNutrients:1.8,marineOxygen:2,microbes:.16,dissolvedOrganics:1.15,protozoa:.74,meiofauna:.035,sedimentFood:.04,bedWorms:.025,bedDiatoms:.012,sandAmphipods:.035,grassCeriths:.018,brittleStars:.012,ribbonWorms:.028,ghostShrimp:.012,clamWorms:.024,grassIsopods:.045,variegatedUrchins:.009,seaCucumbers:.006,horseshoeCrabs:.032,gulfPipefish:.16,epiphytes:.035,seagrassHealth:.006,benthicAlgae:.08,swaleLarvae:.16};
// Keep each pool's solver reserve inaccessible, including at local scale.
const reserves={marshScrapes:0,grassWounds:0,seagrassHealth:.15,detritusPool:.05,duneNutrients:.08,swaleNutrients:.08,duneFloraVigor:.15,swaleFloraVigor:.15};
// Keep the downstream habitat of a landing available for recycling.
// Allocate receiving cells on events, so repeated integration cannot churn them.
const returns={
 plankton:['baitfish','sedimentFood'],
 benthicAlgae:['fiddlerCrabs','hermitCrabs','detritusPool'],
 epiphytes:['hermitCrabs','detritusPool'],
 swaleLarvae:['sandGnats','dragonlets','sheepsheadMinnows','swaleNutrients'],
 sandGnats:['dragonlets','detritusPool'],
 kelpFlies:['dragonlets','detritusPool'],
 dragonlets:['detritusPool'],
 wrack:['kelpFlies','fiddlerCrabs','hermitCrabs','beachHoppers','ghostCrabs','detritusPool','duneNutrients','swaleNutrients','duneFloraVigor','swaleFloraVigor'],
 detritusPool:['sedimentFood','duneNutrients','swaleNutrients','duneFloraVigor','swaleFloraVigor'],
 duneNutrients:['swaleNutrients','duneFloraVigor','swaleFloraVigor']
};
const stages=new Map();
// A cohort can have several interchangeable foods with different futures.
// Keep the original field as the mixed remainder, including old deposits.
// Each extra lot uses its own ordinary spatial weights and transport.
const mixtures=new Map();
export function stageMixture(source,id,names){
 const parts=[source,...stageKeys(id,names,mixing[source],[])];
 mixtures.set(source,{id,parts});
 for(const key of parts)stages.get(key).lots=id;
 return parts;
}
export function stageKeys(id,names,exchange,drivers){
 const keys=names.map(name=>{
  const key=id+'.'+name;
  stages.set(key,{id,name});
  mixing[key]=exchange;
  return key;
 });
 // Reserve the new event's location in dependent cohorts even when older
 // observations have filled their caches. Background steps never evict it.
 for(const driver of drivers)(returns[driver]??=[]).push(...keys);
 return keys;
}
// Uncollected remains stay where the animal died, with no protected floor.
export const carrionBins=Array.from({length:4},(_,i)=>'shoreCarrion'+i);
for(const k of carrionBins){reserves[k]=0;mixing[k]=0;}
export const reserve=source=>reserves[source]??(stages.has(source)?0:.02);
const edible=(x,source)=>Math.max(0,x-reserve(source));
function poolFor(eco,source){
 if(carrionBins.includes(source))return eco.carrionBudget;
 const stage=stages.get(source);
 if(stage){
  const {id}=stage;
  if(stage.lots&&eco[stage.lots])return eco[stage.lots];
  if(id==='baitfish')return eco.baitfishBudget;
  if(eco.hunterBudgets?.[id]?.young)return eco.hunterBudgets[id];
  if(id==='seedBank'||(source==='dune.seeds' && eco.seedBank))return eco.seedBank;
  if(id==='coachwhipNest'||(source==='dune.snakes' && eco.coachwhipNest))return eco.coachwhipNest;
  if(id==='spiderBrood'||(source==='dune.spiders' && eco.spiderBrood))return eco.spiderBrood;
  if(id==='mouseBurrow'||(source==='dune.mice' && eco.mouseBurrow))return eco.mouseBurrow;
  if(id==='groundNest')return eco.groundNest;
  if(id==='beeNest'||(source==='dune.bees' && eco.beeNest))return eco.beeNest;
  if(id==='dune')return eco.dunes;
  return eco.flierBudgets?.[id]??eco.seabirdBudgets?.[id]??eco.insects[id]??eco.drifters[id];
 }
 if(Object.hasOwn(eco.resources,source))return eco.resources;
 if(Object.hasOwn(eco.guilds,source))return eco.guilds;
 if(Object.hasOwn(reserves,source))return eco.cycles;
}
const background=f=>Math.max(0,(PATCH_COUNT-f.sum)/(PATCH_COUNT-f.keys.length));

export function localStock(eco,source,key){
 const mix=mixtures.get(source);
 if(mix&&eco[mix.id]){
  let total=0;
  for(const part of mix.parts)total+=localComponent(eco,part,key);
  return total;
 }
 return localComponent(eco,source,key);
}
export function localComponent(eco,source,key){
 const regional=poolFor(eco,source)?.[stages.get(source)?.name??source];
 const f=eco.foodPatches?.[source];
 if(!key||!f)return regional;
 const floor=reserve(source);
 return floor+Math.max(0,regional-floor)*(f.cells[key]?.weight??background(f));
}

// Pool the stretch whose loss would least change local food availability.
// The deviation from pooled habitat fades through normal integration, even
// while a stretch is unloaded. Keep adjacent exchange and outstanding meals
// resolved, and carry the landing's importance into its receiving pools.
function poolIndex(f,protectedKeys,driver,candidate){
 const rest=background(f),upstream=driver?background(driver):0;
 // Rank simultaneous landings against the same opening stock. In a tie
 // keep the same stretches regardless of which end of the coast loaded first.
 let best=candidate?.gain??Infinity,index=-1,tie=candidate?.key;
 for(let i=0;i<f.keys.length;i++){
  const key=f.keys[i];
  if(protectedKeys?.includes(key))continue;
  const c=f.cells[key];
  const adjacent=Math.max(Math.abs((f.cells[c.left]?.weight??rest)-rest),
                          Math.abs((f.cells[c.right]?.weight??rest)-rest));
  const incoming=Math.abs((driver?.cells[key]?.weight??upstream)-upstream);
  const paid=c.meal?.paid||localChannels.some(channel=>c[channel]?.paid)||c.paid||c.hunts?.paid||c.beetleHunts?.paid||c.anoleHunts?.paid||c.songbirdHunts?.paid||c.mouseHunts?.paid||c.buckeyeVisits?.paid;
  if(candidate && paid)continue;
  const score=candidate?Math.abs(c.weight-candidate.base)
   :(paid?PATCH_COUNT:0)+Math.max(Math.abs(c.weight-rest),.25*adjacent,incoming);
  if(score<best-1e-12 || (candidate && Math.abs(score-best)<=1e-12 && key<tie)){best=score;index=i;tie=key;}
 }
 return index;
}

const ordered=Symbol('food cells in accounting order');
function orderedCells(field){
 if(!field[ordered])Object.defineProperty(field,ordered,{value:field.keys.map(key=>field.cells[key])});
 return field[ordered];
}
// The worker publishes cells and their ordered keys together. Reconnect a
// locally warmed solver cache before the UI resumes ownership after an edit.
export function refreshFoodCellOrder(eco){
 for(const f of Object.values(eco.foodPatches??{})){
  if(f[ordered])f[ordered].splice(0,f[ordered].length,...f.keys.map(key=>f.cells[key]));
 }
}
function track(f,key,seed,wrack=false,protectedKeys,driver){
 let cell=f.cells[key];
 if(cell)return cell;
 if(f.keys.length>=PATCH_COUNT/2){
  const i=poolIndex(f,protectedKeys,driver);
  const [old]=f.keys.splice(i,1);
  f[ordered]?.splice(i,1);
  f.sum-=f.cells[old].weight;
  delete f.cells[old];
 }
 const [band,index]=key.split(':'),i=Number(index);
 // Integrate the same landing field used to draw Gulf rafts over 48 m.
 const start=i*FAUNA_SECTOR_M;
 const load=wrack && band==='gulf'?(wrackLoad(seed,start)+2*wrackLoad(seed,start+FAUNA_SECTOR_M/2)+wrackLoad(seed,start+FAUNA_SECTOR_M))/4:.5;
 cell={weight:background(f),left:band+':'+(i-1),right:band+':'+(i+1),load};
 f.sum+=cell.weight;
 f.keys.push(key);
 f.cells[key]=cell;
 f[ordered]?.push(cell);
 return cell;
}

// A moving representative carries its share of the source population.
// Both weights use the same regional mean, so no regional flux is due.
export const finiteColony=guild=>guild==='racerunners'||guild==='tigerBeetles'||guild==='dragonlets'||guild==='kelpFlies'||guild==='sandGnats'||guild==='royalTerns'||guild==='laughingGulls'||guild==='shorebirds'||guild==='coastalSharks'||guild==='rays'||guild==='southernFlounder'||guild==='spottedSeatrout'||guild==='redDrum'||guild==='surfFish'||guild==='baitfish'||guild==='pinfish'||guild==='sheepsheadMinnows'||guild==='marshPeriwinkles'||guild==='hermitCrabs'||guild==='fiddlerCrabs'||guild==='beachHoppers'||guild==='ghostCrabs'||guild==='moleCrabs'||guild==='coquinaClams'||guild==='bayScallops'||guild==='seagrassShrimp'||guild==='swimmingCrabs';

// Resolve two species inside each swimming-crab cell. Regional background
// turnover scales both shares together. Only a named event changes the mix.
// Unvisited Gulf beds start at the generated 3:2 ratio, bays have blue crabs.
export const swimmingSpecies=id=>id==='blue-crab'||id==='speckled-crab';
function crabShare(cell,key,id){
 const blue=cell?.blueShare??(key?.startsWith('bay:')?1:.6);
 return id==='blue-crab'?blue:1-blue;
}
// Use the accepted hunting distribution before another predator changes
// the patch weights. Untracked stretches remain in the pooled remainder.
export function crabMealMix(field,pending){
 let blue=0,speckled=0;
 for(const key of field.keys){
  const cell=field.cells[key];
  const fraction=(pending?.weights[key]??cell.weight)/PATCH_COUNT;
  const share=crabShare(cell,key,'blue-crab');
  blue+=fraction*share;
  speckled+=fraction*(1-share);
 }
 return {blue,speckled};
}
function adjustShare(cell,key,id,total,delta){
 const next=total+delta;
 const amount=total*crabShare(cell,key,id)+delta;
 const share=next<=0||amount<=1e-13*next?0:Math.min(1,amount/next);
 cell.blueShare=id==='blue-crab'?share:1-share;
}
export function crabStock(eco,id,key){
 const cell=eco.foodPatches.swimmingCrabs?.cells[key];
 return .02+edible(localStock(eco,'swimmingCrabs',key),'swimmingCrabs')*crabShare(cell,key,id);
}

// The regional solver already credited these recruits. Give the receiving
// stretch their share from the unresolved coast without increasing the mean.
export function assignRecruit(eco,guild,key,mass){
 const mean=edible(eco.guilds[guild],guild);
 if(!(mean>0 && mass>0))return false;
 const f=eco.foodPatches[guild]??={keys:[],cells:{},sum:0};
 const dest=track(f,key,eco.seed);
 const weight=mass/mean;
 if(weight>PATCH_COUNT-f.sum)return false;
 dest.weight+=weight;
 f.sum+=weight;
 return true;
}

export function relocateResident(eco,guild,from,to,count,id){
 const mean=edible(localStock(eco,guild),guild);
 if(!mean || from===to || !(count>=1))return 0;
 const f=eco.foodPatches[guild]??={keys:[],cells:{},sum:0};
 const ends=[from,to];
 const source=track(f,from,eco.seed,false,ends),dest=track(f,to,eco.seed,false,ends);
 const named=guild==='swimmingCrabs' && swimmingSpecies(id);
 const share=source.weight*(named?crabShare(source,from,id):1)/count;
 if(!share)return 0;
 if(named){
  adjustShare(source,from,id,source.weight,-share);
  adjustShare(dest,to,id,dest.weight,share);
 }
 source.weight-=share;
 dest.weight+=share;
 return share*mean/PATCH_COUNT;
}

// The fraction travels with the tissue. Eviction returns a cell's two
// constituents to unresolved habitat. New cells sample that remainder,
// including when several landings compete for the last slot.
function pooledWeed(field,regional){
 if(!field||regional<=0||regional>=1)return regional;
 let weight=PATCH_COUNT,weed=regional*PATCH_COUNT;
 for(const key of field.keys){
  const c=field.cells[key];
  if(c.weedShare==null)continue;
  weight-=c.weight;
  weed-=c.weight*c.weedShare;
 }
 return weight>1e-12?Math.max(0,Math.min(1,weed/weight)):regional;
}
export function openingWrack(eco){
 const stock=edible(eco.resources.wrack,'wrack');
 const share=stock>0?Math.min(1,eco.origins.rafts.stranded/stock):referenceWeedShare;
 return {stock,share,pooled:pooledWeed(eco.foodPatches.wrack,share)};
}
const weedPart=(id,mixed)=>id==='sargassum-wrack'?1:id==='seagrass-wrack'?0:mixed;
const component=(id,share)=>id==='sargassum-wrack'?share:id==='seagrass-wrack'?1-share:1;
function mixShare(stock,share,change,part){
 if(stock+change<=0)return 0;
 return Math.max(0,Math.min(1,(stock*share+change*part)/(stock+change)));
}

// Inspection, contact and carrying are read-only until the actual transfer.
export function wrackSupply(eco,key,id){
 const amount=edible(eco.foodAt('wrack',key),'wrack');
 if(!eco.origins||!id||!amount)return amount;
 const weed=eco.origins.rafts.stranded,mean=edible(eco.resources.wrack,'wrack');
 const f=eco.foodPatches?.wrack;
 const share=weed<=0?0:weed>=mean?1:!key?weed/mean:f?.cells[key]?.weedShare??pooledWeed(f,weed/mean);
 return amount*component(id,share);
}

// Transfer in local units, even at the regional capacity. Two independent
// changeFood calls could lose a source record on eviction or count a landing.
export function relocateWrack(eco,from,to,amount,id){
 if(!from||!to||from===to||!Number.isFinite(amount)||amount<=0)return 0;
 const mean=edible(eco.resources.wrack,'wrack');
 if(!mean||!wrackSupply(eco,from,id))return 0;
 const f=eco.foodPatches.wrack??={keys:[],cells:{},sum:0};
 finishLandings(f,eco.seed);
 const ends=[from,to];
 const source=track(f,from,eco.seed,true,ends),dest=track(f,to,eco.seed,true,ends);
 let share=Math.min(source.weight,amount/mean);
 if(eco.origins){
  const {pooled}=openingWrack(eco);
  const src=source.weedShare??pooled,dst=dest.weedShare??pooled;
  share=Math.min(share,source.weight*component(id,src));
  if(!share)return 0;
  const carried=weedPart(id,src);
  source.weedShare=mixShare(source.weight,src,-share,carried);
  dest.weedShare=mixShare(dest.weight,dst,share,carried);
 }
 source.weight-=share;
 dest.weight+=share;
 for(const name of returns.wrack){
  const field=eco.foodPatches[name]??={keys:[],cells:{},sum:0};
  track(field,to,eco.seed,false,ends,f);
 }
 eco.shoreBudget.relocated+=share*mean/PATCH_COUNT;
 return share*mean;
}

// A shoreline loss resolves the surrounding wrack supply even when no
// visible scavenger has taken the first bite there yet.
export function trackHabitat(eco,source,key){
 const wrack=source==='wrack';
 const f=eco.foodPatches[source]??={keys:[],cells:{},sum:0};
 if(wrack)finishLandings(f,eco.seed);
 const existing=f.cells[key];
 if(existing?.active)return existing;
 // Retain the receiving neighbours of a new event even if no animals
 // have fed there yet. Sampling alone never creates a record.
 if(!f.cells[key]?.active){
  const [band,index]=key.split(':');
  const group=[band+':'+(Number(index)-1),band+':'+(Number(index)+1),key];
  for(const k of group)track(f,k,eco.seed,wrack,group);
 }
 const target=track(f,key,eco.seed,wrack);
 target.active=true;
 return target;
}

// Do not feed one deposit's pooled overflow into the next landing during
// the same instant. Unresolved mass stays in the regional remainder until
// exchange. A withdrawal or relocation ends this batch immediately.
function landingCell(eco,key,before,amount){
 const f=eco.foodPatches.wrack??={keys:[],cells:{},sum:0};
 f.openingStock??=before*background(f);
 const base=before>0?f.openingStock/before:0;
 if(!f.cells[key] && f.keys.length>=PATCH_COUNT/2){
  const index=poolIndex(f,null,null,{key,base,gain:amount*PATCH_COUNT/Math.max(before,1e-12)});
  if(index<0)return null;
  const [old]=f.keys.splice(index,1);
  f[ordered]?.splice(index,1);
  f.sum-=f.cells[old].weight;
  delete f.cells[old];
 }
 const existing=f.cells[key];
 const cell=existing??track(f,key,eco.seed,true);
 if(!existing && before>0){
  f.sum-=cell.weight;
  cell.weight=Math.min(base,Math.max(0,PATCH_COUNT-f.sum));
  f.sum+=cell.weight;
 }
 cell.landed=true;
 cell.active=true;
 return cell;
}

// Give the strongest landings first choice of any remaining slots for
// diffusion. Neighbour samples must never evict an actual landing.
function finishLandings(f,seed){
 if(f?.openingStock==null)return;
 delete f.openingStock;
 const pending=f.keys.filter(k=>f.cells[k].landed);
 pending.sort((a,b)=>Math.round(f.cells[b].weight*1e12)-Math.round(f.cells[a].weight*1e12)||(a<b?-1:a>b?1:0));
 for(const k of pending){
  const c=f.cells[k];
  delete c.landed;
  if(f.keys.length<PATCH_COUNT/2)track(f,c.left,seed,true);
  if(f.keys.length<PATCH_COUNT/2)track(f,c.right,seed,true);
 }
}

// Signed regional units. Change only this cell's absolute balance, then
// renormalize its neighbours so a meal cannot reduce their food as well.
export function changeFood(eco,source,key,delta,id,loss){
 const mix=mixtures.get(source);
 if(delta<0&&key&&mix&&eco[mix.id]){
  const stock=localStock(eco,source,key);
  if(!stock)return 0;
  // Eating samples the local mix. Keep a common appetite credit even
  // where every last grain belongs to an identified lot.
  trackHabitat(eco,source,key);
  let taken=0;
  for(const part of mix.parts){
   const amount=localComponent(eco,part,key);
   if(amount>0)taken+=changeComponent(eco,part,key,delta*amount/stock);
  }
  return taken;
 }
 return changeComponent(eco,source,key,delta,id,loss);
}
export function changeComponent(eco,source,key,delta,id,loss){
 const pool=poolFor(eco,source);
 if(!key||!delta||!pool)return 0;
 const name=stages.get(source)?.name??source;
 const before=edible(pool[name],source);
 const limit=pool===eco.cycles?3.2:5;
 const landing=source==='wrack' && delta>0;
 if(landing && pool[name]>=limit)return 0;
 const target=landing?landingCell(eco,key,before,Math.min(delta,limit-pool[name])):trackHabitat(eco,source,key);
 const f=eco.foodPatches[source];
 const named=source==='swimmingCrabs' && swimmingSpecies(id);
 const total=before*(target?.weight??0)/PATCH_COUNT;
 const wrack=source==='wrack'&&eco.origins;
 const local=wrack?((total?target?.weedShare:undefined)??openingWrack(eco).pooled):0;
 const fraction=named?crabShare(target,key,id):wrack?component(id,local):1;
 const change=Math.max(-total*fraction,Math.min(delta,limit-pool[name]));
 if(named && change)adjustShare(target,key,id,total,change);
 if(!change)return 0;
 if(wrack){
  const share=weedPart(id,local);
  if(target)target.weedShare=mixShare(total,local,change,share);
  changeWrack(eco.origins.rafts,before,change,share,loss);
 }
 if(target)for(const to of returns[source]??[]){
  const dest=eco.foodPatches[to]??={keys:[],cells:{},sum:0};
  if(!dest.cells[key])track(dest,key,eco.seed,false,undefined,f);
 }
 const after=before+change;
 // Keep the same summation order. No other cell reads the partial sum.
 const cells=orderedCells(f),localChange=change*PATCH_COUNT;
 let sum=0;
 for(let i=0;i<cells.length;i++){
  const c=cells[i];
  c.weight=after>0?Math.max(0,(before*c.weight+(c===target?localChange:0))/after):1;
  sum+=c.weight;
 }
 f.sum=sum;
 pool[name]=reserve(source)+after;
 return change;
}

// The regional solver already paid for these fluxes. Distribute the
// incoming fraction according to its source, without adding it again.
// Iterate downstream first so a deposit cannot traverse the entire chain
// in one step. Unresolved shares remain in the regional remainder.
function route(eco,from,to,amount,pending){
 if(!(amount>0))return;
 // Uniform arrivals still dilute an earlier localized deposit in this cohort.
 const src=eco.foodPatches[from]??(carrionBins.includes(to)&&eco.foodPatches[to]?{keys:[],cells:{},sum:0}:null);
 if(!src)return;
 const dest=eco.foodPatches[to]??={keys:[],cells:{},sum:0};
 const fraction=Math.min(1,amount/Math.max(1e-9,edible(poolFor(eco,to)[to],to)));
 for(const key of src.keys){
  if(!dest.cells[key] && dest.keys.length<PATCH_COUNT/2)track(dest,key,eco.seed);
 }
 const rest=background(src);
 dest.sum=0;
 for(const key of dest.keys){
  const c=dest.cells[key];
  const weight=pending?(pending.weights[key]??pending.rest):(src.cells[key]?.weight??rest);
  // Wrack can sustain survivors, but cannot found a population.
  if(!finiteColony(to) || c.weight>0)c.weight+=fraction*(weight-c.weight);
  dest.sum+=c.weight;
 }
}

export {route as routeFood};

// Bidirectional exchange from the opening census. Each edge receives half
// the departing animals, including edges into unresolved habitat. The
// remainder represents at least as many stretches as the resolved coast,
// so even two open edges per cell cannot exhaust it. Never move a new
// arrival twice or allow a shortcut between resolved non-neighbours.
export function moveForagers(eco,h,walkers){
 const fields=eco.foodPatches;
 function stock(source,key){
  const f=fields[source],mean=edible(poolFor(eco,source)[source],source);
  return f?mean*(f.cells[key]?.weight??background(f)):mean;
 }
 for(const [source,mobile] of walkers){
  const f=fields[source];
  if(!f?.keys.length)continue;
  const rate=h*mixing[source];
  const leaving=(key,weight)=>weight*-Math.expm1(-rate*mobile(stock,key));
  const rest=leaving(null,background(f));
  for(const key of f.keys){
   const c=f.cells[key];
   c.next=leaving(key,c.weight);
  }
  f.sum=0;
  for(const key of f.keys){
   const c=f.cells[key];
   c.weight+=.5*((f.cells[c.left]?.next??rest)+(f.cells[c.right]?.next??rest))-c.next;
   f.sum+=c.weight;
  }
 }
}

export function mixFood(eco,h,flux,opening,walkers){
 const stranding=flux.wrackStranding;
 finishLandings(eco.foodPatches.wrack,eco.seed);
 let wrack;
 if(opening){
  const f=eco.foodPatches.wrack;
  let afterMeals=opening.pooled;
  if(f)for(const key of f.keys){
   const c=f.cells[key];
   c.weedShare??=opening.pooled;
   afterMeals+=c.weight*(c.weedShare-opening.pooled)/PATCH_COUNT;
  }
  wrack=settleWrack(eco.origins.rafts,opening.stock,afterMeals,h,flux,opening.overflow);
 }
 route(eco,'detritusPool','sedimentFood',h*flux.washedOut);
 route(eco,'duneNutrients','duneFloraVigor',h*flux.duneUptake);
 route(eco,'swaleNutrients','swaleFloraVigor',h*flux.swaleUptake);
 route(eco,'duneNutrients','swaleNutrients',h*flux.nutrientLeaching);
 route(eco,'detritusPool','duneNutrients',h*.52*flux.wrackMineralization);
 route(eco,'detritusPool','swaleNutrients',h*.22*flux.wrackMineralization);
 // A strike transfers tissue and waste at the catch site. Only spread
 // the part of regional feeding that visible hunters have yet to claim.
 for(const guild in flux.hunters){
  const q=flux.hunters[guild];
  for(const prey in q.meals){
   const pending=flux.unseenMeals?.[guild]?.[prey],amount=h*q.meals[prey];
   route(eco,prey,guild,amount*q.yield,pending);
   route(eco,prey,'sedimentFood',amount*(1-q.yield)*q.retained,pending);
  }
  route(eco,guild,'sedimentFood',h*q.mortality*q.retained,q.unseenLoss);
 }
 for(const k in flux.birds){
  // Only redistribute accepted deposits. Visible catches already paid into
  // their own stretch, and brood losses stay with the nesting population.
  const q=flux.birds[k],{retained,guano}=q;
  route(eco,k,'detritusPool',retained*h*q.litterRate,q.unseenLoss);
  route(eco,k,'sedimentFood',h*q.submergedRate,q.unseenLoss);
  if(q.feeding>0)for(const prey in q.meals){
   const share=q.meals[prey]/q.feeding,pending=flux.unseenMeals?.[k]?.[prey];
   route(eco,prey,k,h*q.meals[prey]*q.yield,pending);
   route(eco,prey,'duneNutrients',share*guano,pending);
   route(eco,prey,'detritusPool',share*(h*q.waste-guano)*retained,pending);
  }
 }
 // Route predator growth and litter from the unpaid share of each catch.
 // Process the beetles as prey before adding their own new tissue.
 for(const k of ['racerunners','ghostCrabs','tigerBeetles']){
  const q=k==='ghostCrabs'?flux.crabs:flux.dune[k];
  if(k!=='ghostCrabs')route(eco,k,'detritusPool',h*q.mortality*q.retained,q.unseenLoss);
  for(const prey in q.meals){
   const pending=flux.unseenMeals?.[k]?.[prey];
   const tissue=q.tissue?.[prey]??q.meals[prey]*q.yield;
   route(eco,prey,k,h*tissue,pending);
   route(eco,prey,'detritusPool',h*(q.meals[prey]*(1-q.feedingCost)-tissue)*(q.retained??1),pending);
  }
 }
 route(eco,'ghostCrabs','detritusPool',h*flux.crabs.litterRate*flux.crabs.retained,flux.crabs.unseenLoss);
 route(eco,'ghostCrabs','sedimentFood',h*flux.crabs.submergedRate*flux.crabs.bedRetained,flux.crabs.unseenLoss);
 route(eco,'swimmingCrabs','sedimentFood',h*flux.swimmers.mortality,flux.swimmers.unseenLoss);
 // Return waste where each unpaid meal was taken. A visible strike
 // has already deposited its share. Exported waste cannot move sediment.
 for(const prey in flux.swimmers.meals){
  const q=flux.swimmers;
  route(eco,prey,'sedimentFood',h*q.meals[prey]*(1-q.yield-q.feedingCost)*(q.retained??1),flux.unseenMeals?.swimmingCrabs?.[prey]);
 }
 for(const key in flux.swimmers.meals)route(eco,key,'swimmingCrabs',h*flux.swimmers.meals[key]*flux.swimmers.yield,flux.unseenMeals?.swimmingCrabs?.[key]);
 const school=flux.unseenMeals?.baitfish?.plankton;
 route(eco,'plankton','baitfish',h*flux.bait.feeding*flux.bait.yield,school);
 if(eco.resources.sedimentFood<5)route(eco,'plankton','sedimentFood',h*flux.bait.waste,school);
 route(eco,'baitfish','sedimentFood',h*flux.bait.mortality,flux.bait.unseenLoss);
 const minnows=flux.fish.sheepsheadMinnows;
 const unseen=flux.unseenMeals?.sheepsheadMinnows?.swaleLarvae;
 route(eco,'swaleLarvae','sheepsheadMinnows',h*minnows.meals.swaleLarvae*minnows.yield,unseen);
 // A saturated swale exports excess waste. Excluding paid meals from
 // its spatial weights would create a deficit where none was retained.
 if(eco.cycles.swaleNutrients<3.2)route(eco,'swaleLarvae','swaleNutrients',h*minnows.waste,unseen);
 route(eco,'sheepsheadMinnows','swaleNutrients',h*minnows.mortality,minnows.unseenLoss);
 for(const guild of ['pinfish','bayScallops','coquinaClams','marshPeriwinkles']){
  const q=guild==='pinfish'?flux.fish.pinfish:flux.shellfish[guild];
  const dissolved=guild==='pinfish'?.5*q.waste:0;
  const retained=q.retained??1;
  route(eco,guild,'sedimentFood',h*q.mortality*retained,q.unseenLoss);
  if(guild!=='pinfish'){
   // Deposits follow unpaid filtration. Local meals already deposited at capture.
   const source=guild==='marshPeriwinkles'?'benthicAlgae':'phytoplankton';
   route(eco,source,'sedimentFood',h*q.waste*retained,flux.unseenMeals?.[guild]?.[source]);
  }else route(eco,guild,'sedimentFood',h*(q.waste-dissolved));
  route(eco,guild,'marineNutrients',h*dissolved);
  for(const key in q.meals)route(eco,key,guild,h*q.meals[key]*q.yield,flux.unseenMeals?.[guild]?.[key]);
 }
 const shrimp=flux.shrimp;
 route(eco,'seagrassShrimp','sedimentFood',h*shrimp.mortality,shrimp.unseenLoss);
 route(eco,'seagrassShrimp','sedimentFood',h*(shrimp.waste-shrimp.dissolved));
 route(eco,'seagrassShrimp','marineNutrients',h*shrimp.dissolved);
 for(const key in shrimp.meals)route(eco,key,'seagrassShrimp',h*shrimp.meals[key]*shrimp.yield,flux.unseenMeals?.seagrassShrimp?.[key]);
 for(const k in flux.flight.rates){
  const q=flux.flight.rates[k];
  const kept=q.retained??1;
  route(eco,k,'detritusPool',h*(q.mortality-q.youngMortality)*kept,q.unseenLoss);
  const nurseryWaste=q.nurseryIntake*(1-q.nurseryYield-q.feedingCost);
  route(eco,k+'.young','detritusPool',h*(nurseryWaste+q.youngMortality)*kept);
  for(const key in q.meals){
   const pending=flux.unseenMeals?.[k]?.[key];
   route(eco,key,k,h*q.meals[key]*q.yield,pending);
   route(eco,key,'detritusPool',h*q.meals[key]*(1-q.yield-q.feedingCost)*kept,pending);
  }
 }
 for(const k in flux.intertidal){
  const crab=flux.intertidal[k];
  route(eco,k,'detritusPool',h*crab.litterRate*(crab.retained??1),crab.unseenLoss);
  route(eco,k,'sedimentFood',h*crab.submergedRate*(crab.bedRetained??1),crab.unseenLoss);
  for(const key in crab.meals){
   const pending=flux.unseenMeals?.[k]?.[key],amount=h*crab.meals[key];
   route(eco,key,k,amount*crab.yield,pending);
   route(eco,key,'detritusPool',amount*(1-crab.yield-crab.feedingCost)*crab.retained,pending);
  }
 }
 route(eco,'moleCrabs','sedimentFood',h*flux.moles.mortality,flux.moles.unseenLoss);
 route(eco,'moleCrabs','sedimentFood',h*flux.moles.waste);
 for(const key in flux.moles.meals)route(eco,key,'moleCrabs',h*flux.moles.meals[key]*flux.moles.yield,flux.unseenMeals?.moleCrabs?.[key]);
 route(eco,'beachHoppers','detritusPool',h*flux.hoppers.litterRate*flux.hoppers.retained,flux.hoppers.unseenLoss);
 route(eco,'beachHoppers','sedimentFood',h*flux.hoppers.submergedRate*flux.hoppers.bedRetained,flux.hoppers.unseenLoss);
 route(eco,'wrack','detritusPool',h*flux.fragmentation*flux.hoppers.retained);
 route(eco,'wrack','detritusPool',h*flux.grazerWaste*flux.hoppers.retained,flux.unseenMeals?.beachHoppers?.wrack);
 route(eco,'wrack','beachHoppers',h*flux.hoppers.assimilation,flux.unseenMeals?.beachHoppers?.wrack);
 // Use food conditions before mixing any of the fields. Insertion order
 // depends on which patch was disturbed first.
 if(walkers)moveForagers(eco,h,walkers);
 for(const source in eco.foodPatches){
  if(walkers?.has(source))continue;
  const f=eco.foodPatches[source],rest=background(f);
  // Population-only trials have a regional shelf but no individual schools.
  const needDonor=source==='royalTerns'||source==='laughingGulls'||source==='shorebirds'||source==='coastalSharks'||source==='rays'||source==='southernFlounder'||source==='spottedSeatrout'||source==='redDrum'||source==='baitfish'||source==='surfFish'?eco.individualExchange:finiteColony(source);
  const exchange=-Math.expm1(-(mixing[source]??(Object.hasOwn(reserves,source) ? .12 : .55))*h);
  const mix=source==='wrack'&&wrack;
  const influx=source==='wrack'?mix?.influx??Math.min(1,h*stranding/Math.max(1e-9,edible(eco.resources.wrack))):0;
  // Jacobi exchange along each coast. Unresolved neighbours draw from the
  // pooled remainder. Half the exchange is with regional habitat directly.
  let landings=0;
  for(const key of f.keys){
   const c=f.cells[key];
   const near=((f.cells[c.left]?.weight??rest)+(f.cells[c.right]?.weight??rest))*.5;
   // Background mixing represents redistribution within occupied habitat.
   // Founding an extinct colony requires an actual migrant.
   // With an attached swarm, adult flights already move their own mass.
   if((source==='sandGnats'||source==='kelpFlies'||source==='dragonlets'||source==='tigerBeetles'||source==='racerunners') && eco.individualExchange)c.next=c.weight;
   else c.next=needDonor && !c.weight ? 0 : c.weight+exchange*((near+1)*.5-c.weight);
   if(mix){
    // Diffuse component amounts, not concentrations, on the same stencil.
    const a=f.cells[c.left],b=f.cells[c.right],pool=rest*opening.pooled;
    const nearWeed=((a?a.weight*a.weedShare:pool)+(b?b.weight*b.weedShare:pool))*.5;
    const weed=c.weight*c.weedShare;
    c.nextWeed=weed+exchange*((nearWeed+mix.resident)*.5-weed);
   }
   landings+=.2+1.6*c.load;
  }
  // Population-only runs have no individual rosters. Found an empty bed
  // only from a tracked, occupied neighbour. Read opening weights so arrivals
  // cannot travel a second stretch during this step.
  if(source==='swimmingCrabs' && !eco.individualExchange){
   for(const key of f.keys){
    const c=f.cells[key];
    if(c.weight>0)continue;
    let incoming=0,blue=0;
    for(const k of [c.left,c.right]){
     const donor=f.cells[k];
     if(!donor?.weight)continue;
     const moved=Math.min(donor.next,.25*exchange*donor.weight);
     donor.next-=moved;
     incoming+=moved;
     blue+=moved*crabShare(donor,k,'blue-crab');
    }
    if(incoming){c.next=incoming;c.blueShare=blue/incoming;}
   }
  }
  // Reserve the same average inflow for unresolved sectors. Normalize even
  // when every tracked sector happens to have a heavy landing.
  const norm=PATCH_COUNT/(landings+PATCH_COUNT-f.keys.length);
  f.sum=0;
  for(const key of f.keys){
   const c=f.cells[key];
   const added=influx*norm*(.2+1.6*c.load);
   c.weight=c.next*(1-influx)+added;
   if(mix)c.weedShare=c.weight?Math.min(1,(c.nextWeed*(1-influx)+added*mix.arrivalShare)/c.weight):0;
   f.sum+=c.weight;
  }
 }
}

// Run each life cycle on disjoint stretches and the untracked remainder.
// The weighted mean replaces the regional calculation. Running both would
// charge the same food twice. Group writes avoid renormalizing per bite.
function habitatKeys(eco,sources,drivers){
 const fields=eco.foodPatches,keys=new Set();
 // Resolve recent observed losses first, then food gradients and older history.
 for(const source of sources){
  const f=fields[source];
  if(f&&(source==='swaleLarvae'||source==='sandAmphipods'))for(const k of f.keys){
   if((f.cells[k].surfaceHunt?.paid||f.cells[k].dabbling?.paid||f.cells[k].sifting?.paid||f.cells[k].diving?.paid)&&keys.size<PATCH_COUNT/2)keys.add(k);
  }
  if(f && (stages.has(source)||carrionBins.includes(source)))for(const k of f.keys)if((f.cells[k].meal?.paid||f.cells[k].ghostMeal?.paid||f.cells[k].gullMeal?.paid||f.cells[k].eggLoss?.paid||f.cells[k].chickLoss?.paid||f.cells[k].paid||f.cells[k].hunts?.paid||f.cells[k].beetleHunts?.paid||f.cells[k].anoleHunts?.paid||f.cells[k].songbirdHunts?.paid||f.cells[k].mouseHunts?.paid||f.cells[k].buckeyeVisits?.paid) && keys.size<PATCH_COUNT/2)keys.add(k);
 }
 for(const source of sources){
  const f=fields[source];
  if(f)for(const k of f.keys)if(keys.size<PATCH_COUNT/2)keys.add(k);
 }
 // Read-only food gradients may distinguish nests even if neither adults
 // nor eggs have yet been observed there. Never rewrite the prey fields.
 if(drivers)for(const source of drivers){
  const f=fields[source];
  if(f)for(const k of f.keys)if(keys.size<PATCH_COUNT/2)keys.add(k);
 }
 return keys;
}

// Weight local nursery conditions by the distribution of each life stage.
// Use the same bounded set and pooled remainder as the subsequent settlement.
export function habitatExposure(eco,sources,driver,response){
 const keys=habitatKeys(eco,sources,[driver]),field=eco.foodPatches[driver];
 const rest=response(field?background(field):1);
 const values=new Map();
 for(const key of keys)values.set(key,response(field?.cells[key]?.weight??(field?background(field):1)));
 const means=sources.map(source=>{
  const f=eco.foodPatches[source],bg=f?background(f):1;
  let mean=rest;
  for(const [key,value] of values)mean+=(value-rest)*(f?.cells[key]?.weight??bg)/PATCH_COUNT;
  return Math.max(0,Math.min(1,mean));
 });
 return {means,values,rest};
}

// Exchange adult shares across each resolved boundary once, using opening
// densities. Egg banks and short-ranging nymphs stay in their own 48 m patch.
// An unresolved coastline cannot supply an unlimited stream of founders.
export function exchangeAdults(keys,adults,rate,quality){
 if(!keys.size || !adults.mean || !rate)return;
 const cells=adults.f.cells;
 for(const key of keys){
  const c=cells[key];
  if(c)c.next=c.weight;
 }
 for(const key of keys){
  const c=cells[key];
  if(!c || !keys.has(c.right))continue;
  const right=cells[c.right];
  if(!right)continue;
  const moved=rate*(c.weight*quality(c.right)-right.weight*quality(key));
  c.next-=moved;
  right.next+=moved;
 }
 for(const key of keys)if(cells[key])cells[key].weight=cells[key].next;
}

export function advanceHabitat(eco,sources,step,prepare,drivers){
 const fields=eco.foodPatches,keys=habitatKeys(eco,sources,drivers);
 const columns=sources.map(source=>{
  const pool=poolFor(eco,source),name=stages.get(source)?.name??source;
  const floor=reserve(source),mean=edible(pool[name],source);
  if(!keys.size)return {pool,name,floor,rest:mean};
  const f=fields[source]??={keys:[],cells:{},sum:0};
  // Never evict a deposit in one resource just to sample another. At
  // capacity integrate unselected cells as part of the pooled remainder.
  for(const k of keys)if(!f.cells[k] && f.keys.length<PATCH_COUNT/2)track(f,k,eco.seed);
  const bg=background(f);
  let left=PATCH_COUNT;
  for(const k of keys)left-=f.cells[k]?.weight??bg;
  const rest=mean*Math.max(0,left)/(PATCH_COUNT-keys.size);
  return {pool,name,floor,mean,f,bg,rest,sum:0};
 });
 prepare?.(keys,columns);
 const row=[];
 for(const key of keys){
  for(let i=0;i<columns.length;i++){
   const c=columns[i];
   row[i]=c.floor+c.mean*(c.f.cells[key]?.weight??c.bg);
  }
  step(row,key,1/PATCH_COUNT);
  for(let i=0;i<columns.length;i++){
   const c=columns[i],cell=c.f.cells[key];
   const stock=Math.max(0,row[i]-c.floor);
   if(cell)cell.weight=stock;
   c.sum+=stock;
  }
 }
 const share=(PATCH_COUNT-keys.size)/PATCH_COUNT;
 for(let i=0;i<columns.length;i++)row[i]=columns[i].floor+columns[i].rest;
 step(row,null,share);
 for(let i=0;i<columns.length;i++){
  const {pool,name,floor,f,sum}=columns[i];
  const mean=Math.max(0,row[i]-floor)*share+(sum??0)/PATCH_COUNT;
  pool[name]=floor+mean;
  if(!f)continue;
  f.sum=0;
  const c=columns[i];
  for(const key of f.keys){
   const cell=f.cells[key];
   if(!keys.has(key)){
    const relative=c.rest>0?cell.weight*c.mean/c.rest:1;
    cell.weight=relative*Math.max(0,row[i]-floor);
   }
   cell.weight=mean>0?cell.weight/mean:1;
   f.sum+=cell.weight;
  }
 }
}

// A local meal reduces appetite independently of hazards such as drying.
// Wrack is shared by flies and both shore crabs. Preserve the original
// flier field in snapshots and keep each grazer's prepayment independent.
const channels={raccoons:'raccoonMeal',racerunners:'racerunnerMeal',tigerBeetles:'tigerBeetleMeal',baitfish:'baitMeal',beachHoppers:'hopperMeal',ghostCrabs:'ghostMeal',fiddlerCrabs:'fiddlerMeal',
 hermitCrabs:'hermitMeal',moleCrabs:'moleMeal',shorebirds:'sanderlingMeal',laughingGulls:'gullMeal',
 sheepsheadMinnows:'minnowMeal',royalTerns:'ternMeal',snowyPlovers:'snowyPloverMeal',wilsonsPlovers:'ploverMeal',oystercatchers:'oystercatcherMeal',snowyEgrets:'egretMeal',greatBlueHerons:'heronMeal',leastTerns:'leastTernMeal',blackSkimmers:'skimmerMeal',willets:'willetMeal',ruddyTurnstones:'turnstoneMeal',semipalmatedPlovers:'semipalmatedMeal',
 pinfish:'pinfishMeal',bayScallops:'scallopMeal',coquinaClams:'coquinaMeal',marshPeriwinkles:'periwinkleMeal',
 seagrassShrimp:'shrimpMeal',swimmingCrabs:'swimmerMeal',redDrum:'drumMeal',
 spottedSeatrout:'troutMeal',southernFlounder:'flounderMeal',surfFish:'surfMeal',
 rays:'rayMeal',coastalSharks:'sharkMeal','cownose-ray':'cownoseMeal','spanish-mackerel':'mackerelMeal','gulf-flounder':'gulfFlounderMeal',bluefish:'bluefishMeal','brief-squid':'squidMeal',
 'gulf-menhaden':'menhadenMeal','striped-mullet':'mulletMeal',spot:'spotMeal','atlantic-croaker':'croakerMeal'};
const lossChannels=['residentLoss','baitLoss','hunterLoss','bedLoss','birdLoss','eggLoss','chickLoss'];
const localChannels=[...Object.values(channels),...lossChannels,'squidCatch','surfaceHunt','dabbling','sifting','diving','rooting','sieving','bankRasp','bankShred'];
export const mealChannel=guild=>channels[guild]??'meal';
export function creditMeal(eco,source,key,amount,remaining=.25,channel='meal'){
 const f=eco.foodPatches[source]??={keys:[],cells:{},sum:0};
 const cell=track(f,key,eco.seed);
 const meal=cell[channel]??={paid:0,remaining};
 meal.paid+=amount*PATCH_COUNT;
}
export function paidIntake(eco,source,key,h,demand,channel='meal'){
 const cell=key && eco.foodPatches[source].cells[key];
 if(!cell?.[channel])return 0;
 const meal=cell[channel], paid=Math.min(meal.paid,demand);
 meal.paid-=paid;
 meal.remaining-=h;
 if(meal.remaining<=0||meal.paid<=0)delete cell[channel];
 if(lossChannels.includes(channel))eco.energyFlow.replacedMortality+=paid/PATCH_COUNT;
 else eco.energyFlow.replacedFeeding+=paid/PATCH_COUNT;
 return paid;
}

// The original hunt channel is stored as "hunts" in existing saves.
function huntChannel(hunter){
 if(hunter==='buckeyes')return 'buckeyeVisits';
 if(hunter==='songbird')return 'songbirdHunts';
 if(hunter==='anole')return 'anoleHunts';
 if(hunter==='beetle')return 'beetleHunts';
 if(hunter==='mouse')return 'mouseHunts';
 return hunter?'hunts':null;
}

// A real capture or fatal stranding substitutes for the matching modeled
// hazard in that sector and stage only. Default to a quarter hour.
export function takeStage(eco,source,key,amount,units,separateHunt=false,hours=.25){
 const taken=-changeFood(eco,source,key,-amount/units)*units;
 if(taken>0){
  const stock=eco.foodPatches[source].cells[key];
  const channel=huntChannel(separateHunt);
  const cell=channel?(stock[channel]??={}):stock;
  cell.paid=(cell.paid??0)+taken*PATCH_COUNT/units;
  cell.remaining=hours;
 }
 return taken;
}
export function remainingLoss(eco,source,key,h,demand,units,separateHunt=false){
 const stock=key && eco.foodPatches[source]?.cells[key];
 const channel=huntChannel(separateHunt);
 const cell=channel?stock?.[channel]:stock;
 if(!cell?.paid)return demand;
 const paid=Math.min(cell.paid,demand);
 cell.remaining-=h;
 // Repeated minute-sized steps can leave a rounding residue at expiry.
 cell.paid=cell.remaining>1e-12?cell.paid-paid:0;
 const metric=eco.drifters[stages.get(source).id]?'replacedStranding':'replacedFeeding';
 eco.energyFlow[metric]+=paid*units/PATCH_COUNT;
 return demand-paid;
}

// Background mortality and unassimilated prey use the same local capacity
// as observed carcasses, with separate counters for these modeled fluxes.
export function recycleStage(eco,litter,debris,share){
 const returned=Math.min(debris,Math.max(0,3.2-litter));
 eco.energyFlow.stageRecycled+=share*returned;
 eco.shoreBudget.stageReturns+=share*returned;
 eco.energyFlow.stageExported+=share*(debris-returned);
 return litter+returned;
}
