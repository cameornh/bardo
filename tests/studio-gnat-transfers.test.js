import test from 'node:test';
import assert from 'node:assert/strict';
import {world,advance,residuals,site} from '../tools/coastal-recovery.mjs';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {duneMeal} from '../src/asset-studio/coastal-dunes.js';
import {localEmergence} from '../src/asset-studio/coastal-fliers.js';

const guild='sandGnats',nectar='dune.nectar',ground=['ghostCrabs','tigerBeetles','racerunners'];
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function check(e){
 const errors=residuals(e);
 for(const [k,v] of Object.entries(errors))assert.ok(Math.abs(v)<1e-9,k+' '+v);
 return errors.gnatTransfers;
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
 Object.assign(a,{foodSector:site,activity:1,fear:0,energy:.35,satiation:.2,y:.34,phase:1});
 const ctx={land,ecology,time:0,windSpd:0,windX:0,windZ:0,seaLevel:0,elapsedHours:.004,waterHeightAtFn:()=>0};
 return {sim,a,ctx,tick:()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);}};
}
const hunter=(guild,p)=>({guild,x:p.x+.03,y:p.bedY+.012,z:p.z,foodSector:site,activity:1,energy:.3});

test('high flight and flooding interrupt nectar visits without spending bee intake',()=>{
 const {ctx,a,tick}=setup(),e=ctx.ecology,b=e.flierBudgets[guild];
 a.y=2;tick();close(b.observed[nectar]??0);
 for(let i=0;i<35;i++)tick();
 const sip=b.observed[nectar];
 assert.ok(sip>0);
 ctx.waterHeightAtFn=()=>.3;
 for(let i=0;i<5;i++)tick();
 assert.ok(a.y>.3&&a.airborne);
 close(b.observed[nectar],sip);
 const stock=e.foodAt(nectar,site);
 assert.ok(duneMeal(e,site,'bees',155,27)>0);
 assert.ok(e.foodAt(nectar,site)<stock);
 close(b.observed[nectar],sip);
 check(e);
});

test('a dry resting site persists in active and archived saves until flooded',()=>{
 for(const away of [false,true]){
  const {sim,a,ctx,tick}=setup();
  ctx.weather={rainIntensity:1};
  for(let i=0;i<35;i++)tick();
  assert.equal(a.state,'sheltering');
  if(away){
   archiveSector(sim,site);sim.sectorRecords.delete(site);sim.loadedSectors.delete(site);
   sim.agents=sim.agents.filter(p=>p.sectorKey!==site);
  }
  const copy=new CoastalFaunaSim(2187);
  copy.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),ctx.land,world());
  if(away)copy.spawnSector(0,ctx.land,'gulf');
  const b=copy.agents.find(p=>p.guild===guild&&p.slot===a.slot);
  ctx.ecology=copy.ecology;
  assert.equal(b.state,'sheltering');close(b.y,a.y);
  for(const g of [...ground,'dragonlets'])assert.equal(consumePrey(hunter(g,b),b,.2,ctx),false);
  ctx.waterHeightAtFn=()=>.35;
  updateAgentAI(b,.05,ctx);
  assert.ok(b.airborne&&b.y>.35);
  assert.ok(consumePrey({...hunter('dragonlets',b),y:b.y},b,.2,ctx));
  check(copy.ecology);
 }
});

test('only exposed low adults can be caught from the ground',()=>{
 const e=world(2187,155),ctx={ecology:e,seaLevel:0},young=e.flierBudgets[guild].young;
 for(const g of ground){
  const p={guild,foodSector:site,x:0,z:0,y:.4,bedY:.12,state:'zipping'};
  const a=hunter(g,p);
  assert.equal(consumePrey(a,p,.2,ctx),false);
  p.y=.14;p.lifeStage='juvenile';
  assert.equal(consumePrey(a,p,.2,ctx),false);
  p.lifeStage='adult';
  assert.equal(consumePrey({...a,x:.8},p,.2,ctx),false);
  assert.equal(consumePrey(a,p,.2,{...ctx,seaLevel:.3}),false);
  assert.ok(consumePrey(a,p,.2,ctx),g);
  assert.equal(consumePrey(a,p,.2,ctx),false);
 }
 close(e.flierBudgets[guild].young,young);check(reload(e));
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

test('25 hours of shared nectar, nursery intake, mortality and four predators reconcile through reloads',t=>{
 const e=world(2187,155);
 e.liveCalendar=true;
 assert.ok(e.sipNectar(site,1)>0);
 close(e.sipNectar(site,1));
 assert.ok(e.sipNectar('gulf:1',1)>0);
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
 const {food,nursery,rows,loss}=b.audit;
 assert.ok(food.rows[nectar].observed>0&&food.rows[nectar].background>0);
 for(const id of [...ground,'dragonlets'])assert.ok(rows[id].background>0,id);
 assert.ok(nursery.rows.swaleLarvae.gain>0&&nursery.deaths>0&&b.emerged>0&&loss.litter>0);
 t.diagnostic(JSON.stringify({peak}));
 delete copy.flierBudgets[guild].audit;
 const legacy=reload(copy);
 legacy.step(.25);check(legacy);
});
