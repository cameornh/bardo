import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceDunes,duneMeal,seedCacheErrors} from '../src/asset-studio/coastal-dunes.js';
import {changeFood,trackHabitat} from '../src/asset-studio/coastal-food.js';

const site='gulf:0',next='gulf:1',away='bay:0';
const fresh={season:{day:170},marineLight:.8,windSpeed:3,overwashFlux:0,rainRecharge:1,airTemperature:26};
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-11,x+' vs '+y);
function check(e){
 for(const error of seedCacheErrors(e))close(error);
 close(e.duneBalance('seeds'));
 close(e.duneBalance('mice'));
 close(e.shoreBalance().litterError);
 for(const value of Object.values(e.seedBank))assert.ok(value>=0);
}
function load(snapshot){
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(snapshot)));
 return copy;
}

test('a mouse carries surplus grain toward neighboring burrows without spending it as food twice',()=>{
 const e=new CoastalEcologySim();
 trackHabitat(e,'dune.seeds',away);
 const before=e.dunes.seeds,meal=duneMeal(e,site,'mice',170);
 assert.ok(meal>0&&e.seedBank.carried>0);
 close((before-e.dunes.seeds)*.03,meal);
 close(e.energyFlow.seedMeals,meal);
 close(e.seedBank.carried*.03,e.duneBudgets.seeds.cache.collected);
 const copy=load(e.snapshot());
 for(const model of [e,copy]){
  const held=model.seedBank.carried;
  assert.equal(duneMeal(model,site,'mice',170),0);
  close(model.seedBank.carried,held);
  for(let j=0;j<12;j++){
   advanceDunes(model,.25,fresh,12);
   check(model);
  }
  assert.ok(model.seedBank.carried<held*.15);
  const at=k=>model.foodAt('seedBank.buried',k);
  assert.ok(at(site)>at(next)&&at(next)>0);
  close(at(away));
 }
 assert.deepEqual(copy.seedBank,e.seedBank);
 assert.deepEqual(copy.duneBudgets.seeds,e.duneBudgets.seeds);
});

test('cached grain can germinate without mice, while overwash spoils it and returns it to litter',t=>{
 const initial=new CoastalEcologySim();
 initial.dunes.seeds=0;
 initial.dunes.fruit=0;
 initial.dunes.mice=0;
 changeFood(initial,'seedBank.buried',site,.008);
 initial.startShoreBudget();
 function run(wash){
  let e=load(initial.snapshot());
  close(e.foodAt('dune.seeds',site));
  for(let j=0;j<48;j++){
   advanceDunes(e,1,{...fresh,overwashFlux:wash},j%24);
   if(j===12)e=load(e.snapshot());
   check(e);
  }
  return e.duneBudgets.seeds.cache;
 }
 const calm=run(0),flooded=run(1.5);
 assert.ok(calm.sprouted>0&&calm.uncovered>0);
 close(flooded.sprouted);
 assert.ok(flooded.spoiled>10*calm.spoiled);
 close(calm.collected);
 t.diagnostic(JSON.stringify({calm,flooded}));
});

test('unvisited mice store grain, old saves keep loose seed and cache errors cannot hide in total mass',()=>{
 const e=new CoastalEcologySim(),legacy=e.snapshot();
 delete legacy.seedBank;
 delete legacy.duneBudgets.seeds.cache;
 const copy=load(legacy);
 assert.deepEqual(copy.seedBank,{seeds:e.dunes.seeds,carried:0,buried:0});
 for(let j=0;j<12;j++)advanceDunes(copy,1,fresh,23);
 check(copy);
 assert.ok(copy.seedBank.buried>0&&copy.seedBank.carried>0);
 const amount=copy.seedBank.carried*.5;
 copy.seedBank.carried-=amount;
 copy.seedBank.buried+=amount;
 close(copy.duneBalance('seeds'));
 assert.ok(seedCacheErrors(copy).every(x=>Math.abs(x)>1e-9));
});

test('moving between more stretches than the cache can hold preserves grain through pooling and a save',()=>{
 let e=new CoastalEcologySim();
 for(let i=0;i<150;i++){
  const key=(i%2?'bay:':'gulf:')+Math.floor(i/2);
  assert.ok(duneMeal(e,key,'mice',170)>0);
  if(i%9===0)advanceDunes(e,.25,fresh,22);
  if(i===88)e=load(e.snapshot());
  check(e);
 }
 for(const key of ['dune.seeds','seedBank.carried','seedBank.buried']){
  assert.equal(e.foodPatches[key].keys.length,64);
 }
});
