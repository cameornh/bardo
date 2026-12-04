import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {FishNeighborhood} from '../src/asset-studio/fish-swimming.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {countBedGrazer} from '../src/asset-studio/coastal-crab-budget.js';
import {FAUNA_SECTOR_M} from '../src/asset-studio/coastal-food.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {world,residuals} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=245,wind={speed:3,heading:65};
const alongWorldFn=(_,x,z)=>x*ALONG_DIR_X+z*ALONG_DIR_Z;
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
const hunters=['royalTerns','surfFish','redDrum','spottedSeatrout','southernFlounder'];
function check(e){
 for(const v of [...Object.values(residuals(e)),...Object.values(e.baitfishBalance())])close(v);
 for(const k of hunters.slice(1))for(const v of Object.values(e.hunterBalance(k)))close(v);
}
function totals(e){
 const b=e.baitfishBudget;
 return {feeding:b.feeding,respiration:b.respiration,spawn:b.spawn,stock:e.guilds.baitfish,
  plankton:e.resources.plankton,predation:b.residentMeals+b.visibleMeals};
}
function setup(){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed);
 sim.spawnSector(0,land,'gulf');
 const fish=sim.agents.filter(a=>a.guild==='baitfish');
 assert.equal(fish.length,24);
 const ctx={land,windSpd:3,windX:3,windZ:0,alongWorldFn,worldAtShoreFn:worldAtShore,
  waterHeightAtFn:()=>ctx.seaLevel+.08*Math.sin(ctx.time*1.2),elapsedHours:.1/frames,
  fishNeighborhood:new FishNeighborhood(),bedCounts:new Map(),time:1,seaLevel:0};
 return {land,ctx,fish};
}
function swim(ctx,fish){
 ctx.bedCounts.clear();
 ctx.fishNeighborhood.clear();
 for(const a of fish)if(a.alive!==false){
  a.foodSector='gulf:'+Math.floor(alongWorldFn(ctx.land,a.x,a.z)/FAUNA_SECTOR_M);
  countBedGrazer(ctx.bedCounts,a);
  ctx.fishNeighborhood.add(a);
 }
 for(const a of fish)if(a.alive!==false)updateAgentAI(a,1/hz,ctx);
}
function compare(t,shortage){
 const {land,ctx,fish}=setup(),c=land.climate;
 const arms=['unloaded','visits','resident'].map(mode=>{
  const e=world(seed,day);
  e.liveCalendar=true;
  return {mode,e,fish:structuredClone(fish),peak:{}};
 });
 for(let tick=0;tick<720;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  ctx.seaLevel=arms[0].e.forcing(c,wind).tide.effectiveDatumM;
  for(const arm of arms){
   const {e,mode,fish}=arm;
   if(tick<240){
    if(shortage&&tick%10===0){
     e.marineBudget.exports+=e.resources.plankton-.02;
     e.resources.plankton=.02;
    }
    if(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20)){
     ctx.ecology=e;
     ctx.onDeath=(a,cause)=>e.recordDeath(a.guild,cause,false,a.foodSector);
     for(let j=0;j<frames;j++){
      ctx.time=(tick*frames+j)/hz;
      swim(ctx,fish);
     }
     if(tick===5||tick===125)for(const guild of hunters){
      const prey=fish.find(a=>a.alive!==false&&a.podObj.inSurf===(tick===5));
      if(!prey){
       assert.ok(shortage && fish.filter(a=>a.podObj.inSurf===(tick===5)).every(a=>a.deathCause==='starvation'||a.deathCause==='predation'));
       break;
      }
      prey.visibility=1;
      assert.ok(consumePrey({guild,energy:.5,x:prey.x,z:prey.z},prey,.28,ctx),guild);
     }
    }
   }
   e.step(.1,c,wind);
   for(const key of ['baitfish','plankton','sedimentFood']){
    const delta=e.foodAt(key,'gulf:0')/arms[0].e.foodAt(key,'gulf:0')-1;
    arm.peak[key]=Math.max(arm.peak[key]??0,Math.abs(delta));
   }
   if(tick===239)arm.report=totals(e);
  }
 }
 for(const {mode,e,report,peak} of arms){
  const end=totals(e);
  t.diagnostic(JSON.stringify({speed,shortage,mode,peak,report,end,catches:e.baitfishBudget.visibleMeals}));
  assert.ok(peak.baitfish<.01 && peak.plankton<.015 && peak.sedimentFood<.002,JSON.stringify(peak));
  if(mode!=='unloaded'){
   assert.ok(e.baitfishBudget.observed>0 && e.baitfishBudget.visibleMeals>0);
   if(!shortage)assert.equal(e.energyFlow.captures,10);
  }
  if(shortage)assert.ok(end.stock>report.stock*2);
  for(const key of Object.keys(report))assert.ok(Math.abs(report[key]/arms[0].report[key]-1)<.01,key);
  check(e);
 }
 return arms[0].report;
}
test('nearshore and offshore schools across visits, food shortages and recovery',t=>{
 const normal=compare(t,false),short=compare(t,true);
 assert.ok(short.feeding<normal.feeding*.2 && short.spawn<normal.spawn && short.stock<normal.stock);
});

test('crowded schools share local demand and follow the fish across stretches',()=>{
 const {ctx,fish}=setup();
 function graze(n){
  const e=ctx.ecology=world(seed,day);
  ctx.elapsedHours=.0001;
  const group=Array.from({length:n},(_,id)=>({...fish[0],id:id+1,satiation:.3,bedY:-2}));
  swim(ctx,group);
  return e.baitfishBudget.observed;
 }
 const half=graze(12),full=graze(24),crowded=graze(48);
 assert.ok(half>0);
 close(half*2,full);
 close(crowded,full);
 const e=ctx.ecology=world(seed,day),a=fish[0];
 swim(ctx,[a]);
 assert.equal(a.foodSector,'gulf:0');
 const left=e.foodAt('plankton','gulf:0'),next=e.foodAt('plankton','gulf:1');
 assert.ok(left<next);
 a.x+=FAUNA_SECTOR_M*ALONG_DIR_X;
 a.z+=FAUNA_SECTOR_M*ALONG_DIR_Z;
 swim(ctx,[a]);
 assert.equal(a.foodSector,'gulf:1');
 close(e.foodAt('plankton','gulf:0'),left);
 assert.ok(e.foodAt('plankton','gulf:1')<next);
 const paid=e.baitfishBudget.observed;
 ctx.elapsedHours=0;
 swim(ctx,[a]);
 ctx.elapsedHours=.01;
 ctx.waterHeightAtFn=()=>-100;
 swim(ctx,[a]);
 ctx.waterHeightAtFn=()=>0;
 e.marineBudget.exports+=e.resources.plankton-.02;
 e.resources.plankton=.02;
 swim(ctx,[a]);
 close(e.baitfishBudget.observed,paid);
 check(e);
});

test('local feeding, deaths and each predator settle once across a save',()=>{
 const e=world(seed,day),copy=world(seed,day),b=e.baitfishBudget;
 const site='gulf:1',guild='baitfish';
 assert.ok(e.feedLocal(guild,'plankton',site,.001,.1)>0);
 close(b.respiration,.18*b.feeding);
 close(b.waste,.15*b.feeding);
 const untouched=e.foodAt(guild,'gulf:0');
 for(const id of hunters){
  const prey={guild,x:0,z:0,foodSector:site};
  const before=b.visibleMeals;
  assert.ok(consumePrey({guild:id,energy:.5,x:0,z:0,foodSector:'gulf:0'},prey,.28,{ecology:e}));
  assert.equal(prey.alive,false);
  assert.ok(b.visibleMeals>before);
  close(b.visibleMeals-before,(e.hunterBudgets[id]??e.seabirdBudgets[id]).observed.baitfish);
 }
 e.recordDeath(guild,'starvation',false,site);
 assert.ok(b.mortality>0);
 close(e.foodAt(guild,'gulf:0'),untouched);
 const meals=b.feeding+b.visibleMeals,loss=b.mortality;
 copy.restore(e.snapshot());
 for(const sim of [e,copy])for(let i=0;i<2;i++){
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,meals);
  close(sim.energyFlow.replacedMortality,loss);
  check(sim);
 }
 assert.deepEqual(e.baitfishBudget,copy.baitfishBudget);
});
