import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {hourlyLocalMeal} from '../src/asset-studio/coastal-diets.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {residuals} from '../tools/coastal-recovery.mjs';

const snail='marshPeriwinkles',site='bay:0',gulf='gulf:0',crab='swimmingCrabs';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function reload(snapshot){
 const e=new CoastalEcologySim();
 e.restore(JSON.parse(JSON.stringify(snapshot)));
 return e;
}
function check(e){
 for(const [k,x] of Object.entries(residuals(e)))assert.ok(x<1e-9,k+' '+x);
}

test('grazing wounds recycle directly into the swale through two reloads',t=>{
 const control=new CoastalEcologySim(),removed=new CoastalEcologySim();
 removed.transfer(snail,null,5,0,undefined,site);
 let copy=reload(control.snapshot());
 for(let i=0;i<96;i++){
  for(const e of [control,removed,copy]){
   e.step(.25);
   check(e);
  }
  if(i===0){
   assert.ok(control.cycles.grassWounds>0);
   close(control.molluskBudgets[snail].marsh.recycled);
  }
  assert.ok(!('marshFungi' in control.cycles));
  if(i===1)assert.ok(control.molluskBudgets[snail].marsh.recycled>0);
  if(i===4 || i===75)copy=reload(copy.snapshot());
  assert.deepEqual(control.molluskBudgets[snail],copy.molluskBudgets[snail]);
 }
 const m=control.molluskBudgets[snail].marsh;
 for(const key of ['rasped','recycled','overflow'])assert.ok(m[key]>0,key);
 close(removed.foodAt('grassWounds',site));
 assert.ok(removed.foodAt('grassWounds','bay:1')>0);
 assert.ok(removed.foodAt('swaleFloraVigor',site)>control.foodAt('swaleFloraVigor',site));
 t.diagnostic(JSON.stringify({m,intact:control.cycles.swaleFloraVigor,removed:removed.foodAt('swaleFloraVigor',site)}));
 copy.cycles.grassWounds+=.001;
 close(residuals(copy).marsh,.001);
});

test('a snail at a live culm harvests local algae once, including across a save before settlement',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=new CoastalEcologySim();
 sim.spawnSector(0,land,'bay');
 const a=sim.agents.find(p=>p.guild===snail && p.stem);
 e.step(8);
 const near=e.foodAt('benthicAlgae',site),other=e.foodAt('benthicAlgae','bay:1');
 Object.assign(a,{foodSector:site,satiation:.1,fear:0});
 const ctx={land,ecology:e,windSpd:0,windX:0,windZ:0,seaLevel:a.bedY-.25,
  time:1,waterHeightAtFn:()=>ctx.seaLevel,elapsedHours:.05};
 updateAgentAI({...a,isPlaced:true},.05,ctx,true);
 close(e.foodAt('benthicAlgae',site),near);
 updateAgentAI(a,.05,ctx);
 const b=e.molluskBudgets[snail],meal=b.observed.benthicAlgae;
 assert.ok(meal>0);
 assert.match(a.stateLabel,/algal film/);
 close(near-e.foodAt('benthicAlgae',site),meal*PATCH_COUNT);
 close(other,e.foodAt('benthicAlgae','bay:1'));
 assert.ok(e.foodAt('marshScrapes',site)>0);
 const copy=reload(e.snapshot());
 const paid=e.energyFlow.replacedFeeding;
 for(const world of [copy,e]){
  world.step(.25);
  close(world.energyFlow.replacedFeeding-paid,meal);
  close(world.cycles.marshScrapes);
  check(world);
 }
 assert.deepEqual(copy.molluskBudgets[snail],e.molluskBudgets[snail]);
});

test('only blue crabs can take snails in a flooded patch and a passing wave changes reach',()=>{
 const e=new CoastalEcologySim();
 const p={guild:snail,foodSector:gulf,x:1,z:0,y:.10,bedY:0,alive:true};
 const a={guild:crab,x:1,z:0,y:.04,energy:.4,speciesId:'blue-crab'};
 const ctx={ecology:e,seaLevel:.2,waterHeightAtFn:()=>.03};
 assert.equal(consumePrey(a,p,.2,ctx),false);
 ctx.waterHeightAtFn=()=>.12;
 assert.equal(consumePrey({...a,speciesId:'speckled-crab'},p,.2,ctx),false);
 assert.ok(consumePrey(a,p,.2,ctx));
 assert.ok(consumePrey({guild:'laughingGulls',energy:.4},{...p,alive:true,visibility:1,y:.01},.2,ctx));
 e.step(.25);
 const rows=e.molluskBudgets[snail].audit.rows;
 for(const id of [crab,'laughingGulls'])assert.ok(rows[id].observed>0 && rows[id].background>0);
 assert.ok(rows[crab].sediment>0 && rows.laughingGulls.guano>0);
 check(e);
 const isolated=new CoastalEcologySim();
 changeFood(isolated,crab,gulf,-5,'blue-crab');
 assert.ok(isolated.foodAt('speckled-crab',gulf)>.02);
 close(hourlyLocalMeal(isolated,crab,snail,gulf));
 close(isolated.recordPredation(crab,snail,.1,undefined,gulf));
 assert.ok(hourlyLocalMeal(isolated,crab,snail,'gulf:1')>0);
 isolated.step(.25);
 close(isolated.fluxes.unseenMeals.swimmingCrabs.marshPeriwinkles.weights[gulf]);
});

test('older saves start the marsh balance at their existing stocks',()=>{
 const e=new CoastalEcologySim();
 e.step(.25);
 const save=e.snapshot();
 delete save.molluskBudgets[snail].audit;
 delete save.molluskBudgets[snail].marsh;
 for(const k of ['marshScrapes','grassWounds']){
  delete save.cycles[k];
  delete save.foodPatches[k];
 }
 const copy=reload(save);
 copy.step(1);
 check(copy);
});

test('older fungal stores disappear on restore without changing the snail balance or current wounds',()=>{
 const e=new CoastalEcologySim();
 e.step(8);
 const save=e.snapshot(),b=save.molluskBudgets[snail];
 save.cycles.marshFungi=.01;
 save.foodPatches.marshFungi={cells:{[site]:{meal:{paid:.002}}}};
 b.marsh.invaded=.005;
 for(const ledger of [b.observed,b.background]){
  ledger.marshFungi=.001;
  b.opening-=.001;
 }
 const copy=reload(save);
 close(copy.cycles.grassWounds,e.cycles.grassWounds);
 close(copy.guilds[snail],e.guilds[snail]);
 check(copy);
 copy.step(1);
 check(copy);
 assert.ok(!JSON.stringify(copy.snapshot()).includes('marshFungi'));
 assert.deepEqual(copy.molluskBudgets[snail],reload(copy.snapshot()).molluskBudgets[snail]);
});

test('a controlled hourly blue crab removal reduces grazing wounds locally',t=>{
 const control=new CoastalEcologySim(),hunted=new CoastalEcologySim();
 for(let i=0;i<24;i++){
  // Fixed catch to isolate the cascade from changes in the hunting rate.
  close(hunted.recordPredation(crab,snail,.003,undefined,site,undefined,'blue-crab'),1);
  control.step(1);
  hunted.step(1);
  check(hunted);
 }
 const delta={};
 for(const key of [snail,'grassWounds','swaleFloraVigor']){
  delta[key]=hunted.foodAt(key,site)-control.foodAt(key,site);
  assert.ok(key==='swaleFloraVigor'?delta[key]>0:delta[key]<0,key);
 }
 t.diagnostic(JSON.stringify(delta));
});
