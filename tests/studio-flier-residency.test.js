import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {wrackCenter} from '../src/asset-studio/coastal-props.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {hourlyFlightMeal} from '../src/asset-studio/coastal-diets.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {world} from '../tools/coastal-recovery.mjs';

const speed=Number(process.env.DUNE_CLOCK??240),hz=20,frames=360*hz/speed;
const seed=788,day=155,wind={speed:3,heading:65};
const meals=[['kelpFlies','wrack'],['dragonlets','kelpFlies'],['dragonlets','sandGnats']];
function compare(t,lean){
 const land=new Wetland(seed,{dayOfYear:day,solarHour:6,airTemperature:26});
 const sim=new CoastalFaunaSim(seed),c=land.climate;
 for(const i of [-7,-5,-4,4])sim.spawnSector(i,land,'gulf');
 const flies=sim.agents.filter(a=>a.speciesId==='kelp-fly');
 assert.ok(flies.length);
 for(const a of flies)a.foodSector=a.sectorKey;
 const arms=['unloaded','visits','resident'].map(mode=>{
  const e=world(seed,day);
  e.liveCalendar=true;
  return {mode,e,flies:structuredClone(flies)};
 });
 const ctx={land,windSpd:3,windX:3,windZ:0,seaLevel:0,worldAtShoreFn:worldAtShore,
  wrackDAt:(_,along,level)=>wrackCenter(along,level),elapsedHours:.1/frames};
 for(let tick=0;tick<1440;tick++){
  const hour=(6+tick/10)%24;
  c.dayOfYear=day+Math.floor((6+tick/10)/24);
  c.solarHour=hour+.05;
  for(const arm of arms){
   const {e,mode}=arm;
   if(lean&&tick<720&&tick%10===0)e.transfer('wrack',null,5,0);
   if(tick<720&&(mode==='resident'||mode==='visits'&&(hour>=8&&hour<10||hour>=15&&hour<17))){
    ctx.ecology=e;
    for(let j=0;j<frames;j++){
     ctx.time=(tick*frames+j)/hz;
     for(const a of arm.flies)updateAgentAI(a,1/hz,ctx);
    }
    // Standardize encounters independently of patrol paths. Present one
    // exposed adult of each kind per stretch each daylight hour.
    if(tick%10===0&&hour>=8&&hour<18)for(const foodSector of sim.sectorRecords.keys()){
     for(const guild of ['kelpFlies','sandGnats']){
      const prey={guild,foodSector,x:1,y:.6,z:1,state:'hovering',lifeStage:'adult'};
      consumePrey({guild:'dragonlets',x:1,y:.65,z:1,energy:.3},prey,.26,ctx);
     }
    }
   }
   e.step(.1,c,wind);
   if(tick===719){
    const observed=meals.map(([k,s])=>e.flierBudgets[k].observed[s]??0);
    assert.ok(observed.every(v=>mode==='unloaded'?v===0:v>0),JSON.stringify(observed));
    arm.report=meals.map(([k,s],i)=>e.flierBudgets[k].background[s]+observed[i]);
    arm.departure=e.flierBudgets.kelpFlies.emerged;
   }
  }
 }
 for(const {mode,e,report,departure} of arms){
  report.push(e.flierBudgets.kelpFlies.emerged-departure);
  for(const k of Object.keys(e.flierBudgets))assert.ok(Math.abs(e.flierBalance(k))<1e-9);
  assert.ok(Math.abs(e.shoreBalance().wrackError)<1e-9);
  const ratios=report.map((v,i)=>v/arms[0].report[i]);
  t.diagnostic(JSON.stringify({speed,lean,mode,report,ratios}));
 }
 return arms.map(a=>a.report);
}

test('three days on the strand and three away preserve feeding and fly emergence',t=>{
 const normal=compare(t,false),lean=compare(t,true);
 for(const reports of [normal,lean])for(const row of reports){
  row.forEach((v,i)=>assert.ok(Math.abs(v/reports[0][i]-1)<.001,'metric '+i));
 }
 for(const [i,row] of lean.entries()){
  for(const k of [0,3])assert.ok(row[k]<normal[i][k]);
 }
});

test('one strike leaves other adults available and prepaid meals stay local across reload',()=>{
 const site='gulf:0',other='gulf:1';
 for(const [consumer,source] of meals){
  const e=world(seed,day);
  const hourly=hourlyFlightMeal(e,consumer,source,site);
  const before=e.foodAt(source,site),neighbor=e.foodAt(source,other);
  const feed=(sim,key)=>consumer==='dragonlets'
   ?sim.recordPredation(consumer,source,.26,undefined,key)
   :sim.feedFlier(consumer,source,key,1);
  assert.equal(feed(e,site),1);
  assert.ok(e.foodAt(source,site)>.02);
  assert.ok(Math.abs(before-e.foodAt(source,site)-hourly*PATCH_COUNT)<1e-12);
  assert.ok(Math.abs(e.foodAt(source,other)-neighbor)<1e-12);
  const restored=world(seed,day);
  restored.restore(e.snapshot());
  assert.equal(feed(restored,site),0);
  assert.equal(feed(restored,other),1);
  restored.step(.1,{solarHour:12,dayOfYear:day,airTemperature:26},wind);
  const remaining=restored.foodPatches[source].cells[site].meal.paid/PATCH_COUNT;
  assert.ok(remaining>0&&remaining<hourly);
  assert.ok(feed(restored,site)>0);
 }
});
