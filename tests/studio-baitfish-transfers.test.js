import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,residuals,world} from '../tools/coastal-recovery.mjs';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';

const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const predators=['redDrum','spottedSeatrout','southernFlounder','surfFish','laughingGulls','royalTerns','spanish-mackerel'];
function feed(e,site){
 for(const id of predators)e.recordPredation(id,'baitfish',.01,undefined,site);
 for(const id in e.drifters)e.recordDrifterCapture(id,'adult',site,.000001);
}
function reload(snapshot){
 const e=new CoastalEcologySim();
 e.restore(snapshot);
 return e;
}

test('one day of baitfish transfers closes across observed and unseen meals and two reloads',t=>{
 const control=world(2187,155);
 let copy=reload(control.snapshot()),peak=0;
 for(let i=0;i<96;i++){
  for(const e of [control,copy]){
   if(i%4===0)feed(e,'gulf:'+(i/4%2));
   advance(e,155,i/4,.25);
   const errors=residuals(e);
   for(const [k,v] of Object.entries(errors))assert.ok(v<1e-9,k+' '+v);
   peak=Math.max(peak,errors.baitTransfers);
  }
  if(i===25||i===72)copy=reload(copy.snapshot());
  assert.deepEqual(copy.baitfishBudget,control.baitfishBudget);
 }
 const b=control.baitfishBudget;
 for(const id of [...predators,...Object.keys(control.drifters)]){
  const r=b.audit.rows[id];
  assert.ok(r.observed>0 && r.gain>0 && r.recycled>0,id);
  if(predators.includes(id)||id==='portuguese-man-o-war')assert.ok(r.background>0,id);
  close(r.observed+r.background,r.gain+r.respiration+r.recycled+r.overflow);
 }
 t.diagnostic(JSON.stringify({peak,total:b.residentMeals+b.visibleMeals+b.visitorMeals+b.drifterMeals,
  ...Object.fromEntries(['gain','respiration','recycled','overflow'].map(k=>[k,Object.values(b.audit.rows).reduce((s,r)=>s+r[k],0)]))}));
 // A missing deposit, a missed debit and misattribution between two predators
 // should all fail even if total regional predator mass stays unchanged.
 copy.baitfishBudget.audit.rows.royalTerns.recycled-=.001;
 close(residuals(copy).baitTransfers,.001);
 copy.baitfishBudget.audit.rows.royalTerns.recycled+=.001;
 copy.baitfishBudget.drifterMeals+=.002;
 close(residuals(copy).baitTransfers,.002);
 copy.baitfishBudget.drifterMeals-=.002;
 copy.hunterBudgets.redDrum.background.baitfish+=.003;
 copy.hunterBudgets.surfFish.background.baitfish-=.003;
 close(residuals(copy).baitTransfers,.003);
});

test('visible drifter digestion exports respiration once and recycles only available sediment space',()=>{
 for(const full of [false,true]){
  const e=new CoastalEcologySim(),id='moon-jelly';
  e.drifters[id].adult=.5;
  if(full)e.resources.sedimentFood=5;
  e.marineBudget=marineBudget(e);
  const bed=e.resources.sedimentFood,fish=e.guilds.baitfish,flow={...e.energyFlow};
  const meal=e.recordDrifterCapture(id,'adult','gulf:0',.000001);
  assert.ok(meal>0);
  const r=e.baitfishBudget.audit.rows[id];
  close(fish-e.guilds.baitfish,meal);
  close(r.gain,(e.drifters[id].adult-.5)*.02);
  close(r.respiration,.45*meal);
  close(r.recycled,e.resources.sedimentFood-bed);
  close(r.overflow,full?meal-r.gain-r.respiration:0);
  close(e.energyFlow.exported-flow.exported,r.respiration+r.overflow);
  close(e.energyFlow.drifterRespiration,flow.drifterRespiration);
  close(e.marineBalance());
  close(residuals(e).baitTransfers);
 }
});

test('legacy saves open at existing predator totals without fabricating old deposits',()=>{
 const e=world(2187,155);
 feed(e,'gulf:0');
 advance(e,155,0,1);
 const save=e.snapshot();
 delete save.baitfishBudget.audit;
 const restored=reload(save);
 assert.deepEqual(restored.baitfishBudget.audit.rows,{});
 close(residuals(restored).baitTransfers);
 feed(restored,'gulf:1');
 advance(restored,155,1,1);
 close(residuals(restored).baitTransfers);
 close(residuals(reload(save)).baitTransfers);
});
