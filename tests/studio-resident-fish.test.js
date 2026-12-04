import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {residentFish,fishYield,fishCost} from '../src/asset-studio/coastal-resident-fish.js';
import {canHunt,feedingRates} from '../src/asset-studio/coastal-diets.js';
import {advance,world,residuals,site} from '../tools/coastal-recovery.mjs';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const check=e=>{
 for(const x of Object.values(residuals(e)))close(x);
 const f=e.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
};
const food={pinfish:'epiphytes',sheepsheadMinnows:'swaleLarvae'};

test('low oxygen stops feeding and raises mortality only in the affected habitat',()=>{
 for(const k of residentFish){
  const e=world(),other=residentFish.find(x=>x!==k);
  const rates=()=>feedingRates(e.resources,e.guilds,e).fishMeals;
  const before=rates();
  if(k==='pinfish')e.resources.marineOxygen=.03;
  else e.cycles.swaleDO=.08;
  assert.deepEqual(rates()[other],before[other]);
  assert.ok(before[k][food[k]]>0);
  for(const x of Object.values(rates()[k]))close(x);
  e.step(.01);
  assert.ok(e.fluxes.fish[k].hypoxia>0);
  close(e.fluxes.fish[other].hypoxia);
  check(e);
 }
});

test('seagrass shelters pinfish and marine hunters cannot take swale fish',()=>{
 const e=world();
 const rates=grass=>feedingRates(e.resources,e.guilds,e,.25,false,grass).fishCatches;
 assert.ok(rates(1).pinfish.spottedSeatrout<rates(.15).pinfish.spottedSeatrout);
 for(const guild of ['spottedSeatrout','southernFlounder']){
  assert.equal(canHunt({guild},{guild:'sheepsheadMinnows'},e),false);
  close(e.recordPredation(guild,'sheepsheadMinnows',.1,undefined,site));
 }
 assert.ok(e.recordPredation('southernFlounder','pinfish',1,undefined,site)>0);
 close(e.foodAt('pinfish',site),.02);
 assert.ok(e.foodAt('pinfish','gulf:2')>.02);
 close(e.transfer('epiphytes','pinfish',.001,fishYield,undefined,site));
 close(e.transfer('swaleLarvae','pinfish',.001,fishYield));
 close(e.transfer('epiphytes','sheepsheadMinnows',.001,fishYield));
 check(e);
});

test('observed fish meals and captures offset only their own background withdrawals across reload',()=>{
 const e=world(),meal=.00001;
 // Leave room for the local nutrient return even in saturated winter pools.
 const nutrient=e.cycles.swaleNutrients=1;
 for(const k of residentFish){
  const before=e.guilds[k],marine=e.resources.marineOxygen,swale=e.cycles.swaleDO;
  close(e.transfer(food[k],k,meal,fishYield,undefined,site),1);
  close(marine-e.resources.marineOxygen,k==='pinfish'?meal*fishCost:0);
  close(swale-e.cycles.swaleDO,k==='sheepsheadMinnows'?meal*fishCost:0);
  close(e.recordPredation(k==='pinfish'?'spottedSeatrout':'royalTerns',k,meal/.018,undefined,site),1);
  close(e.guilds[k]-before,meal*(fishYield-1));
 }
 assert.ok(e.cycles.swaleNutrients>nutrient);
 const copy=world();
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(.25);
  close(sim.energyFlow.replacedFeeding,4*meal);
  sim.step(24);
  close(sim.energyFlow.replacedFeeding,4*meal);
  check(sim);
 }
 assert.deepEqual(copy.fishBudgets,e.fishBudgets);
});

test('either population can disappear independently for two weeks',()=>{
 for(const k of residentFish){
  const e=world(2187,245),other=residentFish.find(x=>x!==k);
  e.transfer(k,null,5,0);
  for(let i=0;i<14;i++){
   for(let h=0;h<24;h+=6)advance(e,245+i,h,6);
   close(e.guilds[k],.02);
   assert.equal(e.targetCount(k,100),0);
   assert.ok(e.guilds[other]>.02);
  }
  assert.ok(e.fishBudgets[other].background[food[other]]>0);
  check(e);
 }
});

test('pooled saves preserve edible biomass and pay each pending meal only once',()=>{
 const e=world(),old=e.snapshot();
 delete old.fishBudgets;
 for(const k of residentFish)delete old.guilds[k];
 old.guilds.reefSwaleFish=.62;
 const credit={amount:.00001,remaining:.25};
 old.mealCredits={reefSwaleFish:{epiphytes:credit,swaleLarvae:{...credit}},royalTerns:{reefSwaleFish:credit}};
 e.restore(old);
 close(e.guilds.reefSwaleFish,.62);
 for(const k of residentFish)close(e.guilds[k],.32);
 assert.ok(!Object.keys(e.guilds).includes('reefSwaleFish'));
 e.step(.25);
 close(e.energyFlow.replacedFeeding,.00003);
 check(e);
});

test('live fish rise for oxygen only in their own water and resume feeding when it recovers',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),e=world();
 sim.spawn(land);
 const [pin,minnow]=['pinfish','killifish'].map(id=>sim.agents.find(a=>a.speciesId===id && land.height(a.x,a.z)<-.3));
 assert.equal(pin.guild,'pinfish');
 assert.equal(minnow.guild,'sheepsheadMinnows');
 sim.agents=[pin,minnow];
 const step=()=>{for(let i=0;i<12;i++)sim.step(1/30,land,{speed:1},{seaLevel:0,height:()=>0},e);};
 e.resources.marineOxygen=.03;
 e.cycles.swaleDO=1;
 const start=pin.y;
 step();
 assert.equal(pin.state,'surface-gulping');
 assert.ok(pin.y>start && pin.y<0);
 assert.equal(minnow.state,'foraging');
 e.resources.marineOxygen=1;
 e.cycles.swaleDO=.1;
 step();
 assert.equal(pin.state,'browsing');
 assert.equal(minnow.state,'surface-gulping');
 check(e);
});
