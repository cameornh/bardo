import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {stepInsects} from '../src/asset-studio/coastal-insects.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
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
function watch(seed,dayOfYear,start){
 const season=seasonalRegime(dayOfYear);
 const temperature=h=>season.meanAirTempC-2.2*Math.cos((h-2.5)*Math.PI/12);
 const land=new Wetland(seed,{dayOfYear,solarHour:start-1,airTemperature:temperature(start-1)});
 const c=land.climate,ecology=new CoastalEcologySim(),sim=new CoastalFaunaSim(seed);
 ecology.reset(seed,c);
 const background=new CoastalEcologySim();
 background.restore(ecology.snapshot());
 for(let i=-7;i<=7;i++)sim.spawnSector(i,land,'gulf');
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
   if(ecology.energyFlow.snakeMeals>before)stats.captures++;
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
 t.diagnostic(JSON.stringify({speed,hz,...total,awayMetres,shelteredFraction,rateRatio}));
});
