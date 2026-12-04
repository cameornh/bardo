import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {FAUNA_SECTOR_M} from '../src/asset-studio/coastal-food.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {world,residuals} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=245,site='bay:0',wind={speed:3,heading:65};
const alongWorldFn=(_,x,z)=>x*ALONG_DIR_X+z*ALONG_DIR_Z;
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);

function totals(e){
 const b=e.shrimpBudget;
 const loss=k=>b.catches[k]+(b.predators[k]??0);
 return {
  grazing:b.background.epiphytes+(b.observed.epiphytes??0),
  crabs:loss('swimmingCrabs'),
  fish:loss('redDrum')+loss('spottedSeatrout')+loss('southernFlounder')+loss('surfFish'),
  dissolved:e.marineBudget.excretion,sediment:e.marineBudget.biodeposits
 };
}

function compare(t,condition){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),c=land.climate;
 sim.spawnSector(0,land,'bay');
 const arms=['unloaded','visits','resident'].map(mode=>{
  const e=world(seed,day);
  e.liveCalendar=true;
  if(condition==='thin'){
   e.meadowBeds.fill(.35);
   e.meadowCover=.35;
  }
  const animals=g=>structuredClone(sim.agents.filter(a=>a.guild===g));
  return {mode,e,shrimp:animals('seagrassShrimp'),crabs:animals('swimmingCrabs'),peak:{}};
 });
 const ctx={land,windSpd:3,windX:3,windZ:0,seaLevel:0,alongWorldFn,
  worldAtShoreFn:worldAtShore,waterHeightAtFn:()=>0,elapsedHours:.1/frames};
 for(let tick=0;tick<720;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  for(const arm of arms){
   const {e,mode,shrimp,crabs}=arm;
   if(condition==='shortage'&&tick<240&&tick%10===0){
    e.marineBudget.exports+=e.resources.epiphytes-.02;
    e.resources.epiphytes=.02;
   }
   if(tick<240&&(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20))){
    Object.assign(ctx,{ecology:e,shrimp,swimmingCrabs:crabs});
    for(let j=0;j<frames;j++){
     ctx.time=(tick*frames+j)/hz;
     for(const group of [shrimp,crabs])for(const a of group)if(a.alive!==false){
      const along=alongWorldFn(land,a.x,a.z);
      a.foodSector='bay:'+Math.floor(along/FAUNA_SECTOR_M);
      a.bedCanopy=e.canopyAt(a.foodSector,a.bedY,along);
      updateAgentAI(a,1/hz,ctx);
     }
    }
   }
   e.step(.1,c,wind);
   for(const key of ['seagrassShrimp','swimmingCrabs','marineNutrients','sedimentFood']){
    const delta=e.foodAt(key,site)/arms[0].e.foodAt(key,site)-1;
    arm.peak[key]=Math.max(arm.peak[key]??0,Math.abs(delta));
   }
   if(tick===239)arm.report=totals(e);
  }
 }
 for(const {mode,e,report,peak} of arms){
  const end=totals(e);
  for(const key of ['sediment','dissolved'])report['after'+key]=end[key]-report[key];
  t.diagnostic(JSON.stringify({speed,condition,mode,peak,report,seen:e.shrimpBudget.observed,caught:e.shrimpBudget.predators}));
  for(const [key,value] of Object.entries(peak))assert.ok(value<.01,mode+' local '+key+' '+value);
  for(const [key,value] of Object.entries(report)){
   const ratio=value/arms[0].report[key];
   assert.ok(Math.abs(ratio-1)<.0001,mode+' '+key+' '+ratio);
  }
  if(mode!=='unloaded'){
   for(const source of ['epiphytes','sedimentFood','plankton'])assert.ok(e.shrimpBudget.observed[source]>0);
   assert.ok(e.shrimpBudget.predators.swimmingCrabs>0);
  }
  checkBalances(e);
 }
 return arms;
}

function checkBalances(e){
 for(const v of Object.values(residuals(e)))close(v);
 for(const guild in e.hunterBudgets)for(const v of Object.values(e.hunterBalance(guild)))close(v);
}

test('bay bed feeding during visits and after two days away',t=>{
 const intact=compare(t,'intact'),thin=compare(t,'thin'),shortage=compare(t,'shortage');
 for(const [i,{report:normal}] of intact.entries()){
  const exposed=thin[i].report,hungry=shortage[i].report;
  assert.ok(exposed.crabs>normal.crabs && exposed.fish>normal.fish);
  assert.ok(hungry.crabs<normal.crabs && hungry.fish<normal.fish);
  assert.ok(hungry.grazing<exposed.grazing && exposed.grazing<normal.grazing);
  assert.ok(hungry.afterdissolved<normal.afterdissolved && hungry.aftersediment<normal.aftersediment);
 }
});

test('shrimp grazing and separate crab and fish catches settle once across reload',()=>{
 const e=world(seed,day),b=e.shrimpBudget;
 let paid=0;
 for(const source of ['epiphytes','sedimentFood','plankton']){
  assert.ok(e.feedLocal('seagrassShrimp',source,site,.001,.1)>0);
  paid+=b.observed[source];
  assert.equal(e.feedLocal('seagrassShrimp',source,site,.001,0),0);
 }
 for(const guild of ['swimmingCrabs','spottedSeatrout','redDrum']){
  const prey={guild:'seagrassShrimp',foodSector:site,x:0,z:0,y:.03,bedY:0};
  assert.ok(consumePrey({guild,foodSector:site,x:.02,z:0},prey,.28,{ecology:e}));
  assert.equal(prey.alive,false);
  const predator=guild==='swimmingCrabs'?e.swimmingCrabBudget:e.hunterBudgets[guild];
  assert.ok(b.predators[guild]>0);
  close(b.predators[guild],predator.observed.seagrassShrimp);
  paid+=b.predators[guild];
 }
 const copy=world(seed,day);
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,paid);
  checkBalances(sim);
 }
 assert.deepEqual(copy.shrimpBudget,b);
});
