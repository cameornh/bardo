import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {PATCH_COUNT,relocateResident} from '../src/asset-studio/coastal-food.js';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';

const guild='surfFish',target='gulf:0',source='gulf:1';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function setup(neighbor=true){
 const land=new Wetland(2187,{dayOfYear:170}),sim=new CoastalFaunaSim(2187);
 sim.ecology=new CoastalEcologySim();
 sim.spawnSector(0,land);
 if(neighbor)sim.spawnSector(1,land);
 sim.agents=sim.agents.filter(a=>a.guild===guild);
 for(const a of sim.agents)Object.assign(a,{age:10,energy:.8,foodSector:a.sectorKey});
 for(const rec of sim.sectorRecords.values())rec.nurseries=[];
 return sim;
}
function leave(sim,key){
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);
 sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
}
function reload(sim){
 const copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),sim.land,new CoastalEcologySim());
 return copy;
}
const residents=(s,key)=>s.pompanoTroughs.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key && a.alive!==false);
const state=s=>(s.pompanoTroughs.get(target)??s.sectorRecords.get(target)).surf;
const census=(s,key)=>residents(s,key).map(a=>[a.slot,a.age,a.energy,a.len,a.sizeScale,a.shortageHours??0]).sort((a,b)=>a[0]-b[0]);
function check(e){
 for(const v of Object.values(e.hunterBalance(guild)))close(v);
 close(e.moleCrabBalance());
 close(e.marineBalance());
 const b=e.hunterBudgets.surfFish;
 close(b.predators.royalTerns??0,e.seabirdBudgets.royalTerns.observed.surfFish??0);
}
function tick(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)if(a.guild===guild){
  a.age+=h;
  if(a.growth<1 && a.energy>.5)growJuvenile(a,h);
 }
 s.exchangePompano(h);
 check(s.ecology);
}
function remove(e,id,key=target){
 e.transfer(id,null,5,0,undefined,key,0,false,true);
 close(e.foodAt(id,key),.02);
}
test('after prey returns only neighboring survivors can refill a trough without larval input',t=>{
 for(const mode of ['connected','isolated','depleted','shortage']){
  let reference;
  for(const away of [[],[target],[source],[source,target]]){
   let s=setup(mode!=='isolated');
   const b=s.ecology.hunterBudgets.surfFish;
   b.shelf=b.openingShelf=0;
   remove(s.ecology,'moleCrabs');
   remove(s.ecology,guild);
   if(mode==='depleted')remove(s.ecology,guild,source);
   const keys=away.filter(k=>s.sectorRecords.has(k));
   for(const key of keys)leave(s,key);
   const history=[];
   for(let i=1;i<=144;i++){
    const e=s.ecology;
    if(i===49 && mode!=='shortage')assert.ok(relocateResident(e,'moleCrabs','gulf:-1',target,1)>0);
    const total=()=>e.foodAt(guild,target)+e.foodAt(guild,source);
    const before=total();
    tick(s);
    close(total(),before);
    const here=census(s,target),there=census(s,source);
    assert.equal(here.length+there.length,['isolated','depleted'].includes(mode)?0:4);
    if(mode!=='connected'||i<=48)assert.equal(here.length,0);
    history.push([here,there,e.foodAt(guild,target)]);
    if(keys.length && (i===32||i===93))s=reload(s);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   assert.equal(state(s).settled,0);
   for(const key of keys)s.spawnSector(key===target?0:1,s.land);
   assert.deepEqual(census(s,target),history.at(-1)[0]);
  }
  t.diagnostic(JSON.stringify({mode,firstHour:(reference.findIndex(a=>a[0].length)+1)/2||null,final:reference.at(-1).slice(0,2).map(a=>a.length)}));
  assert.equal(reference.at(-1)[0].length,mode==='connected'?2:0);
 }
});

test('a juvenile feeds locally and a royal tern takes it only once across a save',()=>{
 let s=setup(false);
 const e=s.ecology,fish=residents(s,target)[0],b=e.hunterBudgets.surfFish;
 const crab={guild:'moleCrabs',speciesId:'mole-crab',foodSector:target,x:fish.x,y:fish.y,z:fish.z};
 const before=e.foodAt('moleCrabs',target);
 assert.ok(consumePrey(fish,crab,.2,{ecology:e}));
 close(before-e.foodAt('moleCrabs',target),b.observed.moleCrabs*PATCH_COUNT);
 const tern={guild:'royalTerns',speciesId:'royal-tern',energy:.4,x:fish.x,y:fish.y,z:fish.z};
 assert.ok(consumePrey(tern,fish,.28,{ecology:e}));
 assert.ok(b.predators.royalTerns>0);
 s=reload(s);
 assert.equal(residents(s,target).length,3);
 close(s.ecology.hunterBudgets.surfFish.predators.royalTerns,b.predators.royalTerns);
 s.ecology.step(.5,s.land.climate);
 tick(s);
 assert.equal(residents(s,target).length,3);
});

test('offshore spawning reaches an isolated nursery through the existing delayed larval pool',t=>{
 let s=setup(false);
 remove(s.ecology,guild);
 leave(s,target);
 let first;
 for(let day=1;day<=65;day++){
  const e=s.ecology,b=e.hunterBudgets.surfFish;
  e.step(24,{dayOfYear:170+day});
  const stock=e.guilds.surfFish;
  tick(s,24);
  close(e.guilds.surfFish,stock);
  if(day===1){
   assert.ok(b.spawn>0 && b.hatch>0 && b.larvae>b.recruits);
   assert.equal(residents(s,target).length,0);
  }
  if(day===20)s=reload(s);
  if(residents(s,target).length){
   first=day;
   assert.ok(b.recruits>0);
   break;
  }
 }
 assert.ok(first>1);
 t.diagnostic('First settler on day '+first);
 assert.equal(state(s).settled,1);
 const saved=census(s,target);
 s.spawnSector(0,s.land);
 s=reload(s);
 assert.deepEqual(census(s,target),saved);
 assert.equal(residents(s,target)[0].sizeScale,.2);
 tick(s);
 assert.ok(residents(s,target)[0].sizeScale>.2);
 assert.equal(state(s).settled,1);
});

test('a larval pulse can settle without current spawning, but mobile shelf fish cannot bypass the nursery',()=>{
 for(const mode of ['larvae','weak','shelf','empty']){
  let reference;
  for(const away of [false,true]){
   let s=setup(false);
   remove(s.ecology,guild);
   const b=s.ecology.hunterBudgets.surfFish;
   b.openingShelf=b.shelf=mode==='shelf'?.45:0;
   b.openingLarvae=b.larvae=mode==='larvae'?.16:mode==='weak'?.08:0;
   if(away)leave(s,target);
   const history=[];
   for(let hour=1;hour<=96;hour++){
    const e=s.ecology,ledger=e.hunterBudgets.surfFish;
    e.step(1,{dayOfYear:90});
    close(ledger.spawn);
    close(ledger.larvae,ledger.openingLarvae*Math.exp(-hour/(28*24)));
    const stock=e.guilds.surfFish;
    tick(s,1);
    close(stock,e.guilds.surfFish);
    history.push([census(s,target),state(s).credit,state(s).settled,e.foodAt(guild,target)]);
    if(hour===9||hour===66)s=reload(s);
   }
   if(away)s.spawnSector(0,s.land);
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   assert.equal(residents(s,target).length>0,mode==='larvae',mode);
   // With half the initial pulse, prey decline before enough larvae arrive.
   if(mode==='weak')assert.ok(s.ecology.hunterBudgets.surfFish.recruits>0 && state(s).credit===0);
   if(mode==='shelf')assert.ok(s.ecology.hunterBudgets.surfFish.arrivals>0);
   assert.equal(state(s).settled,residents(s,target).length);
  }
 }
});

test('alternative prey sustain survivors but a prolonged loss of the entire diet removes them',()=>{
 for(const bare of [false,true]){
  let s=setup(false);
  remove(s.ecology,'moleCrabs');
  if(bare)for(const food of ['baitfish','coquinaClams','hermitCrabs','seagrassShrimp'])remove(s.ecology,food);
  for(let i=0;i<192;i++){
   if(i===40)leave(s,target);
   if(i===75)s=reload(s);
   tick(s);
  }
  s.spawnSector(0,s.land);
  assert.equal(residents(s,target).length,bare?0:4);
  assert.equal(s.ecology.energyFlow.deaths,bare?4:0);
  if(bare)close(s.ecology.foodAt(guild,target),.02);
 }
});
