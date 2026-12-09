import {settleHunters} from '../src/asset-studio/coastal-hunter-budget.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {PATCH_COUNT,relocateResident} from '../src/asset-studio/coastal-food.js';
import {drumDiet,hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';

const guild='redDrum',target='gulf:0',source='gulf:1';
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
const residents=(s,key)=>s.drumPatrols.get(key)?.residents??s.agents.filter(a=>a.guild===guild && a.sectorKey===key && a.alive!==false);
const state=s=>(s.drumPatrols.get(target)??s.sectorRecords.get(target)).drum;
const census=(s,key)=>residents(s,key).map(a=>[a.slot,a.age,a.energy,a.len,a.sizeScale,a.shortageHours??0]).sort((a,b)=>a[0]-b[0]);
function check(e){
 for(const v of Object.values(e.hunterBalance(guild)))close(v);
 close(e.moleCrabBalance());
 close(e.marineBalance());
 close(e.shrimpBalance());
 close(e.swimmingCrabBalance());
}
function tick(s,h=.5){
 s.bioHours+=h;
 for(const a of s.agents)if(a.guild===guild){
  a.age+=h;
  if(a.growth<1 && a.energy>.5)growJuvenile(a,h);
 }
 s.exchangeRedDrum(h);
 check(s.ecology);
}
function remove(e,id,key=target){
 e.transfer(id,null,5,0,undefined,key,0,false,true);
 close(e.foodAt(id,key),.02);
}
function losePrey(e,key){
 remove(e,'swimmingCrabs',key);
 remove(e,'baitfish',key);
}

test('a surviving patrol follows restored prey only to a richer adjacent stretch',t=>{
 for(const mode of ['connected','isolated','depleted','equal']){
  let reference;
  for(const away of [[],[target],[source],[target,source]]){
   let s=setup(mode!=='isolated');
   const e=s.ecology,b=e.hunterBudgets.redDrum;
   b.shelf=b.openingShelf=0;
   remove(e,guild);
   if(mode==='depleted')remove(e,guild,source);
   for(const key of [target,source])losePrey(e,key);
   const keys=away.filter(k=>s.sectorRecords.has(k));
   for(const key of keys)leave(s,key);
   const history=[];
   for(let i=1;i<=144;i++){
    const eco=s.ecology;
    if(i===49 && mode!=='equal'){
     for(const name of ['swimmingCrabs','baitfish'])assert.ok(relocateResident(eco,name,'gulf:-1',target,1)>0);
    }
    const total=()=>eco.foodAt(guild,target)+eco.foodAt(guild,source);
    const before=total();
    tick(s);
    close(total(),before);
    const here=census(s,target),there=census(s,source);
    assert.equal(here.length+there.length,['isolated','depleted'].includes(mode)?0:1);
    if(mode!=='connected'||i<=48)assert.equal(here.length,0);
    history.push([here,there,eco.foodAt(guild,target)]);
    if(keys.length&&(i===32||i===93))s=reload(s);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   for(const key of keys)s.spawnSector(key===target?0:1,s.land);
   assert.deepEqual(census(s,target),history.at(-1)[0]);
   assert.equal(state(s).returned+state(s).settled,0);
  }
  t.diagnostic(JSON.stringify({mode,firstHour:(reference.findIndex(a=>a[0].length)+1)/2||null}));
  assert.equal(reference.at(-1)[0].length,mode==='connected'?1:0);
 }
});

test('loss of two prey redirects effort, reduces total intake and charges only actual meals',()=>{
 let s=setup();
 const e=s.ecology,fish=residents(s,target)[0];
 const meal=k=>hourlyLocalMeal(e,guild,k,target);
 const total=()=>Object.keys(drumDiet(e,target)).reduce((v,k)=>v+meal(k),0);
 const initial=total(),shrimp=meal('seagrassShrimp'),mole=meal('moleCrabs');
 losePrey(e,target);
 close(meal('baitfish'));close(meal('swimmingCrabs'));
 assert.ok(meal('seagrassShrimp')>shrimp && meal('moleCrabs')>mole && total()<initial);
 close(hourlyLocalMeal(e,guild,'moleCrabs',source),mole);
 for(const [name,id] of [['seagrassShrimp','grass-shrimp'],['moleCrabs','mole-crab']]){
  const prey={guild:name,speciesId:id,foodSector:target,x:fish.x,y:fish.y,z:fish.z,len:.02};
  const before=e.foodAt(name,target),other=e.foodAt(name,source);
  assert.ok(consumePrey(fish,prey,.28,{ecology:e,time:name==='moleCrabs'?40:1}));
  close(before-e.foodAt(name,target),e.hunterBudgets.redDrum.observed[name]*PATCH_COUNT);
  close(e.foodAt(name,source),other);
 }
 s=reload(s);
 const ledger=s.ecology.hunterBudgets.redDrum;
 assert.deepEqual(ledger.observed,e.hunterBudgets.redDrum.observed);
 s.ecology.step(.5,s.land.climate);
 tick(s);
 close(s.ecology.energyFlow.replacedFeeding,ledger.observed.seagrassShrimp+ledger.observed.moleCrabs);
});

test('offshore returns draw on accepted seasonal arrivals, never the empty shelf',t=>{
 for(const day of [15,180]){
  let reference;
  for(const away of [false,true]){
   let s=setup(false);
   remove(s.ecology,guild);
   if(away)leave(s,target);
   const history=[];
   for(let h=1;h<=120;h++){
    const e=s.ecology;
    e.step(1,{dayOfYear:day});
    const before=e.guilds.redDrum;
    tick(s,1);
    close(before,e.guilds.redDrum);
    history.push([state(s).returned,census(s,target),state(s).offshore]);
    if(h===24||h===90)s=reload(s);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   assert.equal(state(s).settled,0);
   assert.equal(state(s).returned,day===180?1:0);
  }
  t.diagnostic(JSON.stringify({day,firstHour:reference.findIndex(row=>row[0])+1||null}));
 }
 let s=setup(false);
 const e=s.ecology,b=e.hunterBudgets.redDrum;
 b.shelf=b.openingShelf=0;
 e.transfer(guild,null,5,0);
 for(let i=0;i<24;i++){
  e.step(6,{dayOfYear:245});
  tick(s,6);
  assert.equal(residents(s,target).length,0);
 }
 close(b.arrivals+b.spawn+b.recruits);
});

test('only a funded pair recruits in season and a visit cannot replay a hatch',t=>{
 for(const mode of ['pair','unpaired','hungry','winter']){
  let reference;
  for(const away of [false,true]){
   let s=setup();
   residents(s,target)[0].sex='F';
   residents(s,source)[0].sex=mode==='unpaired'?'F':'M';
   if(mode==='hungry')residents(s,target)[0].energy=.25;
   if(away){leave(s,target);leave(s,source);}
   const history=[];
   for(let day=1;day<=14;day++){
    const e=s.ecology;
    e.step(24,{dayOfYear:mode==='winter'?15:245+day});
    tick(s,24);
    history.push([state(s).settled,census(s,target),e.energyFlow.breedingCost]);
    if(day===2||day===10)s=reload(s);
   }
   if(!reference)reference=history;
   else assert.deepEqual(history,reference);
   if(away)s.spawnSector(0,s.land);
   assert.equal(state(s).settled,mode==='pair'?1:0,mode);
   assert.equal(s.ecology.energyFlow.breedingCost>0,mode==='pair');
   assert.equal(residents(s,target).filter(a=>a.lifeStage==='juvenile').length,mode==='pair'?1:0);
  }
  t.diagnostic(JSON.stringify({mode,firstDay:reference.findIndex(row=>row[0])+1||null}));
 }
});

test('alternative prey sustain a patrol through six days, complete food loss does not',()=>{
 for(const starve of [false,true])for(const away of [false,true]){
  let s=setup(false);
  losePrey(s.ecology,target);
  if(starve)for(const k of ['seagrassShrimp','moleCrabs'])remove(s.ecology,k);
  if(away)leave(s,target);
  const deaths=s.ecology.energyFlow.deaths;
  for(let i=0;i<288;i++){
   tick(s);
   if(i===95)s=reload(s);
  }
  if(away)s.spawnSector(0,s.land);
  assert.equal(residents(s,target).length,starve?0:1);
  assert.equal(s.ecology.energyFlow.deaths-deaths,starve?1:0);
  if(starve)close(s.ecology.foodAt(guild,target),.02);
 }
});

test('a failed clutch cannot hatch after reoxygenation and reload',()=>{
 let s=setup(false);
 const e=s.ecology,b=e.hunterBudgets.redDrum;
 b.eggs=b.openingEggs=state(s).eggs=.001;
 const rates=Object.fromEntries(Object.keys(e.hunterBudgets).map(k=>[k,{
  meals:{},catches:{},feeding:0,yield:.35,predation:0,waste:0,respiration:0,mortality:0
 }]));
 const f={season:{day:15},waterTempC:18};
 e.resources.marineOxygen=.02;
 settleHunters(e,24*60,f,rates);
 tick(s);
 close(b.failed,.001);
 close(state(s).eggs);close(state(s).young);
 s=reload(s);
 s.ecology.resources.marineOxygen=1;
 settleHunters(s.ecology,48,f,rates);
 tick(s);
 close(state(s).young);
 assert.equal(state(s).settled,0);
});
