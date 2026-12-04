import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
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
 const snail=e.molluskBudgets.marshPeriwinkles,shell=e.molluskBudgets.coquinaClams;
 const intake=(b,key)=>b.background[key]+(b.observed[key]??0);
 const loss=b=>[...Object.values(b.catches),...Object.values(b.predators)].reduce((a,x)=>a+x,0);
 return {grazing:intake(snail,'benthicAlgae'),filtration:intake(shell,'phytoplankton'),
  respiration:snail.respiration+shell.respiration,clamLoss:loss(shell),snailLoss:loss(snail),oxygen:e.resources.marineOxygen,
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
  return {mode,e,snails:animals('marshPeriwinkles'),shells:animals('coquinaClams'),peak:{}};
 });
 const ctx={land,windSpd:3,windX:3,windZ:0,seaLevel:0,alongWorldFn,
  worldAtShoreFn:worldAtShore,waterHeightAtFn:()=>ctx.seaLevel+.08*Math.sin(ctx.time*1.2),elapsedHours:.1/frames};
 for(let tick=0;tick<720;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  c.seaLevelOffset=tick>=240?0:condition==='high'?.5:condition==='low'?-.5:0;
  ctx.seaLevel=arms[0].e.forcing(c,wind).tide.effectiveDatumM;
  for(const arm of arms){
   const {e,mode,snails,shells}=arm;
   if(tick<240&&condition==='shortage'&&tick%10===0){
    for(const key of ['benthicAlgae','phytoplankton']){
     if(key==='phytoplankton')e.marineBudget.exports+=e.resources[key]-.02;
     e.resources[key]=.02;
    }
   }
   if(tick<240&&(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20))){
    ctx.ecology=e;
    for(let j=0;j<frames;j++){
     ctx.time=(tick*frames+j)/hz;
     ctx.bedCounts=new Map();
     for(const group of [snails,shells])for(const a of group)if(a.alive!==false){
      const along=alongWorldFn(land,a.x,a.z);
      a.foodSector=band+':'+Math.floor(along/FAUNA_SECTOR_M);
      countBedGrazer(ctx.bedCounts,a);
     }
     for(const group of [snails,shells])for(const a of group)if(a.alive!==false)updateAgentAI(a,1/hz,ctx);
    }
   }
   e.step(.1,c,wind);
   for(const key of ['marshPeriwinkles','coquinaClams','marineOxygen','benthicAlgae','phytoplankton']){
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
  t.diagnostic(JSON.stringify({speed,band,condition,mode,peak,report,counts:[e.molluskBudgets.marshPeriwinkles.observed,e.molluskBudgets.coquinaClams.observed]}));
  for(const v of Object.values(residuals(e)))close(v);
  const active=mode!=='unloaded';
  if(condition==='intact')assert.equal((e.molluskBudgets.coquinaClams.observed.phytoplankton??0)>0,active);
  if(condition==='intact')assert.equal((e.molluskBudgets.marshPeriwinkles.observed.benthicAlgae??0)>0,active);
  for(const [key,value] of Object.entries(peak)){
   const limit=['marshPeriwinkles','coquinaClams'].includes(key)?.01:.035;
   assert.ok(value<limit,key+' '+value);
  }
  for(const [key,value] of Object.entries(report)){
   const baseline=arms[0].report[key];
   assert.ok(Math.abs(value-baseline)<=.0002*baseline,key+' '+value+' vs '+baseline);
  }
 }
 return arms;
}

test('intertidal feeding follows inundation and available food across visits',t=>{
 const normal=compare(t,'intact'),low=compare(t,'low'),high=compare(t,'high'),scarce=compare(t,'shortage');
 for(let i=0;i<normal.length;i++){
  const a=normal[i].report,b=low[i].report,c=high[i].report,d=scarce[i].report;
  assert.ok(b.filtration<a.filtration&&a.filtration<c.filtration);
  assert.ok(b.grazing>a.grazing&&a.grazing>c.grazing);
  for(const key of ['grazing','filtration'])assert.ok(d[key]<a[key]&&d['after'+key]/2>d[key]);
 }
});

test('moving to another stretch leaves feeding and catches at their source through reload',()=>{
 const e=world(seed,day),copy=world(seed,day);
 let paid=0;
 for(const [guild,source,hunters] of [
  ['coquinaClams','phytoplankton',['shorebirds','swimmingCrabs','surfFish','rays','laughingGulls']],
  ['marshPeriwinkles','benthicAlgae',['swimmingCrabs','laughingGulls']]
 ]){
  const b=e.molluskBudgets[guild];
  const prey={guild,x:0,z:0,foodSector:'gulf:0'};
  const first=e.foodAt(source,prey.foodSector);
  assert.ok(e.feedLocal(guild,source,prey.foodSector,.001,.1)>0);
  assert.equal(e.feedLocal(guild,source,prey.foodSector,.001,0),0);
  close(e.foodAt(source,'gulf:1'),first);
  const left=e.foodAt(source,prey.foodSector);
  assert.ok(left<first);
  prey.foodSector='gulf:1';
  assert.ok(e.feedLocal(guild,source,prey.foodSector,.001,.1)>0);
  close(e.foodAt(source,'gulf:0'),left);
  paid+=b.observed[source];
  const untouched=e.foodAt(guild,'gulf:0');
  for(const hunter of hunters){
   const animal={...prey};
   assert.ok(consumePrey({guild:hunter,foodSector:'gulf:0',x:.01,z:0},animal,.28,{ecology:e}),hunter);
   assert.equal(animal.alive,false);
   const budget=hunter==='swimmingCrabs'?e.swimmingCrabBudget:e.hunterBudgets[hunter]??e.seabirdBudgets[hunter];
   assert.ok(b.predators[hunter]>0);
   close(b.predators[hunter],budget.observed[guild]);
   paid+=b.predators[hunter];
   close(e.foodAt(guild,'gulf:0'),untouched);
  }
 }
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,paid);
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,paid);
  for(const v of Object.values(residuals(sim)))close(v);
 }
 assert.deepEqual(copy.molluskBudgets,e.molluskBudgets);
});

test('anchored clams feed under water while snails graze the exposed margin',()=>{
 const land=new Wetland(seed,{dayOfYear:day}),sim=new CoastalFaunaSim(seed);
 sim.spawnSector(0,land,'gulf');
 for(const [guild,source] of [['coquinaClams','phytoplankton'],['marshPeriwinkles','benthicAlgae']]){
  for(const depth of [-.2,.5]){
   const ecology=world(seed,day);
   const a=structuredClone(sim.agents.find(x=>x.guild===guild));
   a.foodSector='gulf:0';
   a.fear=0;
   const ctx={land,ecology,windSpd:3,windX:3,windZ:0,time:1,alongWorldFn,
    worldAtShoreFn:worldAtShore,seaLevel:land.height(a.x,a.z)+depth,
    waterHeightAtFn:()=>ctx.seaLevel,elapsedHours:.1/frames,bedCounts:new Map()};
   countBedGrazer(ctx.bedCounts,a);
   updateAgentAI(a,1/hz,ctx);
   const fed=(ecology.molluskBudgets[guild].observed[source]??0)>0;
   assert.equal(fed,guild==='coquinaClams'?depth>0:depth<0,guild+' at depth '+depth);
   if(depth>0)assert.equal(a.state,guild==='coquinaClams'?'filter-feeding':'climbing-shelter');
  }
 }
});
