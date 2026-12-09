import test from 'node:test';
import assert from 'node:assert/strict';
import {advance,residuals,world,site} from '../tools/coastal-recovery.mjs';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {sanderlingDiet} from '../src/asset-studio/coastal-diets.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';

const prey='coquinaClams',neighbor='gulf:1';
const sea=['surfFish','rays','swimmingCrabs'],land=['shorebirds','laughingGulls'];
const hunters=[...sea,...land];
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-10,a+' vs '+b);
function restore(save){
 const e=new CoastalEcologySim();
 e.restore(save);
 assert.equal(e.liveCalendar,true);
 return e;
}
function strike(e,guild,water,burrowDepth=0){
 const at={x:1,z:0,y:.005,bedY:0,foodSector:site};
 const clam={...at,burrowDepth,y:.005-burrowDepth,guild:prey,alive:true};
 const local=e.foodAt(prey,site),next=e.foodAt(prey,neighbor),regional=e.guilds[prey];
 const bed=e.resources.sedimentFood,litter=e.cycles.detritusPool,guano=e.cycles.duneNutrients;
 const before={...e.molluskBudgets.coquinaClams.audit.rows[guild]};
 const success=consumePrey({...at,guild,energy:.5},clam,.1,
  {ecology:e,seaLevel:0,waterHeightAtFn:(_sea,_land,x)=>x===1?water:0});
 const debit=regional-e.guilds[prey];
 close(local-e.foodAt(prey,site),PATCH_COUNT*debit);
 close(e.foodAt(prey,neighbor),next);
 assert.equal(success,debit>0);
 assert.equal(clam.alive,!success);
 const row=e.molluskBudgets.coquinaClams.audit.rows[guild];
 close(e.resources.sedimentFood-bed,(row?.sediment??0)-(before.sediment??0));
 close(e.cycles.detritusPool-litter,(row?.litter??0)-(before.litter??0));
 close(e.cycles.duneNutrients-guano,(row?.guano??0)-(before.guano??0));
 return success;
}

test('five consumers share one swash patch through both slack tides and two reloads',t=>{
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
   peak=Math.max(peak,errors.coquinaTransfers);
  }
  if(tick===24||tick===83)copy=restore(copy.snapshot());
  assert.deepEqual(copy.molluskBudgets.coquinaClams,control.molluskBudgets.coquinaClams);
 }
 for(const phase of ['ebb','flood','low slack','high slack'])assert.ok(phases.has(phase));
 const totals={};
 for(const id of hunters){
  const r=control.molluskBudgets.coquinaClams.audit.rows[id];
  assert.ok(strikes[id]>0 && r.observed>0 && r.background>0,id);
  if(sea.includes(id))assert.ok(r.sediment>0 && !r.litter && !r.guano,id);
  else assert.ok(!r.sediment && r.litter+r.guano>0,id);
  for(const [k,v] of Object.entries(r))totals[k]=(totals[k]??0)+v;
 }
 t.diagnostic(JSON.stringify({peak,strikes,...totals}));
 const row=copy.molluskBudgets.coquinaClams.audit.rows.rays;
 row.litter+=.001;
 row.sediment-=.001;
 close(residuals(copy).coquinaTransfers,.001);
 const save=control.snapshot();
 delete save.molluskBudgets.coquinaClams.audit;
 const legacy=restore(save);
 close(residuals(legacy).coquinaTransfers);
 advance(legacy,61,1,.25);
 close(residuals(legacy).coquinaTransfers);
});

test('the same buried shell can be beyond a bill but within reach of a submerged ray',()=>{
 for(const id of hunters){
  const e=new CoastalEcologySim();
  const water=id==='rays'?.15:.01;
  assert.equal(strike(e,id,sea.includes(id)?-.1:.3),false,id);
  assert.equal(strike(e,id,.01,.014),['swimmingCrabs','shorebirds'].includes(id),id);
  assert.equal(strike(e,id,water,.022),id==='rays',id);
  assert.ok(strike(e,id,water),id);
  close(residuals(e).coquinaTransfers);
 }
});

test('depletion redirects probing effort without feeding a second hunter',()=>{
 const e=new CoastalEcologySim(),diet=sanderlingDiet(e,site),other=sanderlingDiet(e,neighbor);
 const available=(e.foodAt(prey,site)-.02)/PATCH_COUNT;
 close(e.recordPredation('surfFish',prey,1/.018,undefined,site),available);
 for(const id of hunters)assert.ok(!strike(e,id,id==='rays'?.15:.01));
 const shifted=sanderlingDiet(e,site);
 assert.ok(shifted.coquinaClams<diet.coquinaClams && shifted.moleCrabs>diet.moleCrabs);
 assert.deepEqual(sanderlingDiet(e,neighbor),other);
 close(residuals(e).coquinaTransfers);
 close(e.molluskBalance(prey));
});

test('local filtration uses oxygen, leaves sediment and replaces one background meal across reload',()=>{
 const e=world(2187,60);
 e.liveCalendar=true;
 const r={...e.resources},stock=e.guilds[prey],meal=.000001;
 close(e.feedLocal(prey,'phytoplankton',site,meal),1);
 close(r.phytoplankton-e.resources.phytoplankton,meal);
 close(e.guilds[prey]-stock,meal*.52);
 close(r.marineOxygen-e.resources.marineOxygen,meal*.16);
 close(e.resources.sedimentFood-r.sedimentFood,meal*.32);
 const copy=restore(e.snapshot());
 copy.step(.25);
 close(copy.energyFlow.replacedFeeding,meal);
 for(const v of Object.values(residuals(copy)))close(v);
 const depleted=new CoastalEcologySim();
 depleted.resources.marineOxygen=.02;
 close(depleted.feedLocal(prey,'phytoplankton',site,meal));
});

test('spawned clams reopen after flooding and a foraging stingray locates buried prey',()=>{
 const land=new Wetland(788,{dayOfYear:245}),sim=new CoastalFaunaSim(788);
 for(let i=0;i<2;i++)sim.spawnSector(i,land,'gulf');
 const clam=sim.agents.find(a=>a.guild===prey),ray=sim.agents.find(a=>a.guild==='rays');
 const ecology=world(788,245),bed=land.height(clam.x,clam.z);
 const ctx={land,ecology,windSpd:3,windX:3,windZ:0,time:1,worldAtShoreFn:worldAtShore,
  seaLevel:bed+.5,waterHeightAtFn:()=>ctx.seaLevel,elapsedHours:.01,snails:[clam]};
 Object.assign(clam,{burrowDepth:.022,foodSector:site,fear:0,visibility:1,satiation:.1});
 const meals=ecology.molluskBudgets.coquinaClams.observed;
 updateAgentAI(clam,.05,ctx);
 close(meals.phytoplankton??0);
 for(let i=0;i<12;i++)updateAgentAI(clam,.05,ctx);
 assert.ok(meals.phytoplankton>0);
 Object.assign(clam,{burrowDepth:.022,y:bed-.017});
 Object.assign(ray,{x:clam.x,z:clam.z,y:bed+.035,bedY:bed,foodSector:site,
  energy:.35,satiation:.1,fear:0,phase:0,settleTimer:0});
 updateAgentAI(ray,.05,ctx);
 assert.equal(clam.alive,false);
 assert.ok(ecology.molluskBudgets.coquinaClams.audit.rows.rays.observed>0);
 close(residuals(ecology).coquinaTransfers);
});
