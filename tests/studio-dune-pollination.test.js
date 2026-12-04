import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {startDuneBudgets} from '../src/asset-studio/coastal-dunes.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {stepInsects} from '../src/asset-studio/coastal-insects.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {Wetland} from '../src/asset-studio/wetland.js';

const seed=788, day=155, speed=Number(process.env.DUNE_CLOCK??240), hz=20;
const frames=360*hz/speed;
const diets={bees:['bees','dune.nectar'],spiders:['spiders','dune.bees'],cricket:['spiders','sand-field-cricket.adults']};

function watch(initial,records){
 const ecology=new CoastalEcologySim();
 ecology.restore(initial);
 ecology.liveCalendar=true;
 const sites=structuredClone(records);
 const totals={gnats:0,bees:0,spiders:0,cricket:0,ripe:0};
 // Attribute a proportional share of the background to sites without a local record.
 const explicit={...totals};
 function record(kind,key,share,amount){
  if(key===null){
   totals[kind]+=amount*(sites.size-explicit[kind])/(share*PATCH_COUNT);
   explicit[kind]=0;
  }else if(sites.has(key)){
   explicit[kind]++;
   totals[kind]+=amount;
  }
 }
 ecology.onDuneFeeding=(kind,key,share,amount)=>{
  if(kind==='gnats'||Object.hasOwn(diets,kind))record(kind,key,share,amount);
 };
 ecology.onDuneRipening=(key,share,amount)=>record('ripe',key,share,amount);
 function visible(ctx){
  ctx.ecology=ecology;
  for(const [key,{animals,crickets,gnats}] of sites){
   ctx.foodSector=key;
   for(const a of gnats){
    a.activity=ctx.activity;
    updateAgentAI(a,1/hz,ctx);
   }
   stepInsects(crickets,1/hz,ctx);
   stepDuneSites(animals,1/hz,ctx,crickets);
  }
 }
 function report(){
  const result={...totals};
  result.gnats+=ecology.flierBudgets.sandGnats.observed['dune.nectar']??0;
  for(const [kind,[hunter,source]] of Object.entries(diets)){
   result[kind]+=ecology.duneBudgets[hunter].observed[source]??0;
  }
  for(const name of ['fruit','seeds','nectar','bees','spiders'])assert.ok(Math.abs(ecology.duneBalance(name))<1e-12);
  assert.ok(Math.abs(ecology.flierBalance('sandGnats'))<1e-12);
  return result;
 }
 return {ecology,visible,report};
}

function compare(t,supply){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const c=land.climate,source=new CoastalEcologySim(),sim=new CoastalFaunaSim(seed);
 source.reset(seed,c);
 const records=new Map();
 for(const i of [-7,-5,-4,4])sim.spawnSector(i,land,'gulf');
 for(const [key,r] of sim.sectorRecords){
  const animals=r.duneSites.filter(a=>a.kind==='bees'||a.kind==='spiders');
  const crickets=r.callSites.filter(a=>a.kind==='sand-field-cricket');
  const gnats=sim.agents.filter(a=>a.sectorKey===key&&a.speciesId==='sand-gnat').slice(0,3);
  for(const a of gnats)a.foodSector=key;
  records.set(key,{animals,crickets,gnats});
 }
 source.dunes.nectar*=supply;
 source.duneBudgets=startDuneBudgets(source);
 const initial=source.snapshot();
 const modes=['unloaded','visits','resident'];
 const arms=modes.map(()=>watch(initial,records));
 const ctx={land,windSpeed:3,seaLevel:0,windSpd:3,windX:3,windZ:0,stimuli:{senseThreat:()=>({threat:0})}};
 let departure;
 for(let tick=0;tick<1440;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  ctx.activity=source.activity('sandGnats',c,{speed:3,heading:65});
  ctx.elapsedHours=.1/frames;
  if(tick<720)for(let j=0;j<frames;j++){
   c.solarHour=hour+(j+.5)/(10*frames);
   ctx.bioHours=(tick+j/frames)/10;
   ctx.time=(tick*frames+j)/hz;
   if(hour>=8&&hour<10||hour>=15&&hour<17)arms[1].visible(ctx);
   arms[2].visible(ctx);
  }
  c.solarHour=hour+.05;
  for(const arm of arms)arm.ecology.step(.1,c,{speed:3,heading:65});
  if(tick!==719&&tick!==1439)continue;
  const reports=arms.map(a=>a.report());
  for(const [i,a] of arms.entries()){
   const observed=Object.values(diets).map(([hunter,source])=>a.ecology.duneBudgets[hunter].observed[source]??0);
   observed.push(a.ecology.flierBudgets.sandGnats.observed['dune.nectar']??0);
   const ratios=Object.fromEntries(Object.keys(reports[0]).map(k=>[k,reports[i][k]/reports[0][k]]));
   if(departure)ratios.after=(reports[i].ripe-departure[i].ripe)/(reports[0].ripe-departure[0].ripe);
   const mode=modes[i];
   t.diagnostic(JSON.stringify({speed,supply,mode,tick,observed,ratios}));
   for(const amount of observed)assert.ok(i===0?amount===0:amount>0,mode+' visible intake');
   for(const [kind,ratio] of Object.entries(ratios)){
    const tolerance=kind==='ripe'||kind==='after'?.005:.02;
    assert.ok(Math.abs(ratio-1)<tolerance,mode+' '+kind+' ratio '+ratio);
   }
  }
  departure=reports;
 }
 return departure;
}

test('gnats and bees compete for nectar across three days on the dunes and three days away',t=>{
 const normal=compare(t,1),shortage=compare(t,.05);
 for(const [i,report] of shortage.entries()){
  for(const k of ['gnats','bees','ripe'])assert.ok(report[k]<normal[i][k],k+' responds to a nectar shortage');
 }
});
