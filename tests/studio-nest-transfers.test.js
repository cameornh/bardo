import test from 'node:test';
import assert from 'node:assert/strict';
import {world,site,advance} from '../tools/coastal-recovery.mjs';
import {advanceDunes,duneMeal} from '../src/asset-studio/coastal-dunes.js';
import {nestResiduals} from '../src/asset-studio/coastal-nest-audit.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';

const names=['bees','spiders'];
const day={season:{day:150},windSpeed:3,marineLight:.8,airTemperature:26,rainRecharge:.55,overwashFlux:0};
function verify(e){
 for(const name of names){
  for(const [path,error] of Object.entries(nestResiduals(e,name))){
   assert.ok(Math.abs(error)<1e-11,name+' '+path+' '+error);
  }
  assert.ok(Math.abs(e.duneBalance(name))<1e-11);
 }
}
function restore(snapshot){
 const copy=world(2187,150);
 copy.restore(JSON.parse(JSON.stringify(snapshot)));
 return copy;
}

test('flower and low spider encounters offset background intake, including across two reloads',()=>{
 function trial(visit,reload){
  let e=world(2187,150);
  if(visit){
   for(const name of names)assert.ok(duneMeal(e,site,name,150)>0);
   const stored=e.beeNest.provisions;
   if(reload)e=restore(e.snapshot());
   for(const name of names)assert.equal(duneMeal(e,site,name,150),0);
   assert.equal(e.beeNest.provisions,stored);
  }
  for(let i=0;i<48;i++){
   advance(e,150+Math.floor((12+i)/24),(12+i)%24,1);
   if(reload&&i===18)e=restore(e.snapshot());
   verify(e);
  }
  for(const name of names){
   const a=e.duneBudgets[name].nest;
   for(const k of ['funded','grown','advanced','emerged','firstLoss','secondLoss','adultLoss','recycled'])assert.ok(a[k]>0);
  }
  return e;
 }
 const control=trial(false,false),seen=trial(true,false),saved=trial(true,true);
 assert.deepEqual(saved.duneBudgets,seen.duneBudgets);
 assert.deepEqual(saved.beeNest,seen.beeNest);
 assert.deepEqual(saved.spiderBrood,seen.spiderBrood);
 for(const name of names){
  const a=seen.duneBudgets[name],b=control.duneBudgets[name];
  const key=name==='bees'?'dune.nectar':'dune.bees';
  assert.ok(a.background[key]<b.background[key]);
  assert.ok(Math.abs(a.observed[key]+a.background[key]-b.background[key])<a.observed[key]*.1);
 }
});

test('burial kills brood and a full litter pool exports the loss, with no phantom emergence',()=>{
 const e=world(2187,150);
 e.cycles.detritusPool=3.2;
 e.startShoreBudget();
 advanceDunes(e,6,{...day,airTemperature:5,overwashFlux:1});
 verify(e);
 for(const name of names){
  const a=e.duneBudgets[name].nest;
  assert.ok(a.exported>0);
  assert.equal(a.emerged,0);
 }
});

test('old ledgers rebase surviving stages and detect even a mass-neutral transfer error',()=>{
 const e=world(2187,150);
 advanceDunes(e,6,day);
 const old=e.snapshot();
 const adultsOnly=structuredClone(old);
 delete adultsOnly.beeNest;
 delete adultsOnly.spiderBrood;
 const rebased=restore(adultsOnly);
 verify(rebased);
 assert.equal(rebased.beeNest.pupae,0);
 assert.equal(rebased.spiderBrood.spiderlings,0);
 assert.deepEqual(adultsOnly.duneBudgets,old.duneBudgets);
 for(const name of names)delete old.duneBudgets[name].nest;
 const saved=restore(old);
 verify(saved);
 advanceDunes(saved,6,day);
 verify(saved);
 saved.beeNest.provisions-=.001;
 saved.beeNest.pupae+=.001;
 assert.ok(Math.abs(saved.duneBalance('bees'))<1e-11);
 assert.ok(Math.abs(nestResiduals(saved,'bees').second)>1e-6);
 saved.duneBudgets.spiders.background['dune.bees']+=.001;
 assert.ok(nestResiduals(saved,'spiders').background>.00099);
});

test('with no accessible flowers neither a second visitor nor a save can fund young',()=>{
 const e=world(2187,150);
 changeFood(e,'dune.nectar',site,-5);
 e.startShoreBudget();
 assert.equal(duneMeal(e,site,'bees',150),0);
 const copy=restore(e.snapshot());
 assert.equal(duneMeal(copy,site,'bees',150),0);
 assert.equal(copy.duneBudgets.bees.nest.funded,0);
 verify(copy);
});
