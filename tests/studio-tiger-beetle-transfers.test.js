import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {StimulusField,consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';

const beetle='tigerBeetles',predators=['ghostCrabs','racerunners'];
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function check(e){
 for(const [k,v] of Object.entries(residuals(e)))assert.ok(Math.abs(v)<1e-9,k+' '+v);
}
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
const animal=(guild,x=0)=>({guild,x,y:.106,z:0,bedY:.1,foodSector:site,energy:.3,activity:1,alive:true});
function setup(){
 const land=new Wetland(2187,{dayOfYear:155,solarHour:12,airTemperature:27});
 const sim=new CoastalFaunaSim(2187);
 sim.ecology=world(2187,155);
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(p=>p.guild===beetle);
 Object.assign(a,{activity:1,fear:0,energy:.4,satiation:.1,airborne:false,flightTimer:0});
 const ctx={land,ecology:sim.ecology,time:1,windSpd:0,windX:0,windZ:0,seaLevel:-2,
  stimuli:new StimulusField(),worldAtShoreFn:()=>[a.x,a.z]};
 return {land,sim,a,ctx};
}

test('an exposed crab triggers flight, which survives active and archived reloads and ends on dry sand',()=>{
 for(const away of [false,true]){
  const {a,sim,land,ctx}=setup();
  const crab={...animal('ghostCrabs',a.x+.33),id:'crab',z:a.z,y:a.y,alertStage:3};
  ctx.ghostCrabs=[crab];
  updateAgentAI(a,.05,ctx);
  assert.ok(!a.airborne);
  crab.alertStage=0;
  updateAgentAI(a,.05,ctx);
  assert.ok(a.airborne);
  if(away){
   archiveSector(sim,site);sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);
   sim.agents=sim.agents.filter(p=>p.sectorKey!==site);
  }
  const next=new CoastalFaunaSim(2187);
  next.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,world());
  if(away)next.spawnSector(0,land,'gulf');
  const b=next.agents.find(p=>p.guild===beetle&&p.slot===a.slot);
  assert.ok(b.airborne && b.y>b.bedY);
  close(b.flightTimer,a.flightTimer);
  ctx.ecology=next.ecology;ctx.ghostCrabs=[];
  const strike=g=>consumePrey({...animal(g,b.x),z:b.z,y:b.y},b,.1,ctx);
  for(const g of predators)assert.equal(strike(g),false);
  for(let i=0;i<23;i++){ctx.time+=.05;updateAgentAI(b,.05,ctx);}
  assert.ok(!b.airborne);
  assert.ok(strike(predators[+away]));
  assert.equal(strike(predators[+!away]),false);
  check(next.ecology);
 }
});

test('flight, shelter, height and swash restrict both ends of the hunt',()=>{
 const e=world(2187,155),ctx={ecology:e,seaLevel:0,land:{height:()=>.1}};
 const a=animal(beetle),fly=animal('kelpFlies',.04);
 const bite=()=>consumePrey(a,fly,.32,ctx);
 for(const state of ['resting','wind-sheltering','re-acquiring']){
  a.state=state;
  assert.equal(bite(),false);
  if(state!=='re-acquiring')for(const g of predators)assert.equal(consumePrey(animal(g),a,.1,ctx),false);
 }
 a.state='hunting';a.airborne=true;
 assert.equal(bite(),false);
 a.airborne=false;
 for(const [x,y] of [[.16,.106],[.04,.16],[.04,.05]]){
  Object.assign(fly,{x,y});
  assert.equal(bite(),false);
 }
 fly.y=.106;
 ctx.waterHeightAtFn=()=>.11;
 assert.equal(bite(),false);
 for(const g of predators)assert.equal(consumePrey(animal(g),a,.1,ctx),false);
 ctx.waterHeightAtFn=()=>0;
 assert.ok(bite());
 assert.equal(consumePrey(animal('racerunners'),fly,.1,ctx),false);
 check(e);
});

test('one paid ration cannot be spent twice, and depletion stays on its own beach',()=>{
 let e=world(2187,155);
 for(const food of ['kelpFlies','sandGnats','beachHoppers']){
  assert.ok(e.feedLocal(beetle,food,site,1)>0);
  e=reload(e);
  close(e.feedLocal(beetle,food,site,1));
  assert.ok(e.feedLocal('racerunners',food,site,1)>0);
 }
 e.transfer(beetle,null,5,0,undefined,site);
 e=reload(e);
 for(const g of predators){
  const p=animal(beetle);
  assert.equal(consumePrey(animal(g),p,.1,{ecology:e}),false);
  p.foodSector='gulf:1';
  assert.ok(consumePrey(animal(g),p,.1,{ecology:e}));
 }
 check(e);
});

test('a full day and two reloads reconcile five food sources, two predators and litter',t=>{
 const e=world(2187,155);
 e.liveCalendar=true;
 let copy=reload(e),peak=0;
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,155+Math.floor(i/96),i%96/4,.25);
   check(sim);
   peak=Math.max(peak,residuals(sim).beetleTransfers);
  }
  if(i===46)copy=reload(copy);
 }
 const budget=e.duneHunterBudgets[beetle];
 assert.deepEqual(copy.duneHunterBudgets[beetle],budget);
 const {food,loss,rows}=budget.audit;
 for(const id of ['beachHoppers','kelpFlies','sandGnats','sand-field-cricket.nymphs','marsh-conehead.nymphs'])
  assert.ok(food.rows[id].background>0,id);
 for(const id of predators)assert.ok(rows[id].background>0,id);
 assert.ok(loss.litter>0);
 t.diagnostic(JSON.stringify({peak}));
 delete copy.duneHunterBudgets[beetle].audit;
 const legacy=reload(copy);
 legacy.step(.25);
 check(legacy);
});

test('a sprint bypasses a nearer fly over flooded sand to catch a reachable one',()=>{
 const {a,ctx,land}=setup();
 land.height=()=>.1;
 Object.assign(a,{bedY:.1,y:.106,runPhase:'sprint',runPauseTimer:.3});
 const fly=dx=>({...animal('kelpFlies',a.x+dx),id:dx,z:a.z,speciesId:'kelp-fly'});
 const near=fly(.025),far=fly(.09);
 ctx.dunePrey=[near,far];
 ctx.waterHeightAtFn=(_,land,x)=>x===near.x?.115:0;
 updateAgentAI(a,.05,ctx);
 assert.ok(near.alive);
 assert.equal(far.alive,false);
 const e=ctx.ecology;
 close(e.duneHunterBudgets[beetle].audit.food.rows.kelpFlies.observed,e.flierBudgets.kelpFlies.predators[beetle]);
 check(e);
});
