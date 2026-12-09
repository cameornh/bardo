import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {changeFood,relocateResident} from '../src/asset-studio/coastal-food.js';
import {hourlyFlightMeal} from '../src/asset-studio/coastal-diets.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {world} from '../tools/coastal-recovery.mjs';

const seed=2187,key='gulf:0',next='gulf:1',guild='dragonlets',young='dragonlets.young';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function setup(pair=false){
 const s=new CoastalFaunaSim(seed),land=new Wetland(seed,{dayOfYear:155,solarHour:12});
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
const swarm=(s,k=key)=>s.dragonletColonies.get(k)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===k);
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
 s.exchangeDragonlets(0);
 assert.equal(swarm(s).length,0);
}
function tick(s,stress){
 const e=s.ecology;
 for(let j=0;j<2;j++){
  e.cycles.freshwaterLens=stress==='dry'?.2:1;
  e.cycles.swaleDO=stress==='hypoxia'?.08:1;
  if(stress==='hungry')e.transfer('swaleLarvae',null,5,0,undefined,key);
  e.step(.25,s.land.climate,{speed:1,heading:60});
 }
 s.bioHours+=.5;
 for(const a of s.agents)if(a.guild===guild)a.age+=.5;
 const total=e.guilds[guild];
 s.exchangeDragonlets(.5);
 close(e.guilds[guild],total);
 close(e.flierBalance(guild));
}

test('nymphs require water, oxygen and prey, and rewetting alone cannot reverse extinction',t=>{
 let normal;
 for(const mode of ['normal','dry','hypoxia','hungry','empty']){
  let baseline;
  for(const away of [false,true]){
   let s=setup();
   clear(s,mode==='empty');
   // Concentrate a cohort in one productive swale without adding mass.
   if(mode!=='empty')for(let i=0;i<6;i++){
    const moved=-changeFood(s.ecology,young,'bay:'+i,-5);
    close(changeFood(s.ecology,young,key,moved),moved);
   }
   const opening=s.ecology.foodAt(young,key),history=[];
   if(away)leave(s,key);
   for(let i=0;i<48;i++){
    tick(s,i<8?mode:'normal');
    const e=s.ecology;
    if(mode==='empty'||mode!=='normal'&&i<8){
     close(e.foodAt(guild,key),.02);
     assert.equal(swarm(s).length,0);
    }
    if(i===7 && mode!=='empty')assert.ok(e.foodAt(young,key)>0 && e.foodAt(young,key)<opening);
    history.push([census(s,key),e.foodAt(guild,key),e.foodAt(young,key)]);
    if(away && (i===4||i===21))s=reload(s);
   }
   if(away)s.spawnSector(0,s.land);
   assert.deepEqual(census(s,key),history.at(-1)[0]);
   if(!baseline)baseline=history;
   else for(const [i,row] of history.entries())assert.deepEqual(row,baseline[i]);
  }
  const first=(baseline.findIndex(row=>row[0].length)+1)/2;
  t.diagnostic(mode+' first adult '+first);
  if(mode==='normal'){assert.ok(first>0);normal=first;}
  else if(mode==='empty')assert.equal(first,0);
  else assert.ok(first>normal+4);
 }
});

test('existing adults can fly to prey across a dry stretch without hatching there',t=>{
 let baseline;
 for(const away of [[],[key],[next],[key,next]]){
  let s=setup(true);
  clear(s,true);
  const count=swarm(s,next).length,history=[];
  for(const k of away)leave(s,k);
  for(let i=0;i<64;i++){
   for(const prey of ['kelpFlies','sandGnats']){
    s.ecology.transfer(prey,null,5,0,undefined,next);
    if(i<6)s.ecology.transfer(prey,null,5,0,undefined,key);
    // Concentrate existing swarms into one foraging patch at hour 3.
    if(i===6)for(let j=1;j<=5;j++)assert.ok(relocateResident(s.ecology,prey,'gulf:-'+j,key,1)>0);
   }
   tick(s,'dry');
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
  for(const a of swarm(s)){
   const site=s.sectorRecords.get(key).habitat.get('dragonlet')[a.slot];
   close(a.perchX,site.perchX);
   close(a.perchZ,site.perchZ);
   close(a.age,42);
  }
 }
 const first=(baseline.findIndex(row=>row[0].length)+1)/2;
 t.diagnostic('migration first arrival '+first);
 assert.ok(first>3);
});

test('dragonlets switch search effort and catch the available airborne species',()=>{
 for(const [missing,available,id] of [['sandGnats','kelpFlies','kelp-fly'],['kelpFlies','sandGnats','sand-gnat']]){
  const s=setup(),e=s.ecology,a=swarm(s)[0];
  const meal=k=>hourlyFlightMeal(e,guild,available,k);
  const before=meal(key),other=meal(next);
  e.transfer(missing,null,5,0,undefined,key);
  assert.ok(meal(key)>before);
  close(meal(next),other);
  const prey={id:500,speciesId:id,guild:available,x:a.x+.05,y:a.y,z:a.z,state:'hovering',foodSector:key,lifeStage:'adult',alive:true};
  Object.assign(a,{hunger:.9,satiation:.1,fear:0,fatigue:0,activity:1,energy:.3});
  const ctx={ecology:e,land:s.land,windSpd:0,windX:0,windZ:0,time:1,seaLevel:0,dunePrey:[prey]};
  const youngStock=e.foodAt(young,key);
  updateAgentAI(a,.05,ctx);
  assert.equal(prey.alive,false);
  assert.ok(e.flierBudgets[guild].observed[available]>0);
  close(e.foodAt(young,key),youngStock);
  close(e.flierBalance(guild));
 }
});
