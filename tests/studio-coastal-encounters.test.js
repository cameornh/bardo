import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {stepInsects} from '../src/asset-studio/coastal-insects.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {advanceDunes,duneMeal} from '../src/asset-studio/coastal-dunes.js';
import {gulfTideState,seasonalRegime} from '../src/asset-studio/coastal-climate.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {Wetland} from '../src/asset-studio/wetland.js';

// Diurnal preview runs at 240x. Start an hour early so dawn mice and
// dusk snakes have already been moving when the other species wakes.
// Optional sensitivity runs hold food updates fixed at six biological minutes.
const speed=Number(process.env.DUNE_CLOCK??240);
const hz=Number(process.env.DUNE_HZ??20);
assert.ok([60,120,240].includes(speed)&&[20,40].includes(hz));
const secondsPerHour=3600/speed,stepsPerHour=secondsPerHour*hz;

// A sector can move from pooled to explicit partway through a watch.
// Attribute its share on every step, including steps before the first sighting.
function auditHunts(model,keys){
 const sectors=new Map(Array.from(keys,key=>[key,{taken:0,offset:0}]));
 const explicit=new Set();
 let regional=0;
 model.onDuneFeeding=(kind,key,share,taken,offset)=>{
  if(kind!=='snakes')return;
  regional+=taken;
  if(key===null){
   assert.equal(offset,0);
   for(const [k,row] of sectors)if(!explicit.has(k))row.taken+=taken/(PATCH_COUNT*share);
   explicit.clear();
  }else{
   explicit.add(key);
   const row=sectors.get(key);
   if(row){row.taken+=taken;row.offset+=offset;}
  }
 };
 return occupied=>{
  assert.ok(Math.abs(regional-(model.duneBudgets.snakes.background['dune.mice']??0))<1e-14);
  let taken=0,offset=0,allTaken=0;
  for(const [k,row] of sectors){
   allTaken+=row.taken;
   if(occupied.has(k)){taken+=row.taken;offset+=row.offset;}
   else assert.equal(row.offset,0);
  }
  return {taken,offset,allTaken};
 };
}

function watch(seed,dayOfYear,start){
 const season=seasonalRegime(dayOfYear);
 const temperature=h=>season.meanAirTempC-2.2*Math.cos((h-2.5)*Math.PI/12);
 const land=new Wetland(seed,{dayOfYear,solarHour:start-1,airTemperature:temperature(start-1)});
 const c=land.climate,ecology=new CoastalEcologySim(),sim=new CoastalFaunaSim(seed);
 ecology.reset(seed,c);
 const background=new CoastalEcologySim();
 background.restore(ecology.snapshot());
 for(let i=-7;i<=7;i++)sim.spawnSector(i,land,'gulf');
 const live=auditHunts(ecology,sim.sectorRecords.keys());
 const unloaded=auditHunts(background,sim.sectorRecords.keys());
 const dt=secondsPerHour/stepsPerHour;
 const ctx={land,ecology,windSpeed:c.prevailingWindSpeed,stimuli:{}};
 const stats={sectors:sim.sectorRecords.size,occupied:0,pursuits:0,captures:0,retreats:0,
  hiddenSeconds:0,aboveSeconds:0,distanceSeconds:0,observed:0,expected:0};
 const occupied=new Set(),hidden=new Set();
 let opening=0;
 for(let i=0;i<2*stepsPerHour;i++){
  const measuring=i>=stepsPerHour;
  if(i===stepsPerHour){
   opening=background.energyFlow.snakeMeals;
   assert.equal(opening+ecology.energyFlow.snakeMeals,0);
  }
  c.solarHour=start-1+(i+.5)/stepsPerHour;
  c.airTemperature=temperature(c.solarHour);
  ctx.seaLevel=gulfTideState(c).effectiveDatumM;
  ctx.time=i*dt;ctx.bioHours=i/stepsPerHour;
  for(const [key,{callSites,duneSites}] of sim.sectorRecords){
   ctx.foodSector=key;
   stepInsects(callSites,dt,ctx);
   const snake=duneSites.find(a=>a.kind==='snakes');
   const pursuing=snake?.present&&snake.state==='stalking';
   const before=ecology.energyFlow.snakeMeals;
   stepDuneSites(duneSites,dt,ctx,callSites);
   if(!measuring)continue;
   if(snake?.present){
    occupied.add(key);
    if(!pursuing&&snake.state==='stalking')stats.pursuits++;
   }
   if(ecology.energyFlow.snakeMeals>before){
    assert.ok(snake?.present);
    stats.captures++;
   }
   for(const a of duneSites)if(a.kind==='mice'){
    if(a.hidden>0){
     if(!hidden.has(a))stats.retreats++;
     hidden.add(a);
     stats.hiddenSeconds+=dt;
    }else if(a.present){
     stats.aboveSeconds+=dt;
     stats.distanceSeconds+=dt*Math.hypot(a.x-a.homeX,a.z-a.homeZ);
    }
    if(!(a.hidden>0))hidden.delete(a);
   }
  }
  // Update food and outstanding capture credits in simultaneous intervals.
  // The control sees identical weather and no individual meals.
  if((i+1)%(stepsPerHour/10)===0){
   const hour=start-1+(i+1)/stepsPerHour-.05;
   const climate={...c,solarHour:hour,airTemperature:temperature(hour)};
   ecology.step(.1,climate);
   background.step(.1,climate);
  }
 }
 stats.occupied=occupied.size;
 stats.observed=ecology.duneBudgets.snakes.observed['dune.mice']??0;
 const {taken,offset,allTaken}=live(occupied);
 const control=unloaded(occupied);
 stats.backgroundTaken=taken;
 stats.offset=offset;
 stats.combined=taken+stats.observed;
 stats.control=control.taken;
 stats.allCombined=allTaken+stats.observed;
 stats.allControl=control.allTaken;
 assert.ok(offset<=stats.observed+1e-14);
 assert.ok(Math.abs(stats.observed-(ecology.duneBudgets.mice.predators.snakes??0))<1e-14);
 // The unstimulated control aggregates 128 equivalent sectors. Compare
 // tissue per equal area, including all stretches with no active hunter.
 stats.expected=(background.energyFlow.snakeMeals-opening)*stats.sectors/PATCH_COUNT;
 for(const model of [ecology,background])for(const name of ['mice','snakes']){
  assert.ok(Math.abs(model.duneBalance(name))<1e-10);
 }
 assert.equal(stats.observed>0,stats.captures>0);
 return stats;
}

test('unforced seasonal coachwhip watches compare resident catches with regional hunting',t=>{
 const total={};
 for(const day of [20,115,200,290])for(const hour of [6,18]){
  const row={};
  for(const seed of [2187,511,788]){
   const sample=watch(seed,day,hour);
   for(const [k,v] of Object.entries(sample)){
    row[k]=(row[k]??0)+v;
    total[k]=(total[k]??0)+v;
   }
  }
  assert.ok(row.aboveSeconds>0);
  if(day===20){
   assert.equal(row.expected,0);
   assert.equal(row.occupied+row.retreats+row.captures,0);
  }else assert.ok(row.expected>0&&row.occupied>0);
  t.diagnostic(JSON.stringify({day,hour,...row}));
 }
 assert.ok(total.captures>0&&total.retreats>0&&total.pursuits>0);
 const awayMetres=total.distanceSeconds/total.aboveSeconds;
 const shelteredFraction=total.hiddenSeconds/(total.hiddenSeconds+total.aboveSeconds);
 const rateRatio=total.expected/total.observed;
 assert.ok(awayMetres>0&&shelteredFraction>0&&shelteredFraction<1&&Number.isFinite(rateRatio));
 const replaced=total.offset/total.observed,combinedRatio=total.combined/total.control;
 const allRatio=total.allCombined/total.allControl;
 assert.ok(replaced>0&&replaced<=1&&Number.isFinite(combinedRatio)&&Number.isFinite(allRatio));
 t.diagnostic(JSON.stringify({speed,hz,...total,awayMetres,shelteredFraction,rateRatio,replaced,combinedRatio,allRatio}));
});

test('coachwhip credit expires after fifteen minutes and only offsets overlapping hunting time',t=>{
 const forcing={season:{day:120},airTemperature:26,windSpeed:3,marineLight:.8,overwashFlux:0,rainRecharge:.8};
 const key='gulf:2';
 let fullWindow;
 for(const minute of [0,30,43,46,54,59]){
  const results=[];
  for(const step of [1,3,6,15]){
   const model=new CoastalEcologySim();
   const audit=auditHunts(model,[key]);
   const eaten=duneMeal(model,key,'snakes',120);
   assert.ok(eaten>0);
   for(let m=0;m<15;m+=step)advanceDunes(model,step/60,forcing,18+(minute+m+step/2)/60);
   const {offset}=audit(new Set([key]));
   assert.equal(model.foodPatches['dune.mice'].cells[key].paid,0);
   assert.ok(offset>0&&offset<=eaten);
   results.push(offset/eaten);
  }
  fullWindow??=results[0];
  const expected=fullWindow*Math.min(15,60-minute)/15;
  t.diagnostic(JSON.stringify({minute,results}));
  for(const fraction of results)assert.ok(Math.abs(fraction/expected-1)<.01);
 }
});
