// Two constituents of the same edible stock. Sargassum comes out of the
// drifting rafts, the remainder is grass. The inaccessible solver reserve
// contains neither. Units are the shore budget's normalized tissue units.
const clamp=x=>Math.max(0,Math.min(1,x));
export const referenceWeedShare=.8;

export function openWrackBudget(rafts,stock){
 rafts.stranded=Math.max(0,Math.min(stock,rafts.stranded??stock*referenceWeedShare));
 rafts.wrackBudget={opening:rafts.stranded,landed:0,deposits:0,meals:0,burned:0,grazed:0,
  fragmented:0,remobilized:0,overflow:0};
}

// Saved regional history already contains stranded tissue. Open the new
// accounting window there without rerunning landings or paying them twice.
export function restoreWrackBudget(state){
 const rafts=state.origins?.rafts;
 if(rafts&&!rafts.wrackBudget)openWrackBudget(rafts,Math.max(0,state.resources.wrack-.02));
}

export function wrackError(rafts){
 const b=rafts.wrackBudget;
 return rafts.stranded-(b.opening+b.landed+b.deposits-b.meals-b.burned-b.grazed-b.fragmented-b.remobilized-b.overflow);
}

// The same nonselective bite removes both constituents in local proportion.
// An unidentified deposit keeps the existing mix. A known one dilutes it.
export function changeWrack(rafts,stock,change,share,loss='meals'){
 const weed=change*share;
 if(change>0)rafts.wrackBudget.deposits+=weed;
 else rafts.wrackBudget[loss]-=weed;
 rafts.stranded=Math.max(0,Math.min(stock+change,rafts.stranded+weed));
}

// Background consumers have already redistributed the patch weights by
// their actual intake, allowing for prepaid bites and vacant colonies.
// Derive the mix of their meals from the surviving stock. Fragmentation
// and washout then draw proportionally. In a bare sector this interval's
// arrivals can cover any excess loss. Overflow exports the final mixture.
export function settleWrack(rafts,opening,afterMeals,h,q,overflow){
 const b=rafts.wrackBudget;
 const landed=h*q.offshore,incoming=h*q.wrackStranding;
 const grazing=h*q.wrackGrazed,fragmented=h*q.fragmentation,washed=h*q.remobilized;
 const eaten=Math.min(opening,grazing),left=opening-eaten;
 const eatenWeed=Math.min(eaten,rafts.stranded,Math.max(0,rafts.stranded-left*afterMeals));
 const remaining=grazing-eaten+fragmented+washed;
 const arrivalShare=incoming>0?landed/incoming:0;
 const resident=left>0?clamp((rafts.stranded-eatenWeed)/left):0;
 const lossShare=remaining>0?arrivalShare+(resident-arrivalShare)*Math.min(1,left/remaining):0;
 const surviving=Math.max(0,left-remaining);
 const fresh=Math.max(0,incoming-Math.max(0,remaining-left));
 const stock=surviving+fresh;
 const influx=stock>0?fresh/stock:0;
 const share=resident*(1-influx)+arrivalShare*influx;
 b.landed+=landed;
 b.grazed+=eatenWeed+(grazing-eaten)*lossShare;
 b.fragmented+=fragmented*lossShare;
 b.remobilized+=washed*lossShare;
 b.overflow+=overflow*share;
 rafts.stranded=Math.max(0,stock-overflow)*share;
 return {influx,arrivalShare,resident};
}
