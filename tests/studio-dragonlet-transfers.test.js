import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {localEmergence} from '../src/asset-studio/coastal-fliers.js';

const guild='dragonlets';
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function check(e){
 const errors=residuals(e);
 for(const [k,v] of Object.entries(errors))assert.ok(Math.abs(v)<1e-9,k+' '+v);
 return errors.dragonletTransfers;
}
function reload(e){
 const copy=world();copy.restore(JSON.parse(JSON.stringify(e.snapshot())));return copy;
}
function setup(){
 const sim=new CoastalFaunaSim(2187),land=new Wetland(2187,{dayOfYear:155,solarHour:6,airTemperature:27});
 const ecology=sim.ecology=world(2187,155);
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(p=>p.guild===guild);
 land.height=()=>.12;
 Object.assign(a,{foodSector:site,activity:1,fear:0,energy:.35,satiation:.2,y:.75,perchY:.75,hunger:.9,fatigue:0,phase:1});
 const ctx={land,ecology,time:0,windSpd:0,windX:0,windZ:0,seaLevel:0,elapsedHours:.004,waterHeightAtFn:()=>0};
 return {sim,a,ctx,tick:()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);}};
}

function fly(a){
 return {id:500,speciesId:'sand-gnat',guild:'sandGnats',foodSector:site,x:a.x+.045,y:a.y,z:a.z,
  state:'zipping',lifeStage:'adult',airborne:true,alive:true};
}

test('a perched dragonlet must launch and intercept low airborne prey above the wash',()=>{
 const {a,ctx,tick}=setup(),p=fly(a);
 assert.equal(consumePrey(a,p,.2,ctx),false);
 ctx.dunePrey=[p];
 p.y=.156;p.x+=.6;
 ctx.waterHeightAtFn=()=>.19;
 for(let i=0;i<25;i++)tick();
 assert.ok(p.alive);
 ctx.waterHeightAtFn=()=>0;
 ctx.windSpd=4;ctx.windX=4;
 for(let i=0;i<80&&p.alive;i++)tick();
 assert.equal(p.alive,false);
 assert.ok(a.airborne && a.y>.12);
 const second=fly(a);
 ctx.dunePrey=[second];tick();
 assert.equal(a.state,'returning');
 assert.ok(second.alive);
 check(ctx.ecology);
});

test('crosswind allows a sheltered landing, a wave dislodges it and the perch can be reused',()=>{
 const {a,ctx,tick}=setup();
 const stem={x:a.x+.85,y:.45,z:a.z};
 a.perch={read:()=>stem};
 ctx.windSpd=13;ctx.windX=13;ctx.weather={rainIntensity:1};
 const p=fly(a);ctx.dunePrey=[p];
 for(let i=0;i<55;i++)tick();
 assert.equal(a.state,'perched');close(a.x,stem.x);
 ctx.waterHeightAtFn=()=>.6;tick();
 assert.ok(a.airborne&&a.y>.6);
 ctx.waterHeightAtFn=()=>0;
 for(let i=0;i<30;i++)tick();
 assert.equal(a.airborne,false);assert.ok(p.alive);
});

test('an immediate reload preserves the flight and prevents a second catch',()=>{
 for(const away of [false,true]){
  const {sim,a,ctx,tick}=setup();
  const p=fly(a);ctx.dunePrey=[p];tick();
  assert.equal(p.alive,false);
  if(away){
   archiveSector(sim,site);sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);
   sim.agents=sim.agents.filter(p=>p.sectorKey!==site);
  }
  const copy=new CoastalFaunaSim(2187);
  copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),ctx.land,world());
  if(away)copy.spawnSector(0,ctx.land,'gulf');
  const b=copy.agents.find(p=>p.guild===guild&&p.slot===a.slot);
  ctx.ecology=copy.ecology;
  assert.equal(b.state,a.state);close(b.y,a.y);close(b.perchY,a.perchY);
  close(b.digestUntil,a.digestUntil);assert.ok(b.airborne);
  assert.equal(consumePrey(b,fly(b),.2,ctx),false);
  check(copy.ecology);
 }
});

test('a depleted swale delays emergence independently of a wet neighboring stretch',()=>{
 const e=world(2187,155),other='gulf:1';
 for(const key of [site,other])e.foodAt(guild+'.young',key);
 e.cycles.freshwaterLens=1;
 e.transfer('swaleLarvae',null,5,0,undefined,site);
 const start=[site,other].map(key=>localEmergence(e,key,guild));
 e.step(.25);
 close(localEmergence(e,site,guild),start[0]);
 assert.ok(localEmergence(e,other,guild)>start[1]);
 check(e);
});

test('25 hours of nymph and adult transfers reconcile across reloads',t=>{
 const e=world(2187,155);
 e.liveCalendar=true;
 for(const k of ['sandGnats','kelpFlies']){
  assert.ok(e.feedFlier(guild,k,site,1)>0);
  close(e.feedFlier(guild,k,site,1));
  assert.ok(e.feedFlier(guild,k,'gulf:1',1)>0);
 }
 let copy=reload(e),peak=0;
 for(let i=0;i<100;i++){
  for(const sim of [e,copy]){
   advance(sim,155+Math.floor(i/96),i%96/4,.25);
   peak=Math.max(peak,check(sim));
  }
  if(i===46)copy=reload(copy);
 }
 const b=e.flierBudgets[guild];
 assert.deepEqual(copy.flierBudgets[guild],b);
 const {food,nursery,loss}=b.audit;
 for(const k of ['sandGnats','kelpFlies'])assert.ok(food.rows[k].observed>0&&food.rows[k].background>0,k);
 assert.ok(nursery.rows.swaleLarvae.gain>0&&nursery.deaths>0&&b.emerged>0&&loss.litter>0);
 t.diagnostic(JSON.stringify({peak}));
 delete copy.flierBudgets[guild].audit;
 const legacy=reload(copy);
 legacy.step(.25);check(legacy);
});
