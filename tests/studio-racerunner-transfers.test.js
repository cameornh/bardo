import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {findDuneRefuge} from '../src/asset-studio/coastal-dune-broods.js';
import {growJuvenile} from '../src/asset-studio/coastal-swales.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';

const guild='racerunners';
const food=['beachHoppers','kelpFlies','sandGnats','tigerBeetles','sand-field-cricket.nymphs',
 'sand-field-cricket.adults','marsh-conehead.nymphs'];
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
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
 const sim=new CoastalFaunaSim(2187);
 sim.ecology=world(2187,155);
 sim.spawnSector(0,land,'gulf');
 sim.agents=sim.agents.filter(a=>a.guild===guild);
 for(const a of sim.agents)Object.assign(a,{age:5000,lifeStage:'adult',growth:1,sizeScale:1,energy:.9,sex:a.slot%2?'M':'F'});
 return sim;
}
function restore(sim){
 const next=new CoastalFaunaSim(2187);
 next.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),sim.land,world());
 return next;
}
function leave(sim){
 archiveSector(sim,site);
 sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);sim.agents=[];
}

test('a closer grass root across a tile edge provides shelter only while dry',()=>{
 const plant=x=>({x,y:.5,z:8,speciesId:'sea-oats',size:1,vitality:1});
 const land={crowns:tx=>[plant(tx?REED_TILE+.02:REED_TILE-3)]};
 const root=findDuneRefuge(land,REED_TILE-.03,8,new Map());
 close(root.x,REED_TILE+.02);
 const sim=setup(),a=sim.agents[0];
 Object.assign(a,{activity:0,refuge:{x:a.x+.06,z:a.z,y:a.bedY}});
 const ctx={land:sim.land,ecology:sim.ecology,seaLevel:-2,time:1,windSpd:0,windX:0,windZ:0};
 updateAgentAI(a,.05,ctx);
 assert.equal(a.state,'sheltered');
 ctx.waterHeightAtFn=(_,land,x)=>x===a.refuge.x?a.refuge.y+.2:-2;
 updateAgentAI(a,.05,ctx);
 assert.notEqual(a.state,'sheltered');
});

test('hiding, juvenile reach, flooded prey and insect height constrain strikes',()=>{
 const e=world(2187,155),ctx={ecology:e,seaLevel:0};
 const a={guild,x:0,y:.11,z:0,energy:.3,activity:1,state:'sheltered',foodSector:site};
 const fly={guild:'kelpFlies',x:.2,y:.11,z:0,bedY:.1,foodSector:site};
 const bite=()=>consumePrey(a,fly,.3,ctx);
 assert.equal(bite(),false);
 a.state='foraging';a.sizeScale=.68;
 assert.equal(bite(),false);
 fly.x=.08;fly.y=.22;
 assert.equal(bite(),false);
 fly.y=.11;ctx.seaLevel=.11;
 assert.equal(bite(),false);
 ctx.seaLevel=0;
 assert.ok(bite());
 assert.equal(consumePrey({...a,guild:'tigerBeetles',digestUntil:0},fly,.3,ctx),false);
 check(e);
});

test('a clutch survives reload and either hatches or returns its mass once after flooding',()=>{
 const s=setup(),budget=sim=>sim.ecology.duneHunterBudgets[guild];
 for(let i=0;i<365&&!budget(s).larvae?.length;i++){
  s.bioHours+=24;s.exchangeRacerunners(24);
 }
 const mass=budget(s).larvae[0].mass;
 assert.ok(mass>0);
 close(s.ecology.energyFlow.breedingCost,.28);
 for(const flood of [false,true]){
  const trial=restore(s);
  leave(trial);
  const sim=restore(trial),e=sim.ecology;
  e.sandTempC=30;e.tide.effectiveDatumM=flood?5:0;
  sim.bioHours+=48*24;sim.exchangeRacerunners(48*24);
  const {clutch}=budget(sim).audit;
  close(clutch[flood?'lost':'hatched'],mass);
  close(clutch[flood?'hatched':'lost']);
  close(residuals(e).racerunnerTransfers);
  close(e.duneHunterBalance(guild));
  const copy=restore(sim);
  assert.deepEqual(budget(copy).audit.clutch,clutch);
 }
});

test('a juvenile stops growing when prey runs out and resumes after replenishment offscreen',()=>{
 const sim=setup(),a=sim.agents[0];
 Object.assign(a,{lifeStage:'juvenile',growth:.2,sizeScale:.68});
 const stocks=food.map(k=>-changeFood(sim.ecology,k,site,-5));
 leave(sim);
 const copy=restore(sim),e=copy.ecology;
 const juvenile=()=>copy.racerunnerColonies.get(site).residents.find(p=>p.slot===a.slot);
 const tick=()=>{copy.bioHours+=1;copy.exchangeRacerunners(1);growJuvenile(a,1,e);close(a.growth,juvenile().growth);};
 tick();close(a.growth,.2);
 food.forEach((k,i)=>changeFood(e,k,site,stocks[i]));
 tick();assert.ok(a.growth>.2);
});

test('shared prey, local depletion and two reloads reconcile hunting and litter over 25 hours',t=>{
 const e=world(2187,155);
 e.liveCalendar=true;
 for(const k of ['beachHoppers','kelpFlies','sandGnats']){
  assert.ok(e.feedLocal(guild,k,site,1)>0);
  close(e.feedLocal(guild,k,site,1));
  assert.ok(e.feedLocal('tigerBeetles',k,site,1)>0);
 }
 let copy=reload(e),peak=0;
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,155+Math.floor(i/96),i%96/4,.25);
   check(sim);
   peak=Math.max(peak,residuals(sim).racerunnerTransfers);
  }
  if(i===46)copy=reload(copy);
 }
 const b=e.duneHunterBudgets[guild];
 assert.deepEqual(copy.duneHunterBudgets[guild],b);
 for(const k of food)assert.ok(b.audit.food.rows[k]?.background>0,k);
 assert.ok(b.audit.loss.litter>0);
 t.diagnostic(JSON.stringify({peak}));
 delete copy.duneHunterBudgets[guild].audit;
 const legacy=reload(copy);
 legacy.transfer(guild,null,5,0,undefined,site);
 close(legacy.feedLocal(guild,'beachHoppers',site,1));
 assert.ok(legacy.feedLocal(guild,'beachHoppers','gulf:1',1)>0);
 legacy.step(.25);
 check(legacy);
});

test('low cricket nymphs and adults pay separate meals, inaccessible stems protect callers',()=>{
 const e=world(2187,245),kind='sand-field-cricket',ctx={ecology:e,seaLevel:0};
 for(const adult of [false,true]){
  const a={guild,x:0,z:0,y:.11,activity:1,energy:.3,foodSector:site};
  const p={kind,adult,present:true,rank:.2,x:.04,z:0,bed:.1,y:.23,foodSector:site};
  assert.equal(consumePrey(a,p,.3,ctx),false);
  p.y=.115;
  assert.ok(consumePrey(a,p,.3,ctx));
  assert.equal(p.present,false);
  const source=kind+(adult?'.adults':'.nymphs');
  const b=e.duneHunterBudgets[guild];
  assert.ok(b.audit.food.rows[source].observed>0);
  close(b.observed[source],b.audit.food.rows[source].observed);
 }
 check(reload(e));
});
