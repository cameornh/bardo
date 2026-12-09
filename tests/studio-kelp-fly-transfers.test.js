import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {carcassPortions,takeBite} from '../src/asset-studio/coastal-carrion.js';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';

const guild='kelpFlies',ground=['ghostCrabs','tigerBeetles','racerunners'];
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const hunter=(guild,p)=>({guild,x:p.x+.04,y:p.bedY+.012,z:p.z,foodSector:site,activity:1,energy:.3});
function check(e){
 for(const [k,v] of Object.entries(residuals(e)))assert.ok(Math.abs(v)<1e-9,k+' '+v);
}
function reload(e){
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 return copy;
}
function setup(){
 const land=new Wetland(2187,{dayOfYear:155,solarHour:12,airTemperature:27});
 const sim=new CoastalFaunaSim(2187),e=sim.ecology=world(2187,155);
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(p=>p.guild===guild);
 const {x,z}=a;
 land.height=()=>.1;
 Object.assign(a,{foodSector:site,activity:1,fear:0,energy:.32,satiation:.2,stamina:.93,fatigue:.05,
  y:.32,bedY:.1,state:'hovering',vx:0,vz:0});
 const ctx={land,ecology:e,time:0,windSpd:0,windX:0,windZ:0,seaLevel:0,elapsedHours:.004,
  waterHeightAtFn:()=>0,wrackDAt:()=>land.shoreDistance(x,z),worldAtShoreFn:()=>[x,z]};
 const tick=()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);};
 return {a,sim,e,ctx,tick,land};
}

test('a fly lands before grazing, then rising swash interrupts feeding even in rain',()=>{
 const {a,e,ctx,tick}=setup(),b=e.flierBudgets[guild];
 tick();
 close(b.observed.wrack??0);
 for(let i=0;i<105&&!b.observed.wrack;i++)tick();
 assert.ok(b.observed.wrack>0);
 assert.equal(a.state,'alighted');
 const paid=b.observed.wrack;
 ctx.weather={rainIntensity:1};
 ctx.waterHeightAtFn=()=>.24;
 tick();
 assert.ok(a.airborne&&a.y>.24);
 for(let i=0;i<5;i++)tick();
 close(b.observed.wrack,paid);
 check(e);
});

test('a fly passes over flooded remains and stops taking bites once its portion is spent',()=>{
 const {a,e,ctx,tick}=setup();
 const car=dx=>({foodSector:site,x:a.x+dx,z:a.z,ttl:20,...carcassPortions(.5,e.recordDeath('ghostCrabs','age',true,site,.5))});
 const wet=car(0),dry=car(.31);
 ctx.carcasses=[wet,dry];
 ctx.waterHeightAtFn=(_,land,x)=>x===wet.x?.24:0;
 tick();
 close(dry.nutrition,.5);
 for(let i=0;i<70&&dry.nutrition===.5;i++)tick();
 assert.ok(dry.nutrition<.5 && Math.hypot(a.x-dry.x,a.z-dry.z)<.055);
 assert.equal(a.state,'alighted');
 close(wet.nutrition,.5);
 const left=dry.nutrition;
 for(let i=0;i<10;i++)tick();
 close(dry.nutrition,left);
 assert.ok(takeBite(e,dry,'beachHoppers',1)>0);
 assert.ok(e.flierBudgets.kelpFlies.audit.food.rows.carrion.observed>0);
 check(reload(e));
});

test('dense wrack shelter survives immediate active and archived reloads',()=>{
 for(const away of [false,true]){
  const {a,sim,e,ctx,land,tick}=setup();
  e.depositFood('wrack',site,.03);
  ctx.weather={rainIntensity:1};
  for(let i=0;i<10;i++)tick();
  assert.equal(a.state,'sheltering');
  if(away){
   archiveSector(sim,site);sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);
   sim.agents=sim.agents.filter(p=>p.sectorKey!==site);
  }
  const next=new CoastalFaunaSim(2187);
  next.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,world());
  if(away)next.spawnSector(0,land,'gulf');
  const b=next.agents.find(p=>p.guild===guild&&p.slot===a.slot);
  assert.equal(b.state,'sheltering');close(b.y,a.y);
  ctx.ecology=next.ecology;
  for(const g of [...ground,'dragonlets'])assert.equal(consumePrey(hunter(g,b),b,.2,ctx),false);
  ctx.waterHeightAtFn=()=>.2;
  updateAgentAI(b,.05,ctx);
  assert.ok(b.airborne && b.y>.2);
  assert.ok(consumePrey({...hunter('dragonlets',b),y:b.y},b,.2,ctx));
  check(next.ecology);
 }
});

test('exposure switches between ground and aerial hunters without spending larvae',()=>{
 const e=world(2187,155),ctx={ecology:e,seaLevel:0},young=e.flierBudgets.kelpFlies.young;
 for(const g of ground){
  const p={guild,foodSector:site,x:0,z:0,y:.32,bedY:.1,state:'hovering'};
  const a=hunter(g,p);
  assert.equal(consumePrey(a,p,.2,ctx),false);
  p.state='alighted';p.y=.106;
  assert.equal(consumePrey(hunter('dragonlets',p),p,.2,ctx),false);
  assert.equal(consumePrey({...a,x:.4},p,.2,ctx),false);
  assert.ok(consumePrey(a,p,.2,ctx));
  assert.equal(consumePrey(hunter(g,p),p,.2,ctx),false);
 }
 close(e.flierBudgets.kelpFlies.young,young);
 check(e);
});

test('local depletion, four predators and maggot returns balance over 25 hours and two reloads',t=>{
 const e=world(2187,155);
 e.liveCalendar=true;
 assert.ok(e.feedFlier(guild,'wrack',site,1)>0);
 close(e.feedFlier(guild,'wrack',site,1));
 assert.ok(e.feedFlier(guild,'wrack','gulf:1',1)>0);
 let copy=reload(e),peak=0;
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,155+Math.floor(i/96),i%96/4,.25);
   check(sim);
   peak=Math.max(peak,residuals(sim).kelpFlyTransfers);
  }
  if(i===46)copy=reload(copy);
 }
 const b=e.flierBudgets.kelpFlies;
 assert.deepEqual(copy.flierBudgets.kelpFlies,b);
 const {food,nursery,rows,loss}=b.audit;
 assert.ok(food.rows.wrack.observed>0 && food.rows.wrack.background>0 && food.rows.carrion.background>0);
 for(const id of [...ground,'dragonlets'])assert.ok(rows[id].background>0,id);
 assert.ok(nursery.rows.wrack.gain>0&&nursery.deaths>0&&b.emerged>0&&loss.litter>0);
 t.diagnostic(JSON.stringify({peak}));
 delete copy.flierBudgets.kelpFlies.audit;
 const legacy=reload(copy);
 legacy.transfer(guild,null,5,0,undefined,site);
 close(legacy.feedFlier(guild,'wrack',site,1));
 legacy.step(.25);
 check(legacy);
});
