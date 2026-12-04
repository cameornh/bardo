import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {swimmerYield,swimmerFeedingCost} from '../src/asset-studio/coastal-crab-budget.js';
import {dietFor,feedingRates} from '../src/asset-studio/coastal-diets.js';
import {world,advance,site,residuals} from '../tools/coastal-recovery.mjs';

const foods=Object.keys(dietFor('swimmingCrabs'));
const predators=['redDrum','rays','coastalSharks'];
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function check(e){
 for(const v of Object.values(residuals(e)))close(v);
 const f=e.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
}

test('observed swimming crab meals and captures replace regional consumption once across saves',()=>{
 const e=new CoastalEcologySim(),b=e.swimmingCrabBudget,h=.25,meal=.00001;
 const before=e.guilds.swimmingCrabs,bed=e.resources.sedimentFood;
 for(const k of foods){
  const local=e.foodAt(k,site);
  close(k==='benthicAlgae'?e.transfer(k,'swimmingCrabs',meal,swimmerYield,undefined,site):
   e.recordPredation('swimmingCrabs',k,meal/.018,undefined,site),1);
  assert.ok(e.foodAt(k,site)<local,k);
  close(b.observed[k],meal);
 }
 close(e.guilds.swimmingCrabs-before,foods.length*meal*swimmerYield);
 close(e.resources.sedimentFood-bed,foods.length*meal*(1-swimmerYield-swimmerFeedingCost));
 for(const k of predators){
  close(e.recordPredation(k,'swimmingCrabs',meal/.018,undefined,site),1);
  close(b.predators[k],meal);
 }
 const full=feedingRates(e.resources,e.guilds,undefined,h),net=feedingRates(e.resources,e.guilds,e,h);
 for(const k of foods)close(h*(full.swimmerMeals[k]-net.swimmerMeals[k]),meal);
 for(const k of predators)close(h*(full.swimmerCatches[k]-net.swimmerCatches[k]),meal);
 check(e);
 const copy=new CoastalEcologySim();
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(h);
  close(sim.energyFlow.replacedFeeding,meal*(foods.length+predators.length));
  sim.step(12);
  check(sim);
 }
 assert.deepEqual(b,copy.swimmingCrabBudget);
});

test('two days of prey shortage and predator removal have opposite effects on swimming crabs',t=>{
 const control=world(2187,60),short=world(2187,60),release=world(2187,60);
 const stock=e=>e.guilds.swimmingCrabs-.02;
 for(let i=0;i<240;i++){
  if(i<48){
   // Keep a breeding remnant of each finite prey population. Removing
   // every mollusk permanently changes the food web after the shortage.
   for(const k of foods)if(k!=='moleCrabs'){
    const amount=short.molluskBudgets[k]?short.guilds[k]-.02-.1*(control.guilds[k]-.02):5;
    short.transfer(k,null,amount,0);
   }
   for(const k of predators)release.transfer(k,null,5,0);
  }
  for(const e of [control,short,release])advance(e,60+Math.floor(i/24),i%24,1);
  if(i===47||i===239){
   const reduced=stock(short)/stock(control),released=stock(release)/stock(control);
   t.diagnostic((i+1)+' h, fraction of control, food shortage '+reduced+', predator removal '+released);
   if(i===47){
    assert.ok(reduced>0 && reduced<.65 && released>1.2);
    for(const k of predators)assert.ok(release.fluxes.swimmers.catches[k]<control.fluxes.swimmers.catches[k]*.4,k);
   }else assert.ok(Math.abs(1-reduced)<.1);
   for(const e of [control,short,release])check(e);
  }
 }
});

test('shelter reduces encounters and depletion persists after restoring a legacy save',()=>{
 const e=world(2187,145),old=e.snapshot();
 const catches=grass=>feedingRates(e.resources,e.guilds,e,.25,false,grass).swimmerCatches;
 const bare=catches(0),meadow=catches(1);
 for(const k of predators)assert.ok(meadow[k]<bare[k]);
 delete old.swimmingCrabBudget;
 e.restore(old);
 close(e.swimmingCrabBudget.opening,e.guilds.swimmingCrabs-.02);
 e.transfer('swimmingCrabs',null,5,0);
 for(const k of foods)close(e.transfer(k,'swimmingCrabs',.01,swimmerYield,undefined,site));
 e.step(96);
 close(e.guilds.swimmingCrabs,.02);
 assert.equal(e.targetCount('swimmingCrabs',100),0);
 for(const k of foods)close(e.swimmingCrabBudget.background[k]);
 for(const k of predators)close(e.swimmingCrabBudget.catches[k]);
 check(e);
});

test('a sheltered crab requires a closer strike while a swimming one is exposed',async()=>{
 const {consumePrey}=await import('../src/asset-studio/coastal-ai.js');
 for(const [height,canopy,success] of [[.04,1,false],[.04,0,true],[.3,1,true]]){
  const ecology=new CoastalEcologySim();
  const shark={guild:'coastalSharks',x:0,z:0,energy:.4,satiation:.2};
  const crab={guild:'swimmingCrabs',x:.47,z:0,y:height,bedY:0,bedCanopy:canopy};
  assert.equal(consumePrey(shark,crab,.3,{ecology}),success);
  if(!success){
   shark.x=.25;
   assert.ok(consumePrey(shark,crab,.3,{ecology}));
  }
  check(ecology);
 }
});
