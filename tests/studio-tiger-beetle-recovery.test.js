import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {foodSupply} from '../src/asset-studio/coastal-diets.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {world} from '../tools/coastal-recovery.mjs';

const seed=2187,key='gulf:0',next='gulf:1',guild='tigerBeetles';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function setup(pair=false){
 const s=new CoastalFaunaSim(seed),land=new Wetland(seed,{dayOfYear:155,solarHour:12});
 s.ecology=world(seed,155);
 s.spawnSector(0,land);
 if(pair)s.spawnSector(1,land);
 s.agents=s.agents.filter(a=>a.guild===guild);
 for(const a of s.agents)Object.assign(a,{age:240,energy:.9,sex:a.slot%2?'M':'F'});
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
const adults=(s,k=key)=>s.beetleColonies.get(k)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===k);
const census=(s,k)=>adults(s,k).map(a=>[a.slot,a.age,a.len,a.sex,a.energy]).sort((a,b)=>a[0]-b[0]);
const prey=['beachHoppers','kelpFlies','sandGnats','sand-field-cricket.nymphs','marsh-conehead.nymphs'];
const brood=s=>s.ecology.duneHunterBudgets[guild].larvae;
function strip(e,k,keep){
 for(const p of prey)if(p!==keep)changeFood(e,p,k,-5);
}
function clear(s){
 s.ecology.transfer(guild,null,5,0,undefined,key,0,false,true);
 tick(s,0);
 assert.equal(adults(s).length,0);
}
function tick(s,hours,level=0){
 s.bioHours+=hours;
 for(const a of s.agents)if(a.guild===guild)a.age+=hours;
 s.ecology.tide.effectiveDatumM=level;
 s.exchangeBeetles(hours);
 close(s.ecology.duneHunterBalance(guild));
}
test('burrowed offspring require parents and prey, survive short floods and perish in prolonged flooding',t=>{
 const s=setup(),e=s.ecology;
 for(const a of adults(s))a.sex='F';
 tick(s,24*90);
 assert.equal(brood(s).length,0);
 adults(s)[0].sex='M';
 const start=e.energyFlow.breedingCost;
 for(let day=0;day<100&&!brood(s).length;day++)tick(s,24);
 assert.equal(brood(s).length,1);
 close(e.energyFlow.breedingCost-start,.28);
 clear(s);
 const saved=JSON.stringify(s.populationSnapshot());
 for(const flood of [0,6,24]){
  let baseline;
  for(const away of [false,true]){
   let trial=new CoastalFaunaSim(seed);
   trial.restorePopulation(JSON.parse(saved),s.land,world(seed,155));
   if(away)leave(trial,key);
   const history=[];
   for(let i=0;i<128;i++){
    tick(trial,6,i*6<flood?2:0);
    history.push([census(trial,key),trial.ecology.foodAt(guild,key),brood(trial).length]);
    if(away && (i===1||i===80))trial=reload(trial);
   }
   if(away)trial.spawnSector(0,trial.land);
   assert.deepEqual(census(trial,key),history.at(-1)[0]);
   if(!baseline)baseline=history;
   else assert.deepEqual(history,baseline);
   assert.equal(trial.ecology.energyFlow.births,flood===24?0:1);
   assert.equal(brood(trial).length,0);
  }
  const first=(baseline.findIndex(row=>row[0].length)+1)*6;
  t.diagnostic(flood+' hours flooded, first adult '+first);
  assert.equal(first,flood===24?0:720+flood);
 }
 const hungry=reload(s);
 strip(hungry.ecology,key);
 tick(hungry,24*31);
 close(brood(hungry)[0].progress);
 assert.equal(adults(hungry).length,0);
});

test('adult movements conserve residents and require exposed ground and accessible prey',t=>{
 let baseline;
 for(const away of [[],[key],[next],[key,next]]){
  let s=setup(true);
  clear(s);
  for(const a of adults(s,next))a.sex='F';
  const count=adults(s,next).length,history=[];
  const stocks=prey.map(p=>-changeFood(s.ecology,p,key,-5));
  strip(s.ecology,next);
  for(const k of away)leave(s,k);
  for(let i=0;i<80;i++){
   if(i===6)prey.forEach((p,j)=>changeFood(s.ecology,p,key,stocks[j]));
   tick(s,.5,i>=6&&i<12?2:0);
   if(i<12)assert.equal(adults(s).length,0);
   assert.equal(adults(s).length+adults(s,next).length,count);
   close(s.ecology.energyFlow.births);
   history.push([census(s,key),census(s,next),s.ecology.foodAt(guild,key)]);
   if(away.length && (i===8||i===32))s=reload(s);
  }
  if(!baseline)baseline=history;
  else assert.deepEqual(history,baseline);
  for(const k of away)s.spawnSector(k===key?0:1,s.land);
  assert.deepEqual(census(s,key),history.at(-1)[0]);
 }
 const first=(baseline.findIndex(row=>row[0].length)+1)/2;
 t.diagnostic('first migrant '+first);
 assert.ok(first>6);
});

test('high beach shelters adults but prolonged complete flooding or starvation can empty a stretch',()=>{
 for(const level of [.4,2,null]){
  const s=setup();
  if(level===null)strip(s.ecology,key);
  for(let i=0;i<8;i++)tick(s,level===null?12:2,level??0);
  if(level===.4)assert.equal(adults(s).length,5);
  else{
   assert.equal(adults(s).length,0);
   close(s.ecology.foodAt(guild,key),.02);
   s.ecology.step(12,s.land.climate,{speed:2});
   tick(s,12);
   assert.equal(adults(s).length,0);
   close(s.ecology.foodAt(guild,key),.02);
  }
 }
});

test('hoppers and low flies feed beetles, while flight protects beetles from shore predators',()=>{
 for(const p of ['beachHoppers','kelpFlies']){
  const s=setup(),e=s.ecology,a=adults(s)[0];
  strip(e,key,p);
  assert.ok(foodSupply(e,guild,'tiger-beetle',key)>0);
  const target={guild:p,speciesId:p==='kelpFlies'?'kelp-fly':'beach-hopper',foodSector:key,
   x:a.x,y:a.y+.2,z:a.z,alive:true,state:'alighted'};
  Object.assign(a,{foodSector:key,activity:1,satiation:.2});
  if(p==='kelpFlies')assert.equal(consumePrey(a,target,.32,{ecology:e}),false);
  target.y=a.y;
  assert.ok(consumePrey(a,target,.32,{ecology:e}));
  const wash=a.bedY+.15;
  updateAgentAI(a,.05,{land:s.land,ecology:e,seaLevel:0,waterHeightAtFn:()=>wash,time:2,windSpd:0,windX:0,windZ:0});
  assert.ok(a.airborne && a.y>wash);
  const hunter={guild:p==='kelpFlies'?'ghostCrabs':'racerunners',x:a.x,y:a.y,z:a.z,activity:1,energy:.4};
  const attack=()=>consumePrey(hunter,a,.1,{ecology:e});
  assert.equal(attack(),false);
  Object.assign(a,{airborne:false,state:'hunting',activity:1});
  assert.ok(attack());
  assert.equal(attack(),false);
  close(e.duneHunterBalance(guild));
 }
});
