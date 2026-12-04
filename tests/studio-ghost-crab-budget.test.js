import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {feedingRates} from '../src/asset-studio/coastal-diets.js';
import {world} from '../tools/coastal-recovery.mjs';

const site='gulf:0';
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function check(e){
 close(e.ghostCrabBalance());
 close(e.hopperBalance());
 for(const v of Object.values(e.shoreBalance()))close(v);
 const f=e.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
}

test('crab feeding and gull catches replace only the same background meals',()=>{
 const e=new CoastalEcologySim(),b=e.ghostCrabBudget,h=.25,meal=.0001;
 for(const k of ['beachHoppers','moleCrabs'])close(e.recordPredation('ghostCrabs',k,meal/.018,undefined,site),1);
 close(e.transfer('wrack','ghostCrabs',meal,.28,undefined,site),1);
 close(e.transfer('ghostCrabs','laughingGulls',meal,.35,undefined,site),1);
 close(b.predators.laughingGulls,meal);
 close(b.respiration,.15*3*meal);
 const full=feedingRates(e.resources,e.guilds,undefined,h),net=feedingRates(e.resources,e.guilds,e,h);
 for(const k of Object.keys(full.crabMeals)){
  close(h*(full.crabMeals[k]-net.crabMeals[k]),b.observed[k]??0);
 }
 close(h*(full.birdMeals.laughingGulls.ghostCrabs-net.birdMeals.laughingGulls.ghostCrabs),meal);
 check(e);
 const copy=new CoastalEcologySim();
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(h);
  close(sim.energyFlow.replacedFeeding,4*meal);
  sim.step(12);
  check(sim);
 }
 assert.deepEqual(b,copy.ghostCrabBudget);
});

test('eggs, chicks, carrion and deaths use finite stocks and old saves rebase',()=>{
 const e=world(2187,145),b=e.ghostCrabBudget;
 for(const egg of [true,false]){
  close(e.recordNestRaid('ghostCrabs','laughingGulls',egg,.0001,site),1);
  close(b.observed['laughingGulls.'+(egg?'eggs':'chicks')],.0000004);
 }
 const car={foodSector:site,nutrition:e.recordDeath('ghostCrabs','age',true,site,.4)};
 const available=e.energyFlow.carrion;
 assert.ok(e.consumeRemains(car,1,'ghostCrabs')>0);
 close(b.observed.carrion,available);
 close(e.consumeRemains(car,1,'ghostCrabs'));
 check(e);
 const old=e.snapshot();
 delete old.ghostCrabBudget;
 old.shoreBudget.mealWaste+=old.shoreBudget.crabReturns;
 delete old.shoreBudget.crabReturns;
 e.restore(old);
 e.step(24);
 check(e);
});

test('depleted crabs neither recover for free nor consume broods or carcasses',()=>{
 const e=world(2187,145);
 e.transfer('ghostCrabs',null,5,0);
 const car={foodSector:site,nutrition:e.recordDeath('moleCrabs','age',true,site,.3)};
 const eggs=e.seabirdBudgets.laughingGulls.eggs;
 close(e.recordNestRaid('ghostCrabs','laughingGulls',true,.1,site));
 close(e.seabirdBudgets.laughingGulls.eggs,eggs);
 close(e.consumeRemains(car,1,'ghostCrabs'));
 close(e.transfer('wrack','ghostCrabs',.001,.28,undefined,site));
 e.depositFood('wrack',site,.05);
 e.step(96);
 close(e.guilds.ghostCrabs,.02);
 assert.equal(e.targetCount('ghostCrabs',100),0);
 for(const meal of Object.values(e.ghostCrabBudget.background))close(meal);
 check(e);
});
