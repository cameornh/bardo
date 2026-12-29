import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {rootUptake,canopyLight,duneMineralsPerGrowth as cost} from '../src/asset-studio/coastal-succession.js';
import {advanceDunes} from '../src/asset-studio/coastal-dunes.js';
import {changeFood,localStock,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {residuals} from '../tools/coastal-recovery.mjs';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-11,a+' vs '+b);
const layers={pioneer:.2,foredune:.2,scrub:.2};
const soil='duneNutrients',tissue='duneFloraVigor';
const coast=()=>new CoastalEcologySim({naturalOrigins:true});
const calm={season:{day:10},solarHour:12,windSpeed:3,marineLight:0,airTemperature:26,
 rainRecharge:.55,evapDemand:1,overwashFlux:0,sandPotential:0};

test('competing roots share a limited mineral flux even before the bed is exhausted',()=>{
 const vines={pioneer:.2,scrub:0,foredune:0};
 for(const n of [.01,.6,6]){
  const alone=rootUptake(vines,1,n,.1,1),mixed=rootUptake(layers,1,n,.1,1);
  assert.ok(mixed.pioneer<alone.pioneer&&mixed.total>alone.total);
  close(mixed.foredune,1.35*mixed.pioneer);
  close(mixed.scrub,1.1*mixed.pioneer);
  close(mixed.total,mixed.pioneer+mixed.scrub+mixed.foredune);
 }
 for(const [n,room] of [[.01,1],[1,.01],[1,0],[0,1]]){
  const u=rootUptake(layers,1,n,20,room);
  close(u.total,Math.min(n,room*cost));
  close(u.growth,Math.min(n/cost,room));
  close(u.foredune,1.35*u.pioneer);
 }
 assert.equal(rootUptake(layers,1,.6,0,1).total,0);
 assert.equal(rootUptake(layers,0,.6,1,1).total,0);
});

test('new leaf area intercepts light on the layer that took up the minerals',()=>{
 const u=rootUptake(layers,1,.5,.2,1);
 const l=canopyLight(layers,.8+u.growth,1,u);
 const area=k=>.8*layers[k]+.6*u[k]/cost;
 close(l.ground+area('scrub')*1.2*l.scrub+area('foredune')*.8*l.foredune+area('pioneer')*.5*l.pioneer,1);
 assert.ok(l.scrub>canopyLight(layers,.8+u.growth).scrub);
});

function advance(e){
 const q={rootCapacity:.4},before=e.cycles[soil];
 advanceDunes(e,.25,calm,12,.25,q);
 close(before-e.cycles[soil],q.duneUptake*.25);
 close(before-e.cycles[soil],Object.values(q.rootUptake).reduce((a,b)=>a+b));
 return q;
}
test('a mineral pulse pays for local growth once and survives a save without feeding the neighbour',()=>{
 const key='gulf:4',other='gulf:5';
 const e=coast();
 e.cycles[soil]=.08;
 e.dunes.fruit=e.dunes.seeds=e.dunes.bees=0;
 e.startShoreBudget();
 assert.equal(advance(e).duneUptake,0);
 changeFood(e,soil,key,.6/PATCH_COUNT);
 const before=localStock(e,soil,key);
 const restored=coast();
 restored.restore(JSON.parse(JSON.stringify(e.snapshot())));
 const dry=coast();
 dry.restore(e.snapshot());
 dry.cycles[soil]=.08;
 const first=advance(e);
 assert.ok(first.duneUptake>0);
 close(before-localStock(e,soil,key),first.duneUptake*.25*PATCH_COUNT);
 close(localStock(e,soil,other),.08);
 assert.deepEqual(first,advance(restored));
 assert.equal(advance(dry).duneUptake,0);
 close(localStock(dry,tissue,other),localStock(e,tissue,other));
 assert.ok(localStock(e,tissue,key)>localStock(dry,tissue,key));
 close(localStock(e,tissue,key),localStock(restored,tissue,key));
 close(e.cycles[tissue]+e.cycles.detritusPool+e.cycles[soil]/cost,
  dry.cycles[tissue]+dry.cycles.detritusPool+(.08+.6/PATCH_COUNT)/cost);
 for(const model of [e,restored,dry])close(residuals(model).litter,0);
});
test('a bed without surviving roots draws nothing, however fertile the sand',()=>{
 const e=coast();
 e.dunes.fruit=e.dunes.seeds=0;
 Object.assign(e.succession.background,{pioneer:0,foredune:0,scrub:0});
 e.cycles[soil]=1.5;
 for(let i=0;i<12;i++)assert.equal(advance(e).duneUptake,0);
 close(e.cycles[soil],1.5);
});

test('the full weather step charges the bed once after the other mineral transfers',()=>{
 const planted=coast(),bare=coast();
 const noRoots={pioneer:0,foredune:0,scrub:0};
 Object.assign(bare.succession.background,noRoots);
 const h=.25;
 for(const e of [planted,bare]){
  e.dunes.seeds=e.dunes.fruit=0;
  e.step(h);
  close(Object.values(e.fluxes.rootUptake).reduce((s,v)=>s+v),h*e.fluxes.duneUptake);
 }
 assert.equal(bare.fluxes.duneUptake,0);
 assert.ok(planted.fluxes.duneUptake>0);
 close(bare.cycles[soil]-planted.cycles[soil],h*planted.fluxes.duneUptake);
 const restored=coast();
 restored.restore(JSON.parse(JSON.stringify(planted.snapshot())));
 for(const e of [planted,restored])e.step(h);
 for(const k of [tissue,soil])close(planted.cycles[k],restored.cycles[k]);
 assert.deepEqual(planted.fluxes.rootUptake,restored.fluxes.rootUptake);
});
