import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {world} from '../tools/coastal-recovery.mjs';

const seed=2187,key='gulf:0',next='gulf:1',guild='kelpFlies',young='kelpFlies.young';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function setup(pair=false){
 const s=new CoastalFaunaSim(seed),land=new Wetland(seed,{dayOfYear:155,solarHour:6});
 s.ecology=world(seed,155);
 s.spawnSector(0,land);
 if(pair)s.spawnSector(1,land);
 s.agents=s.agents.filter(a=>a.guild===guild);
 for(const a of s.agents)a.age=10;
 return s;
}
function leave(s,k){
 archiveSector(s,k);
 s.sectorRecords.delete(k);s.loadedSectors.delete(k);
 s.agents=s.agents.filter(a=>a.sectorKey!==k);
}
function reload(s){
 const copy=new CoastalFaunaSim(seed);
 copy.restorePopulation(JSON.parse(JSON.stringify(s.populationSnapshot())),s.land,world(seed,155));
 return copy;
}
const swarm=(s,k=key)=>s.flyColonies.get(k)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===k);
const census=(s,k)=>swarm(s,k).map(a=>[a.slot,a.age,a.len,a.sex,a.energy]).sort((a,b)=>a[0]-b[0]);
function clear(s,immature=false){
 const e=s.ecology;
 e.transfer(guild,null,5,0,undefined,key,0,false,true);
 if(immature){
  // Move the cohort out of the study area without changing regional mass.
  const moved=-changeFood(e,young,key,-5);
  assert.ok(moved>0);
  close(changeFood(e,young,'bay:9',moved),moved);
  close(e.foodAt(young,key));
 }
 s.exchangeFlies(0);
 assert.equal(swarm(s).length,0);
}
function tick(s,...stripped){
 const e=s.ecology;
 // Maintain the exclusion through each tide and the adult census.
 for(let i=0;i<2;i++){
  e.step(.25,s.land.climate,{speed:1,heading:60});
  for(const k of stripped)deposit(e,k,0);
 }
 s.bioHours+=.5;
 for(const a of s.agents)if(a.guild===guild)a.age+=.5;
 const total=e.guilds[guild],before=swarm(s).length,births=e.energyFlow.births;
 s.exchangeFlies(.5);
 if(!s.loadedSectors.has(next) && !s.flyColonies.has(next))assert.ok(e.energyFlow.births-births>=swarm(s).length-before);
 close(e.guilds[guild],total);
 close(e.flierBalance(guild));
}

function deposit(e,k,amount){
 changeFood(e,'wrack',k,-5);
 if(amount)changeFood(e,'wrack',k,amount/PATCH_COUNT);
}
function concentrate(e){
 // Simulate a dense breeding patch by relocating existing larvae.
 for(let i=1;i<=5;i++){
  const moved=-changeFood(e,young,'bay:'+i,-5);
  close(changeFood(e,young,key,moved),moved);
 }
}

test('fresh wrack supports surviving maggots but cannot found an extinct colony',t=>{
 for(const delay of [0,6,36,Infinity]){
  let baseline;
  for(const away of [false,true]){
   let s=setup();
   clear(s,delay===Infinity);
   if(delay!==Infinity)concentrate(s.ecology);
   const history=[],opening=s.ecology.foodAt(young,key);
   if(away)leave(s,key);
   for(let i=0;i<(delay===36?108:48);i++){
    const e=s.ecology;
    const bare=i<delay*2 && delay!==Infinity;
    deposit(e,key,bare?0:1.8);
    tick(s,...(bare?[key]:[]));
    if(bare || delay===Infinity){
     close(e.foodAt(guild,key),.02);
     assert.equal(swarm(s).length,0);
     close(e.energyFlow.births);
    }
    if(i===delay*2-1)assert.ok(e.foodAt(young,key)>0 && e.foodAt(young,key)<opening);
    history.push([census(s,key),e.foodAt(guild,key),e.foodAt(young,key)]);
    if(away && (i===4||i===17))s=reload(s);
   }
   if(away)s.spawnSector(0,s.land);
   assert.deepEqual(census(s,key),history.at(-1)[0]);
   if(!baseline)baseline=history;
   else for(const [i,row] of history.entries())assert.deepEqual(row,baseline[i]);
  }
  const first=(baseline.findIndex(row=>row[0].length)+1)/2;
  t.diagnostic(delay+'h loss, first adult '+first+', final young '+baseline.at(-1)[2]);
  if(delay<=6)assert.ok(first>delay);
  else assert.equal(first,0);
 }
});

test('only a real donor recolonizes an empty landing, including across saves',t=>{
 let baseline;
 for(const away of [[],[key],[next],[key,next]]){
  let s=setup(true);
  clear(s,true);
  const count=swarm(s,next).length,history=[];
  assert.ok(count>0);
  for(const k of away)leave(s,k);
  for(let i=0;i<24;i++){
   deposit(s.ecology,key,i<6?0:2);
   deposit(s.ecology,next,0);
   tick(s,...(i<6?[key,next]:[next]));
   if(i<6)assert.equal(swarm(s).length,0);
   assert.equal(swarm(s).length+swarm(s,next).length,count);
   close(s.ecology.energyFlow.births);
   history.push([census(s,key),census(s,next),s.ecology.foodAt(guild,key)]);
   if(away.length && (i===3||i===14))s=reload(s);
  }
  if(!baseline)baseline=history;
  else for(const [i,row] of history.entries())assert.deepEqual(row,baseline[i]);
  for(const k of away)s.spawnSector(k===key?0:1,s.land);
  assert.deepEqual(census(s,key),history.at(-1)[0]);
 }
 const first=(baseline.findIndex(row=>row[0].length)+1)/2;
 t.diagnostic('migration first arrival '+first);
 assert.ok(first>3);
});

test('emerged flies can scavenge and be caught once without spending maggots',()=>{
 const s=setup(),e=s.ecology;
 clear(s);
 concentrate(e);
 const nutrition=e.recordDeath('ghostCrabs','age',true,key,.6);
 const car={foodSector:key,nutrition,unitMass:.008};
 assert.ok(nutrition>0);
 close(e.consumeRemains(car,.01,guild));
 for(let i=0;i<20&&!swarm(s).length;i++)tick(s);
 const a=swarm(s)[0];
 assert.ok(a);
 const larvae=e.foodAt(young,key),remaining=car.nutrition;
 assert.ok(e.consumeRemains(car,.01,guild)>0);
 assert.ok(car.nutrition<remaining);
 const before=e.foodAt(guild,key);
 const attack=()=>consumePrey({guild:'dragonlets',x:a.x,y:a.y,z:a.z,energy:.3},a,.26,{ecology:e});
 a.state='alighted';
 assert.equal(attack(),false);
 a.state='hovering';
 assert.ok(attack());
 assert.equal(attack(),false);
 const paid=e.flierBudgets.dragonlets.observed[guild];
 close(before-e.foodAt(guild,key),paid*PATCH_COUNT);
 close(e.foodAt(young,key),larvae);
 close(e.flierBalance(guild));
 const copy=reload(s);
 close(copy.ecology.flierBudgets.dragonlets.observed[guild],paid);
 assert.ok(!swarm(copy).some(b=>b.slot===a.slot));
});

test('an isolated wrack deposit shelters maggots during regional scarcity',()=>{
 const s=setup(true),e=s.ecology;
 e.transfer('wrack',null,5,0);
 deposit(e,key,1.8);
 assert.ok(e.resources.wrack<.1);
 const before=e.flierBudgets[guild].emerged;
 e.step(.25,s.land.climate,{speed:1,heading:60});
 const cells=e.foodPatches[young].cells;
 assert.ok(cells[key].emerged>before);
 close(cells[next].emerged,before);
 close(e.flierBalance(guild));
});
