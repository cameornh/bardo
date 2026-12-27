import assert from 'node:assert/strict';
import test from 'node:test';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE as climate} from '../src/asset-studio/coastal-climate.js';
import {advanceMigration} from '../src/asset-studio/coastal-migration.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';

test('a gull meal across a checkpoint influences the next brood step without feeding the adult twice',()=>{
 const coast=()=>new CoastalEcologySim({naturalOrigins:true});
 const e=coast(),saved=coast();
 const gulls=sim=>sim.seabirdBudgets.laughingGulls;
 const step=(sim,t)=>sim.step(.25,{...climate,dayOfYear:155,solarHour:9+t*.25},null,null,{dated:true});
 Object.assign(gulls(e),{eggs:.08,chicks:.035});
 e.rebaseAfterHistory();
 step(e,0);
 const pending=gulls(e).pending;
 assert.ok(pending>0);
 saved.restore(JSON.parse(JSON.stringify(e.snapshot())));
 saved.rebaseAfterHistory();
 saved.rebaseAfterHistory();
 assert.equal(gulls(saved).pending,pending);
 assert.deepEqual(gulls(saved).background,{});
 for(let i=0;i<3;i++){
  for(const sim of [e,saved]){
   step(sim,i+1);
   for(const value of Object.values(sim.seabirdBalance('laughingGulls')))assert.ok(Math.abs(value)<1e-12);
  }
  for(const k of ['eggs','chicks','pending'])assert.ok(Math.abs(gulls(saved)[k]-gulls(e)[k])<1e-12);
  assert.ok(Math.abs(e.guilds.laughingGulls-saved.guilds.laughingGulls)<1e-12);
 }
});

test('reopening the coast between a ray meal and the next transport step retains each valve once',()=>{
 const beach=()=>new CoastalEcologySim({naturalOrigins:true});
 const valve=e=>e.origins.drift['ribbed-valve'];
 const e=beach(),other=beach(),restored=beach();
 advanceMigration(e,.25,{season:{day:155},waterTempC:26});
 const catchMass=e.molluskBudgets.bayScallops.catches['cownose-ray'];
 assert.ok(catchMass>0);
 other.restore(e.snapshot());
 other.rebaseAfterHistory();
 other.rebaseAfterHistory();
 restored.restore(JSON.parse(JSON.stringify(other.snapshot())));
 assert.equal(valve(restored).pending,catchMass);
 for(let i=0;i<3;i++){
  for(const sim of [e,restored])sim.step(.25);
  for(const k of ['loose','fresh','settled','input','exported']){
   assert.ok(Math.abs(valve(e)[k]-valve(restored)[k])<1e-12,k);
  }
  assert.equal(valve(restored).pending,0);
 }
});

test('regional samples retain winter cells, summer clutches and local variation in both populations',()=>{
 const winter=[],summer=[];
 for(const seed of [2187,9031,1,6]){
  // 30 days before the requested date, at the common checkpoint phase.
  for(const [arrive,rows] of [[31,winter],[211,summer]]){
   const {state}=regionalSample(seed,arrive);
   const {beeNest,coachwhipNest}=state;
   assert.ok(beeNest.bees>0&&beeNest.provisions>0&&coachwhipNest.snakes>0);
   assert.ok(state.mouseBurrow.mice>0);
   rows.push(state);
  }
 }
 for(const season of [winter,summer]){
  for(const key of ['bees','snakes']){
   const observations=season.map(s=>s.dunes[key]);
   assert.ok(Math.min(...observations)>.01);
   assert.equal(new Set(observations).size,season.length);
  }
 }
 for(let i=0;i<winter.length;i++){
  assert.ok(summer[i].coachwhipNest.eggs>winter[i].coachwhipNest.eggs);
  assert.ok(summer[i].beeNest.pupae>winter[i].beeNest.pupae);
 }
});
