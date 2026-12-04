import {hourlyNectar} from '../src/asset-studio/coastal-diets.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey,initAgentDrives} from '../src/asset-studio/coastal-ai.js';
import {fliers,flightYield} from '../src/asset-studio/coastal-fliers.js';
import {nectarMass} from '../src/asset-studio/coastal-dunes.js';
import {world,advance,site,residuals} from '../tools/coastal-recovery.mjs';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function check(e){
 for(const v of Object.values(residuals(e)))close(v);
 for(const k of fliers)assert.ok(e.flierBudgets[k].young>=0);
 const f=e.energyFlow;
 close(f.withdrawn,f.assimilated+f.recycled+f.exported+f.carrion);
}

test('dragonlets must reach an exposed adult in three dimensions',()=>{
 const e=world(),ctx={ecology:e};
 for(const k of ['kelpFlies','sandGnats']){
  const hunter={guild:'dragonlets',x:1,y:1,z:1,energy:.3};
  const prey={guild:k,x:1,y:1.5,z:1,foodSector:site,lifeStage:'adult'};
  const strike=()=>consumePrey(hunter,prey,.001,ctx);
  assert.equal(strike(),false);
  prey.y=1.08;
  for(const state of ['sheltering','alighted']){
   prey.state=state;
   assert.equal(strike(),false);
  }
  prey.state='zipping';
  prey.lifeStage='juvenile';
  assert.equal(strike(),false);
  prey.lifeStage='adult';
  const before=e.guilds[k],adult=e.guilds.dragonlets,young=e.flierBudgets[k].young;
  assert.ok(strike());
  assert.equal(prey.alive,false);
  close(before-e.guilds[k],.000018);
  close(e.guilds.dragonlets-adult,.000018*flightYield('dragonlets'));
  close(e.flierBudgets[k].young,young);
  check(e);
 }
});

test('a swarm shares local flower demand without spending bee visits or neighboring nectar',()=>{
 const e=world(2187,150),other='gulf:9',source='dune.nectar';
 const opening=e.foodAt(source,site),neighbors=e.foodAt(source,other);
 const hourly=hourlyNectar(e,site);
 assert.ok(hourly>0);
 assert.equal(e.sipNectar(site,1,0),0);
 close(e.sipNectar(site,1),hourly);
 for(let i=0;i<50;i++)assert.equal(e.sipNectar(site,1),0);
 close(e.foodAt(source,site),opening-hourly*PATCH_COUNT/nectarMass);
 close(e.foodAt(source,other),neighbors);
 const cell=e.foodPatches[source].cells[site];
 close(cell.paid??0);
 close(cell.meal.paid/PATCH_COUNT,hourly);
 assert.ok(e.sipNectar(other,1)>0);
 check(e);
});

test('adult meals debit the local resource and replace background feeding once across a save',()=>{
 const e=world(2187,150),bite=1e-7;
 const initial=e.dunes.nectar;
 close(e.transfer('swaleLarvae','sandGnats',bite,.32,undefined,site));
 close(e.sipNectar(site,bite),1);
 close((initial-e.dunes.nectar)*nectarMass,bite);
 close(e.transfer('wrack','kelpFlies',bite,.32,undefined,site),1);
 close(e.recordPredation('dragonlets','kelpFlies',bite/.018,undefined,site),1);
 const copy=world(),saved=e.snapshot();
 copy.restore(saved);
 for(const sim of [copy,e]){
  sim.step(.25);
  // Only this stretch's gnats can retire the sip. Other stretches keep feeding.
  const pending=sim.foodPatches['dune.nectar'].cells[site].meal.paid/PATCH_COUNT;
  assert.ok(pending>0&&pending<bite);
  close(sim.energyFlow.replacedFeeding,3*bite-pending);
  sim.step(12);
  close(sim.energyFlow.replacedFeeding,3*bite);
  check(sim);
 }
 assert.deepEqual(copy.flierBudgets,e.flierBudgets);
 delete saved.flierBudgets;
 copy.restore(saved);
 for(const k of fliers)close(copy.flierBudgets[k].young);
 check(copy);
});

test('only surviving immature stages can restore a lost adult population without immigration',()=>{
 const e=world(),gone=world();
 for(const k of fliers){
  const agent={guild:k,growth:.3,lifeStage:'juvenile'};
  initAgentDrives(agent,()=>.1);
  assert.equal(agent.lifeStage,'adult');
  close(agent.sizeScale,1);
  for(const sim of [e,gone])sim.transfer(k,null,5,0);
 }
 const old=gone.snapshot();
 delete old.flierBudgets;
 gone.restore(old);
 for(const sim of [e,gone]){
  advance(sim,150,0,24);
  check(sim);
 }
 for(const k of fliers){
  close(gone.guilds[k],.02);
  close(gone.targetCount(k,100));
  assert.ok(e.guilds[k]>.02 && e.flierBudgets[k].emerged>0);
 }
});

test('wrack and swale shortages limit emergence and storms suppress hunting',()=>{
 const normal=world(),lean=world(),storm=world(),release=world();
 for(let i=0;i<24;i++){
  for(const source of ['wrack','swaleLarvae'])lean.transfer(source,null,5,0);
  release.transfer('dragonlets',null,5,0);
  for(const e of [normal,lean,storm,release])advance(e,150,i,1,e===storm);
 }
 for(const k of fliers)assert.ok(lean.flierBudgets[k].emerged<normal.flierBudgets[k].emerged,k);
 for(const k of ['sandGnats','kelpFlies']){
  assert.ok(storm.flierBudgets[k].catches.dragonlets<normal.flierBudgets[k].catches.dragonlets);
  assert.ok(release.guilds[k]>normal.guilds[k]);
 }
 for(const e of [normal,lean,storm,release])check(e);
});
