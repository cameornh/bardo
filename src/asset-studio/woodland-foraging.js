import {randomSequence} from './family.js';
import {nightFraction,solarGeometry} from './coastal-climate.js';
import {mealChannel,paidIntake} from './coastal-food.js';

// A woodland animal's range can include a strip of open beach. Sample
// the coastal use of a large home range, not a resident in every cell.
// Unresolved coastline integrates the same fraction of occupied strips.
export const rangeShare=.24;
export function woodlandAccess(seed,key){
 if(!key)return rangeShare;
 if(!key.startsWith('gulf:'))return 0;
 return Number(randomSequence(seed^Math.imul(Number(key.slice(5)),35281)^0xe97b6)()<rangeShare);
}
export const nightSearch=climate=>nightFraction(solarGeometry(climate).elevationDeg);

// The forest, where the rest of the diet comes from, is an open boundary.
// Follow exports by the parent species and brood stage. The individual
// condition tracer is a share of this transfer, never a second withdrawal.
export function woodlandMeal(b,stage,amount,visible){
 if(!(amount>0))return;
 const visits=b.woodland??={observed:{},background:{}};
 const row=visible?visits.observed:visits.background;
 row[stage]=(row[stage]??0)+amount;
}

// Search time multiplied by apparent target area. A mobile brood only
// stays vulnerable for the early downy fraction of the chick stage.
export function searchBrood(eco,b,key,h,share,source,stage,stock,effort){
 const hazard=.12*effort*(stage==='eggs'?1:.25);
 const demand=stock*-Math.expm1(-hazard*h/24);
 const amount=demand-paidIntake(eco,source,key,h,demand,mealChannel('raccoons'));
 woodlandMeal(b,stage,share*amount,false);
 b[stage+'Taken']+=share*amount;
 return amount;
}
