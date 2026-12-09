import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {carcassPortions,takeBite} from '../src/asset-studio/coastal-carrion.js';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';

const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const gull=p=>({guild:'laughingGulls',x:p.x+.05,y:p.bedY+.1,z:p.z,energy:.4});
function check(e){
 for(const [k,v] of Object.entries(residuals(e)))assert.ok(Math.abs(v)<1e-9,k+' '+v);
 close(e.ghostCrabBalance());
}
function reload(e){
 const copy=new CoastalEcologySim();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
function setup(){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const e=sim.ecology=world(2187,155);
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(x=>x.guild==='ghostCrabs');
 land.height=()=>.12;
 Object.assign(a,{x:a.burrowX+.16,z:a.burrowZ,alertStage:0,fatigue:0,activity:1,fear:0,
  foodSector:site,hunger:.8,satiation:.2,energy:.35,bedY:.12,y:.14,vx:0,vz:0});
 const ctx={land,ecology:e,seaLevel:0,time:0,windSpd:0,windX:0,windZ:0,elapsedHours:.004,
  alongWorldFn:()=>0,wrackDAt:()=>land.shoreDistance(a.x,a.z),waterHeightAtFn:()=>0};
 return {a,ctx,e,sim,land};
}

test('a low gull sends a crab through its opening and cannot eat it after either kind of reload',()=>{
 for(const away of [false,true]){
  const {a,ctx,sim,land}=setup();
  ctx.birds=[{...gull(a),x:a.x+.7}];
  for(let i=0;i<30;i++){ctx.time+=.05;updateAgentAI(a,.05,ctx);}
  assert.equal(a.state,'burrowed');
  close(a.x,a.burrowX);close(a.z,a.burrowZ);
  assert.ok(a.y<a.bedY);
  if(away){
   archiveSector(sim,site);sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);
   sim.agents=sim.agents.filter(x=>x.sectorKey!==site);
  }
  const next=new CoastalFaunaSim(2187);
  next.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,new CoastalEcologySim());
  if(away)next.spawnSector(0,land,'gulf');
  const b=next.agents.find(x=>x.guild===a.guild && x.slot===a.slot);
  ctx.ecology=next.ecology;
  close(b.alertTimer,a.alertTimer);
  assert.equal(consumePrey(gull(b),b,.3,ctx),false);
  ctx.birds=[];ctx.waterHeightAtFn=()=>.26;
  for(let i=0;i<100;i++){ctx.time+=.05;updateAgentAI(b,.05,ctx);}
  assert.equal(b.state,'burrowed');
  ctx.waterHeightAtFn=()=>0;
  updateAgentAI(b,.05,ctx);
  assert.equal(b.state,'foraging');
  assert.equal(consumePrey({...gull(b),y:1},b,.3,ctx),false);
  ctx.waterHeightAtFn=()=>.26;
  assert.equal(consumePrey(gull(b),b,.3,ctx),false);
  ctx.waterHeightAtFn=()=>0;
  assert.equal(consumePrey(gull(b),b,.3,ctx),true);
  check(next.ecology);
 }
});

test('a crest covers carrion, then each scavenger gets only its share',()=>{
 const {a,ctx,e}=setup();
 const paid=e.recordDeath('ghostCrabs','age',true,site,.5);
 const car={foodSector:site,x:a.x+.06,z:a.z,ttl:10,...carcassPortions(.5,paid)};
 ctx.carcasses=[car];
 ctx.waterHeightAtFn=(_,land,x)=>x===car.x?.22:0;
 updateAgentAI(a,.05,ctx);
 close(car.nutrition,.5);
 ctx.waterHeightAtFn=()=>0;
 updateAgentAI(a,.05,ctx);
 assert.ok(car.nutrition<.5 && a.feedTimer>0);
 const left=car.nutrition;
 a.feedTimer=0;
 updateAgentAI(a,.05,ctx);
 close(a.feedTimer);close(car.nutrition,left);
 assert.ok(takeBite(e,car,'beachHoppers',1)>0);
 check(e);
});

test('local wrack and crab depletion survive reload without starving the next stretch',()=>{
 let e=world(2187,155);
 assert.ok(e.feedLocal('ghostCrabs','wrack',site,1)>0);
 e=reload(e);
 close(e.feedLocal('ghostCrabs','wrack',site,1));
 assert.ok(e.feedLocal('ghostCrabs','wrack','gulf:1',1,.1)>0);
 e.transfer('ghostCrabs',null,5,0,undefined,site);
 e=reload(e);
 const p={guild:'ghostCrabs',x:0,z:0,y:.02,bedY:0,foodSector:site};
 assert.equal(consumePrey(gull(p),p,.3,{ecology:e}),false);
 p.foodSector='gulf:1';
 assert.ok(consumePrey(gull(p),p,.3,{ecology:e}));
 check(e);
});

test('a tidal day reconciles live prey, nest raids, wrack, carrion, mortality and gull meals',t=>{
 const e=world(2187,155);
 e.liveCalendar=true;
 let copy=reload(e),peak=0;
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,155+Math.floor(i/96),i%96/4,.25);
   check(sim);
   peak=Math.max(peak,residuals(sim).ghostCrabTransfers);
  }
  if(i===46)copy=reload(copy);
 }
 assert.deepEqual(copy.ghostCrabBudget,e.ghostCrabBudget);
 const {food,loss,rows}=e.ghostCrabBudget.audit;
 for(const id of ['wrack','carrion','moleCrabs','beachHoppers'])assert.ok(food.rows[id].background>0);
 assert.ok(Object.keys(food.rows).some(id=>/eggs/i.test(id)));
 assert.ok(rows.laughingGulls.background>0 && loss.litter>0 && loss.sediment>0 && loss.carrion>0);
 t.diagnostic(JSON.stringify({peak}));
 delete copy.ghostCrabBudget.audit;
 const legacy=reload(copy);
 legacy.step(.25);
 check(legacy);
});

test('a hidden crab cannot strike, and full stores export waste from both links',()=>{
 const e=new CoastalEcologySim();
 e.cycles.detritusPool=e.cycles.duneNutrients=3.2;
 e.startShoreBudget();
 const ctx={ecology:e,seaLevel:0};
 const crab={guild:'ghostCrabs',x:0,y:.02,z:0,bedY:0,foodSector:site,energy:.3,alertStage:3};
 const prey={guild:'beachHoppers',x:.04,y:.006,z:0,bedY:0,height:.008,foodSector:site};
 assert.equal(consumePrey(crab,prey,.3,ctx),false);
 crab.alertStage=0;
 assert.ok(consumePrey(crab,prey,.3,ctx));
 assert.ok(consumePrey(gull(crab),crab,.3,ctx));
 const {food,rows}=e.ghostCrabBudget.audit;
 for(const row of [food.rows.beachHoppers,rows.laughingGulls]){
  close(row.recycled);
  close(row.overflow,row.observed-row.gain-row.respiration);
 }
 close(residuals(e).ghostCrabTransfers);
});
