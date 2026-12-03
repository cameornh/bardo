import {wrackLoad} from './coastal-detritus.js';

// The regional index represents 128 equivalent stretches of coast. Keep at
// most half explicit, with the remainder pooled as open habitat. Each weight
// is a multiple of mean edible stock. Regional growth scales all shares.
export const PATCH_COUNT=128;
export const FAUNA_SECTOR_M=48;
const mixing={wrack:.12,plankton:1.4,benthicAlgae:.08,swaleLarvae:.16};
// Keep each pool's solver reserve inaccessible, including at local scale.
const reserves={detritusPool:.05,duneNutrients:.08,swaleNutrients:.08,duneFloraVigor:.15,swaleFloraVigor:.15};
// Prioritize fresh deposits over older pooled history even after long travel.
// Allocate receiving cells on events, so repeated integration cannot churn them.
const returns={
 wrack:['detritusPool','duneNutrients','swaleNutrients','duneFloraVigor','swaleFloraVigor'],
 detritusPool:['duneNutrients','swaleNutrients','duneFloraVigor','swaleFloraVigor'],
 duneNutrients:['swaleNutrients','duneFloraVigor','swaleFloraVigor']
};
const reserve=source=>reserves[source]??.02;
const edible=(x,source)=>Math.max(0,x-reserve(source));
function poolFor(eco,source){
 if(Object.hasOwn(eco.resources,source))return eco.resources;
 if(Object.hasOwn(eco.guilds,source))return eco.guilds;
 if(Object.hasOwn(reserves,source))return eco.cycles;
}
const background=f=>Math.max(0,(PATCH_COUNT-f.sum)/(PATCH_COUNT-f.keys.length));

export function localStock(eco,source,key){
 const regional=poolFor(eco,source)?.[source];
 const f=eco.foodPatches?.[source];
 if(!key||!f)return regional;
 return reserve(source)+edible(regional,source)*(f.cells[key]?.weight??background(f));
}

function track(f,key,seed,wrack=false){
 let cell=f.cells[key];
 if(cell)return cell;
 if(f.keys.length>=PATCH_COUNT/2){
  const old=f.keys.shift();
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
 return cell;
}

// Signed regional units. Change only this cell's absolute balance, then
// renormalize its neighbours so a meal cannot reduce their food as well.
export function changeFood(eco,source,key,delta){
 const pool=poolFor(eco,source);
 if(!key||!delta||!pool)return 0;
 const before=edible(pool[source],source);
 const limit=pool===eco.cycles?3.2:5;
 const wrack=source==='wrack';
 const f=eco.foodPatches[source]??={keys:[],cells:{},sum:0};
 // Retain the receiving neighbours of a new event even if no animals
 // have fed there yet. Sampling alone never creates a record.
 if(!f.cells[key]?.active){
  const [band,index]=key.split(':');
  track(f,band+':'+(Number(index)-1),eco.seed,wrack);
  track(f,band+':'+(Number(index)+1),eco.seed,wrack);
 }
 const target=track(f,key,eco.seed,wrack);
 target.active=true;
 const change=Math.max(-before*target.weight/PATCH_COUNT,Math.min(delta,limit-pool[source]));
 if(!change)return 0;
 for(const to of returns[source]??[]){
  const dest=eco.foodPatches[to]??={keys:[],cells:{},sum:0};
  track(dest,key,eco.seed);
 }
 const after=before+change;
 f.sum=0;
 for(const k of f.keys){
  const c=f.cells[k];
  c.weight=after>0?Math.max(0,(before*c.weight+(c===target?change*PATCH_COUNT:0))/after):1;
  f.sum+=c.weight;
 }
 pool[source]=reserve(source)+after;
 return change;
}

// The regional solver already paid for these fluxes. Distribute the
// incoming fraction according to its source, without adding it again.
// Iterate downstream first so a deposit cannot traverse the entire chain
// in one step. Unresolved shares remain in the regional remainder.
function route(eco,from,to,amount){
 const src=eco.foodPatches[from];
 if(!src || !(amount>0))return;
 const dest=eco.foodPatches[to]??={keys:[],cells:{},sum:0};
 const fraction=Math.min(1,amount/Math.max(1e-9,edible(eco.cycles[to],to)));
 for(const key of src.keys){
  if(!dest.cells[key] && dest.keys.length<PATCH_COUNT/2)track(dest,key,eco.seed);
 }
 const rest=background(src);
 dest.sum=0;
 for(const key of dest.keys){
  const c=dest.cells[key];
  c.weight+=fraction*((src.cells[key]?.weight??rest)-c.weight);
  dest.sum+=c.weight;
 }
}

export function mixFood(eco,h,flux){
 const stranding=flux.wrackStranding;
 route(eco,'duneNutrients','duneFloraVigor',h*flux.duneUptake);
 route(eco,'swaleNutrients','swaleFloraVigor',h*flux.swaleUptake);
 route(eco,'duneNutrients','swaleNutrients',h*flux.nutrientLeaching);
 route(eco,'detritusPool','duneNutrients',h*.52*flux.wrackMineralization);
 route(eco,'detritusPool','swaleNutrients',h*.22*flux.wrackMineralization);
 route(eco,'wrack','detritusPool',h*flux.wrackReturn);
 for(const source in eco.foodPatches){
  const f=eco.foodPatches[source],rest=background(f);
  const exchange=-Math.expm1(-(mixing[source]??(Object.hasOwn(reserves,source) ? .12 : .55))*h);
  const influx=source==='wrack'?Math.min(1,h*stranding/Math.max(1e-9,edible(eco.resources.wrack))):0;
  // Jacobi exchange along each coast. Unresolved neighbours draw from the
  // pooled remainder. Half the exchange is with regional habitat directly.
  let landings=0;
  for(const key of f.keys){
   const c=f.cells[key];
   const near=((f.cells[c.left]?.weight??rest)+(f.cells[c.right]?.weight??rest))*.5;
   c.next=c.weight+exchange*((near+1)*.5-c.weight);
   landings+=.2+1.6*c.load;
  }
  // Reserve the same average inflow for unresolved sectors. Normalize even
  // when every tracked sector happens to have a heavy landing.
  const norm=PATCH_COUNT/(landings+PATCH_COUNT-f.keys.length);
  f.sum=0;
  for(const key of f.keys){
   const c=f.cells[key];
   c.weight=c.next*(1-influx)+influx*norm*(.2+1.6*c.load);
   f.sum+=c.weight;
  }
 }
}
