import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {feedingRates} from '../src/asset-studio/coastal-diets.js';
import {hunterSpecies} from '../src/asset-studio/coastal-predators.js';
import {startHunters} from '../src/asset-studio/coastal-hunter-budget.js';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function check(e){
 for(const {guild} of hunterSpecies){
  const b=e.hunterBudgets[guild];
  assert.ok(e.guilds[guild]>=.02 && b.shelf>=0 && b.eggs>=0);
  for(const error of Object.values(e.hunterBalance(guild)))close(error);
 }
 for(const error of Object.values(e.baitfishBalance()))close(error);
 close(e.marineBalance());
}

test('every background meal equals the extra withdrawal from that prey',()=>{
 const e=new CoastalEcologySim();
 const full=feedingRates(e.resources,e.guilds);
 for(const {guild,diet} of hunterSpecies){
  const absent=feedingRates(e.resources,{...e.guilds,[guild]:.02});
  for(const prey in diet){
   const meal=full.hunterMeals[guild][prey];
   assert.ok(meal>0);
   close(meal,full.removed[prey]-absent.removed[prey]);
   close(absent.hunterMeals[guild][prey]);
  }
 }
});

test('observed catches count once, displace matching meals and survive reload',()=>{
 for(const {guild,diet} of hunterSpecies){
  const e=new CoastalEcologySim();
  e.reset(2187,{dayOfYear:175});
  const b=e.hunterBudgets[guild];
  const before=e.guilds[guild];
  let fed=0;
  for(const prey in diet){
   const stock=e.guilds[prey];
   e.recordPredation(guild,prey,.001,undefined,'gulf:0');
   const loss=stock-e.guilds[prey];
   assert.ok(loss>0);
   close(loss,b.observed[prey]);
   fed+=loss;
  }
  close(e.guilds[guild]-before,fed-b.waste);
  close(e.baitfishBudget.visibleMeals,b.observed.baitfish);
  check(e);
  const copy=new CoastalEcologySim();
  copy.restore(e.snapshot());
  for(const sim of [e,copy]){
   sim.step(.25);
   close(sim.energyFlow.replacedFeeding,fed);
   sim.recordDeath(guild,'senescence',false,'gulf:0');
   check(sim);
  }
  assert.deepEqual(e.hunterBudgets,copy.hunterBudgets);
  const old=e.snapshot();
  delete old.hunterBudgets;
  copy.restore(old);
  check(copy);
  close(copy.guilds[guild],e.guilds[guild]);
 }
});

test('no fish appear without a donor and food alone cannot restart an extinct population',()=>{
 for(const donor of [0,.3]){
  const e=new CoastalEcologySim();
  for(const {guild} of hunterSpecies)e.guilds[guild]=.02;
  e.hunterBudgets=startHunters(e);
  for(const b of Object.values(e.hunterBudgets))b.shelf=b.openingShelf=donor;
  for(const {guild} of hunterSpecies)close(e.recordPredation(guild,'baitfish',1));
  e.step(24,{dayOfYear:200});
  check(e);
  for(const {guild} of hunterSpecies){
   const b=e.hunterBudgets[guild];
   if(donor)assert.ok(b.arrivals>0 && e.guilds[guild]>.02);
   else{
    close(e.guilds[guild],.02);
    close(b.background.baitfish);
    assert.equal(e.targetCount(guild,100),0);
   }
  }
 }
});

test('daily fish, egg, offshore and prey balances close over a seasonal year',()=>{
 const e=new CoastalEcologySim();
 for(let day=1;day<=365;day++){
  for(const solarHour of [6,18])e.step(12,{dayOfYear:day,solarHour});
  check(e);
  if(day===45){
   assert.ok(e.hunterBudgets.southernFlounder.spawn>0);
   close(e.hunterBudgets.redDrum.spawn);
   close(e.hunterBudgets.spottedSeatrout.spawn);
  }
 }
 let bait=0;
 for(const {guild,diet} of hunterSpecies){
  const b=e.hunterBudgets[guild];
  for(const prey in diet)assert.ok(b.background[prey]>0);
  for(const key of ['arrivals','departures','mortality','respiration','spawn','hatch','failed','waste'])
   assert.ok(b[key]>0,guild+' '+key);
  bait+=b.background.baitfish;
  b.background.baitfish+=.01;
  close(e.hunterBalance(guild).fish,-.01);
 }
 assert.ok(bait>0 && bait<e.baitfishBudget.residentMeals);
});

test('the baitfish ledger pays exactly the combined visible and background hunts',()=>{
 const e=new CoastalEcologySim();
 // Prepay the two other resident consumers for the entire quarter hour.
 for(const guild of ['surfFish','seabirds'])e.recordPredation(guild,'baitfish',1);
 const others=e.baitfishBudget.visibleMeals;
 for(const {guild} of hunterSpecies)e.recordPredation(guild,'baitfish',.001);
 e.step(.25);
 let seen=0,background=0;
 for(const b of Object.values(e.hunterBudgets)){
  seen+=b.observed.baitfish;
  background+=b.background.baitfish;
 }
 assert.ok(seen>0 && background>0);
 close(seen+others,e.baitfishBudget.visibleMeals);
 close(background,e.baitfishBudget.residentMeals);
 check(e);
});
