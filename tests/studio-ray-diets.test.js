import assert from 'node:assert/strict';
import test from 'node:test';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceMigration,visitorStrike} from '../src/asset-studio/coastal-migration.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {changeFood,PATCH_COUNT,mealChannel} from '../src/asset-studio/coastal-food.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {patrolDiet} from '../src/asset-studio/coastal-diets.js';
import {residuals} from '../tools/coastal-recovery.mjs';

const shell='bayScallops',pods='sandAmphipods',ray='cownose-ray',key='gulf:0',summer={season:{day:180},waterTempC:26};
const coast=()=>new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const hunter=()=>({speciesId:ray,guild:ray,x:0,y:.04,z:0,size:.46,energy:.45});
const prey=()=>({guild:pods,speciesId:'sand-amphipod',x:0,y:.003,z:0,bedY:0,foodSector:key,alive:true});

test('visible rays descend to exposed sand prey and cannot strike from the surface, dry ground or behind cover',()=>{
 const e=coast(),ctx={ecology:e,seaLevel:.5};
 const a=prey();
 for(const change of [{x:.5},{y:.4}])assert.equal(consumePrey({...hunter(),...change},a,.25,ctx),false);
 assert.equal(consumePrey(hunter(),a,.25,{...ctx,seaLevel:0}),false);
 assert.equal(consumePrey(hunter(),{...a,refuge:{gap:.005}},.25,{...ctx,shelters:{canReach:()=>false}}),false);
 assert.equal(consumePrey(hunter(),a,.25,{...ctx,ecology:new CoastalEcologySim()}),false);
 const v={...hunter(),homeX:-7*INLAND_DIR_X,homeZ:-7*INLAND_DIR_Z,route:0,phase:0,
  yaw:0,visibility:1,presence:1,rank:0,y:-1};
 Object.assign(a,{x:.15,y:-2.997,bedY:-3});
 Object.assign(ctx,{land:{height:()=>-3},seaLevel:0,time:1,bedPrey:[a],scallops:[]});
 const before=e.foodAt(pods,key),other=e.foodAt(pods,'gulf:1'),global=e.resources[pods];
 for(let i=0;i<35&&a.alive;i++){ctx.time+=.05;stepVisitors([v],.05,ctx);}
 assert.ok(v.dive>0&&!a.alive&&v.captures);
 close(e.foodAt(pods,'gulf:1'),other);
 const cost=global-e.resources[pods];
 assert.ok(cost>0);
 close(before-e.foodAt(pods,key),cost*PATCH_COUNT);
 close(e.molluskBudgets[shell].audit.benthos.rows[ray].observed,cost);
 close(residuals(e).scallopTransfers);
 close(e.marineBalance());
});

test('a meal from either channel replaces background demand and both share the same cap through restore and export',()=>{
 const e=coast(),baseline=coast(),c=e.migration[ray];
 for(const food of [pods,shell])assert.ok(visitorStrike(e,ray,food,.01,key)>0);
 const paid=c.meals;
 advanceMigration(baseline,.25,summer);
 advanceMigration(e,.25,summer);
 const delta=c.meals-baseline.migration[ray].meals;
 assert.ok(Math.abs(delta)<paid*.02,delta+' vs '+paid);
 close(e.energyFlow.replacedFeeding,paid);
 close(residuals(e).scallopTransfers);
 const bite=k=>visitorStrike(e,ray,k,.01,key);
 for(let i=0;i<40;i++)bite(i%2?pods:shell);
 assert.equal(bite(pods)+bite(shell),0);
 const copy=coast();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const w of [e,copy]){
  for(let i=0;i<6;i++)w.step(.25);
  advanceMigration(w,1,{season:{day:10},waterTempC:12});
  const v=w.migration[ray];
  close(v.mass);close(v.imports+v.meals,v.exports+v.waste);
  for(const k of [pods,shell])assert.equal(w.foodPatches[k].cells[key][mealChannel(ray)],undefined);
  close(residuals(w).scallopTransfers);
  close(w.marineBalance());
 }
 assert.deepEqual(e.migration,copy.migration);
 assert.deepEqual(e.molluskBudgets[shell].audit,copy.molluskBudgets[shell].audit);
});

test('single-prey beds sustain a passage, depletion sends the school elsewhere, and cold or no prey ends it',()=>{
 for(const lost of [shell,pods]){
  const e=coast();
  changeFood(e,lost,key,-1);
  assert.equal(visitorStrike(e,ray,lost,.01,key),0);
  assert.ok(visitorStrike(e,ray,lost===shell?pods:shell,.01,key)>0);
  advanceMigration(e,.25,summer);
  const c=e.migration[ray];
  assert.ok(c.schools[key]<c.schools['gulf:1']);
  assert.equal(visitorStrike(e,ray,pods,.01,'bay:0'),0);
  const one=coast(),v=one.migration[ray];
  (lost===shell?one.guilds:one.resources)[lost]=.02;
  advanceMigration(one,.25,summer);
  const audit=one.molluskBudgets[shell].audit;
  assert.ok(v.mass>0&&v.meals>0);
  const part=lost===shell?audit.benthos:audit;
  close(part.rows[ray].background,v.meals);
  close(residuals(one).scallopTransfers);
  one.resources[pods]=one.guilds[shell]=.02;
  advanceMigration(one,.25,summer);
  close(v.mass);
  advanceMigration(e,.25,{...summer,waterTempC:12});
  close(c.mass);
 }
});

test('resident stingrays reallocate scarce crab searches to shrimp and worms without increasing total effort',()=>{
 const e=coast();
 const full=patrolDiet('rays',e,key);
 changeFood(e,'swimmingCrabs',key,-1);
 const low=patrolDiet('rays',e,key);
 assert.ok(low.bedWorms>full.bedWorms&&low.seagrassShrimp>full.seagrassShrimp);
 assert.ok(low.swimmingCrabs<full.swimmingCrabs&&low.coquinaClams>0&&low[shell]>0);
 for(const d of [full,low])close(Object.values(d).reduce((x,y)=>x+y),1);
});
