import test from 'node:test';
import assert from 'node:assert/strict';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {foodSupply} from '../src/asset-studio/coastal-diets.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {world} from '../tools/coastal-recovery.mjs';

const seed=2187,key='gulf:0',next='gulf:1',guild='racerunners';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function setup(pair=false){
 const s=new CoastalFaunaSim(seed),land=new Wetland(seed,{dayOfYear:155,solarHour:12});
 s.ecology=world(seed,155);
 s.spawnSector(0,land);
 if(pair)s.spawnSector(1,land);
 s.agents=s.agents.filter(a=>a.guild===guild);
 for(const a of s.agents)Object.assign(a,{age:5000,lifeStage:'adult',growth:1,sizeScale:1,energy:.9,sex:a.slot%2?'M':'F'});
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
const roster=(s,k=key)=>s.racerunnerColonies.get(k)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===k);
const census=(s,k)=>roster(s,k).map(a=>[a.slot,a.age,a.len,a.sex,a.energy,a.lifeStage,a.growth]).sort((a,b)=>a[0]-b[0]);
const prey=['tigerBeetles','sand-field-cricket.adults','beachHoppers','kelpFlies','sandGnats','sand-field-cricket.nymphs','marsh-conehead.nymphs'];
const brood=s=>s.ecology.duneHunterBudgets[guild].larvae;
function strip(e,k,keep){
 for(const p of prey)if(p!==keep)changeFood(e,p,k,-5);
}
function clear(s){
 s.ecology.transfer(guild,null,5,0,undefined,key,0,false,true);
 tick(s,0);
 assert.equal(roster(s).length,0);
}
function tick(s,hours,level=0){
 s.bioHours+=hours;
 for(const a of s.agents)if(a.guild===guild){
  a.age+=hours;
  if(a.lifeStage==='juvenile')growJuvenile(a,hours);
 }
 s.ecology.tide.effectiveDatumM=level;
 s.exchangeRacerunners(hours);
 close(s.ecology.duneHunterBalance(guild));
}
test('a pair funds a clutch, and surviving eggs can repopulate a dry dune',t=>{
 const s=setup(),e=s.ecology;
 roster(s)[1].sex='F';
 tick(s,24*45);
 assert.equal(brood(s).length,0);
 roster(s)[1].sex='M';
 for(let i=0;i<365&&!brood(s).length;i++)tick(s,24);
 assert.equal(brood(s).length,1);
 close(e.energyFlow.breedingCost,.28);
 // Reload during the legacy calendar's egg window with both parents present.
 const family=reload(s);
 assert.deepEqual(census(family,key),census(s,key));
 close(family.ecology.energyFlow.breedingCost,.28);
 family.ecology.sandTempC=30;
 tick(family,48*24);
 assert.equal(roster(family).length,3);
 assert.equal(roster(family).filter(a=>a.lifeStage==='juvenile').length,1);
 assert.deepEqual(census(reload(family),key),census(family,key));
 clear(s);
 const saved=JSON.stringify(s.populationSnapshot());
 for(const mode of ['warm','cold','flood','bare']){
  let baseline;
  for(const away of [false,true]){
   let trial=new CoastalFaunaSim(seed);
   trial.restorePopulation(JSON.parse(saved),s.land,world(seed,155));
   if(away)leave(trial,key);
   const history=[];
   if(mode==='bare')changeFood(trial.ecology,'duneFloraVigor',key,-5);
   for(let day=0;day<121;day++){
    trial.ecology.sandTempC=mode==='cold' && day<10?14:30;
    tick(trial,24,mode==='flood' && !day?4:0);
    history.push([census(trial,key),trial.ecology.foodAt(guild,key),brood(trial).length]);
    if(away && (day===20||day===65))trial=reload(trial);
   }
   if(away)trial.spawnSector(0,trial.land);
   assert.deepEqual(census(trial,key),history.at(-1)[0]);
   if(!baseline)baseline=history;
   else assert.deepEqual(history,baseline);
   assert.equal(brood(trial).length,0);
  }
  const first=baseline.findIndex(row=>row[0].length)+1;
  t.diagnostic(mode+' first hatch day '+first);
  assert.equal(first,mode==='warm'?48:mode==='cold'?58:0);
  if(first)assert.equal(baseline[first-1][0][0][5],'juvenile');
 }
});

test('a migrant needs prey, a dry site and vegetation, even during absence',t=>{
 let baseline;
 for(const away of [[],[key],[next],[key,next]]){
  let s=setup(true);
  clear(s);
  for(const a of roster(s,next))a.sex='F';
  const count=roster(s,next).length,history=[];
  const stocks=prey.map(p=>-changeFood(s.ecology,p,key,-5));
  strip(s.ecology,next);
  for(const k of away)leave(s,k);
  let vegetation;
  for(let i=0;i<180;i++){
   if(i===6){
    prey.forEach((p,j)=>changeFood(s.ecology,p,key,stocks[j]));
    vegetation=-changeFood(s.ecology,'duneFloraVigor',key,-5);
   }
   if(i===12)changeFood(s.ecology,'duneFloraVigor',key,vegetation);
   tick(s,.5,i>=12&&i<18?4:0);
   if(i<18)assert.equal(roster(s).length,0);
   assert.equal(roster(s).length+roster(s,next).length,count);
   close(s.ecology.energyFlow.births);
   history.push([census(s,key),census(s,next),s.ecology.foodAt(guild,key)]);
   if(away.length && (i===8||i===50))s=reload(s);
  }
  if(!baseline)baseline=history;
  else assert.deepEqual(history,baseline);
  for(const k of away)s.spawnSector(k===key?0:1,s.land);
  assert.deepEqual(census(s,key),history.at(-1)[0]);
  for(const a of roster(s))assert.deepEqual(a.refuge,s.sectorRecords.get(key).habitat.get('racerunner')[a.slot].refuge);
 }
 const first=(baseline.findIndex(row=>row[0].length)+1)/2;
 t.diagnostic('first immigrant hour '+first);
 assert.ok(first>9);
});

test('loss of food, refuge or dry ground can empty an isolated stretch',()=>{
 for(const mode of ['food','cover','flood']){
  const s=setup();
  if(mode==='food')strip(s.ecology,key);
  if(mode==='cover')changeFood(s.ecology,'duneFloraVigor',key,-5);
  for(let i=0;i<8;i++)tick(s,mode==='flood'?2:24,mode==='flood'?4:0);
  assert.equal(roster(s).length,0);
  s.ecology.step(12,s.land.climate,{speed:2});
  tick(s,12);
  assert.equal(roster(s).length,0);
  close(s.ecology.foodAt(guild,key),.02);
 }
});

test('racerunners seek actual plant cover and hunt reachable insects',()=>{
 const s=setup(),a=roster(s)[0],e=s.ecology;
 const ctx={land:s.land,ecology:e,seaLevel:0,time:0,windSpd:0,windX:0,windZ:0};
 a.activity=0;
 for(let i=0;i<140;i++){
  ctx.time+=.05;
  updateAgentAI(a,.05,ctx);
 }
 assert.equal(a.state,'sheltered');
 assert.ok(Math.hypot(a.x-a.refuge.x,a.z-a.refuge.z)<.16);
 changeFood(e,'duneFloraVigor',key,-5);
 updateAgentAI(a,.05,ctx);
 assert.notEqual(a.state,'sheltered');
 for(const p of ['beachHoppers','tigerBeetles','kelpFlies']){
  const trial=setup(),hunter=roster(trial)[0],eco=trial.ecology;
  strip(eco,key,p);
  assert.ok(foodSupply(eco,guild,'racerunner',key)>0);
  const target={guild:p,foodSector:key,x:hunter.x,y:hunter.y,z:hunter.z,alive:true,activity:1};
  Object.assign(hunter,{foodSector:key,activity:1,satiation:.2});
  if(p==='kelpFlies'){
   target.y+=.3;
   assert.equal(consumePrey(hunter,target,.3,{ecology:eco}),false);
   target.y=hunter.y;
  }
  assert.ok(consumePrey(hunter,target,.3,{ecology:eco}));
  assert.equal(consumePrey(hunter,target,.3,{ecology:eco}),false);
  close(eco.duneHunterBalance(guild));
 }
});
