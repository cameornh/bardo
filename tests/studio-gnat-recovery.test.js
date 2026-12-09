import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {world} from '../tools/coastal-recovery.mjs';

const seed=2187,key='gulf:0',next='gulf:1',guild='sandGnats',young='sandGnats.young';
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
const swarm=(s,k=key)=>s.gnatColonies.get(k)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===k);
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
 s.exchangeGnats(0);
 assert.equal(swarm(s).length,0);
}
function tick(s,wet){
 const e=s.ecology;
 e.cycles.freshwaterLens=wet?1:.2;
 e.step(.5,s.land.climate,{speed:1,heading:60});
 s.bioHours+=.5;
 for(const a of s.agents)if(a.guild===guild)a.age+=.5;
 const total=e.guilds[guild],before=swarm(s).length,births=e.energyFlow.births;
 s.exchangeGnats(.5);
 if(!s.loadedSectors.has(next) && !s.gnatColonies.has(next))assert.equal(e.energyFlow.births-births,swarm(s).length-before);
 close(e.guilds[guild],total);
 close(e.flierBalance(guild));
}

test('rewetting permits emergence only from a surviving local cohort',t=>{
 for(const mode of ['wet','dry','empty']){
  let baseline;
  for(const away of [false,true]){
   let s=setup();
   clear(s,mode==='empty');
   const initial=s.ecology.foodAt(young,key),history=[];
   if(away)leave(s,key);
   for(let i=1;i<=48;i++){
    tick(s,mode==='wet'||i>12);
    const e=s.ecology;
    if(i===12 && mode==='dry')assert.ok(e.foodAt(young,key)>0 && e.foodAt(young,key)<initial);
    if(mode==='empty'||mode==='dry'&&i<=12){
     close(e.foodAt(guild,key),.02);
     assert.equal(swarm(s).length,0);
     close(e.sipNectar(key,.001));
    }
    history.push([census(s,key),e.foodAt(guild,key),e.foodAt(young,key)]);
    if(away && (i===9||i===16))s=reload(s);
   }
   if(away)s.spawnSector(0,s.land);
   assert.deepEqual(census(s,key),history.at(-1)[0]);
   if(!baseline)baseline=history;
   else for(const [i,row] of history.entries())assert.deepEqual(row,baseline[i]);
   if(!away)assert.equal(s.ecology.energyFlow.births,swarm(s).length);
  }
  const first=(baseline.findIndex(row=>row[0].length)+1)/2;
  t.diagnostic(mode+' first emergence '+first);
  assert.equal(first>0,mode!=='empty');
  if(mode==='dry')assert.ok(first>6);
 }
});

test('a dry vacant stretch receives existing adults without creating new ones',t=>{
 let baseline;
 for(const away of [[],[key],[next],[key,next]]){
  let s=setup(true);
  clear(s,true);
  const count=swarm(s,next).length,history=[];
  for(const k of away)leave(s,k);
  for(let i=1;i<=24;i++){
   tick(s,false);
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
 assert.ok(first>0);
});

test('a newly emerged gnat drinks local nectar and is available to a dragonlet exactly once',()=>{
 const s=setup(),e=s.ecology;
 clear(s);
 for(let i=0;i<12&&!swarm(s).length;i++)tick(s,true);
 const a=swarm(s)[0];
 assert.ok(a);
 Object.assign(a,{foodSector:key,satiation:.2,activity:1});
 const nectar=e.foodAt('dune.nectar',key),remote=e.foodAt('dune.nectar',next);
 updateAgentAI(a,.05,{land:s.land,time:1,seaLevel:0,windSpd:0,windX:0,windZ:0,ecology:e,elapsedHours:.1});
 assert.ok(e.foodAt('dune.nectar',key)<nectar);
 close(e.foodAt('dune.nectar',next),remote);
 const before=e.foodAt(guild,key),larvae=e.foodAt(young,key);
 const attack=()=>consumePrey({guild:'dragonlets',x:a.x,y:a.y,z:a.z,energy:.3},a,.26,{ecology:e});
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

test('rain must recharge a dry margin before development resumes',()=>{
 const e=world(seed,155),c={dayOfYear:155,solarHour:12,precipitation:.02,relativeHumidity:.22,airTemperature:36};
 const wind={speed:3};
 e.step(30,c,wind);
 const cohort=e.flierBudgets[guild],dry=cohort.young,opening=cohort.emerged;
 assert.ok(dry>0);
 e.step(1,c,wind,{rainRateMmHr:22});
 close(cohort.emerged,opening);
 assert.ok(cohort.young<dry);
 e.step(7,c,wind,{rainRateMmHr:22});
 assert.ok(cohort.emerged>opening);
 close(e.flierBalance(guild));
});
