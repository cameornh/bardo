import assert from 'node:assert/strict';
import test from 'node:test';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {progressNursery} from '../src/asset-studio/coastal-fish-nursery.js';
import {hourlyLocalMeal,troughEncounter} from '../src/asset-studio/coastal-diets.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';

const coast=()=>new CoastalEcologySim({naturalOrigins:true});
const fish=['surfFish','southernFlounder'];
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function check(e){
 close(e.marineBalance());
 for(const v of Object.values(e.baitfishBalance()))close(v);
 for(const guild of fish)for(const v of Object.values(e.hunterBalance(guild)))close(v);
}
function cohort(e,guild,stage,amount=.05){
 const b=e.hunterBudgets[guild];
 b[stage]=amount;
 if(stage==='eggs')b.openingEggs=amount;
 else b.larvae=b.openingLarvae=amount;
 return b;
}
const advance=e=>progressNursery(e,.25,1,0);

test('four mature coasts retain overwintering fish and opposite nursery seasons through the first step',()=>{
 for(const seed of [2187,9031,1,6]){
  // Both checkpoints precede the requested day by 30 days.
  for(const day of [31,181]){
   const {state}=regionalSample(seed,day+30);
   const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,briefSquid:true,sketchWildlife:true,shoreGels:true});
   e.restore(state);
   assert.equal(e.season.day,day);
   const [active,off]=day===31?[...fish].reverse():fish;
   assert.ok(e.hunterBudgets[active].early>e.hunterBudgets[off].early);
   for(const guild of fish){
    const b=e.hunterBudgets[guild];
    assert.ok(e.guilds[guild]-.02>.01&&b.early>0&&b.middle>0&&b.late>0);
    close(b.openingLarvae,b.larvae);
   }
   check(e);
   e.step(.25,{dayOfYear:day,solarHour:0});
   assert.ok(e.hunterBudgets[active].recruits>0);
   check(e);
  }
 }
});

test('spawning shelf eggs hatch once, feed in their own water and cannot skip a size',()=>{
 const e=coast(),key='gulf:0',other='bay:3';
 changeFood(e,'marineOxygen',key,(.02-e.foodAt('marineOxygen',key))/PATCH_COUNT);
 for(const guild of fish)cohort(e,guild,'eggs');
 advance(e);
 for(const guild of fish){
  const b=e.hunterBudgets[guild];
  assert.ok(b.early>0&&b.failed>0);
  close(b.early,b.hatch);
  close(b.young.assimilated);
  close(e.foodAt(guild+'.early',key));
  assert.ok(e.foodAt(guild+'.early',other)>0);
 }
 check(e);
 advance(e);
 for(const guild of fish){
  const b=e.hunterBudgets[guild];
  assert.ok(b.young.protists>b.young.plankton&&b.young.plankton>0&&b.middle>0);
  close(b.late);
 }
 advance(e);
 for(const guild of fish){
  assert.ok(e.hunterBudgets[guild].late>0);
  close(e.hunterBudgets[guild].recruits);
 }
 advance(e);
 for(const guild of fish)assert.ok(e.hunterBudgets[guild].recruits>0);
 check(e);
});

test('one scarce ration is divided between anchovy, pompano and flounder before any growth',()=>{
 function trial(competitors){
  const e=coast();
  e.resources.protozoa=.020001;
  e.resources.plankton=.02;
  e.resources.sedimentFood=5;
  e.marineBudget=marineBudget(e);
  const b=cohort(e,'surfFish','early',80);
  if(competitors){
   cohort(e,'southernFlounder','early',80);
   e.baitfishBudget.young.opening=e.baitfishBudget.early=80;
  }
  advance(e);
  check(e);
  const mouths=[b,e.hunterBudgets.southernFlounder,e.baitfishBudget];
  close(e.resources.protozoa,.02);
  close(mouths.reduce((sum,x)=>sum+x.young.protists,0),.000001);
  close(e.marineBudget.oxygenUse,.000001*.12);
  for(const x of mouths){
   if(competitors)assert.ok(x.young.protists>0);
   close(x.young.overflow,x.young.waste+x.young.mortality);
  }
  return b.young.protists;
 }
 assert.ok(trial(true)<trial(false));
});

test('the last size relies more on zooplankton and settlement stalls in unfed or anoxic water',()=>{
 for(const guild of fish){
  function trial(stage,removed=[]){
   const e=coast(),b=cohort(e,guild,stage);
   for(const name of removed)e.resources[name]=.02;
   e.marineBudget=marineBudget(e);
   advance(e);check(e);
   return b;
  }
  const small=trial('early').young,large=trial('late');
  assert.ok(small.protists/small.plankton>large.young.protists/large.young.plankton);
  assert.ok(large.recruits>0);
  for(const missing of [['protozoa','plankton'],['marineOxygen']]){
   const b=trial('late',missing);
   close(b.young.assimilated);close(b.recruits);
   assert.ok(b.young.mortality>large.young.mortality);
  }
 }
});

test('opening a legacy nursery preserves known sizes, local history and the sum of all survivors',()=>{
 const old=new CoastalEcologySim();
 const pompano=cohort(old,'surfFish','larvae',.09),flat=cohort(old,'southernFlounder','larvae',.06);
 flat.early=.01;flat.middle=.03;
 assert.equal(pompano.young,undefined);
 const e=coast();
 e.restore(JSON.parse(JSON.stringify(old.snapshot())));
 const p=e.hunterBudgets.surfFish,b=e.hunterBudgets.southernFlounder;
 close(p.early,.03);close(p.middle,.03);close(p.late,.03);
 close(b.early,.01);close(b.middle,.03);close(b.late,.02);
 check(e);
 changeFood(e,'plankton','bay:2',-.001);
 e.marineBudget=marineBudget(e);
 advance(e);check(e);
 const local=e.foodAt('surfFish.late','bay:2');
 assert.notEqual(local,p.late);
 e.rebaseAfterHistory();
 close(e.foodAt('surfFish.late','bay:2'),local);
 const restored=coast();
 restored.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const c of [restored,e]){
  check(c);advance(c);check(c);
 }
 for(const guild of fish)assert.deepEqual(restored.hunterBudgets[guild],e.hunterBudgets[guild]);
 close(e.foodAt('southernFlounder.late','bay:2'),restored.foodAt('southernFlounder.late','bay:2'));
});

test('unobserved searches depend on occupied water and cannot supply prey in an empty trough',()=>{
 const e=coast(),meal=x=>{
  e.guilds.surfFish=.02+x;
  return hourlyLocalMeal(e,'royalTerns','surfFish','gulf:0');
 };
 close(meal(0));close(troughEncounter(.02,4));
 assert.ok(troughEncounter(.05,24)>troughEncounter(.05,4));
 assert.ok(meal(.001)/.001<meal(.2)/.2);
 assert.ok(meal(.001)>0);
});
