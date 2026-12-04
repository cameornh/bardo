import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {feedingRates,dietFor} from '../src/asset-studio/coastal-diets.js';
import {hunterYield} from '../src/asset-studio/coastal-hunter-budget.js';
import {world,advance,site,residuals} from '../tools/coastal-recovery.mjs';

const residents=['rays','coastalSharks'];
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function check(e){
 const errors=residents.flatMap(k=>Object.values(e.hunterBalance(k)));
 const worst=Math.max(...[...errors,...Object.values(residuals(e))].map(Math.abs));
 close(worst);
 return worst;
}

test('local meals pay for tissue and replace the corresponding regional meals across saves',()=>{
 const e=new CoastalEcologySim(),meal=.00001,h=.25;
 for(const k of residents){
  const start=e.guilds[k],foods=Object.keys(dietFor(k));
  for(const prey of foods){
   const local=e.foodAt(prey,site);
   close(e.recordPredation(k,prey,meal/.018,undefined,site),1);
   assert.ok(e.foodAt(prey,site)<local);
   close(e.hunterBudgets[k].observed[prey],meal);
  }
  close(e.guilds[k]-start,hunterYield*meal*foods.length);
  const beforeLoss=e.guilds[k];
  e.recordDeath(k,'senescence',false,site);
  assert.ok(e.hunterBudgets[k].mortality>0);
  close(e.hunterBudgets[k].mortality,beforeLoss-e.guilds[k]);
 }
 const full=feedingRates(e.resources,e.guilds,undefined,h),net=feedingRates(e.resources,e.guilds,e,h);
 for(const k of residents)for(const prey in dietFor(k))
  close(h*(full.hunterMeals[k][prey]-net.hunterMeals[k][prey]),meal);
 const copy=new CoastalEcologySim();
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  check(sim);
  sim.step(h);
  check(sim);
 }
 for(const k of residents)assert.deepEqual(copy.hunterBudgets[k],e.hunterBudgets[k]);
});

test('depleted grounds recover only with a finite neighboring population',t=>{
 const e=new CoastalEcologySim(),isolated=new CoastalEcologySim();
 for(const k of residents){
  e.transfer(k,null,5,0);
  close(e.guilds[k],.02);
  close(e.targetCount(k,100),0);
  close(e.recordPredation(k,'swimmingCrabs',.01,undefined,site),0);
 }
 const legacy=e.snapshot();
 for(const k of residents)delete legacy.hunterBudgets[k];
 isolated.restore(legacy);
 for(let i=0;i<8;i++){
  for(const sim of [e,isolated]){
   advance(sim,120+(i>>1),12*(i%2),12);
   check(sim);
  }
  for(const k of residents){
   const b=e.hunterBudgets[k];
   close(isolated.guilds[k],.02);
   close(isolated.hunterBudgets[k].arrivals,0);
   close(b.arrivals-b.departures,b.openingShelf-b.shelf);
   assert.ok(b.shelf>=0 && b.shelf<b.openingShelf && e.guilds[k]>.02);
  }
 }
 for(const k of residents)t.diagnostic(k+' after 96 hours '+(e.guilds[k]-.02));
});

test('annual catches reconcile with crab losses, including a storm and seasonal exchange',t=>{
 const e=world(),low=[Infinity,Infinity],high=[0,0];
 let worst=0;
 for(let day=1;day<=365;day++)for(const hour of [0,12]){
  advance(e,day,hour,12,day===240);
  worst=Math.max(worst,check(e));
  residents.forEach((k,i)=>{
   const b=e.hunterBudgets[k],stock=e.guilds[k]-.02;
   close(e.swimmingCrabBudget.catches[k],b.background.swimmingCrabs);
   assert.ok(stock>0 && b.shelf>=0 && b.background.swimmingCrabs>0);
   close(b.spawn+b.hatch+b.recruits,0);
   low[i]=Math.min(low[i],stock);
   high[i]=Math.max(high[i],stock);
  });
 }
 t.diagnostic(JSON.stringify({low,high,worst}));
});

test('sparse patrols have repeatable, distinct stock thresholds across the coast',()=>{
 const land=new Wetland(2187);
 function ranks(){
  const sim=new CoastalFaunaSim(2187);
  for(let i=0;i<10;i++)sim.spawnSector(i,land);
  return residents.map(k=>sim.agents.filter(a=>a.guild===k).map(a=>a.rank));
 }
 const first=ranks();
 assert.deepEqual(first,ranks());
 for(const group of first)assert.ok(new Set(group).size>1 && group.every(x=>x>=0 && x<1));
});
