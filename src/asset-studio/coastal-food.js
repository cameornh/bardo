import {wrackLoad} from './coastal-detritus.js';

// The regional index represents 128 equivalent stretches of coast. Keep at
// most half explicit, with the remainder pooled as open habitat. Each weight
// is a multiple of mean edible stock. Regional growth scales all shares.
export const PATCH_COUNT=128;
export const FAUNA_SECTOR_M=48;
const mixing={wrack:.12,plankton:1.4,benthicAlgae:.08,swaleLarvae:.16};
const edible=x=>Math.max(0,x-.02);
const background=f=>Math.max(0,(PATCH_COUNT-f.sum)/(PATCH_COUNT-f.keys.length));

export function localStock(eco,source,key){
 const regional=eco.resources[source];
 const f=eco.foodPatches?.[source];
 if(!key||!f)return regional;
 return .02+edible(regional)*(f.cells[key]?.weight??background(f));
}

function track(f,key,seed){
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
 const load=band==='gulf'?(wrackLoad(seed,start)+2*wrackLoad(seed,start+FAUNA_SECTOR_M/2)+wrackLoad(seed,start+FAUNA_SECTOR_M))/4:.5;
 cell={weight:background(f),left:band+':'+(i-1),right:band+':'+(i+1),load};
 f.sum+=cell.weight;
 f.keys.push(key);
 f.cells[key]=cell;
 return cell;
}

// Signed regional units. Change only this cell's absolute balance, then
// renormalize its neighbours so a meal cannot reduce their food as well.
export function changeFood(eco,source,key,delta){
 const before=edible(eco.resources[source]);
 if(!key||!delta||!Object.hasOwn(mixing,source))return 0;
 const f=eco.foodPatches[source]??={keys:[],cells:{},sum:0};
 // Retain the receiving neighbours of a new event even if no animals
 // have fed there yet. Sampling alone never creates a record.
 if(!f.cells[key]?.active){
  const [band,index]=key.split(':');
  track(f,band+':'+(Number(index)-1),eco.seed);
  track(f,band+':'+(Number(index)+1),eco.seed);
 }
 const target=track(f,key,eco.seed);
 target.active=true;
 const change=Math.max(-before*target.weight/PATCH_COUNT,Math.min(delta,4.98-before));
 if(!change)return 0;
 const after=before+change;
 f.sum=0;
 for(const k of f.keys){
  const c=f.cells[k];
  c.weight=after>0?Math.max(0,(before*c.weight+(c===target?change*PATCH_COUNT:0))/after):1;
  f.sum+=c.weight;
 }
 eco.resources[source]=.02+after;
 return change;
}

export function mixFood(eco,h,stranding){
 for(const source in eco.foodPatches){
  const f=eco.foodPatches[source],rest=background(f);
  const exchange=-Math.expm1(-mixing[source]*h);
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
