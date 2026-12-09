import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site,advance} from '../tools/coastal-recovery.mjs';
import {advanceDunes,duneMeal} from '../src/asset-studio/coastal-dunes.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {changeFood,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const next='gulf:1',other='bay:0',adult='dune.bees',young='beeNest.provisions',pupa='beeNest.pupae';
const day={season:{day:150},windSpeed:3,marineLight:.8,airTemperature:26,rainRecharge:.55,overwashFlux:0};
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const census=e=>[young,pupa,adult,'dune.fruit','dune.seeds'].map(k=>e.foodAt(k,site));
function setup(k=site){
 const e=world(2187,150);
 e.dunes.bees=0;
 e.dunes.spiders=0;
 for(const key of [site,next,other])trackHabitat(e,adult,key);
 changeFood(e,adult,k,.9/PATCH_COUNT);
 e.startShoreBudget();
 return e;
}
function tick(e,f=day,h=6){
 advanceDunes(e,h,f);
 for(const name of Object.keys(e.dunes))close(e.duneBalance(name));
 close(e.shoreBalance().litterError);
}
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}

test('adult settlement needs a neighbour, usable nests, open flowers, nectar and flight weather',()=>{
 const e=setup(next);
 for(const f of [{...day,marineLight:0},{...day,season:{day:1}},{...day,windSpeed:16}]){
  tick(e,f);
  close(census(e)[2]);
 }
 const patch=e.succession.patches[site];
 patch.burial=2;
 tick(e);
 close(census(e)[2]);
 patch.burial=0;
 changeFood(e,'dune.nectar',site,-5);
 e.startShoreBudget();
 tick(e);
 close(census(e)[2]);
 const before=e.foodAt(adult,next);
 tick(e);
 const arrived=census(e)[2];
 assert.ok(arrived>0 && e.foodAt(adult,next)<before);
 close(e.foodAt(adult,'gulf:-1'));
 close(e.foodAt(adult,other));
 close(e.foodAt(pupa,site));
 const isolated=world(2187,150);
 // The normal seasonal warm-up has already funded nests.
 assert.ok(isolated.foodAt(pupa,site)>0);
 for(const k of ['gulf:-1',site,next])for(const stage of [adult,young,pupa])changeFood(isolated,stage,k,-5);
 isolated.startShoreBudget();
 advance(isolated,150,12,.25);
 close(census(isolated)[2]);
 close(isolated.duneBalance('bees'));
});

test('provisioned nests recover without immigration, with local losses and balanced recycling',t=>{
 const source=setup();
 for(let i=0;i<48;i++)tick(source);
 assert.ok(census(source)[0]>0 && census(source)[1]>0);
 for(const k of [adult,young,pupa]){
  for(const key of [...source.foodPatches[k].keys])if(key!==site)changeFood(source,k,key,-5);
 }
 changeFood(source,adult,site,-5);
 source.startShoreBudget();
 close(census(source)[2]);
 assert.equal(duneMeal(source,site,'bees',150),0);
 assert.equal(duneMeal(source,site,'spiders',150),0);
 function trial(mode,save=false){
  let e=reload(source);
  if(mode==='hunted'||mode==='predation')e.dunes.spiders=2;
  e.startShoreBudget();
  const history=[];
  for(let i=0;i<160;i++){
   // Hold the neighbouring stretches unsuitable for nesting so the trial
   // measures emergence without losing returning adults to dispersal.
   for(const key of ['gulf:-1',next])e.succession.patches[key].burial=2;
   if(i===40 && (mode==='restored'||mode==='predation')){
    changeFood(e,'dune.nectar',site,.5/PATCH_COUNT);
    e.duneBudgets.nectar.allocated+=.5*.004/PATCH_COUNT;
   }
   if(mode==='lost' && i===0)e.succession.patches[site].burial=2;
   if(mode==='lost' && i===1)e.succession.patches[site].burial=0;
   const closed=mode==='closed'||(i<40 && (mode==='restored'||mode==='predation'));
   tick(e,mode==='winter'?{...day,airTemperature:8}:closed?{...day,season:{day:1}}:day);
   history.push(census(e));
   if(save && (i===7||i===100))e=reload(e);
  }
  return {e,history};
 }
 const normal=trial('normal'),lost=trial('lost'),cold=trial('winter'),closed=trial('closed'),hunted=trial('hunted');
 assert.deepEqual(normal.history,trial('normal',true).history);
 for(const x of lost.history)for(const v of x.slice(0,3))close(v);
 for(const x of cold.history)close(x[2]);
 const restored=trial('restored'),predation=trial('predation');
 const adults=x=>census(x.e)[2];
 assert.ok(adults(restored)>adults(closed) && adults(restored)>adults(predation));
 assert.ok(predation.e.duneBudgets.bees.catches.spiders>0);
 t.diagnostic(JSON.stringify([normal,lost,cold,closed,hunted,restored,predation].map(adults)));
 assert.ok(adults(normal)>adults(hunted) && adults(normal)>adults(closed));
 assert.ok(normal.e.duneBudgets.bees.emerged>0);
 assert.ok(normal.e.foodAt('dune.fruit',site)>lost.e.foodAt('dune.fruit',site));
 assert.ok(normal.e.foodAt('dune.seeds',site)>lost.e.foodAt('dune.seeds',site));
 // Return to the two previously unloaded dunes with the same flower sites.
 const land=new Wetland(2187,{dayOfYear:150,solarHour:12,airTemperature:26});
 const sim=new CoastalFaunaSim(2187);
 sim.spawnSector(0,land);
 for(const {e} of [normal,lost]){
  const sites=structuredClone(sim.sectorRecords.get(site).duneSites.filter(a=>a.kind==='bees'));
  const before=e.energyFlow.pollination;
  // The nearest active forager can start over 20 m from its open flower.
  for(let i=0;i<2400 && e.energyFlow.pollination===before;i++)stepDuneSites(sites,.05,{land,windSpeed:3,ecology:e,seaLevel:0,foodSector:site,bioHours:1000});
  assert.equal(e.energyFlow.pollination>before,e===normal.e);
  close(e.duneBalance('bees'));
 }
});

test('a real flower visit funds a local nest and fruit and survives a population save',()=>{
 const land=new Wetland(2187,{dayOfYear:150,solarHour:12,airTemperature:26});
 const sim=new CoastalFaunaSim(2187),e=setup();
 sim.ecology=e;
 sim.spawnSector(0,land);
 const sites=sim.sectorRecords.get(site).duneSites.filter(a=>a.kind==='bees');
 const fruit=e.foodAt('dune.fruit',site);
 for(let i=0;i<200 && !e.energyFlow.pollination;i++)
  stepDuneSites(sites,.05,{land,windSpeed:3,ecology:e,seaLevel:0,foodSector:site,bioHours:1});
 assert.ok(sites.some(a=>a.state==='pollinating'));
 assert.ok(e.foodAt(young,site)>0 && e.foodAt('dune.fruit',site)>fruit);
 close(e.foodAt(young,next));
 const copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,world());
 assert.deepEqual(census(e),census(copy.ecology));
 tick(e);tick(copy.ecology);
 assert.deepEqual(census(e),census(copy.ecology));
 const old=e.snapshot();
 delete old.beeNest;
 const legacy=world();
 legacy.restore(old);
 close(legacy.foodAt(adult),old.dunes.bees);
 close(legacy.foodAt(young));
});
