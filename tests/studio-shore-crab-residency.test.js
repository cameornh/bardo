import {feedingRates} from '../src/asset-studio/coastal-diets.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {shoreCrabs} from '../src/asset-studio/coastal-crab-budget.js';
import {world} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=155,wind={speed:3,heading:65};
const foods=['wrack','benthicAlgae'];
const litter=b=>b.waste+b.mortality;
function compare(t,shortage){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),c=land.climate;
 for(const i of [-2,-1,0,1])sim.spawnSector(i,land,'bay');
 // Hold the feeding surface exposed for repeatable encounters. Opt in to
 // the slower full terrain and foot placement sweep when needed.
 if(!process.env.CRAB_TERRAIN)land.height=()=>.08;
 const crabs=sim.agents.filter(a=>shoreCrabs.includes(a.guild));
 for(const a of crabs)a.foodSector=a.sectorKey;
 const arms=['unloaded','visits','resident'].map(mode=>{
  const e=world(seed,day);
  e.liveCalendar=true;
  return {mode,e,crabs:structuredClone(crabs)};
 });
 const ctx={land,windSpd:3,windX:3,windZ:0,seaLevel:0,worldAtShoreFn:worldAtShore,elapsedHours:.1/frames};
 for(let tick=0;tick<1440;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  for(const arm of arms){
   const {e,mode}=arm;
   if(shortage&&tick<720&&tick%10===0)e.transfer(shortage,null,5,0);
   if(tick<720&&(mode==='resident'||mode==='visits'&&(hour>=8&&hour<10||hour>=15&&hour<17))){
    ctx.ecology=e;
    for(let j=0;j<frames;j++){
     ctx.time=(tick*frames+j)/hz;
     for(const a of arm.crabs)updateAgentAI(a,1/hz,ctx);
    }
   }
   e.step(.1,c,wind);
   if(tick===719){
    arm.report=shoreCrabs.flatMap(k=>foods.map(s=>{
     const b=e.shoreCrabBudgets[k],seen=b.observed[s]??0;
     assert.ok(mode==='unloaded'?seen===0:seen>0,k+' '+s);
     return b.background[s]+seen;
    }));
    arm.departure=shoreCrabs.map(k=>litter(e.shoreCrabBudgets[k]));
   }
  }
 }
 for(const {mode,e,report,departure} of arms){
  for(const [i,k] of shoreCrabs.entries()){
   report.push(litter(e.shoreCrabBudgets[k])-departure[i]);
   assert.ok(Math.abs(e.shoreCrabBalance(k))<1e-9);
  }
  for(const v of Object.values(e.shoreBalance()))assert.ok(Math.abs(v)<1e-9);
  const ratios=report.map((v,i)=>v/arms[0].report[i]);
  t.diagnostic(JSON.stringify({speed,shortage,mode,report,ratios}));
 }
 return arms.map(a=>a.report);
}

test('shore crab meals and later litter returns across three days of visits and three away',t=>{
 const normal=compare(t,null);
 const lean=foods.map(s=>compare(t,s));
 for(const reports of [normal,...lean])for(const row of reports){
  row.forEach((v,i)=>assert.ok(Math.abs(v/reports[0][i]-1)<.001,'metric '+i));
 }
 for(const [j,reports] of lean.entries())for(const [i,row] of reports.entries()){
  for(const k of [j,j+2,4,5])assert.ok(row[k]<normal[i][k]);
 }
});

test('crabs and flies share actual wrack but settle independent meals across reload',()=>{
 const e=world(seed,day),site='bay:0',other='bay:1';
 const guilds=['kelpFlies',...shoreCrabs];
 const neighbor=e.foodAt('wrack',other);
 for(const guild of guilds){
  const before=e.foodAt('wrack',site);
  assert.equal(e.feedLocal(guild,'wrack',site,1),1);
  assert.ok(e.foodAt('wrack',site)<before);
  assert.ok(Math.abs(e.foodAt('wrack',other)-neighbor)<1e-12);
 }
 const copy=world(seed,day);
 copy.restore(e.snapshot());
 for(const guild of guilds){
  assert.equal(copy.feedLocal(guild,'wrack',site,1),0);
  assert.equal(copy.feedLocal(guild,'wrack',other,1),1);
 }
 for(const guild of shoreCrabs)assert.equal(copy.feedLocal(guild,'benthicAlgae',site,1),1);
 copy.step(.1);
 for(const channel of ['meal','fiddlerMeal','hermitMeal']){
  const remaining=copy.foodPatches.wrack.cells[site][channel].paid;
  assert.ok(remaining>0&&remaining<e.foodPatches.wrack.cells[site][channel].paid);
 }
});

test('a bite replaces only its own local demand, including after the crab leaves',()=>{
 for(const guild of shoreCrabs)for(const food of foods){
  const e=world(seed,day),key='bay:0',h=.1;
  e.feedLocal(guild,food,key,1);
  const cells=e.foodPatches[food].cells;
  const relative=cells[key].weight/cells['bay:1'].weight;
  const gross=feedingRates(e.resources,e.guilds,undefined,h);
  const preview=feedingRates(e.resources,e.guilds,e,h);
  assert.equal(e.energyFlow.replacedFeeding,0);
  const settled=feedingRates(e.resources,e.guilds,e,h,true);
  const offset=e.energyFlow.replacedFeeding;
  assert.ok(offset>0);
  for(const k of shoreCrabs)for(const s of foods){
   const expected=k===guild&&s===food?offset:0;
   for(const rates of [preview,settled]){
    assert.ok(Math.abs(h*(gross.shoreMeals[k][s]-rates.shoreMeals[k][s])-expected)<1e-12);
   }
  }
  assert.equal(gross.flightMeals.kelpFlies.wrack,settled.flightMeals.kelpFlies.wrack);
  assert.ok(cells[key].weight/cells['bay:1'].weight>relative);
  assert.equal(cells['bay:-1'].weight,cells['bay:1'].weight);
 }
});
