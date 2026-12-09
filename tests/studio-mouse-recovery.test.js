import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site,advance} from '../tools/coastal-recovery.mjs';
import {advanceDunes} from '../src/asset-studio/coastal-dunes.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {changeFood,PATCH_COUNT,trackHabitat} from '../src/asset-studio/coastal-food.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const adult='dune.mice',milk='mouseBurrow.nursing',pup='mouseBurrow.weaned';
const seed='dune.seeds',insect='sand-field-cricket.adults',next='gulf:1';
const night={season:{day:150},airTemperature:26,marineLight:0,windSpeed:3,overwashFlux:0,rainRecharge:.55};
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const census=e=>[milk,pup,adult,seed,insect].map(k=>e.foodAt(k,site));
function setup(key=site){
 const e=world(2187,150);
 Object.assign(e.dunes,{mice:0,snakes:0,spiders:0,bees:0,fruit:0,seeds:0});
 e.insects['sand-field-cricket'].adults=0;
 for(const k of [site,next,'bay:0'])trackHabitat(e,adult,k);
 changeFood(e,adult,key,.9/PATCH_COUNT);
 e.startShoreBudget();
 return e;
}
function tick(e,hour=22,water=0,h=6){
 advanceDunes(e,h,{...night,tide:{effectiveDatumM:water}},hour);
 for(const name of Object.keys(e.dunes))close(e.duneBalance(name));
 close(e.shoreBalance().litterError);
 close(e.insectBalance('sand-field-cricket'));
}
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}

test('settlement requires adjacent mice, food, darkness and dry shelter',()=>{
 const e=setup(next);
 tick(e);
 close(e.foodAt(adult,site));
 e.dunes.seeds=.8;
 e.startShoreBudget();
 tick(e,12);
 tick(e,22,5);
 close(e.foodAt(adult,site));
 const patch=e.succession.patches[site];
 patch.burial=2;
 tick(e);
 close(e.foodAt(adult,site));
 patch.burial=0;
 const before=e.foodAt(adult,next);
 tick(e);
 assert.ok(e.foodAt(adult,site)>0 && e.foodAt(adult,next)<before);
 close(e.foodAt(adult,'gulf:-1'));
 close(e.foodAt(adult,'bay:0'));
 close(e.duneBudgets.mice.recruited);
 const isolated=world(2187,150);
 for(const k of [site,'gulf:-1',next])for(const stage of [adult,milk,pup])changeFood(isolated,stage,k,-5);
 isolated.startShoreBudget();
 advance(isolated,150,22,.25);
 close(isolated.foodAt(adult,site));
 close(isolated.duneBalance('mice'));
});

test('weaned young survive adult removal while nursing young need care and flooded burrows lose litters',t=>{
 const source=setup();
 changeFood(source,seed,site,2/PATCH_COUNT);
 source.startShoreBudget();
 for(let i=0;i<120;i++)tick(source,[3,9,15,21][i%4]);
 const [dependent,independent]=census(source);
 assert.ok(dependent>0 && independent>0);
 for(const k of [adult,milk,pup])for(const key of [...source.foodPatches[k].keys])
  if(key!==site||k===adult)changeFood(source,k,key,-5);
 source.startShoreBudget();
 close(source.foodAt(adult,site));
 function trial(flood,save){
  let e=reload(source);
  const history=[];
  for(let i=0;i<160;i++){
   for(const key of ['gulf:-1',next])e.succession.patches[key].burial=2;
   tick(e,[3,9,15,21][i%4],i===0?flood:0);
   history.push(census(e));
   if(save&&(i===8||i===100))e=reload(e);
  }
  return history;
 }
 const dry=trial(0,false),partial=trial(2,false),lost=trial(5,false);
 assert.deepEqual(dry,trial(0,true));
 assert.deepEqual(lost,trial(5,true));
 assert.ok(partial[0][1]>0 && partial[0][1]<dry[0][1]);
 assert.ok(dry[0][0]<dependent*.01 && dry[0][2]>0);
 for(const row of lost)for(const n of row.slice(0,3))close(n);
 t.diagnostic(JSON.stringify({dependent,independent,returned:dry.at(-1)[2]}));
});

test('crickets buffer seed loss and coachwhips reduce recovery',t=>{
 function trial(grain,bugs,snakes){
  const e=setup();
  e.dunes.snakes=snakes;
  if(grain)changeFood(e,seed,site,2/PATCH_COUNT);
  if(bugs)changeFood(e,insect,site,.8/PATCH_COUNT);
  e.startShoreBudget();
  for(let i=0;i<120;i++)tick(e,[3,9,15,21][i%4]);
  return e;
 }
 const bare=trial(0,0,0),crickets=trial(0,1,0),fed=trial(1,1,0),hunted=trial(1,1,.8);
 // Seeds disperse to nearby dunes, so count emigrants and their litters too.
 const total=e=>e.dunes.mice*PATCH_COUNT;
 assert.ok(fed.foodAt(seed,next)>0 && fed.foodAt(adult,next)>0);
 close(crickets.foodAt(adult,next));
 for(const e of [bare,crickets,fed,hunted]){
  const local=census(e).slice(0,3).reduce((a,b)=>a+b,0);
  assert.ok(total(e)+1e-10>=local);
 }
 t.diagnostic(JSON.stringify([bare,crickets,fed,hunted].map(total)));
 assert.ok(total(fed)>total(crickets) && total(crickets)>total(bare));
 assert.ok(total(fed)>total(hunted) && hunted.energyFlow.snakeMeals>0);
 assert.ok(crickets.energyFlow.mouseInsects>0 && crickets.duneBudgets.mice.recruited>0);
 close(bare.duneBudgets.mice.recruited);
});

test('a local mouse feeds, shelters and loses access to its flooded burrow across a save',()=>{
 const land=new Wetland(2187,{dayOfYear:150,solarHour:22,airTemperature:26});
 const sim=new CoastalFaunaSim(2187),e=setup();
 sim.ecology=e;
 sim.spawnSector(0,land);
 const mouse=sim.sectorRecords.get(site).duneSites.find(a=>a.kind==='mice' && a.burrow);
 const ctx={land,seaLevel:0,windSpeed:2,ecology:e,foodSector:site,bioHours:1,stimuli:{}};
 changeFood(e,insect,site,.8/PATCH_COUNT);
 e.startShoreBudget();
 const bug={kind:'sand-field-cricket',present:true,adult:true,x:mouse.x,z:mouse.z,y:mouse.bed+.005,bed:mouse.bed};
 stepDuneSites([mouse],.05,ctx,[bug]);
 assert.equal(mouse.state,'eating cricket');
 assert.ok(e.foodAt(milk,site)>0);
 close(e.foodAt(milk,next));
 close(e.duneBalance('mice'));
 ctx.stimuli.player={x:mouse.x+.4,y:mouse.y,z:mouse.z};
 stepDuneSites([mouse],.05,ctx);
 assert.equal(mouse.state,'sheltering');
 const copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,world());
 const restored=copy.sectorRecords.get(site).duneSites.find(a=>a.kind==='mice' && a.rank===mouse.rank);
 assert.deepEqual(census(e),census(copy.ecology));
 assert.ok(restored.hidden>0);
 stepDuneSites([restored],.05,{...ctx,ecology:copy.ecology,seaLevel:restored.bed+.1});
 assert.equal(restored.hidden,0);
 assert.equal(restored.present,false);
 const old=e.snapshot();
 delete old.mouseBurrow;
 const legacy=world();
 legacy.restore(old);
 close(legacy.foodAt(adult),old.dunes.mice);
 close(legacy.foodAt(milk));
});
