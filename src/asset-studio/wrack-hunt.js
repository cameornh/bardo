import {advanceHabitat,habitatExposure,localStock,PATCH_COUNT,reserve,remainingLoss,takeStage} from './coastal-food.js';

// The fly nursery holds eggs and larvae together. Only the part in
// stranded weed is available to visiting, air-breathing predators.
const young='kelpFlies.young';
const cover=wrack=>Math.max(0,Math.min(1,wrack/.26));
const access=(stock,shelter)=>shelter*stock/(stock+.16);
export const nightActivity=hour=>Math.max(0,Math.min(1,.44+1.64*Math.cos(hour*Math.PI/12)));
export function wrackPrey(eco,key){
 if(!eco?.barrierWildlife||!eco.origins||!eco.flierBudgets?.kelpFlies)return 0;
 const shelter=cover(localStock(eco,'wrack',key)-reserve('wrack'));
 return access(localStock(eco,young,key),shelter);
}

// Open visitors carry their intake out of the census. Record the export
// against the immature stage only, leaving adult flight counts untouched.
function exportPrey(eco,amount,seen){
 if(!(amount>0))return;
 const b=eco.flierBudgets.kelpFlies;
 b.exports+=amount;
 if(b.audit?.nursery)b.audit.nursery.deaths+=amount;
 const ledger=b.wrackHunt??={observed:0,background:0};
 ledger[seen?'observed':'background']+=amount;
 eco.energyFlow.stageExported+=amount;
}

const interval=.1; // ecological hours shared by all hunters in a patch
const rate=.0036; // normalized biomass per ecological hour at full exposure
export function advanceWrackHunt(eco,h,hour){
 if(!eco.barrierWildlife||!eco.origins||!(h>0))return;
 const activity=nightActivity(hour);
 const supply=Math.max(0,eco.resources.wrack-reserve('wrack'));
 const habitat=habitatExposure(eco,[young],'wrack',weight=>cover(supply*weight));
 let exported=0;
 advanceHabitat(eco,[young],(row,key,share)=>{
  const exposed=access(row[0],habitat.values.get(key)??habitat.rest);
  const demand=h*rate*activity*exposed;
  const eaten=Math.min(row[0],remainingLoss(eco,young,key,h,demand,1,true));
  row[0]-=eaten;
  exported+=eaten*share;
 },null,['wrack']);
 exportPrey(eco,exported,false);
}

// A contact can advance at most six minutes of this patch's predation.
// Other mouths must share the same credit, even through save and restore.
export function takeWrackPrey(eco,key,hour){
 if(!key||eco?.foodPatches?.[young]?.cells[key]?.hunts?.paid)return 0;
 const demand=interval*rate*nightActivity(hour)*wrackPrey(eco,key);
 if(!(demand>0))return 0;
 const amount=takeStage(eco,young,key,demand/PATCH_COUNT,1,true,interval);
 exportPrey(eco,amount,true);
 return amount;
}
