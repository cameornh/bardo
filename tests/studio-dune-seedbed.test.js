import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site} from '../tools/coastal-recovery.mjs';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {growPatch} from '../src/asset-studio/coastal-succession.js';
import {advanceDunes} from '../src/asset-studio/coastal-dunes.js';

const fresh={season:{day:155},solarHour:10,windSpeed:3,marineLight:.8,airTemperature:26,
 sandTempC:30,rainRecharge:1,evapDemand:1,overwashFlux:0,sandPotential:0};
const bare=()=>({pioneer:0,foredune:0,scrub:0,burial:0});
const dry={...fresh,rainRecharge:.12,evapDemand:2};
const wash={...fresh,overwashFlux:1.5};
const sprout=(p,f=fresh,salt=.1,seeds=.03)=>growPatch(p,.25,f,salt,.5,seeds,1).sprouts;

test('seeds need mild temperatures, moisture and shallow burial, runners can still spread',()=>{
 const control=sprout(bare());
 assert.ok(control>0&&control<.03);
 assert.equal(sprout(bare(),dry),0);
 assert.equal(sprout(bare(),{...fresh,airTemperature:6,sandTempC:9}),0);
 assert.equal(sprout(bare(),{...fresh,airTemperature:41,sandTempC:55}),0);
 assert.equal(sprout(bare(),fresh,.91),0);
 assert.equal(sprout({...bare(),burial:.9}),0);
 assert.equal(sprout(bare(),fresh,.1,0),0);
 assert.ok(sprout({...bare(),burial:.5})<control);
 const grass={...bare(),foredune:.25};
 assert.equal(sprout(grass,fresh,.1,0),0);
 assert.ok(grass.foredune>.25);
});

test('salt persists after overwash despite wet sand and fresh rain restores recruitment',t=>{
 const p=bare();
 for(let i=0;i<8;i++)assert.equal(sprout(p,wash,.45),0);
 assert.ok(p.seedMoisture>.9&&p.seedSalt>.9);
 // Isolate salt from storm burial and canopy loss.
 const salted={...bare(),seedMoisture:p.seedMoisture,seedSalt:p.seedSalt};
 const leached={...salted,seedSalt:.1},unwashed={...salted};
 const control=sprout(leached),first=sprout(salted);
 assert.ok(first<.2*control);
 let recovered=0;
 for(let i=0;i<16;i++){
  recovered=sprout(salted);
  sprout(unwashed,dry);
 }
 assert.ok(salted.seedSalt<unwashed.seedSalt&&recovered>.7*control);
 assert.equal(sprout(unwashed,dry),0);
 t.diagnostic(JSON.stringify({first:first/control,afterFourDays:recovered/control}));
});

test('tracked dune seed beds keep independent histories across old and new saves and spend finite seed',()=>{
 const e=world(2187,155);
 changeFood(e,'dune.seeds',site,.005);
 e.startShoreBudget();
 advanceDunes(e,6,wash);
 const p=e.succession.patches[site],next=e.succession.patches['gulf:1'];
 assert.ok(p.seedSalt>.1);
 p.seedSalt=.95;next.seedSalt=.08;
 const save=JSON.parse(JSON.stringify(e.snapshot()));
 const copy=world();copy.restore(save);
 for(let i=0;i<24;i++){
  for(const sim of [e,copy]){
   advanceDunes(sim,.25,fresh);
   assert.ok(Math.abs(sim.duneBalance('seeds'))<1e-10);
  }
 }
 assert.ok(p.seedSalt>next.seedSalt);
 assert.ok(e.duneBudgets.seeds.germinated>0);
 assert.deepEqual(e.succession,copy.succession);
 assert.deepEqual(e.duneBudgets.seeds,copy.duneBudgets.seeds);
 for(const patch of [save.succession.background,...Object.values(save.succession.patches)]){
  delete patch.seedSalt;delete patch.seedMoisture;
 }
 copy.restore(save);
 advanceDunes(copy,.25,fresh);
 for(const patch of [copy.succession.background,...Object.values(copy.succession.patches)]){
  assert.ok(Number.isFinite(patch.seedSalt)&&Number.isFinite(patch.seedMoisture));
 }
});
