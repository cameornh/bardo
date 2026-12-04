import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {mollusks,molluskYield} from '../src/asset-studio/coastal-mollusks.js';
import {feedingRates,canHunt} from '../src/asset-studio/coastal-diets.js';
import {advanceMigration,visitorMeal} from '../src/asset-studio/coastal-migration.js';
import {site,residuals,world,advance} from '../tools/coastal-recovery.mjs';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const food={bayScallops:'phytoplankton',coquinaClams:'phytoplankton',marshPeriwinkles:'benthicAlgae'};
const check=e=>{
 for(const x of Object.values(residuals(e)))close(x);
 const f=e.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
};

test('filtering and grazing follow separate populations and only bivalves clear the water',()=>{
 const e=new CoastalEcologySim();
 const rates=()=>feedingRates(e.resources,e.guilds);
 const all=rates();
 e.transfer('marshPeriwinkles',null,5,0);
 close(rates().filtered,all.filtered);
 close(all.removed.benthicAlgae-rates().removed.benthicAlgae,all.molluskMeals.marshPeriwinkles.benthicAlgae);
 e.transfer('bayScallops',null,5,0);
 close(rates().filtered,all.molluskMeals.coquinaClams.phytoplankton);
 e.transfer('coquinaClams',null,5,0);
 close(rates().filtered);
 e.step(96);
 for(const k of mollusks){
  close(e.guilds[k],.02);
  assert.equal(e.targetCount(k,100),0);
  close(e.transfer(food[k],k,.001,molluskYield),0);
 }
 check(e);
});

test('removing just one species leaves other mollusks feeding for two weeks',()=>{
 for(const k of mollusks){
  const e=world(2187,245);
  e.transfer(k,null,5,0);
  for(let i=0;i<14;i++)advance(e,245+i,0,24);
  close(e.guilds[k],.02);
  for(const other of mollusks)if(other!==k){
   assert.ok(e.guilds[other]>.02);
   assert.ok(e.fluxes.shellfish[other].meals[food[other]]>0);
  }
  check(e);
 }
});

test('visible feeding and catches replace only matching background meals after save and restore',()=>{
 const e=new CoastalEcologySim(),meal=.00001;
 const predators={bayScallops:'rays',coquinaClams:'shorebirds',marshPeriwinkles:'swimmingCrabs'};
 for(const k of mollusks){
  const before=e.guilds[k];
  close(e.transfer(food[k],k,meal,molluskYield,undefined,site),1);
  close(e.recordPredation(predators[k],k,meal/.018,undefined,site),1);
  close(e.guilds[k]-before,meal*(molluskYield-1));
 }
 const copy=new CoastalEcologySim();
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(.25);
  close(sim.energyFlow.replacedFeeding,6*meal);
  sim.step(24);
  close(sim.energyFlow.replacedFeeding,6*meal);
  check(sim);
 }
 assert.deepEqual(copy.molluskBudgets,e.molluskBudgets);
});

test('passing rays exhaust a local scallop bed without taking snails or coquinas',()=>{
 const e=new CoastalEcologySim(),ray='cownose-ray';
 const before=e.guilds.coquinaClams;
 close(e.recordPredation(ray,'marshPeriwinkles',1,undefined,site));
 const opening=e.foodAt('bayScallops',site);
 assert.ok(e.recordPredation(ray,'bayScallops',1,undefined,site)>0);
 assert.ok(e.foodAt('bayScallops',site)<opening && e.foodAt('bayScallops',site)>.02);
 // Force a whole-school removal to exercise the stock floor separately.
 assert.ok(visitorMeal(e,ray,'bayScallops',.018,site)>0);
 close(e.foodAt('bayScallops',site),.02);
 close(e.transfer('phytoplankton','bayScallops',.001,molluskYield,undefined,site));
 close(e.guilds.coquinaClams,before);
 assert.equal(canHunt({guild:ray},{guild:'bayScallops',foodSector:site},e),false);
 assert.ok(e.foodAt('bayScallops','gulf:2')>.02);
 e.transfer('bayScallops',null,5,0);
 advanceMigration(e,.25,{season:{day:155},waterTempC:26});
 close(e.migration[ray].mass);
 check(e);
});

test('pooled saves divide biomass and outstanding credits once',()=>{
 const e=new CoastalEcologySim(),old=e.snapshot();
 delete old.molluskBudgets;
 for(const k of mollusks)delete old.guilds[k];
 old.guilds.benthicMollusks=.62;
 const credit={amount:.0001,remaining:.25};
 old.mealCredits={benthicMollusks:{phytoplankton:credit},swimmingCrabs:{benthicMollusks:credit}};
 e.restore(old);
 close(e.guilds.benthicMollusks,.62);
 for(const k of mollusks)close(e.guilds[k],.22);
 e.step(.25);
 close(e.energyFlow.replacedFeeding,.0002);
 check(e);
});
