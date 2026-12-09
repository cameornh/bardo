import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {world,advance,residuals} from '../tools/coastal-recovery.mjs';

const flat='bay:0',guild='fiddlerCrabs',hunter='swimmingCrabs';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function reload(save){
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(save)));
 return copy;
}
function check(e){
 for(const [k,x] of Object.entries(residuals(e)))assert.ok(Math.abs(x)<1e-9,k+' '+x);
 close(e.shoreCrabBalance(guild));
 close(e.swimmingCrabBalance());
}

test('a wave at the lip or a nearby blue crab sends a fiddler all the way home',()=>{
 for(const trigger of ['lip','predator']){
  const land=new Wetland(2187,{dayOfYear:30}),sim=new CoastalFaunaSim(2187);
  const e=sim.ecology=new CoastalEcologySim();
  sim.spawnSector(0,land,'bay');
  const a=sim.agents.find(a=>a.guild===guild);
  land.height=()=>.08;
  Object.assign(a,{sex:'F',state:'feeding',x:a.burrowX+.11,z:a.burrowZ,energy:.4,satiation:.1,fear:0,alertStage:0});
  const blue={guild:hunter,speciesId:'blue-crab',x:a.x+.15,z:a.z,y:.08,energy:.4};
  const ctx={land,ecology:e,time:0,elapsedHours:.001,seaLevel:0,windSpd:0,windX:0,windZ:0,
   swimmingCrabs:trigger==='predator'?[blue]:[],
   waterHeightAtFn:(_sea,_land,x)=>x===blue.x || (trigger==='lip' && x===a.burrowX) ? .09 : .02};
  const tick=()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);};
  tick();
  assert.equal(a.state,trigger==='lip'?'returning':'vigilant');
  for(let i=0;i<20;i++)tick();
  assert.equal(a.state,'burrowed');
  close(a.x,a.burrowX);close(a.z,a.burrowZ);
  assert.deepEqual(e.shoreCrabBudgets[guild].observed,{});
  ctx.waterHeightAtFn=()=>.1;
  assert.equal(consumePrey(blue,a,.2,ctx),false);
 }
});

test('a passing crest opens a strike window only for a live blue crab',()=>{
 const e=new CoastalEcologySim(),site='gulf:0';
 const p={guild,foodSector:site,x:1,z:0,y:.09,bedY:.08,alive:true};
 const a={guild:hunter,x:1,z:0,y:.04,energy:.4,speciesId:'blue-crab'};
 const ctx={ecology:e,seaLevel:.12,waterHeightAtFn:()=>.02};
 assert.equal(consumePrey(a,p,.2,ctx),false);
 ctx.waterHeightAtFn=()=>.09;
 assert.equal(consumePrey({...a,speciesId:'speckled-crab'},p,.2,ctx),false);
 assert.ok(consumePrey(a,p,.2,ctx));
 e.step(.25);
 // One crab takes only part of the local ration. The rest remains available.
 const pending=e.fluxes.unseenMeals[hunter][guild];
 assert.ok(pending.weights[site]>0 && pending.weights[site]<pending.rest);
 const meal=e.shoreCrabBudgets[guild].audit.rows[hunter];
 assert.ok(meal.observed>0 && meal.background>0 && meal.sediment>0);
 close(meal.litter);
 check(e);
 const isolated=new CoastalEcologySim();
 changeFood(isolated,hunter,site,-5,'blue-crab');
 isolated.startShoreBudget();
 assert.ok(isolated.foodAt('speckled-crab',site)>.02);
 close(hourlyLocalMeal(isolated,hunter,guild,site));
 close(isolated.recordPredation(hunter,guild,.1,undefined,site));
 assert.ok(hourlyLocalMeal(isolated,hunter,guild,'gulf:1')>0);
 isolated.step(.25);
 close(isolated.fluxes.unseenMeals[hunter][guild].weights[site]);
 check(isolated);
});

test('local algal and wrack rations, catches and mortality reconcile through a tidal day and reloads',t=>{
 const e=world(2187,60);
 e.liveCalendar=true;
 for(const id of ['wrack','benthicAlgae']){
  const before=e.foodAt(id,flat);
  assert.ok(e.feedLocal(guild,id,flat,1));
  close(e.feedLocal(guild,id,flat,1));
  assert.ok(e.foodAt(id,flat)<before);
  assert.ok(e.feedLocal(guild,id,'bay:1',1,.1));
 }
 let copy=reload(e.snapshot()),peak=0,low=Infinity,high=-Infinity;
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,60+Math.floor(i/96),i%96/4,.25);
   check(sim);
   peak=Math.max(peak,residuals(sim).fiddlerTransfers);
  }
  if(!i)for(const id of ['wrack','benthicAlgae'])close(e.fluxes.unseenMeals[guild][id].weights[flat]);
  low=Math.min(low,e.tide.effectiveDatumM);high=Math.max(high,e.tide.effectiveDatumM);
  if(i===46)copy=reload(copy.snapshot());
 }
 assert.ok(high-low>.1);
 const audit=e.shoreCrabBudgets[guild].audit;
 assert.deepEqual(copy.shoreCrabBudgets[guild],e.shoreCrabBudgets[guild]);
 for(const id of ['wrack','benthicAlgae']){
  const row=audit.food.rows[id];
  assert.ok(row.observed>0 && row.background>0 && row.litter>0);
  close(row.sediment);
 }
 assert.ok(audit.loss.carrion>0 && audit.loss.litter>0 && audit.loss.sediment>0);
 assert.ok(audit.rows[hunter].background>0);
 t.diagnostic(JSON.stringify({peak,low,high}));
 const save=e.snapshot();
 delete save.shoreCrabBudgets[guild].audit;
 const legacy=reload(save);
 legacy.step(.25);
 check(legacy);
});

test('flood washout and dry losses use separate stores and export excess',()=>{
 const e=new CoastalEcologySim();
 const loss=e.shoreCrabBudgets[guild].audit.loss;
 const lose=wet=>e.transfer(guild,null,.0001,0,undefined,flat,0,false,wet);
 lose(true);close(loss.sediment,.0001);close(loss.litter);
 lose(false);close(loss.litter,.0001);
 check(e);
 e.cycles.detritusPool=3.2;
 e.resources.sedimentFood=5;
 lose(false);lose(true);
 close(loss.overflow,.0002);
 close(residuals(e).fiddlerTransfers);
});

test('a blue crab can cross a shallow flat, but a mobile fiddler can beat it to shelter',()=>{
 for(const mobile of [false,true]){
  const land=new Wetland(2187,{dayOfYear:60}),sim=new CoastalFaunaSim(2187);
  const e=sim.ecology=new CoastalEcologySim();
  sim.spawnSector(0,land,'bay');
  const a=sim.agents.find(a=>a.speciesId==='blue-crab');
  const p=sim.agents.find(a=>a.guild===guild);
  land.height=()=>.08;
  Object.assign(a,{x:p.x-.55,z:p.z,y:.11,energy:.25,hunger:.85,satiation:.1,fear:0,visibility:1,foodSector:flat});
  Object.assign(p,{burrowX:p.x+.11,burrowZ:p.z,alertStage:0,fear:0,y:.09,bedY:.08,burrowDepth:0,state:'feeding',visibility:1,foodSector:flat});
  // Same starting geometry, with and without escape.
  const ctx={land,ecology:e,time:0,elapsedHours:.001,seaLevel:.14,windSpd:0,windX:0,windZ:0,
   swimmingCrabs:[a],fiddlers:[p],waterHeightAtFn:()=>.14,sea:{flow:()=>({x:0,z:0})}};
  for(let i=0;i<80 && p.visibility>0;i++){
   ctx.time+=.05;
   if(mobile)updateAgentAI(p,.05,ctx);
   if(p.state==='burrowed')break;
   updateAgentAI(a,.05,ctx);
   assert.ok(a.visibility>0);
  }
  if(mobile){
   assert.equal(p.state,'burrowed');
   close(e.shoreCrabBudgets[guild].predators[hunter]??0);
   assert.equal(consumePrey(a,p,.2,ctx),false);
  }else assert.ok(e.shoreCrabBudgets[guild].predators[hunter]>0);
  check(e);
 }
});
