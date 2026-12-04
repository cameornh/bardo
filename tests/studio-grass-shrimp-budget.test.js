import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {shrimpYield,shrimpFeedingCost,shrimpDissolvedShare} from '../src/asset-studio/coastal-crab-budget.js';
import {feedingRates} from '../src/asset-studio/coastal-diets.js';
import {advance,residuals,site,world} from '../tools/coastal-recovery.mjs';

const foods=['epiphytes','sedimentFood','plankton'];
const predators=['swimmingCrabs','surfFish','redDrum','spottedSeatrout','southernFlounder','royalTerns','rays','coastalSharks'];
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
const stock=e=>e.guilds.seagrassShrimp-.02;
function check(e){
 for(const v of Object.values(residuals(e)))close(v);
 const f=e.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
}

test('observed shrimp feeding and eight predators offset the same background meals once across saves',()=>{
 const e=new CoastalEcologySim(),meal=.00001,h=.25;
 const before=stock(e),bed=e.resources.sedimentFood,nutrients=e.resources.marineNutrients;
 for(const k of foods){
  const local=e.foodAt(k,site);
  close(e.transfer(k,'seagrassShrimp',meal,shrimpYield,undefined,site),1);
  assert.ok(e.foodAt(k,site)<local,k);
  close(e.shrimpBudget.observed[k],meal);
 }
 const waste=foods.length*meal*(1-shrimpYield-shrimpFeedingCost);
 close(stock(e)-before,foods.length*meal*shrimpYield);
 close(e.resources.sedimentFood-bed,waste*(1-shrimpDissolvedShare)-meal);
 close(e.resources.marineNutrients-nutrients,waste*shrimpDissolvedShare);
 for(const k of predators){
  close(e.recordPredation(k,'seagrassShrimp',meal/.018,undefined,site),1);
  close(e.shrimpBudget.predators[k],meal);
 }
 const gross=feedingRates(e.resources,e.guilds,undefined,h,false,e.cycles.seagrassHealth,e.cycles.waterTurbidity),net=feedingRates(e.resources,e.guilds,e,h);
 for(const k of foods)close(h*(gross.shrimpMeals[k]-net.shrimpMeals[k]),meal);
 for(const k of predators)close(h*(gross.shrimpCatches[k]-net.shrimpCatches[k]),meal);
 check(e);
 const copy=new CoastalEcologySim();
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(h);
  close(sim.energyFlow.replacedFeeding,meal*(foods.length+predators.length));
  sim.step(24);
  check(sim);
 }
 assert.deepEqual(e.shrimpBudget,copy.shrimpBudget);
});

test('legacy saves start with current shrimp biomass and complete depletion persists',()=>{
 const e=world(),old=e.snapshot();
 delete old.shrimpBudget;
 e.restore(old);
 close(e.shrimpBudget.opening,stock(e));
 e.transfer('seagrassShrimp',null,5,0);
 for(const k of foods)close(e.transfer(k,'seagrassShrimp',.001,shrimpYield,undefined,site));
 e.step(96);
 close(stock(e));
 assert.equal(e.targetCount('seagrassShrimp',70),0);
 for(const k of foods)close(e.shrimpBudget.background[k]);
 for(const k of predators)close(e.shrimpBudget.catches[k]);
 check(e);
});

test('equal shrimp losses recover differently when seagrass rooting space is depleted',t=>{
 const intact=world(2187,245),thin=world(2187,245);
 thin.meadowBeds.fill(.35);
 thin.meadowCover=.35;
 for(const e of [intact,thin])e.transfer('seagrassShrimp',null,stock(e)*.6,0);
 const start=stock(intact);
 close(start,stock(thin));
 for(let i=0;i<336;i+=6){
  for(const e of [intact,thin])advance(e,245+Math.floor(i/24),i%24,6);
 }
 t.diagnostic(JSON.stringify({start,intact:stock(intact),depleted:stock(thin)}));
 assert.ok(stock(intact)>start && stock(thin)>0 && stock(thin)<stock(intact)*.75);
 for(const e of [intact,thin])check(e);
});
