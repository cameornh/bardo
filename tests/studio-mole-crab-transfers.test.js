import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,residuals,world,site} from '../tools/coastal-recovery.mjs';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';

const prey='moleCrabs',neighbor='gulf:1';
const sea=['surfFish','redDrum','swimmingCrabs'],land=['shorebirds','laughingGulls','ghostCrabs'];
const hunters=[...sea,...land];
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function restore(save){
 const e=new CoastalEcologySim();
 e.restore(save);
 assert.equal(e.liveCalendar,true);
 return e;
}
function strike(e,guild,water){
 const at={x:1,z:0,y:.005,bedY:0,foodSector:site};
 const crab={...at,guild:prey,alive:true};
 const local=e.foodAt(prey,site),next=e.foodAt(prey,neighbor),regional=e.guilds[prey];
 const bed=e.resources.sedimentFood,litter=e.cycles.detritusPool,guano=e.cycles.duneNutrients;
 const before={...e.moleCrabBudget.audit.rows[guild]};
 const success=consumePrey({...at,guild,energy:.5},crab,.1,
  {ecology:e,seaLevel:0,waterHeightAtFn:(_sea,_land,x)=>x===1?water:0});
 const debit=regional-e.guilds[prey];
 close(local-e.foodAt(prey,site),PATCH_COUNT*debit);
 close(e.foodAt(prey,neighbor),next);
 assert.equal(success,debit>0);
 assert.equal(crab.alive,!success);
 const row=e.moleCrabBudget.audit.rows[guild];
 close(e.resources.sedimentFood-bed,(row?.sediment??0)-(before.sediment??0));
 close(e.cycles.detritusPool-litter,(row?.litter??0)-(before.litter??0));
 close(e.cycles.duneNutrients-guano,(row?.guano??0)-(before.guano??0));
 return success;
}

test('six consumers share one swash patch through both slack tides and two reloads',t=>{
 const control=world(2187,60);
 control.liveCalendar=true;
 let copy=restore(control.snapshot()),peak=0;
 const phases=new Set(),strikes={};
 for(let tick=0;tick<100;tick++){
  for(const e of [control,copy]){
   advance(e,60+Math.floor(tick/96),tick%96/4,.25);
   const water=e.tide.effectiveDatumM;
   phases.add(e.tide.phaseLabel);
   for(const id of hunters){
    const caught=strike(e,id,water);
    if(caught && e===control)strikes[id]=(strikes[id]??0)+1;
    if(water>.10 && land.includes(id) || water<-.03 && sea.includes(id))assert.ok(!caught,id);
   }
   const errors=residuals(e);
   for(const [k,v] of Object.entries(errors))assert.ok(v<1e-9,k+' '+v);
   peak=Math.max(peak,errors.moleTransfers);
  }
  if(tick===24||tick===83)copy=restore(copy.snapshot());
  assert.deepEqual(copy.moleCrabBudget,control.moleCrabBudget);
 }
 for(const phase of ['ebb','flood','low slack','high slack'])assert.ok(phases.has(phase));
 const totals={};
 for(const id of hunters){
  const r=control.moleCrabBudget.audit.rows[id];
  assert.ok(strikes[id]>0 && r.observed>0 && r.background>0,id);
  if(sea.includes(id))assert.ok(r.sediment>0 && !r.litter && !r.guano,id);
  else assert.ok(!r.sediment && r.litter+r.guano>0,id);
  for(const [k,v] of Object.entries(r))totals[k]=(totals[k]??0)+v;
 }
 t.diagnostic(JSON.stringify({peak,strikes,...totals}));
 const row=copy.moleCrabBudget.audit.rows.redDrum;
 row.litter+=.001;
 row.sediment-=.001;
 close(residuals(copy).moleTransfers,.001);
 const save=control.snapshot();
 delete save.moleCrabBudget.audit;
 const legacy=restore(save);
 close(residuals(legacy).moleTransfers);
 advance(legacy,61,1,.25);
 close(residuals(legacy).moleTransfers);
});

test('a wave changes access at the prey even if the regional water level is unchanged',()=>{
 for(const id of hunters){
  const e=new CoastalEcologySim();
  assert.equal(strike(e,id,sea.includes(id)?-.1:.3),false,id);
  assert.ok(strike(e,id,.01),id);
  close(residuals(e).moleTransfers);
 }
});

test('the last mole crab cannot also feed a competing hunter',()=>{
 for(const first of ['redDrum','shorebirds','swimmingCrabs','ghostCrabs']){
  const e=new CoastalEcologySim(),other=e.foodAt(prey,neighbor);
  const available=(e.foodAt(prey,site)-.02)/PATCH_COUNT;
  close(e.recordPredation(first,prey,1/.018,undefined,site),available);
  close(e.foodAt(prey,site),.02);
  for(const id of hunters)assert.ok(!strike(e,id,.01));
  close(e.foodAt(prey,neighbor),other);
  close(residuals(e).moleTransfers);
  close(e.moleCrabBalance());
 }
});

test('full sand, litter and guano stores export waste once for visible and background catches',()=>{
 const e=new CoastalEcologySim();
 e.resources.sedimentFood=5;
 e.cycles.detritusPool=e.cycles.duneNutrients=3.2;
 e.startShoreBudget();
 e.marineBudget=marineBudget(e);
 let exported=0;
 for(const id of hunters){
  assert.ok(strike(e,id,.01),id);
  const r=e.moleCrabBudget.audit.rows[id];
  close(r.recycled);
  close(r.overflow,r.observed-r.gain-r.respiration);
  exported+=r.overflow+r.respiration;
 }
 close(e.energyFlow.exported,exported);
 e.step(.25);
 for(const v of Object.values(residuals(e)))close(v);
});
