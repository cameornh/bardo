import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {carcassPortions} from '../src/asset-studio/coastal-carrion.js';
import {marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';

const prey='beachHoppers',hunters=['ghostCrabs','tigerBeetles','racerunners','shorebirds','laughingGulls'];
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const hunter=(guild,p)=>({guild,x:p.x+.05,y:p.bedY+.02,z:p.z,bedY:p.bedY,energy:.4});
const hopper=()=>({guild:prey,x:1,y:.006,z:0,bedY:0,height:.008,foodSector:site});
function check(e){
 for(const [k,v] of Object.entries(residuals(e)))assert.ok(Math.abs(v)<1e-9,k+' '+v);
 close(e.hopperBalance());
}
function reload(e){
 const next=new CoastalEcologySim();
 next.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return next;
}
function setup(){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const e=sim.ecology=world(2187,155);
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(x=>x.guild===prey);
 Object.assign(a,{airY:0,vy:0,energy:.5,satiation:.2,fear:0,jumpCooldown:10,alertTimer:0,foodSector:site});
 const ctx={land,ecology:e,seaLevel:-1,time:0,windSpd:0,windX:0,windZ:0,elapsedHours:.004,
  alongWorldFn:()=>0,wrackDAt:()=>a.homeD,waterHeightAtFn:()=>-1};
 return {a,ctx,e,sim,land};
}

test('an evasive landing leads to burial under wrack and a crest flushes the refuge after reload',()=>{
 for(const away of [false,true]){
  const {a,ctx,e,land,sim}=setup();
  e.depositFood('wrack',site,.02);
  const tick=()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);};
  ctx.ghostCrabs=[hunter('ghostCrabs',a)];
  tick();
  assert.equal(a.state,'leaping');
  ctx.ghostCrabs=[];
  for(let i=0;i<25;i++)tick();
  assert.equal(a.state,'burrowed');
  assert.ok(a.y<a.bedY && a.burrowDepth>.01);
  close(e.hopperBudget.observedFood);
  if(away){
   archiveSector(sim,site);sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);
   sim.agents=sim.agents.filter(x=>x.sectorKey!==site);
  }
  const next=new CoastalFaunaSim(2187);
  next.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,new CoastalEcologySim());
  if(away)next.spawnSector(0,land,'gulf');
  const b=next.agents.find(x=>x.guild===prey && x.slot===a.slot);
  close(b.burrowDepth,a.burrowDepth);
  ctx.ecology=next.ecology;
  assert.equal(consumePrey(hunter('tigerBeetles',b),b,.25,ctx),false);
  ctx.waterHeightAtFn=()=>b.bedY+.12;
  updateAgentAI(b,.05,ctx);
  assert.equal(b.state,'leaping');
  close(b.burrowDepth);
  assert.ok(b.vy>0);
  assert.equal(consumePrey(hunter('shorebirds',b),b,.25,ctx),false);
 }
});

test('water, sand, jumping and physical distance gate each hunter at contact',()=>{
 const summer=world(2187,155),absent=hopper();
 close(summer.foodAt('shorebirds',site),.02);
 assert.equal(consumePrey(hunter('shorebirds',absent),absent,.3,{ecology:summer,seaLevel:0}),false);
 const e=world(2187,60);
 for(const id of hunters){
  const p=hopper(),a=hunter(id,p);
  let level=.14;
  const strike=()=>consumePrey(a,p,.3,{ecology:e,seaLevel:-1,waterHeightAtFn:()=>level});
  assert.equal(strike(),false);
  level=-.05;
  p.airY=.16;assert.equal(strike(),false);
  p.airY=0;p.burrowDepth=.03;assert.equal(strike(),false);
  p.burrowDepth=0;a.x+=1;assert.equal(strike(),false);
  a.x-=1;
  p.state='burrowed';p.visibility=0;p.burrowDepth=.02;
  if(id!=='shorebirds'){
   assert.equal(strike(),false);
   p.state='feeding';p.visibility=1;p.burrowDepth=0;
  }
  assert.ok(strike(),id);
 }
 e.step(.25);
 for(const id of hunters){
  const row=e.hopperBudget.audit.rows[id];
  assert.ok(row.observed>0 && row.background>0 && row.litter>0,id);
  close(row.sediment);
  assert.equal(row.guano>0,id==='shorebirds'||id==='laughingGulls');
 }
 check(e);
});

test('a scavenger eats one food at a time and cannot reach a distant carcass',()=>{
 const {a,ctx,e}=setup();
 const paid=e.recordDeath('ghostCrabs','age',true,site,.5);
 const car={foodSector:site,x:a.x,z:a.z,ttl:10,...carcassPortions(.5,paid)};
 ctx.carcasses=[car];
 updateAgentAI(a,.05,ctx);
 assert.ok(e.hopperBudget.scavenged>0);
 close(e.hopperBudget.observedFood);
 const left=car.nutrition;
 car.x+=.4;
 delete car.portions;
 updateAgentAI(a,.05,ctx);
 close(car.nutrition,left);
 assert.ok(e.hopperBudget.observedFood>0);
 check(e);
});

test('a tidal day of local grazing, carrion and five diets reconciles across two reloads',t=>{
 const e=world(2187,60);
 e.liveCalendar=true;
 assert.ok(e.feedLocal(prey,'wrack',site,1));
 close(e.feedLocal(prey,'wrack',site,1));
 assert.ok(e.feedLocal(prey,'wrack','gulf:1',1,.1));
 let copy=reload(e),peak=0;
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,60+Math.floor(i/96),i%96/4,.25);
   check(sim);
   peak=Math.max(peak,residuals(sim).hopperTransfers);
  }
  if(!i)close(e.fluxes.unseenMeals[prey].wrack.weights[site]);
  if(i===46)copy=reload(copy);
 }
 assert.deepEqual(copy.hopperBudget,e.hopperBudget);
 const {food,loss}=e.hopperBudget.audit;
 assert.ok(food.rows.wrack.observed>0 && food.rows.wrack.background>0 && food.rows.carrion.background>0);
 assert.ok(loss.litter>0 && loss.sediment>0 && loss.carrion>0);
 t.diagnostic(JSON.stringify({peak}));
 delete copy.hopperBudget.audit;
 const legacy=reload(copy);
 legacy.step(.25);
 check(legacy);
});

test('local depletion blocks all hunters and full stores export rejected waste',()=>{
 const e=new CoastalEcologySim();
 e.resources.sedimentFood=5;
 e.cycles.detritusPool=e.cycles.duneNutrients=3.2;
 e.startShoreBudget();e.marineBudget=marineBudget(e);
 e.transfer(prey,null,5,0,undefined,site);
 for(const id of hunters){
  const p=hopper(),ctx={ecology:e,seaLevel:0};
  assert.equal(consumePrey(hunter(id,p),p,.3,ctx),false);
  p.foodSector='gulf:1';
  assert.ok(consumePrey(hunter(id,p),p,.3,ctx),id);
  const row=e.hopperBudget.audit.rows[id];
  close(row.recycled);
  close(row.overflow,row.observed-row.gain-row.respiration);
 }
 e.step(.25);
 check(e);
});
