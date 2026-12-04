import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {startBaitfish,settleBaitfish} from '../src/asset-studio/coastal-baitfish.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {visitorMeal} from '../src/asset-studio/coastal-migration.js';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function check(e){
 for(const x of Object.values(e.baitfishBalance()))close(x);
 close(e.marineBalance());
 close(e.shoreBalance().litterError);
 assert.ok(e.guilds.baitfish>=.02 && e.baitfishBudget.shelf>=0 && e.baitfishBudget.eggs>=0);
}

test('annual transfers reconcile with marine stocks through spawning, passage and winter',()=>{
 const e=new CoastalEcologySim();
 for(let day=1;day<=365;day++){
  for(const solarHour of [6,18])e.step(12,{dayOfYear:day,solarHour});
  check(e);
  if(day===100)close(e.baitfishBudget.spawn);
 }
 const b=e.baitfishBudget;
 for(const key of ['feeding','waste','respiration','mortality','spawn','hatch','failed',
  'residentMeals','visitorMeals','drifterMeals','arrivals','departures'])assert.ok(b[key]>0,key);
 close(b.visitorMeals,e.migration['spanish-mackerel'].meals);
 e.guilds.baitfish+=.1;
 close(e.baitfishBalance().fish,.1);
});

test('empty coasts require a donor and an empty shelf cannot restore an extinction',()=>{
 for(const shelf of [0,.5]){
  const e=new CoastalEcologySim();
  e.guilds.baitfish=.02;
  e.baitfishBudget=startBaitfish(e,shelf);
  e.step(24,{dayOfYear:155});
  check(e);
  if(!shelf){
   close(e.guilds.baitfish,.02);
   close(e.baitfishBudget.feeding);
   assert.equal(e.targetCount('baitfish',100),0);
  }else{
   assert.ok(e.guilds.baitfish>.02 && e.baitfishBudget.shelf<shelf);
   close(shelf-e.baitfishBudget.shelf,e.baitfishBudget.arrivals-e.baitfishBudget.departures);
  }
 }
});

test('failed first feeding returns egg mass to sediment, with explicit overflow',()=>{
 for(const oxygen of [.02,1]){
  const e=new CoastalEcologySim();
  e.resources.marineOxygen=oxygen;
  e.resources.sedimentFood=4.999;
  e.marineBudget=marineBudget(e);
  e.baitfishBudget=startBaitfish(e,1,.1);
  const q={feeding:0,waste:0,respiration:0,mortality:0,predation:0};
  settleBaitfish(e,.25,e.forcing(),q);
  check(e);
  const b=e.baitfishBudget;
  close(b.failed,e.resources.sedimentFood-4.999+b.overflow);
  if(oxygen===1)assert.ok(b.hatch>0 && !b.failed);
  else assert.ok(!b.hatch && b.overflow>0);
 }
});

test('observed feeding, predator classes and natural deaths debit once across save and reload',()=>{
 const e=new CoastalEcologySim(),site='gulf:2';
 e.reset(2187,{dayOfYear:150});
 check(e);
 const b=e.baitfishBudget,initial=e.guilds.baitfish;
 e.transfer('plankton','baitfish',.0001,.35,undefined,site);
 e.recordPredation('seabirds','baitfish',.01,undefined,site);
 e.recordDeath('baitfish','senescence',false,'gulf:3');
 Object.assign(e.migration['spanish-mackerel'],{mass:.05,arrival:.05});
 visitorMeal(e,'spanish-mackerel','baitfish',.0001,site);
 e.drifters['moon-jelly'].adult=.5;
 assert.ok(e.recordDrifterCapture('moon-jelly','adult',site,.0001));
 close(b.feeding,.0001);
 close(b.visibleMeals,.00018);
 close(b.visitorMeals,.0001);
 close(b.drifterMeals,.0001);
 assert.ok(b.mortality>0);
 close(e.guilds.baitfish,initial+.000035-.00038-b.mortality);
 check(e);
 const copy=new CoastalEcologySim();
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){sim.step(.25);check(sim);}
 assert.deepEqual(copy.baitfishBudget,e.baitfishBudget);
 const legacy=e.snapshot();
 delete legacy.baitfishBudget;
 copy.restore(legacy);
 check(copy);
 close(copy.guilds.baitfish,e.guilds.baitfish);
});
