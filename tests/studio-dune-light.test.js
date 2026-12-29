import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {canopyLight,growPatch} from '../src/asset-studio/coastal-succession.js';
import {advanceDunes} from '../src/asset-studio/coastal-dunes.js';
import {residuals} from '../tools/coastal-recovery.mjs';
import {recovery} from '../tools/asset-studio/dune-recruitment.mjs';

const calm={season:{day:180},windSpeed:3,marineLight:.8,airTemperature:26,rainRecharge:.55,overwashFlux:0,sandPotential:0};
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-11,a+' vs '+b);
const patch={pioneer:.21,foredune:.33,scrub:.25,burial:0};

test('only taller layers intercept light before it reaches a given leaf',()=>{
 for(const incident of [0,.45,1.2])for(const green of [0,1e-10,.55,1.7]){
  const l=canopyLight(patch,green,incident);
  const caught=green*(1.2*patch.scrub*l.scrub+.8*patch.foredune*l.foredune+.5*patch.pioneer*l.pioneer);
  close(caught+l.ground,incident);
  assert.ok(l.scrub>=l.foredune&&l.foredune>=l.pioneer&&l.pioneer>=l.ground);
  if(!green||!incident)for(const v of Object.values(l))close(v,incident);
 }
 const lit=canopyLight(patch,1);
 const noVines=canopyLight({...patch,pioneer:0},1);
 close(lit.foredune,noVines.foredune);
 close(lit.scrub,noVines.scrub);
 assert.ok(lit.ground<noVines.ground);
 const short=canopyLight({...patch,pioneer:patch.pioneer+patch.scrub,scrub:0},1);
 assert.ok(short.foredune>lit.foredune&&short.ground>lit.ground);
});

test('light affects establishment and spread independently of seed supply',()=>{
 function step(incident,seed){
  const p={...patch};
  const {dead,sprouts}=growPatch(p,1,calm,.05,1,seed,1,.65,canopyLight(p,1,incident));
  assert.ok(p.pioneer+p.foredune+p.scrub<=1&&dead>=0&&dead<=1&&sprouts<=seed);
  return {...p,sprouts};
 }
 assert.equal(step(0,1).sprouts,0);
 assert.equal(step(1,0).sprouts,0);
 assert.ok(step(1,0).foredune>step(0,0).foredune);
 assert.ok(step(1,1).sprouts>step(.4,1).sprouts);
});

test('the live dune pays for shaded nectar and grain, even across restore',()=>{
 function step(scrub,incident=.8){
  const e=new CoastalEcologySim({naturalOrigins:true});
  Object.assign(e.succession.background,patch,{scrub});
  e.dunes.nectar=e.dunes.fruit=e.dunes.seeds=0;
  e.dunes.bees=0;
  e.startShoreBudget();
  advanceDunes(e,.25,{...calm,marineLight:incident});
  return e;
 }
 const open=step(0),shaded=step(.3);
 for(const name of ['nectar','fruit']){
  assert.ok(open.duneBudgets[name].allocated>shaded.duneBudgets[name].allocated);
  assert.ok(shaded.duneBudgets[name].allocated>0);
 }
 assert.equal(step(.3,0).duneBudgets.nectar.allocated,0);
 const copy=new CoastalEcologySim({naturalOrigins:true});
 copy.restore(JSON.parse(JSON.stringify(shaded.snapshot())));
 for(const e of [copy,shaded]){
  advanceDunes(e,.25,calm);
  for(const name in e.dunes)close(e.duneBalance(name),0);
  close(residuals(e).litter,0);
 }
 assert.deepEqual(copy.succession,shaded.succession);
 close(copy.dunes.nectar,shaded.dunes.nectar);
});

test('local survivors, adjacent adults and regional loss give distinct recruitment histories',()=>{
 const trial=mode=>recovery(733,mode,120,2);
 const nests=trial('adults'),local=trial('local'),wide=trial('wide'),empty=trial('regional');
 for(const id of ['bees','snakes']){
  assert.ok(nests[id].local>local[id].local);
  assert.ok(local[id].net>wide[id].net&&wide[id].net>0);
  assert.ok(local[id].end>wide[id].end);
  assert.equal(empty[id].end,0);
 }
});
