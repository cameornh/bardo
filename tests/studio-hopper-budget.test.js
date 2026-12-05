import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {feedingRates} from '../src/asset-studio/coastal-diets.js';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const site='gulf:0';
function balanced(e){
 close(e.hopperBalance());
 for(const error of Object.values(e.shoreBalance()))close(error);
}

test('visible wrack meals and five predator catches replace exactly the matching regional transfers',()=>{
 const e=new CoastalEcologySim(),b=e.hopperBudget,h=.25,meal=.0001;
 const predators=['ghostCrabs','shorebirds','laughingGulls','racerunners','tigerBeetles'];
 close(e.transfer('wrack','beachHoppers',meal,.55,undefined,site),1);
 close(b.observedFood,meal);
 close(b.waste,meal*.30);
 close(b.respiration,meal*.15);
 for(const k of predators){
  close(e.transfer('beachHoppers',k,meal,.28,undefined,site),1);
  close(b.observed[k],meal);
 }
 balanced(e);
 const full=feedingRates(e.resources,e.guilds,undefined,h);
 const net=feedingRates(e.resources,e.guilds,e,h);
 close(h*(full.hopperIntake-net.hopperIntake),meal);
 for(const k of predators)close(h*(full.hopperCatches[k]-net.hopperCatches[k]),meal);
 e.step(h);
 close(e.energyFlow.replacedFeeding,6*meal);
 close(b.mortality,e.shoreBudget.hopperDeaths);
 assert.ok(b.mortality>0 && b.respiration>0);
 balanced(e);
});

test('a local landing concentrates hoppers and survives reload with outstanding credits',()=>{
 const e=new CoastalEcologySim(),copy=new CoastalEcologySim();
 e.depositFood('wrack',site,.05);
 e.step(1);
 assert.ok(e.foodAt('beachHoppers',site)>e.foodAt('beachHoppers','bay:0'));
 e.transfer('beachHoppers','ghostCrabs',.0001,.28,undefined,site);
 const save=e.snapshot();
 copy.restore(save);
 for(const sim of [e,copy]){sim.step(6);balanced(sim);}
 assert.deepEqual(e.hopperBudget,copy.hopperBudget);
 delete save.hopperBudget;
 // Old snapshots counted all litter together.
 save.shoreBudget.mealWaste+=save.shoreBudget.hopperDeaths;
 delete save.shoreBudget.hopperDeaths;
 copy.restore(save);
 close(copy.hopperBalance());
 copy.step(1);
 balanced(copy);
});

test('wrack and the seasons cannot feed or regenerate an absent hopper population',()=>{
 const e=new CoastalEcologySim();
 e.transfer('beachHoppers',null,5,0);
 e.depositFood('wrack',site,.05);
 for(const dayOfYear of [60,145,240,320]){
  e.step(24,{dayOfYear});
  close(e.guilds.beachHoppers,.02);
  close(e.hopperBudget.wrack);
  close(e.transfer('wrack','beachHoppers',.001,.28,undefined,site));
  assert.equal(e.targetCount('beachHoppers',100),0);
  balanced(e);
 }
});

test('an empty stretch keeps its wrack ration and receives no growth, even alongside prepaid meals',()=>{
 for(const local of [true,false])for(const deposit of [0,.05]){
  const e=new CoastalEcologySim(),h=.25;
  e.transfer('beachHoppers',null,5,0,undefined,site);
  if(deposit)e.depositFood('wrack',site,deposit);
  const gross=feedingRates(e.resources,e.guilds,undefined,h).hopperIntake*h;
  const share=(e.foodAt('wrack',site)-.02)/(e.resources.wrack-.02)/128;
  const opening=e.snapshot();
  close(feedingRates(e.resources,e.guilds,e,h).hopperIntake*h,gross*(1-share));
  assert.deepEqual(e.snapshot(),opening);
  {
   const paid=.00001;
   e.transfer('wrack','beachHoppers',paid,.55,undefined,'gulf:1',0,local);
   const before=e.foodAt('wrack',site);
   const flows=feedingRates(e.resources,e.guilds,e,h,true);
   close(flows.unseenMeals.beachHoppers.wrack.weights[site],0);
   close(e.energyFlow.replacedFeeding,paid);
   const weight=e.foodPatches.wrack.cells[site].weight;
   close(weight*(e.resources.wrack-.02-h*flows.hopperIntake),before-.02);
  }
  e.step(6);
  close(e.foodAt('beachHoppers',site),.02);
  balanced(e);
 }
});
