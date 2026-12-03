import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceDunes,duneMeal} from '../src/asset-studio/coastal-dunes.js';
import {localStock,changeFood} from '../src/asset-studio/coastal-food.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const day={season:{day:120},windSpeed:3,marineLight:.8,airTemperature:26,rainRecharge:.8,overwashFlux:0};
const night={...day,marineLight:0};
const patch='gulf:2';
const total=e=>e.cycles.duneFloraVigor+e.cycles.detritusPool+e.energyFlow.stageExported+
 e.insects['sand-field-cricket'].adults*.025+e.dunes.nectar*.004+e.dunes.fruit*.02+
 e.dunes.seeds*.03+e.dunes.bees*.004+e.dunes.mice*.015+e.dunes.spiders*.003+e.dunes.snakes*.005;

test('removal experiments separate pollination, seed predation, grazing insects and hunting',()=>{
 const run=without=>{
  const e=new CoastalEcologySim();
  if(without)e.dunes[without]=0;
  const start=total(e);
  for(let i=0;i<60;i++){
   advanceDunes(e,12,day);advanceDunes(e,12,night);
  }
  assert.ok(Math.abs(total(e)-start)<1e-11);
  if(without)assert.equal(e.dunes[without],0);
  return e;
 };
 const intact=run(),bare=run('bees'),safe=run('snakes'),noMice=run('mice'),noSpiders=run('spiders');
 assert.ok(intact.dunes.fruit>bare.dunes.fruit);
 assert.ok(intact.dunes.seeds>bare.dunes.seeds);
 assert.ok(intact.energyFlow.germination>bare.energyFlow.germination);
 assert.ok(noMice.dunes.seeds>intact.dunes.seeds);
 assert.ok(safe.dunes.mice>intact.dunes.mice);
 assert.ok(noSpiders.dunes.bees>intact.dunes.bees);
 assert.ok(noSpiders.insects['sand-field-cricket'].adults>intact.insects['sand-field-cricket'].adults);

});

test('wind pollination works without bees and strong wind grounds pollinators',()=>{
 const e=new CoastalEcologySim();
 e.dunes.fruit=0;
 advanceDunes(e,1,{...day,windSpeed:22});
 assert.equal(e.dunes.fruit,0);
 e.dunes.bees=0;
 advanceDunes(e,1,{...day,season:{day:180}});
 assert.ok(e.dunes.fruit>0);
});

test('visible meals conserve stocks, stay local and replace subsequent modeled loss',()=>{
 const e=new CoastalEcologySim(),start=total(e);
 const other=localStock(e,'dune.seeds','gulf:3');
 for(const kind of ['mice','bees','snakes','spiders'])assert.ok(duneMeal(e,patch,kind,120)>0);
 assert.ok(Math.abs(localStock(e,'dune.seeds','gulf:3')-other)<1e-12);
 assert.ok(localStock(e,'dune.seeds',patch)<other);
 assert.ok(Math.abs(total(e)-start)<1e-12);
 advanceDunes(e,.25,day);
 assert.ok(e.energyFlow.replacedFeeding>0);
 assert.ok(Math.abs(total(e)-start)<1e-12);
 assert.ok(Math.abs(e.shoreBalance().litterError)<1e-12);
 changeFood(e,'dune.seeds',patch,-1);
 assert.equal(duneMeal(e,patch,'mice',120),0);
});

test('the live island changes shifts, remembers residents and charges a witnessed capture once',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 sim.spawn(land);sim.step(.04,land,null,null,eco);
 const sites=s=>[...s.sectorRecords.values()].flatMap(r=>r.duneSites);
 const all=sites(sim);
 for(const kind of ['bees','spiders','snakes','mice']){
  const a=all.find(v=>v.kind===kind);
  assert.ok(a);
  const rows=collectFaunaEllipsoids({sectorRecords:new Map([[patch,{duneSites:[{...a,present:true}]}]]),land});
  assert.ok(rows.length>5&&rows.every(r=>r.bedAligned&&Number.isFinite(r.cy)));
 }
 assert.ok(all.some(a=>a.present&&a.kind==='bees'));
 assert.ok(!all.some(a=>a.present&&a.kind==='mice'));
 land.climate={...land.climate,solarHour:23};
 sim.step(.04,land,null,null,eco);
 assert.ok(all.some(a=>a.present&&a.kind==='mice'));
 assert.ok(!all.some(a=>a.present&&a.kind==='bees'));
 const state=sim.populationSnapshot(),copy=new CoastalFaunaSim(2187);
 copy.restorePopulation(state,new Wetland(2187),new CoastalEcologySim());
 assert.deepEqual(sites(copy),all);
 const pair=['mice','snakes'].map(kind=>({...all.find(v=>v.kind===kind),rank:0,rest:0,x:0,z:0,y:1,bed:1}));
 const ctx={ecology:eco,land:{climate:{solarHour:6.5},height:()=>1},seaLevel:0,foodSector:patch,bioHours:1};
 stepDuneSites(pair,.01,ctx);
 assert.equal(pair[0].present,false);
 const paid=eco.energyFlow.snakeMeals;
 assert.ok(paid>0);
 stepDuneSites(pair,.01,ctx);
 assert.equal(eco.energyFlow.snakeMeals,paid);
});

test('seasons, disturbance and recycling remain finite through ten annual cycles',()=>{
 const e=new CoastalEcologySim();
 for(let i=0;i<3650;i++){
  const season={day:1+i%365},airTemperature=21-9*Math.cos(i*2*Math.PI/365);
  for(const f of [day,night])advanceDunes(e,12,{...f,season,airTemperature,overwashFlux:i%365===216?1:0});
  for(const v of Object.values(e.dunes))assert.ok(v>=0&&v<5);
 }
 assert.ok(Math.abs(e.shoreBalance().litterError)<1e-10);
});

test('wolf spider catches debit local adults without replacing unrelated cricket losses',()=>{
 const eco=new CoastalEcologySim();
 const ctx={land:{climate:{solarHour:22},height:()=>1},ecology:eco,seaLevel:0,foodSector:patch,bioHours:1};
 const spider={kind:'spiders',rank:0,x:0,z:0,y:1,bed:1,rest:0,vacantUntil:0,visits:0};
 const cricket={kind:'sand-field-cricket',adult:true,present:true,x:.01,z:0,y:1.01,bed:1};
 const source='sand-field-cricket.adults',before=localStock(eco,source,patch);
 stepDuneSites([spider],.01,ctx,[cricket]);
 assert.equal(cricket.present,false);
 assert.ok(localStock(eco,source,patch)<before);
 assert.equal(eco.foodPatches[source].cells[patch].paid,undefined);
 advanceDunes(eco,.25,night);
 assert.ok(eco.energyFlow.replacedFeeding>0);
});
