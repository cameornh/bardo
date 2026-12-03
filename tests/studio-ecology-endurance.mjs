// CPU-only diagnostic. Run with node tests/studio-ecology-endurance.mjs [years] [seconds] [seasonal].
// Keep seasonal integration separate from the much more expensive individual AI.
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';

const years=Number(process.argv[2]??5),seconds=Number(process.argv[3]??1800);
assert.ok(Number.isInteger(years)&&years>=0&&Number.isInteger(seconds)&&seconds>=0);
const seed=2187,wind={speed:6.8,heading:65,x:2.87,z:6.16};
function regional(){
 const eco=new CoastalEcologySim();
 const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:1,solarHour:.5};
 eco.reset(seed,climate);
 const pools={...eco.resources,...eco.guilds};
 const low={},high={},limits={};
 let last,delta;
 for(let year=1;year<=years;year++){
  for(let h=0;h<365*24;h++){
   climate.dayOfYear=1+Math.floor(h/24);
   climate.solarHour=h%24+.5;
   climate.airTemperature=25+7*Math.cos(2*Math.PI*(climate.dayOfYear-200)/365);
   eco.step(1,climate,wind);
   Object.assign(pools,eco.resources,eco.guilds);
   for(const [k,v] of Object.entries(pools)){
    assert.ok(Number.isFinite(v)&&v>=.02&&v<=5,k);
    low[k]=Math.min(low[k]??Infinity,v);
    high[k]=Math.max(high[k]??-Infinity,v);
    if(v===.02||v===5)limits[k]=(limits[k]??0)+1;
   }
   for(const v of Object.values(eco.cycles??{}))assert.ok(Number.isFinite(v));
  }
  if(last)delta=Math.max(...Object.keys(pools).map(k=>Math.abs(pools[k]-last[k])));
  last={...pools};
 }
 console.log({years,groups:Object.keys(eco.guilds).length,resources:Object.keys(eco.resources).length,
  minimum:Math.min(...Object.values(low)),maximum:Math.max(...Object.values(high)),hoursAtLimit:limits,
  wrackRange:[low.wrack,high.wrack],lastYearEndChange:delta});
}
function local(seasonal){
 // One stationary Gulf sector. Allow the actual animal code to remove, recruit
 // and age individuals. Count residents even when they go out of sight.

 const land=new Wetland(seed),sim=new CoastalFaunaSim(seed),eco=new CoastalEcologySim();
 eco.reset(seed,land.climate);
 sim.spawnSector(0,land,'gulf');
 const sea={seaLevel:0,height:()=>0};
 const causes={};
 const record=eco.recordDeath.bind(eco);
 eco.recordDeath=(guild,cause,...args)=>{
  causes[cause]=(causes[cause]??0)+1;
  return record(guild,cause,...args);
 };
 const species=()=>new Set(sim.agents.map(a=>a.speciesId));
 const initial=species(),original=new Set(sim.agents);
 let peak=sim.agents.length,maxCarcasses=0;
 const report=()=>console.log({seasonal,seconds:Math.round(sim.time),day:land.climate.dayOfYear,
  ecologicalHours:Math.round(eco.ecoHours),causes:{...causes},
  residents:sim.agents.filter(a=>!a.natalSite).length,
  residentSpecies:new Set(sim.agents.filter(a=>!a.natalSite).map(a=>a.speciesId)).size,
  animals:sim.agents.length,original:sim.agents.filter(a=>original.has(a)).length,
  species:species().size,absent:[...initial].filter(id=>!species().has(id)),peak,maxCarcasses,...eco.energyFlow});
 report();
 eco.liveCalendar=seasonal;
 const {dayOfYear,solarHour}=land.climate;
 const steps=Math.ceil(seconds/.08);
 for(let i=1;i<=steps;i++){
  const elapsed=Math.min(i*.08,seconds),dt=i===steps?seconds-(steps-1)*.08:.08;
  if(seasonal){
   // Use the same elapsed biological time for the calendar and food web.
   const day=1+(dayOfYear-1+Math.floor(elapsed*365/90))%365;
   land.setClimate({...land.climate,dayOfYear:day,solarHour:(solarHour+.4*elapsed)%24,
    airTemperature:25+7*Math.cos(2*Math.PI*(day-200)/365)});
  }
  eco.step(dt*(seasonal?365*24/90:.08),land.climate,wind);
  sim.step(dt,land,wind,sea,eco);
  peak=Math.max(peak,sim.agents.length);
  maxCarcasses=Math.max(maxCarcasses,sim.carcasses.length);
  assert.ok(sim.agents.length<=1800 && sim.carcasses.length<=24);
  const f=eco.energyFlow;
  assert.ok(Math.abs(sim.carcasses.reduce((sum,c)=>sum+c.nutrition*.008,0)-f.carrion)<1e-10);
  assert.ok(Math.abs(f.withdrawn-f.assimilated-f.recycled-f.exported-f.carrion)<1e-10);
  if(i%(seasonal?5625:3750)===0||i===steps)report();
 }
}
if(seconds)local(process.argv[4]==='seasonal');
if(years)regional();

// Isolate sign errors at the regional solver's bounds from ordinary seasonal drift.
function eventChecks(){
 const violations=[];
 for(const start of [.02,.04,1,4,5]){
  for(const [event,key,sign,apply] of [
   ['capture','baitfish',-1,e=>e.recordPredation('seabirds','baitfish')],
   ['death','baitfish',-1,e=>e.recordDeath('baitfish')],
   ['birth','baitfish',1,e=>e.recordBirth('baitfish')],
   ['scavenging','detritusPool',-1,e=>e.recordCarcassScavenge()]
  ]){
   const eco=new CoastalEcologySim(),pool=key==='detritusPool'?eco.cycles:eco.guilds;
   const before=pool[key]=pool===eco.cycles?Math.min(3.2,Math.max(.05,start)):start;
   apply(eco);
   if((pool[key]-before)*sign<0)violations.push({event,start,end:pool[key]});
  }
 }
 assert.deepEqual(violations,[]);
}
eventChecks();

// Follow identities across the end of a season without any intervening AI,
// predation or starvation. This distinguishes calendar removal from mortality.
function broodCheck(){
 const land=new Wetland(seed),sim=new CoastalFaunaSim(seed);
 sim.spawn(land);
 const visit=dayOfYear=>{
  land.setClimate({...land.climate,dayOfYear});
  sim.syncCalendar();
 };
 visit(1);
 const site=[...sim.sectorRecords.values()].flatMap(rec=>rec.nurseries??[])
  .find(s=>s.parent.speciesId==='laughing-gull');
 assert.ok(site,'missing gull nesting site');
 const hatch=site.start+site.plan.eggs;
 visit(hatch);
 const brood=site.children.map(a=>a.id);
 assert.ok(brood.length>0);
 const remaining=()=>sim.agents.filter(a=>brood.includes(a.id)).length;
 visit(hatch+site.plan.young);
 const fledged=remaining();
 visit(365);
 assert.equal(remaining(),brood.length);
 console.log({hatched:brood.length,fledged,stillPresent:remaining()});
}
broodCheck();
