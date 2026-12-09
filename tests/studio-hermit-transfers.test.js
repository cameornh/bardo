import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {growHermits,shellRefuge} from '../src/asset-studio/coastal-hermits.js';
import {carcassPortions,takeBite} from '../src/asset-studio/coastal-carrion.js';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';

const guild='hermitCrabs';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const hunter=(guild,x=0)=>({guild,x,y:.04,z:0,energy:.3,speciesId:
 guild==='surfFish'?'pompano':guild==='swimmingCrabs'?'blue-crab':'laughing-gull'});
const exposed=()=>({guild,x:0,z:0,y:.02,bedY:0,foodSector:site,len:.03,sizeScale:1,shellFit:.032});
function check(e){
 for(const [k,v] of Object.entries(residuals(e)))assert.ok(Math.abs(v)<1e-9,k+' '+v);
 close(e.shoreCrabBalance(guild));
}
function reload(e){
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}

test('a nearby pompano triggers withdrawal that survives immediate saves and sector changes',()=>{
 for(const away of [false,true]){
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
  const e=sim.ecology=new CoastalEcologySim();
  sim.spawnSector(0,land,'gulf');
  const a=sim.agents.find(a=>a.guild===guild);
  const p=hunter('surfFish',a.x+.32);
  Object.assign(p,{y:a.y+.05,z:a.z});
  const ctx={land,ecology:e,time:0,seaLevel:a.y+.1,predatorsSea:[p],windSpd:0,windX:0,windZ:0,worldAtShoreFn:worldAtShore};
  updateAgentAI(a,.05,ctx);
  assert.ok(a.retracted && shellRefuge(a)===1);
  if(away){
   archiveSector(sim,site);
   sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);sim.agents=sim.agents.filter(x=>x.sectorKey!==site);
  }
  const next=new CoastalFaunaSim(2187);
  next.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,new CoastalEcologySim());
  if(away)next.spawnSector(0,land,'gulf');
  const b=next.agents.find(x=>x.guild===guild && x.slot===a.slot);
  assert.equal(b.state,'shell-retracted');
  Object.assign(p,{x:b.x,y:b.y,z:b.z});
  Object.assign(ctx,{ecology:next.ecology,seaLevel:b.y+.1,predatorsSea:[]});
  assert.equal(consumePrey(p,b,.3,ctx),false);
  for(let i=0;i<40;i++){ctx.time+=.05;updateAgentAI(b,.05,ctx);}
  assert.equal(b.retracted,false);
  assert.ok(consumePrey(p,b,.3,ctx));
  check(next.ecology);
 }
});

test('competing juveniles cannot both take the roomy shell or claim its protection',()=>{
 const juvenile=slot=>({...exposed(),slot,lifeStage:'juvenile',energy:.8,maxAge:1000,growth:.5,sizeScale:.8,shellFit:.024,retracted:true});
 const c={residents:[juvenile(0),juvenile(1)],vacantShells:[.03]};
 growHermits(c,30);
 const [first,second]=c.residents;
 assert.deepEqual(c.vacantShells,[.024]);
 close(shellRefuge(first),1);
 assert.ok(shellRefuge(second)<1);
 const ctx={ecology:world(),seaLevel:.08};
 const p=hunter('swimmingCrabs',.19);
 assert.equal(consumePrey(p,first,.2,ctx),false);
 assert.equal(consumePrey(p,second,.2,ctx),false);
 p.x=.05;
 assert.ok(consumePrey(p,second,.2,ctx));
 check(ctx.ecology);
});

test('local water height gates strikes and all three predators return waste to their own pools',()=>{
 const e=world(),ctx={ecology:e,seaLevel:0,waterHeightAtFn:()=>-.05};
 for(const id of ['swimmingCrabs','surfFish','laughingGulls']){
  const a=hunter(id),b=exposed();
  ctx.waterHeightAtFn=()=>id==='laughingGulls'?.3:-.05;
  assert.equal(consumePrey(a,b,.3,ctx),false);
  ctx.waterHeightAtFn=()=>.05;
  assert.ok(consumePrey(a,b,.3,ctx));
 }
 e.step(.25);
 const rows=e.shoreCrabBudgets[guild].audit.rows;
 for(const id of ['swimmingCrabs','surfFish','laughingGulls']){
  const r=rows[id];
  assert.ok(r.observed>0 && r.background>0);
  if(id==='laughingGulls')assert.ok(r.guano>0 && r.litter>0 && !r.sediment);
  else assert.ok(r.sediment>0 && !r.litter && !r.guano);
 }
 check(e);
});

test('local grazing and shared carrion through two reloads and a full tide',t=>{
 const e=world(2187,155);
 e.liveCalendar=true;
 for(const source of ['wrack','benthicAlgae']){
  const before=e.foodAt(source,site);
  assert.ok(e.feedLocal(guild,source,site,1));
  close(e.feedLocal(guild,source,site,1));
  assert.ok(e.foodAt(source,site)<before);
  assert.ok(e.feedLocal(guild,source,'gulf:1',1,.2));
 }
 const paid=e.recordDeath('ghostCrabs','age',true,site,.5);
 const car={foodSector:site,ttl:10,...carcassPortions(.5,paid)};
 assert.ok(takeBite(e,car,guild,1)>0);
 close(takeBite(e,car,guild,1));
 assert.ok(takeBite(e,car,'beachHoppers',1)>0);
 let copy=reload(e),peak=0;
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,155+Math.floor(i/96),i%96/4,.25);
   check(sim);
   peak=Math.max(peak,residuals(sim).hermitTransfers);
  }
  if(!i)for(const source of ['wrack','benthicAlgae'])close(e.fluxes.unseenMeals[guild][source].weights[site]);
  if(i===42)copy=reload(copy);
 }
 const b=e.shoreCrabBudgets[guild];
 assert.deepEqual(b,copy.shoreCrabBudgets[guild]);
 for(const source of ['wrack','benthicAlgae','carrion']){
  const row=b.audit.food.rows[source];
  assert.ok(row.observed>0 && row.background>0 && row.litter>0);
  close(row.sediment);
 }
 const {loss}=b.audit;
 assert.ok(loss.litter>0 && loss.sediment>0 && loss.carrion>0);
 t.diagnostic(JSON.stringify({peak}));
 delete copy.shoreCrabBudgets[guild].audit;
 const legacy=reload(copy);
 legacy.step(.25);
 check(legacy);
});

test('full litter, sediment and dune stores export only rejected waste',()=>{
 const e=new CoastalEcologySim();
 e.resources.sedimentFood=5;
 e.cycles.detritusPool=e.cycles.duneNutrients=3.2;
 e.startShoreBudget();
 e.marineBudget=marineBudget(e);
 const audit=e.shoreCrabBudgets[guild].audit;
 for(const id of ['swimmingCrabs','surfFish','laughingGulls']){
  assert.ok(consumePrey(hunter(id),exposed(),.3,{ecology:e,seaLevel:.05}));
 }
 assert.ok(e.feedLocal(guild,'wrack',site,1));
 let exported=0;
 for(const r of [...Object.values(audit.rows),audit.food.rows.wrack]){
  close(r.recycled);
  close(r.overflow,r.observed-r.gain-r.respiration);
  exported+=r.overflow+r.respiration;
 }
 close(e.energyFlow.exported,exported);
 e.step(.25);
 check(e);
});

test('depleting a local hermit population stops strikes and scavenging there only',()=>{
 const e=world();
 e.transfer(guild,null,5,0,undefined,site);
 const paid=e.recordDeath('ghostCrabs','age',true,site,.5);
 const car={foodSector:site,ttl:10,...carcassPortions(.5,paid)};
 close(takeBite(e,car,guild,1));
 close(car.nutrition,.5);
 for(const id of ['swimmingCrabs','surfFish','laughingGulls']){
  const ctx={ecology:e,seaLevel:.05};
  assert.equal(consumePrey(hunter(id),exposed(),.3,ctx),false);
  assert.ok(consumePrey(hunter(id),{...exposed(),foodSector:'gulf:1'},.3,ctx));
 }
 check(e);
});
