// A tracer inside one live raider's gut and energy stores, in adult
// condition units. Never deposit these fractions into the food web again:
// recordNestRaid already settled the normalized regional biomass.
export function eatRaidMeal(a,amount){
 const t=a.raidFood??={input:0,gut:0,reserve:0,digestion:0,maintenance:0,care:0,breeding:0,shared:0,overflow:0};
 // Some of a meal is usable immediately. Only the remainder can be digested.
 const direct=Math.min(amount*.35,Math.max(0,1-a.energy));
 const stored=Math.min(amount-direct,Math.max(0,1-(a.satiation??0)));
 a.satiation=(a.satiation??0)+stored;
 a.energy+=direct;
 t.input+=amount;t.gut+=stored;t.reserve+=direct;t.overflow+=amount-direct-stored;
}

// All food in a store is mixed. Follow the same fraction as the real
// withdrawal, including caps and the order used by advanceReserves.
function draw(t,key,stock,amount){
 const used=stock>0?t[key]*Math.min(1,Math.max(0,amount)/stock):0;
 t[key]-=used;
 return used;
}

export function digestRaidFood(a,before,after){
 const t=a.raidFood;
 const energy=before[1],gut=before[2];
 // A manual change of hunger can lower the effective gut contents.
 if(gut<t.gut){t.overflow+=t.gut-gut;t.gut=gut;}
 const digested=Math.max(0,gut-after[1]);
 const tagged=draw(t,'gut',gut,digested);
 const gained=Math.min(.88*digested,Math.max(0,1-energy));
 const available=energy+gained;
 const retained=digested>0?tagged*(gained/digested):0;
 t.reserve+=retained;
 t.digestion+=.12*tagged;
 t.overflow+=Math.max(0,.88*tagged-retained);
 t.maintenance+=draw(t,'reserve',available,available-after[0]);
}

export function spendRaidFood(a,amount,purpose){
 const t=a.raidFood;
 if(!t||!(amount>0))return;
 t[purpose]+=purpose==='shared'?draw(t,'gut',a.satiation,amount):draw(t,'reserve',a.energy,amount);
}

export function raidFoodError(t){
 return t.input-t.gut-t.reserve-t.digestion-t.maintenance-t.care-t.breeding-t.shared-t.overflow;
}
