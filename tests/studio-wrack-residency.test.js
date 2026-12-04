import {carcassPortions} from '../src/asset-studio/coastal-carrion.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {FAUNA_SECTOR_M} from '../src/asset-studio/coastal-food.js';
import {wrackCenter} from '../src/asset-studio/coastal-props.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {world} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=155,site='gulf:0',wind={speed:3,heading:65};
const litter=b=>b.waste+b.mortality;
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);
function compare(t,pulse){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),c=land.climate;
 sim.spawnSector(0,land,'gulf');
 const arms=['unloaded','visits','resident'].map(mode=>{
  const e=world(seed,day);
  e.liveCalendar=true;
  if(pulse)close(e.depositFood('wrack',site,.05),.05);
  const animals=g=>structuredClone(sim.agents.filter(a=>a.guild===g));
  return {mode,e,hoppers:animals('beachHoppers'),ghostCrabs:animals('ghostCrabs')};
 });
 const alongWorldFn=(_,x,z)=>x*ALONG_DIR_X+z*ALONG_DIR_Z;
 const ctx={land,windSpd:3,windX:3,windZ:0,seaLevel:0,alongWorldFn,
  wrackDAt:(_,along,level)=>wrackCenter(along,level),elapsedHours:.1/frames};
 for(let tick=0;tick<720;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  for(const arm of arms){
   const {e,mode,hoppers,ghostCrabs}=arm;
   if(tick<240&&(mode==='resident'||mode==='visits'&&(hour>=6&&hour<8||hour>=18&&hour<20))){
    Object.assign(ctx,{ecology:e,hoppers,ghostCrabs});
    for(let j=0;j<frames;j++){
     ctx.time=(tick*frames+j)/hz;
     for(const group of [hoppers,ghostCrabs])for(const a of group)if(a.alive!==false){
      a.foodSector='gulf:'+Math.floor(alongWorldFn(land,a.x,a.z)/FAUNA_SECTOR_M);
      updateAgentAI(a,1/hz,ctx);
     }
    }
   }
   e.step(.1,c,wind);
   const b=e.hopperBudget,g=e.ghostCrabBudget;
   if(tick===9)arm.local=e.foodAt('beachHoppers',site);
   if(tick===239){
    arm.report=[b.wrack+b.observedFood,g.background.beachHoppers+(g.observed.beachHoppers??0),g.background.wrack+(g.observed.wrack??0)];
    arm.away=[litter(b),litter(g)];
    arm.seen=[b.observedFood,g.observed.beachHoppers??0,g.observed.wrack??0];
   }
  }
 }
 for(const {mode,e,report,away,seen,local} of arms){
  report.push(litter(e.hopperBudget)-away[0],litter(e.ghostCrabBudget)-away[1]);
  close(e.hopperBalance());close(e.ghostCrabBalance());
  for(const v of Object.values(e.shoreBalance()))close(v);
  const ratios=report.map((v,i)=>v/arms[0].report[i]);
  assert.ok(Math.abs(local/arms[0].local-1)<.03,mode+' local hopper tissue '+local);
  for(const ratio of ratios)assert.ok(Math.abs(ratio-1)<.001,mode+' regional ratio '+ratio);
  if(mode!=='unloaded')assert.ok(seen[0]>0);
  t.diagnostic(JSON.stringify({speed,pulse,mode,local,report,ratios,seen}));
 }
 return arms;
}

test('a single seaweed landing feeds hoppers and ghost crabs across visits and departure',t=>{
 const control=compare(t,false),landing=compare(t,true);
 for(const [i,arm] of landing.entries()){
  assert.ok(arm.local>control[i].local);
  // Grazing, catches, direct crab feeding and later crab litter rise.
  // Hopper litter can fall as more hoppers are eaten.
  for(const k of [0,1,2,4])assert.ok(arm.report[k]>control[i].report[k]);
 }
});

test('live strikes, scavenging and shared wrack keep independent records across saves',()=>{
 const e=world(seed,day);
 const crab={guild:'ghostCrabs',foodSector:site},hopper={guild:'beachHoppers',foodSector:site};
 assert.ok(consumePrey(crab,hopper,.36,{ecology:e}));
 assert.equal(hopper.alive,false);
 assert.equal(e.energyFlow.captures,1);
 const caught=e.ghostCrabBudget.observed.beachHoppers;
 assert.ok(caught>0);
 close(caught,e.hopperBudget.observed.ghostCrabs);
 const car={...carcassPortions(.4,e.recordDeath('moleCrabs','age',true,site,.4)),foodSector:site};
 for(const guild of ['ghostCrabs','beachHoppers']){
  assert.ok(e.consumeRemains(car,.05,guild)>0);
  assert.ok(e.feedLocal(guild,'wrack',site,.001,.1)>0);
 }
 close(e.ghostCrabBudget.observed.carrion,.05*car.unitMass);
 close(e.hopperBudget.scavenged,.05*car.unitMass);
 close(e.ghostCrabBudget.observed.beachHoppers,caught);
 assert.equal(e.energyFlow.captures,1);
 const cell=e.foodPatches.wrack.cells[site];
 assert.ok(cell.hopperMeal.paid>0&&cell.ghostMeal.paid>0);
 assert.equal(e.mealCredits.ghostCrabs,undefined);
 const copy=world(seed,day);
 copy.restore(e.snapshot());
 for(const sim of [e,copy]){
  const total=caught+sim.hopperBudget.observedFood+sim.ghostCrabBudget.observed.wrack;
  sim.step(2);
  close(sim.energyFlow.replacedFeeding,total);
  close(sim.ghostCrabBalance());close(sim.hopperBalance());
  for(const v of Object.values(sim.shoreBalance()))close(v);
 }
 assert.deepEqual(copy.ghostCrabBudget,e.ghostCrabBudget);
 assert.deepEqual(copy.hopperBudget,e.hopperBudget);
});
