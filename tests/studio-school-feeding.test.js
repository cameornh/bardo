import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {changeFood,feedingResponse,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {baitTransferError,baitYield,pickEggs,startBaitfish,settleBaitfish} from '../src/asset-studio/coastal-baitfish.js';
import {schoolRation} from '../src/asset-studio/coastal-fish-nursery.js';

const key='gulf:0',away='bay:3',eggs='baitfish.eggs';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
function school(spawn=.01,early=.01,late=.01){
 const e=new CoastalEcologySim({naturalOrigins:true});
 e.baitfishBudget=startBaitfish(e,1,spawn,{early,late});
 return e;
}
function settle(e,paid=0){
 // Isolate search and development from plankton captures and new spawning.
 const q={feeding:0,waste:0,respiration:0,mortality:0,predation:0,paid};
 settleBaitfish(e,.25,{season:{day:6},waterTempFactor:1},q);
 for(const x of [baitTransferError(e),e.marineBalance(),...Object.values(e.baitfishBalance())])close(x);
 return e.baitfishBudget;
}

test('mouth opening, prey depth, oxygen and spare handling time limit incidental predation',()=>{
 const ration=(len,zoo=.02,air=1)=>schoolRation(len,1,1,1,zoo,air);
 const small=ration(.019),middle=ration(.064),large=ration(.1);
 assert.deepEqual(small,{egg:0,first:0,last:0});
 assert.deepEqual(ration(.1,1,.02),small);
 assert.ok(middle.egg>middle.first&&middle.first>0);
 close(middle.last);
 assert.ok(large.last>0&&large.first>middle.first);
 assert.ok(ration(.064,2).egg<middle.egg);
 const saturated=schoolRation(.1,1e6,1e6,1e6,2,1);
 assert.ok(saturated.egg+saturated.first+saturated.last+feedingResponse(1.98)<=1);
 const full=settle(school(),1);
 close(full.young.caught);close(full.young.eggPredation);
 const late=settle(school(0,0,.01));
 close(late.young.caught);
});

test('unobserved schools take only overlapping cohorts and recycle the meal once',()=>{
 const e=school();
 // Relocate the school without adding predators or moving the eggs.
 const change=-changeFood(e,'baitfish',away,-1);
 close(changeFood(e,'baitfish',key,change),change);
 const remaining=e.foodAt(eggs,away)*Math.exp(-.25/24);
 close(pickEggs(e,away,.064,.25));
 const b=settle(e),n=b.young,row=b.audit.rows.baitfish;
 close(e.foodAt(eggs,away),remaining);
 assert.ok(e.foodAt(eggs,key)<remaining);
 assert.ok(n.eggPredation>0&&n.caught>0);
 close(n.eggPredation+n.caught,row.background);
 close(row.background,b.feeding);
 close(row.gain,baitYield*b.feeding);
 close(row.gain+row.respiration+row.recycled+row.overflow,row.background);
 close(row.observed);
 const empty=school(0,0,0);
 close(pickEggs(empty,key,.064,.25));close(settle(empty).feeding);
});

test('a local egg bite replaces background intake and survives a save before settlement',()=>{
 const e=school(.01,0,0),control=school(.01,0,0);
 close(pickEggs(e,key,.019,.25));
 assert.ok(pickEggs(e,key,.064,.25)>0);
 const observed=e.baitfishBudget.visibleMeals;
 close(e.foodAt(eggs,key),.01-PATCH_COUNT*observed);
 close(e.foodAt(eggs,away),.01);
 const copy=school();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 const b=settle(e),unseen=settle(control);
 assert.deepEqual(settle(copy),b);
 close(e.energyFlow.replacedFeeding,observed);
 close(b.audit.rows.baitfish.observed,observed);
 assert.ok(Math.abs(b.feeding-unseen.feeding)<observed*.01);
 close(b.young.caught);
 close(b.young.eggPredation,b.feeding);
});

test('a partial ration provides only the satiety of the eggs actually taken',()=>{
 const e=school(),other=school();
 const full=pickEggs(e,key,.064,1);
 assert.ok(full>0);
 close(pickEggs(other,key,.064,2),.5*full);
 close(e.baitfishBudget.visibleMeals,other.baitfishBudget.visibleMeals);
});

test('only a feeding, free-swimming school member can pick up eggs',()=>{
 const land=new Wetland(788,{dayOfYear:155,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(788);
 sim.spawnSector(0,land,'gulf');
 const fish=sim.agents.find(a=>a.guild==='baitfish'&&a.bedY<-.2);
 assert.ok(fish);
 function trial(change){
  const a={...structuredClone(fish),satiation:.3,foodSector:key,panicTimer:0,...change};
  const e=school();
  updateAgentAI(a,.05,{land,ecology:e,windSpd:3,windX:3,windZ:0,worldAtShoreFn:worldAtShore,
   waterHeightAtFn:()=>0,elapsedHours:.01,time:1,seaLevel:0});
  close(baitTransferError(e));close(e.baitfishBalance().fish);
  return e.baitfishBudget.young.eggPredation;
 }
 assert.ok(trial({})>0);
 close(trial({panicTimer:.5,escapeX:1,escapeZ:0}));
 close(trial({isPlaced:true}));
 close(trial({satiation:1}));
 close(trial({sizeScale:.08}));
});
