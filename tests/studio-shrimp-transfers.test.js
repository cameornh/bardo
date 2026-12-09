import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,residuals,world,site} from '../tools/coastal-recovery.mjs';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';

const prey='seagrassShrimp',neighbor='gulf:1';
const hunters=['swimmingCrabs','pinfish','redDrum','spottedSeatrout','southernFlounder','surfFish','rays','coastalSharks','royalTerns'];
const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
function restore(save){
 const e=new CoastalEcologySim();
 e.restore(save);
 return e;
}
function catchShrimp(e,guild,key){
 const local=e.foodAt(prey,key),regional=e.guilds[prey],tissue=e.guilds[guild];
 const at={x:0,y:0,z:0,bedY:0,foodSector:key};
 const shrimp={...at,guild:prey,alive:true};
 assert.ok(consumePrey({...at,guild,energy:.5},shrimp,.1,{ecology:e}),guild);
 assert.equal(shrimp.alive,false);
 const debit=regional-e.guilds[prey];
 assert.ok(debit>0);
 close(local-e.foodAt(prey,key),debit*PATCH_COUNT);
 close(e.guilds[guild]-tissue,debit*(['pinfish','swimmingCrabs'].includes(guild)?.45:.35));
}

test('shrimp catches reconcile across two beds and two reloads alongside background meals',t=>{
 const e=world(2187,155);
 let copy=restore(e.snapshot()),peak=0;
 for(let i=0;i<96;i++){
  for(const sim of [e,copy]){
   if(i%4===0)for(const id of hunters)catchShrimp(sim,id,i%8?neighbor:site);
   advance(sim,155,i/4,.25);
   const errors=residuals(sim);
   for(const [k,v] of Object.entries(errors))assert.ok(v<1e-9,k+' '+v);
   peak=Math.max(peak,errors.shrimpTransfers);
  }
  if(i===20||i===66)copy=restore(copy.snapshot());
  assert.deepEqual(copy.shrimpBudget,e.shrimpBudget);
 }
 const rows=e.shrimpBudget.audit.rows;
 const totals={};
 for(const id of hunters){
  const r=rows[id];
  assert.ok(r.observed>0 && r.background>0 && r.recycled>0,id);
  for(const [k,v] of Object.entries(r))totals[k]=(totals[k]??0)+v;
 }
 t.diagnostic(JSON.stringify({peak,...totals}));
 copy.hunterBudgets.redDrum.background[prey]+=.001;
 copy.hunterBudgets.surfFish.background[prey]-=.001;
 close(residuals(copy).shrimpTransfers,.001);
 const save=e.snapshot();
 delete save.shrimpBudget.audit;
 const legacy=restore(save);
 close(residuals(legacy).shrimpTransfers);
 catchShrimp(legacy,'swimmingCrabs',site);
 advance(legacy,156,0,.25);
 close(residuals(legacy).shrimpTransfers);
});

test('crabs and fish cannot double spend the last shrimp in a stretch',()=>{
 for(const [first,last] of [['swimmingCrabs','pinfish'],['pinfish','swimmingCrabs']]){
  const e=new CoastalEcologySim(),other=e.foodAt(prey,neighbor);
  const available=(e.foodAt(prey,site)-.02)/PATCH_COUNT;
  const take=(id,key)=>e.recordPredation(id,prey,1/.018,undefined,key);
  close(take(first,site),available);
  close(take(last,site));
  close(e.foodAt(prey,site),.02);
  close(e.foodAt(prey,neighbor),other);
  assert.ok(take(last,neighbor)>0);
  close(residuals(e).shrimpTransfers);
  close(e.shrimpBalance());
 }
});

test('pinfish split shrimp waste between independently limited dissolved and sediment pools',()=>{
 for(const bed of [1,5])for(const dissolved of [1,5]){
  const e=new CoastalEcologySim(),amount=.00001;
  Object.assign(e.resources,{sedimentFood:bed,marineNutrients:dissolved});
  e.marineBudget=marineBudget(e);
  const before=e.guilds.pinfish;
  close(e.recordPredation('pinfish',prey,amount/.018,undefined,site),1);
  const r=e.shrimpBudget.audit.rows.pinfish;
  close(e.guilds.pinfish-before,amount*.45);
  close(r.respiration,amount*.16);
  close(e.resources.sedimentFood-bed,bed===5?0:amount*.195);
  close(e.resources.marineNutrients-dissolved,dissolved===5?0:amount*.195);
  close(r.recycled,e.resources.sedimentFood-bed+e.resources.marineNutrients-dissolved);
  close(r.overflow+r.respiration,e.energyFlow.exported);
  close(e.marineBalance());
  close(residuals(e).shrimpTransfers);
 }
});

test('background meals share limited sediment space with other deposits',()=>{
 const e=new CoastalEcologySim();
 Object.assign(e.resources,{sedimentFood:5,marineNutrients:5});
 e.marineBudget=marineBudget(e);
 e.step(.25);
 const {pinfish,swimmingCrabs}=e.shrimpBudget.audit.rows;
 for(const r of [pinfish,swimmingCrabs]){
  assert.ok(r.overflow>0 && r.recycled>0);
  close(r.observed);
  close(r.recycled+r.overflow,.39*r.background);
 }
 // Nutrients were full. Only the sediment half of pinfish waste could stay.
 close(pinfish.recycled/pinfish.background,.5*swimmingCrabs.recycled/swimmingCrabs.background);
 close(e.marineBalance());
 close(residuals(e).shrimpTransfers);
});
