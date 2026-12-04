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
const guild='sheepsheadMinnows',source='swaleLarvae';
function totals(e){
 const b=e.fishBudgets[guild];
 return {intake:(b.background[source]??0)+(b.observed[source]??0),respiration:b.respiration,
  predation:(b.predators.royalTerns??0)+(b.catches.royalTerns??0),mortality:b.mortality,
  oxygen:e.cycles.swaleDO,stock:e.guilds[guild]};
}

function compare(t,condition){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),c=land.climate;
 sim.spawnSector(0,land,'gulf');
 const fish=sim.agents.filter(a=>a.guild===guild);
 assert.equal(fish.length,10);
 const arms=['unloaded','visits','resident'].map(mode=>{
  const e=world(seed,day);
  e.liveCalendar=true;
  return {mode,e,fish:structuredClone(fish),peak:{},gulps:0};
 });
 const ctx={land,windSpd:3,windX:3,windZ:0,alongWorldFn,worldAtShoreFn:worldAtShore,
  waterHeightAtFn:()=>ctx.seaLevel+.08*Math.sin(ctx.time*1.2),elapsedHours:.1/frames};
 for(let tick=0;tick<720;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  ctx.seaLevel=arms[0].e.forcing(c,wind).tide.effectiveDatumM;
  for(const arm of arms){
   const {e,mode,fish}=arm;
   if(tick<240){
    if(condition==='shortage'&&tick%10===0)e.resources[source]=.02;
    if(condition==='hypoxia')e.cycles.swaleDO=.18;
    if(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20)){
     ctx.ecology=e;
     for(let j=0;j<frames;j++){
      ctx.time=(tick*frames+j)/hz;
      ctx.bedCounts=new Map();
      for(const a of fish)if(a.alive!==false){
       a.foodSector='gulf:'+Math.floor(alongWorldFn(land,a.x,a.z)/FAUNA_SECTOR_M);
       countBedGrazer(ctx.bedCounts,a);
      }
      for(const a of fish)if(a.alive!==false){
       updateAgentAI(a,1/hz,ctx);
       if(a.state==='surface-gulping')arm.gulps++;
      }
     }
    }
   }
   e.step(.1,c,wind);
   for(const key of [guild,source,'swaleNutrients']){
    const delta=e.foodAt(key,'gulf:0')/arms[0].e.foodAt(key,'gulf:0')-1;
    arm.peak[key]=Math.max(arm.peak[key]??0,Math.abs(delta));
   }
   if(tick===239)arm.report=totals(e);
  }
 }
 for(const {mode,e,report,peak,gulps} of arms){
  const end=totals(e);
  const observed=e.fishBudgets[guild].observed[source]??0;
  t.diagnostic(JSON.stringify({speed,condition,mode,peak,report,observed,gulps,end}));
  for(const v of Object.values(residuals(e)))close(v);
  const active=mode!=='unloaded';
  if(condition==='hypoxia')assert.equal(gulps>0,active);
  assert.equal(observed>0,active&&condition!=='hypoxia');
  assert.ok(report.predation>0);
  for(const [key,value] of Object.entries(peak))assert.ok(value<(key===guild?.01:.035),key+' '+value);
  for(const key of Object.keys(report))assert.ok(Math.abs(report[key]-arms[0].report[key])<.002*Math.max(.001,arms[0].report[key]),key);
  if(condition!=='intact'){
   assert.ok(end.intake-report.intake>2*report.intake);
   assert.ok(end.stock>report.stock);
   assert.ok(end.oxygen>.35);
  }
 }
 return arms[0].report;
}
test('swale feeding and recovery across observation schedules',t=>{
 const normal=compare(t,'intact'),short=compare(t,'shortage'),low=compare(t,'hypoxia');
 assert.ok(short.intake<normal.intake*.5);
 close(low.intake);
 assert.ok(low.stock<short.stock);
});

test('food and tern catches stay in the pool where they happened across a save',()=>{
 const e=world(seed,day),copy=world(seed,day);
 const b=e.fishBudgets[guild],prey={guild,x:0,z:0,foodSector:'gulf:0'};
 const first=e.foodAt(source,'gulf:0');
 e.cycles.swaleDO=.95;
 e.cycles.swaleNutrients=1;
 assert.ok(e.feedLocal(guild,source,prey.foodSector,.001,.1)>0);
 assert.equal(e.feedLocal(guild,source,prey.foodSector,.001,0),0);
 close(e.foodAt(source,'gulf:1'),first);
 const left=e.foodAt(source,prey.foodSector);
 assert.ok(left<first);
 prey.foodSector='gulf:1';
 assert.ok(e.feedLocal(guild,source,prey.foodSector,.001,.1)>0);
 close(e.foodAt(source,'gulf:0'),left);
 close(.95-e.cycles.swaleDO,.16*b.observed[source]);
 close(e.cycles.swaleNutrients-1,b.waste);
 const untouched=e.foodAt(guild,'gulf:0'),before=e.foodAt(guild,'gulf:1');
 assert.ok(consumePrey({guild:'royalTerns',foodSector:'gulf:0',x:.01,z:0},prey,.38,{ecology:e}));
 assert.equal(prey.alive,false);
 assert.ok(e.foodAt(guild,'gulf:1')<before);
 close(e.foodAt(guild,'gulf:0'),untouched);
 close(b.predators.royalTerns,e.seabirdBudgets.royalTerns.observed[guild]);
 const paid=b.observed[source]+b.predators.royalTerns;
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,paid);
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,paid);
  for(const v of Object.values(residuals(sim)))close(v);
 }
 assert.deepEqual(copy.fishBudgets,e.fishBudgets);
});

test('a pool must refill and the ecosystem clock must advance before another bite',()=>{
 const land=new Wetland(seed,{dayOfYear:day}),sim=new CoastalFaunaSim(seed);
 sim.spawnSector(0,land,'gulf');
 const a=sim.agents.find(x=>x.guild===guild),ecology=world(seed,day);
 a.foodSector='gulf:0';
 a.fear=0;
 ecology.cycles.swaleDO=.95;
 const ctx={land,ecology,windSpd:3,windX:3,windZ:0,time:1,alongWorldFn,
  worldAtShoreFn:worldAtShore,seaLevel:0,waterHeightAtFn:()=>-2,elapsedHours:.01};
 const intake=()=>ecology.fishBudgets[guild].observed[source]??0;
 updateAgentAI(a,1/hz,ctx);
 close(intake());
 ctx.waterHeightAtFn=()=>0;
 ctx.elapsedHours=0;
 updateAgentAI(a,1/hz,ctx);
 close(intake());
 ctx.elapsedHours=.01;
 updateAgentAI(a,1/hz,ctx);
 assert.ok(intake()>0);
});
