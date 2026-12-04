import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals} from '../tools/coastal-recovery.mjs';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {advanceMigration,passages} from '../src/asset-studio/coastal-migration.js';
import {mealChannel} from '../src/asset-studio/coastal-food.js';

const sites=['gulf:0','gulf:1'],ids=Object.keys(passages);
const cold={season:{day:12},waterTempC:12};
function strike(e,id,key){
 const predator={guild:id,energy:.4};
 return consumePrey(predator,{guild:passages[id].prey,foodSector:key,alive:true},
  id==='cownose-ray'?.25:.12,{ecology:e});
}

test('seasonal visitors compete with residents without observation emptying neighboring stretches',t=>{
 const arms=['unloaded','intermittent','continuous','absent'].map(mode=>{
  const e=world(788,245);
  advanceMigration(e,.25,cold);
  for(const c of Object.values(e.migration))c.rest=mode==='absent'?1e5:0;
  return {mode,e,peak:{},caught:[0,0]};
 });
 for(let tick=0;tick<192*4;tick++){
  for(const arm of arms){
   const {mode,e,peak,caught}=arm;
   if(mode==='continuous'||mode==='intermittent'&&tick%96<12){
    for(const [i,id] of ids.entries()){
     // Repeated encounter opportunities on both sides of a sector seam.
     if(strike(e,id,sites[tick%2]))caught[i]++;
    }
   }
   advance(e,245+Math.floor(tick/96),tick%96/4,.25);
   for(const prey of ['bayScallops','baitfish','sedimentFood'])for(const site of sites){
    const difference=Math.abs(e.foodAt(prey,site)/arms[0].e.foodAt(prey,site)-1);
    peak[prey]=Math.max(peak[prey]??0,difference);
   }
  }
 }
 const control=arms[0].e,absent=arms[3].e;
 for(const {mode,e,peak,caught} of arms){
  t.diagnostic(JSON.stringify({mode,peak,caught,scallops:e.hunterBudgets.rays.background.bayScallops,bait:e.hunterBudgets.redDrum.background.baitfish}));
  for(const id of ids){
   const c=e.migration[id];
   assert.equal(c.mass,0);
   assert.equal(c.visits,mode==='absent'?1:2);
   assert.ok(Math.abs(c.exports-c.imports-.24*c.meals)<1e-9);
   assert.ok(Math.abs(c.waste-.76*c.meals)<1e-9);
  }
  const errors=[...Object.values(residuals(e)),...Object.values(e.baitfishBalance()),...Object.keys(e.hunterBudgets).flatMap(k=>Object.values(e.hunterBalance(k)))];
  assert.ok(errors.every(v=>Math.abs(v)<1e-9));
 }
 for(const arm of arms.slice(1,3)){
  assert.ok(arm.caught.every(n=>n>0));
  assert.ok(Object.values(arm.peak).every(v=>v<.002));
 }
 assert.ok(control.hunterBudgets.rays.background.bayScallops<absent.hunterBudgets.rays.background.bayScallops);
 assert.ok(control.hunterBudgets.redDrum.background.baitfish<absent.hunterBudgets.redDrum.background.baitfish);
});

test('local feeding survives reload, respects a bare patch and ends with the passage',()=>{
 for(const id of ids){
  const e=world(788,245),{prey}=passages[id],channel=mealChannel(id);
  e.transfer(prey,null,1,0,undefined,sites[1]);
  assert.equal(strike(e,id,sites[1]),false);
  assert.ok(strike(e,id,sites[0]));
  const saved=e.snapshot(),copy=world(788,245);
  copy.restore(saved);
  const cell=eco=>eco.foodPatches[prey].cells[sites[0]];
  assert.ok(cell(copy)[channel].paid>0);
  for(const eco of [e,copy])advanceMigration(eco,.05,{season:{day:245},waterTempC:26});
  assert.deepEqual(cell(e),cell(copy));
  assert.deepEqual(e.migration,copy.migration);
  advanceMigration(copy,.25,cold);
  assert.equal(cell(copy)[channel],undefined);
  assert.equal(strike(copy,id,sites[0]),false);
 }
});

test('a rush of strikes cannot spend another school’s share or move its waste',()=>{
 const e=world(788,245);
 for(const id of ids){
  const {prey}=passages[id],neighbor=e.foodAt(prey,sites[1]);
  const bed=e.foodAt('sedimentFood',sites[1]);
  const catches=Array.from({length:100},()=>strike(e,id,sites[0])).filter(Boolean).length;
  assert.ok(catches>=4&&catches<=5);
  assert.ok(Math.abs(e.foodAt(prey,sites[1])-neighbor)<1e-12);
  assert.ok(Math.abs(e.foodAt('sedimentFood',sites[1])-bed)<1e-12);
  assert.ok(e.foodAt('sedimentFood',sites[0])>bed);
  assert.ok(strike(e,id,sites[1]));
  advanceMigration(e,.5,{season:{day:245},waterTempC:26});
  assert.ok(strike(e,id,sites[0]));
 }
});
