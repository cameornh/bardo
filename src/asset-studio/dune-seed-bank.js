import {stageMixture,localComponent,changeComponent} from './coastal-food.js';

const sat=x=>Math.max(0,Math.min(1,x));
// Array order in each store is mixed, ready grass, ready vine, dormant
// grass and dormant vine. The last two have no counterparts in ripe fruit.
// These are distinct stocks. Aggregate views never enter the solver again.
const stages=['Oats','Vine','Cold','Hard'];
const group=(key,n=4)=>stageMixture(key,'seedLots',
 stages.slice(0,n).map(s=>key.split('.')[1]+s));

export function linkSeedLots(eco,saved,{groups}){
 if(!('origins' in eco))return;
 const lots=eco.seedLots=saved?.seedLots?eco.seedLots:{};
 for(const parts of groups){
  const [house,name]=parts[0].split('.');
  const stock=house==='seedBank'||name==='seeds'?eco.seedBank:eco.dunes;
  const keys=parts.map(k=>k.split('.')[1]);
  for(const k of keys)lots[k]??=k===name?stock[name]:0;
  Object.defineProperty(stock,name,{enumerable:true,configurable:true,
   get(){
    let total=0;
    for(const k of keys)total+=lots[k];
    return total;
   },
   set(value){
    const total=this[name];
    if(!total)lots[name]=value;
    else for(const k of keys)lots[k]*=value/total;
   }
  });
 }
}

// Register the extra columns only on the living coast. No reordering
// of existing food, cover or predator slots.
export function seedColumns(sources){
 const fruit=group('dune.fruit',2),loose=group('dune.seeds'),
  carried=group('seedBank.carried'),buried=group('seedBank.buried');
 const groups=[fruit,loose,carried,buried];
 for(const parts of groups)sources.push(...parts.slice(1));
 const indices=parts=>parts.map(k=>sources.indexOf(k));
 return {groups,fruit:indices(fruit),loose:indices(loose),buried:indices(buried),carried:indices(carried)};
}

export function sumLots(row,columns){
 let total=0;
 for(const i of columns)total+=row[i];
 return total;
}

// A visible mouse has already eaten its portion. Move additional whole
// seeds with their provenance and stage, returning any rejected surplus.
export function carryGrain(eco,key,requested,{groups}){
 const [,loose,carried]=groups;
 const parts=eco.seedLots?loose:[loose[0]];
 const stock=parts.map(k=>localComponent(eco,k,key));
 const total=stock.reduce((a,b)=>a+b,0);
 if(!total||!requested)return 0;
 let moved=0;
 for(let i=0;i<parts.length;i++){
  if(!stock[i])continue;
  const taken=-changeComponent(eco,parts[i],key,-requested*stock[i]/total);
  const added=changeComponent(eco,carried[i],key,taken);
  if(added<taken)changeComponent(eco,parts[i],key,taken-added);
  moved+=added;
 }
 return moved;
}

// The water and salt indices are the same shallow bed used by seedlings.
// Model a distribution of cold requirements (about 90% released after
// 30 fully wet days near 5 C). Abrasion follows moving sediment, with
// less exposure in a cache. Rates and coat protection are estimates.
export function releaseDormancy(row,columns,p,f,dt){
 const t=.65*f.airTemperature+.35*(f.sandTempC??f.airTemperature);
 const cold=sat((15-t)/10)*sat((p.seedMoisture-.14)/.4)*sat(1-p.seedSalt);
 const wear=Math.max(0,(f.sandPotential??0)-.45)+(f.sandDisturbance??0)+sat(f.overwashFlux);
 const chill=-Math.expm1(-dt*cold*Math.LN10/30);
 for(const store of [columns.loose,columns.buried]){
  const crack=-Math.expm1(-dt*wear*.018*(store===columns.buried?.12:1));
  const grass=row[store[3]]*chill,vine=row[store[4]]*crack;
  row[store[3]]-=grass;row[store[1]]+=grass;
  row[store[4]]-=vine;row[store[2]]+=vine;
 }
}

// Only the permeable share is subject to wet decay. Scouring can
// remove intact seeds as well. No protection applies after germination.
export function decayRate(index,moisture){
 if(!index)return 1;
 const permeability=index===4?.15:1;
 return .04+.96*permeability*sat((moisture??.5)*1.6);
}

export function settleSprouts(row,columns,used,unit){
 let stored=0;
 for(let i=0;i<used.length;i++){
  const a=columns.loose[i],b=columns.buried[i];
  const total=row[a]+row[b];
  if(!total)continue;
  const spent=sat(used[i]/(total*unit));
  stored+=row[b]*spent*unit;
  row[a]*=1-spent;row[b]*=1-spent;
 }
 return stored;
}
