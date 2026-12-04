import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {swashClearing,moleYield,moleFeedingCost} from '../src/asset-studio/coastal-mole-crabs.js';
import {feedingRates} from '../src/asset-studio/coastal-diets.js';
import {world,advance,site,residuals} from '../tools/coastal-recovery.mjs';

const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
const foods=['phytoplankton','plankton'];
const predators=['ghostCrabs','surfFish','swimmingCrabs','laughingGulls','shorebirds','redDrum'];
function check(e){
 for(const v of Object.values(residuals(e)))close(v);
 const f=e.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
}

test('local filtration clears water and feeds the bed, observed meals replace matching background flows once',()=>{
 const e=new CoastalEcologySim(),b=e.moleCrabBudget,h=.25,meal=.00005;
 const before=e.guilds.moleCrabs,turbidity=e.cycles.waterTurbidity,bed=e.resources.sedimentFood;
 for(const k of foods){
  const local=e.foodAt(k,site);
  close(e.transfer(k,'moleCrabs',meal,moleYield,undefined,site),1);
  assert.ok(e.foodAt(k,site)<local);
  close(b.observed[k],meal);
 }
 close(e.guilds.moleCrabs-before,2*meal*moleYield);
 close(e.cycles.waterTurbidity,turbidity*Math.exp(-swashClearing*meal));
 close(e.resources.sedimentFood-bed,2*meal*(1-moleYield-moleFeedingCost));
 for(const k of predators){
  close(e.recordPredation(k,'moleCrabs',meal/.018,undefined,site),1);
  close(b.predators[k],meal);
 }
 const full=feedingRates(e.resources,e.guilds,undefined,h),net=feedingRates(e.resources,e.guilds,e,h);
 for(const k of foods)close(h*(full.moleMeals[k]-net.moleMeals[k]),meal);
 for(const k of predators)close(h*(full.moleCatches[k]-net.moleCatches[k]),meal);
 check(e);
 const copy=new CoastalEcologySim();
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(h);
  close(sim.energyFlow.replacedFeeding,meal*(foods.length+predators.length));
  sim.step(12);
  check(sim);
 }
 assert.deepEqual(b,copy.moleCrabBudget);
});

test('a two-day plankton shortage reduces mole crabs and pompano catches, survivors recover with the supply',t=>{
 const control=world(2187,60),trial=world(2187,60);
 for(let i=0;i<144;i++){
  // Flush both edible pools hourly. Shelf exchange continues between flushes.
  if(i<48)for(const k of foods){
   trial.marineBudget.exports+=trial.resources[k]-.02;
   trial.resources[k]=.02;
  }
  for(const e of [control,trial])advance(e,60+Math.floor(i/24),i%24,1);
  if(i===47||i===143){
   const stock=e=>e.guilds.moleCrabs-.02;
   const ratio=stock(trial)/stock(control);
   const catches=trial.fluxes.moles.catches.surfFish/control.fluxes.moles.catches.surfFish;
   t.diagnostic((i+1)+' h, fraction of control biomass '+ratio+', pompano catch rate '+catches);
   assert.ok(i===47?ratio>0 && ratio<.4 && catches<.4:Math.abs(1-ratio)<.1 && Math.abs(1-catches)<.1);
   check(trial);
   check(control);
  }
 }
});

test('old saves rebase at current stock and complete depletion persists despite renewed plankton',()=>{
 const e=world(2187,145),old=e.snapshot();
 delete old.moleCrabBudget;
 e.restore(old);
 close(e.moleCrabBudget.opening,e.guilds.moleCrabs-.02);
 e.transfer('moleCrabs',null,5,0);
 for(const k of foods){
  e.depositFood(k,site,.05);
  close(e.transfer(k,'moleCrabs',.01,moleYield,undefined,site));
 }
 e.step(96);
 close(e.guilds.moleCrabs,.02);
 assert.equal(e.targetCount('moleCrabs',100),0);
 for(const k of foods)close(e.moleCrabBudget.background[k]);
 for(const k of predators)close(e.moleCrabBudget.catches[k]);
 check(e);
});
