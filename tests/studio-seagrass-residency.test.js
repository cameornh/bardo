import test from 'node:test';
import assert from 'node:assert/strict';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {countBedGrazer} from '../src/asset-studio/coastal-crab-budget.js';
import {FAUNA_SECTOR_M} from '../src/asset-studio/coastal-food.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {world,residuals} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=245,wind={speed:3,heading:65};
const alongWorldFn=(_,x,z)=>x*ALONG_DIR_X+z*ALONG_DIR_Z;
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);

function totals(e){
 const pin=e.fishBudgets.pinfish,shell=e.molluskBudgets.bayScallops;
 const intake=(b,key)=>b.background[key]+(b.observed[key]??0);
 return {grazing:intake(pin,'epiphytes'),filtration:intake(shell,'phytoplankton'),
  respiration:pin.respiration+shell.respiration,oxygen:e.resources.marineOxygen,
  oxygenUse:e.marineBudget.oxygenUse,turbidity:e.cycles.waterTurbidity};
}

function compare(t,condition,band='gulf'){
 const site=band+':0';
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),c=land.climate;
 sim.spawnSector(0,land,band);
 const arms=['unloaded','visits','resident'].map(mode=>{
  const e=world(seed,day);
  e.liveCalendar=true;
  const animals=g=>structuredClone(sim.agents.filter(a=>a.guild===g));
  return {mode,e,fish:animals('pinfish'),shells:animals('bayScallops'),peak:{}};
 });
 const ctx={land,windSpd:3,windX:3,windZ:0,seaLevel:0,alongWorldFn,
  worldAtShoreFn:worldAtShore,waterHeightAtFn:()=>0,elapsedHours:.1/frames};
 for(let tick=0;tick<720;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  for(const arm of arms){
   const {e,mode,fish,shells}=arm;
   if(tick<240){
    if(condition==='hypoxia')e.resources.marineOxygen=.08;
    if(condition==='shortage'&&tick%10===0)for(const key of ['epiphytes','phytoplankton']){
     e.marineBudget.exports+=e.resources[key]-.02;
     e.resources[key]=.02;
    }
   }
   if(tick<240&&(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20))){
    ctx.ecology=e;
    for(let j=0;j<frames;j++){
     ctx.time=(tick*frames+j)/hz;
     ctx.bedCounts=new Map();
     for(const group of [fish,shells])for(const a of group)if(a.alive!==false){
      const along=alongWorldFn(land,a.x,a.z);
      a.foodSector=band+':'+Math.floor(along/FAUNA_SECTOR_M);
      countBedGrazer(ctx.bedCounts,a);
     }
     for(const group of [fish,shells])for(const a of group)if(a.alive!==false)updateAgentAI(a,1/hz,ctx);
    }
   }
   e.step(.1,c,wind);
   for(const key of ['pinfish','bayScallops','marineOxygen','epiphytes','phytoplankton']){
    const delta=e.foodAt(key,site)/arms[0].e.foodAt(key,site)-1;
    arm.peak[key]=Math.max(arm.peak[key]??0,Math.abs(delta));
   }
   if(tick===239)arm.report=totals(e);
  }
 }
 for(const {mode,e,report,peak} of arms){
  const end=totals(e);
  for(const key of ['grazing','filtration','respiration'])report['after'+key]=end[key]-report[key];
  report.endOxygen=end.oxygen;
  t.diagnostic(JSON.stringify({speed,band,condition,mode,peak,report,counts:[e.fishBudgets.pinfish.observed,e.molluskBudgets.bayScallops.observed]}));
  for(const v of Object.values(residuals(e)))close(v);
  const active=mode!=='unloaded';
  assert.equal((e.molluskBudgets.bayScallops.observed.phytoplankton??0)>0,active);
  assert.equal((e.fishBudgets.pinfish.observed.epiphytes??0)>0,active&&band==='gulf'&&condition!=='hypoxia');
  for(const [key,value] of Object.entries(peak)){
   const limit=['pinfish','bayScallops'].includes(key)?.01:.035;
   assert.ok(value<limit,key+' '+value);
  }
  for(const [key,value] of Object.entries(report)){
   const baseline=arms[0].report[key];
   assert.ok(Math.abs(value-baseline)<=.0002*baseline,key+' '+value+' vs '+baseline);
  }
 }
 return arms;
}

test('seagrass grazing and filtration during visits and after two days away',t=>{
 compare(t,'intact','bay');
 const healthy=compare(t,'intact'),low=compare(t,'hypoxia'),scarce=compare(t,'shortage');
 for(let i=0;i<healthy.length;i++){
  const a=healthy[i].report,b=low[i].report,c=scarce[i].report;
  assert.equal(b.grazing,0);
  assert.ok(b.endOxygen>b.oxygen&&c.oxygen>b.oxygen);
  for(const q of [b,c]){
   for(const key of ['grazing','filtration','respiration']){
    assert.ok(q[key]<a[key]&&q['after'+key]/2>q[key],key);
   }
  }
 }
});

test('local feeding spends oxygen once and survives a save between bites and settlement',()=>{
 const site='gulf:0',e=world(seed,day),copy=world(seed,day);
 const initial=e.resources.marineOxygen;
 let paid=0;
 for(const [guild,source,b] of [['pinfish','epiphytes',e.fishBudgets.pinfish],
                               ['bayScallops','phytoplankton',e.molluskBudgets.bayScallops]]){
  const oxygen=e.resources.marineOxygen;
  assert.ok(e.feedLocal(guild,source,site,.001,.1)>0);
  assert.equal(e.feedLocal(guild,source,site,.001,0),0);
  paid+=b.observed[source];
  assert.ok(b.respiration>0);
  close(oxygen-e.resources.marineOxygen,b.respiration);
 }
 close(e.marineBudget.oxygenUse,initial-e.resources.marineOxygen);
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,paid);
  for(const v of Object.values(residuals(sim)))close(v);
 }
 assert.deepEqual(copy.fishBudgets.pinfish,e.fishBudgets.pinfish);
 assert.deepEqual(copy.molluskBudgets.bayScallops,e.molluskBudgets.bayScallops);
 close(copy.resources.marineOxygen,e.resources.marineOxygen);
});
