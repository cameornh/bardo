import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceDunes} from '../src/asset-studio/coastal-dunes.js';
import {initialSuccession,growPatch,crownScale} from '../src/asset-studio/coastal-succession.js';
import {localStock,changeFood} from '../src/asset-studio/coastal-food.js';

const calm={season:{day:120},windSpeed:3,marineLight:.8,airTemperature:26,rainRecharge:.55,overwashFlux:0,sandPotential:0};
const sum=p=>p.pioneer+p.foredune+p.scrub;
const total=e=>e.cycles.duneFloraVigor+e.cycles.detritusPool+e.energyFlow.stageExported+
 Object.values(e.duneBudgets).reduce((sum,b)=>sum+b.respiration,0)+
 e.insects['sand-field-cricket'].adults*.025+e.dunes.nectar*.004+e.dunes.fruit*.02+
 e.dunes.seeds*.03+e.dunes.bees*.004+e.dunes.mice*.015+e.dunes.spiders*.003+e.dunes.snakes*.005;

test('alongshore seed transport reverses with wind and conserves stock through storm mortality',()=>{
 function run(wind){
  const e=new CoastalEcologySim();
  changeFood(e,'dune.seeds','gulf:0',.018);
  const before=total(e);
  advanceDunes(e,12,{...calm,alongWind:wind,overwashFlux:1.5});
  assert.ok(Math.abs(total(e)-before)<1e-11);
  assert.ok(e.energyFlow.stageRecycled>0);
  return localStock(e,'dune.seeds','gulf:1')-localStock(e,'dune.seeds','gulf:-1');
 }
 assert.ok(run(10)>0&&run(-10)<0);
});

test('storm opens space, pioneer recovery precedes woody succession, burial and salt sort recruits',()=>{
 function run(sandPotential,salt){
  const p=initialSuccession().background,records=[];
  for(let i=0;i<2190;i++){
   growPatch(p,1,{...calm,sandPotential,overwashFlux:i<3?1.5:0},salt,.86,.04,.9);
   assert.ok(sum(p)<=1+1e-12&&Math.min(p.pioneer,p.foredune,p.scrub)>=0);
   if([2,120,2189].includes(i))records.push({...p});
  }
  return records;
 }
 const [storm,early,late]=run(0,.1);
 assert.ok(sum(storm)<.5&&early.pioneer>storm.pioneer&&late.scrub>early.scrub*2);
 assert.ok(run(1.2,.1)[2].foredune>late.foredune);
 assert.ok(sum(run(3.8,.1)[2])<.1);
 assert.ok(run(0,.86)[2].scrub<late.scrub*.1);
 const bare={pioneer:0,foredune:0,scrub:0,burial:0};
 growPatch(bare,1,calm,.1,.86,0,1);
 assert.equal(sum(bare),0);
 growPatch(bare,1,calm,.1,.86,.01,1);
 assert.ok(bare.pioneer>bare.foredune);
});

test('visible crowns follow local rooting space and snapshots retain bounded annual records',()=>{
 const e=new CoastalEcologySim();
 changeFood(e,'dune.seeds','gulf:0',-.1);
 advanceDunes(e,24,{...calm,overwashFlux:2});
 assert.ok(crownScale(e.succession,'scrub',2,0)<1);
 assert.equal(crownScale(e.succession,'wetland',2,0),1);
 const copy=new CoastalEcologySim();
 copy.restore(e.snapshot());
 assert.deepEqual(copy.succession,e.succession);
 for(let i=0;i<365*22;i++)advanceDunes(e,24,calm);
 assert.equal(e.succession.history.length,20);
 assert.equal(e.succession.history[0].year,3);
 assert.ok(e.succession.history.every(p=>sum(p)<=1.000001));
 assert.equal(copy.succession.days,1);
});
