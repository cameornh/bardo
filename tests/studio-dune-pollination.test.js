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
 const totals={bees:0,spiders:0,cricket:0,ripe:0};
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
  if(Object.hasOwn(diets,kind))record(kind,key,share,amount);
 };
 ecology.onDuneRipening=(key,share,amount)=>record('ripe',key,share,amount);
 function visible(ctx){
  ctx.ecology=ecology;
  for(const [key,{animals,crickets}] of sites){
   ctx.foodSector=key;
   stepInsects(crickets,1/hz,ctx);
   stepDuneSites(animals,1/hz,ctx,crickets);
  }
 }
 function report(){
  const result={...totals};
  for(const [kind,[hunter,source]] of Object.entries(diets)){
   result[kind]+=ecology.duneBudgets[hunter].observed[source]??0;
  }
  for(const name of ['fruit','seeds','nectar','bees','spiders'])assert.ok(Math.abs(ecology.duneBalance(name))<1e-12);
  return result;
 }
 return {ecology,visible,report};
}

test('flower visits and spider hunts across three days on the dunes and three days away',t=>{
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const c=land.climate,source=new CoastalEcologySim(),sim=new CoastalFaunaSim(seed);
 source.reset(seed,c);
 const records=new Map();
 for(const i of [-7,-5,-4,4])sim.spawnSector(i,land,'gulf');
 for(const [key,r] of sim.sectorRecords){
  const animals=r.duneSites.filter(a=>a.kind==='bees'||a.kind==='spiders');
  const crickets=r.callSites.filter(a=>a.kind==='sand-field-cricket');
  records.set(key,{animals,crickets});
 }
 const initial=source.snapshot();
 const modes=['unloaded','visits','resident'];
 const arms=modes.map(()=>watch(initial,records));
 const ctx={land,windSpeed:3,seaLevel:0,stimuli:{}};
 let departure;
 for(let tick=0;tick<1440;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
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
   const ratios=Object.fromEntries(Object.keys(reports[0]).map(k=>[k,reports[i][k]/reports[0][k]]));
   if(departure)ratios.after=(reports[i].ripe-departure[i].ripe)/(reports[0].ripe-departure[0].ripe);
   const mode=modes[i];
   t.diagnostic(JSON.stringify({speed,mode,tick,observed,ratios}));
   for(const amount of observed)assert.ok(i===0?amount===0:amount>0,mode+' visible intake');
   for(const [kind,ratio] of Object.entries(ratios)){
    const tolerance=kind==='ripe'||kind==='after'?.005:.02;
    assert.ok(Math.abs(ratio-1)<tolerance,mode+' '+kind+' ratio '+ratio);
   }
  }
  departure=reports;
 }
});
