import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {FAUNA_SECTOR_M} from '../src/asset-studio/coastal-food.js';
import {wrackCenter} from '../src/asset-studio/coastal-props.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {world,residuals,site} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=60,wind={speed:3,heading:65};
const litter=b=>b.waste+b.mortality;
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function compare(t,shortage){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),c=land.climate;
 sim.spawnSector(0,land,'gulf');
 const arms=['unloaded','visits','resident'].map(mode=>{
  const e=world(seed,day);
  e.liveCalendar=true;
  const animals=g=>structuredClone(sim.agents.filter(a=>a.guild===g));
  return {mode,e,moleCrabs:animals('moleCrabs'),birds:animals('shorebirds'),ghostCrabs:animals('ghostCrabs')};
 });
 const alongWorldFn=(_,x,z)=>x*ALONG_DIR_X+z*ALONG_DIR_Z;
 const ctx={land,windSpd:3,windX:3,windZ:0,seaLevel:0,alongWorldFn,
  worldAtShoreFn:worldAtShore,waterHeightAtFn:()=>.12*Math.sin(ctx.time*1.2),
  wrackDAt:(_,along,level)=>wrackCenter(along,level),elapsedHours:.1/frames};
 for(let tick=0;tick<720;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  for(const arm of arms){
   const {e,mode,moleCrabs,birds,ghostCrabs}=arm;
   if(shortage&&tick<240&&tick%10===0){
    e.marineBudget.exports+=e.resources[shortage]-.02;
    e.resources[shortage]=.02;
   }
   if(tick<240&&(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20))){
    Object.assign(ctx,{ecology:e,moleCrabs,ghostCrabs});
    for(let j=0;j<frames;j++){
     ctx.time=(tick*frames+j)/hz;
     for(const group of [moleCrabs,ghostCrabs,birds])for(const a of group)if(a.alive!==false){
      a.foodSector='gulf:'+Math.floor(alongWorldFn(land,a.x,a.z)/FAUNA_SECTOR_M);
      updateAgentAI(a,1/hz,ctx);
     }
    }
   }
   e.step(.1,c,wind);
   const b=e.moleCrabBudget;
   const stock=e.foodAt('moleCrabs',site);
   arm.peak=Math.max(arm.peak??0,Math.abs(stock/arms[0].e.foodAt('moleCrabs',site)-1));
   if(tick===9)arm.local=stock;
   if(tick===239){
    arm.seen=[b.observed.phytoplankton??0,b.observed.plankton??0,b.predators.ghostCrabs??0,b.predators.shorebirds??0];
    arm.report=[b.background.phytoplankton,b.background.plankton,b.catches.ghostCrabs,b.catches.shorebirds].map((v,i)=>v+arm.seen[i]);
    arm.away=litter(b);
   }
  }
 }
 for(const {mode,e,report,away,seen,local,peak,birds} of arms){
  report.push(litter(e.moleCrabBudget)-away);
  const ratios=report.map((v,i)=>v/arms[0].report[i]);
  t.diagnostic(JSON.stringify({speed,shortage,mode,local,peak,report,ratios,seen,birds:birds.length}));
  assert.ok(peak<.03,mode+' peak local deviation '+peak);
  for(const ratio of ratios)assert.ok(Math.abs(ratio-1)<.001,mode+' regional ratio '+ratio);
  if(mode!=='unloaded')assert.ok(seen.every(v=>v>0));
  for(const v of Object.values(residuals(e)))close(v);
  for(const v of Object.values(e.seabirdBalance('shorebirds')))close(v);
 }
 return arms;
}
test('swash feeding through one day of visits and two days away',t=>{
 const control=compare(t,null),phyto=compare(t,'phytoplankton'),zoo=compare(t,'plankton');
 for(const [i,{report:normal}] of control.entries()){
  // Removing the primary producers reduces both foods, both predators'
  // catches and subsequent sediment returns. Fewer zooplankton leave
  // more algae available to the filter feeders.
  assert.ok(phyto[i].report.every((v,k)=>v<normal[k]));
  assert.ok(zoo[i].report[0]>normal[0]&&zoo[i].report[1]<normal[1]);
  assert.ok(zoo[i].report[4]<normal[4]);
 }
});

test('two filters and independent predator claims settle once across a save',()=>{
 const e=world(seed,day),b=e.moleCrabBudget;
 let paid=0;
 for(const source of ['phytoplankton','plankton']){
  assert.ok(e.feedLocal('moleCrabs',source,site,.001,.1)>0);
  paid+=b.observed[source];
  assert.equal(e.feedLocal('moleCrabs',source,site,.001,0),0);
 }
 for(const guild of ['ghostCrabs','shorebirds']){
  const prey={guild:'moleCrabs',foodSector:site};
  assert.ok(consumePrey({guild,foodSector:site},prey,.28,{ecology:e}));
  assert.equal(prey.alive,false);
  const predator=guild==='ghostCrabs'?e.ghostCrabBudget:e.seabirdBudgets.shorebirds;
  assert.ok(b.predators[guild]>0);
  close(b.predators[guild],predator.observed.moleCrabs);
  paid+=b.predators[guild];
 }
 const copy=world(seed,day);
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,paid);
  for(const v of Object.values(residuals(sim)))close(v);
  for(const v of Object.values(sim.seabirdBalance('shorebirds')))close(v);
 }
 assert.deepEqual(copy.moleCrabBudget,b);
});
