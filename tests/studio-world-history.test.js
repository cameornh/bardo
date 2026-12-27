import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {DEFAULT_COASTAL_CLIMATE as base,coastalDatum,gulfTideState,nightLight,stationPressure} from '../src/asset-studio/coastal-climate.js';
import {lunarClockHours} from '../src/asset-studio/coastal-astronomy.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {react,heat} from '../src/asset-studio/material-reactions.js';

const live={briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true,naturalOrigins:true};
const close=(a,b,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

// Independent dating from arrival. No reliance on the world clock or on
// the integration routine under test to advance dates for the comparison.
function past(c,h){
 const date=(c.dayOfYear-1)*24+c.solarHour+h;
 return {...c,solarHour:(date%24+24)%24,dayOfYear:(Math.floor(date/24)+365)%365+1,lunarHours:lunarClockHours(c)+h};
}

test('every ecological stage shares the tide, solar day and lunar night of the Gulf boundary',()=>{
 const wind={speed:11,heading:33};
 for(const c of [
  {...base,solarHour:10}, // high slack
  {...base,solarHour:20.8,lunarHours:154*24+20.8}, // low slack
  {...base,solarHour:0,dayOfYear:1},
  {...base,solarHour:.25,dayOfYear:2,lunarHours:9192.4,spinOffset:3,moonOffsetDeg:32},
  {...base,solarHour:10,seaLevelOffset:.5,surfacePressure:940,prevailingWindSpeed:36}
 ]){
  const weather=new CoastalWeatherSim(2187);
  const air=c.surfacePressure===940?{speed:36,heading:65}:wind;
  weather.reset(2187,'steady',c,air);
  const datum=h=>coastalDatum(gulfTideState(c,h,air,stationPressure(c,weather)));
  const e=new CoastalEcologySim(live);
  e.liveCalendar=c.dayOfYear===2; // reconfiguration with a clock already running
  let stages=0;
  const rates=e._derivatives;
  e._derivatives=function(r,n,cycles,f,dt,...args){
   // The opening jelly stock also samples the beginning of the interval.
   const hour=-96+Math.max(0,stages++-1)/8;
   const expected=past(c,hour);
   close(f.solarHour,expected.solarHour);
   assert.equal(f.season.day,expected.dayOfYear);
   close(f.litterActivity,nightLight(expected,weather));
   close(f.tide.effectiveDatumM,datum(hour));
   assert.equal(this.tide,f.tide);
   return rates.call(this,r,n,cycles,f,dt,...args);
  };
  e.reset(2187,c,air,weather);
  delete e._derivatives;
  assert.equal(stages,769);
  assert.equal(e.ecoHours,0);
  assert.equal(e.season.day,c.dayOfYear);
  close(e.tide.effectiveDatumM,datum(0));
  close(e.marineBalance(),0);
  for(const residual of Object.values(e.shoreBalance()))close(residual,0);
  e.liveCalendar=true;
  const restored=new CoastalEcologySim(live);
  restored.restore(e.snapshot());
  for(const world of [e,restored]){
   world.advanceRealSeconds(1/120,c,air,weather);
   close(world.tide.effectiveDatumM,datum(0));
   close(world.marineBalance(),0);
  }
  assert.deepEqual(e.resources,restored.resources);
 }
});

test('quarter-hour feeding, exposure and dune growth agree with an hourly continuous replay',()=>{
 const c={...base,dayOfYear:3,lunarHours:8.75,solarHour:1.5};
 const e=new CoastalEcologySim(live),reference=new CoastalEcologySim(live);
 // Use the identical unintegrated food web and the normal budget rebasing.
 // Partition the history into independently dated hours instead of one run.
 reference.step=function(hours,climate,wind,weather){
  assert.equal(hours,96);
  for(let h=-96;h<0;h++)CoastalEcologySim.prototype.step.call(this,1,past(c,h),wind,weather,{dated:true});
 };
 for(const world of [e,reference])world.reset(987,c);
 for(const key of ['resources','cycles','guilds','succession','carrionBudget','marineBudget']){
  assert.deepEqual(e[key],reference[key],key);
 }
});

test('a dated live interval crossing New Year retains the lunar phase even without a supplied moon clock',()=>{
 const e=new CoastalEcologySim(live);
 const c={...base,dayOfYear:365,solarHour:23.75};
 e.reset(19,c);
 e.step(1,c,null,null,{dated:true});
 close(e.tide.effectiveDatumM,coastalDatum(gulfTideState(c,1)));
 assert.equal(e.season.day,1);
});

const rain={...base,showerMmHr:30,airTemperature:12,prevailingWindSpeed:2};
const clear={...rain,showerMmHr:0};
function generated(climate,wind){
 const w=new CoastalWeatherSim(2187,{electricity:true,evolvingClouds:true});
 w.reset(2187,'steady',climate,wind);
 return w;
}
test('imposed weather opens at its limiting moisture without simulating time, thunder or extra rain',()=>{
 for(const [c,wind] of [[rain,null],[clear,null],[rain,{speed:18,heading:0}],[{...rain,airTemperature:34},null]]){
  const w=generated(c,wind);
  const ongoing=new CoastalWeatherSim(2187);
  for(let i=0;i<4000;i++)ongoing.step(.1,c,wind);
  for(const field of ['surfaceWetness','fuelWetness','rainIntensity','rainRateMmHr','windSpeed']){
   close(w[field],ongoing[field]);
  }
  assert.equal(w.weatherClock,0);
  assert.equal(w.storm.elapsed,0);
  assert.equal(w.bolts.length,0);
  w.step(.1,c,wind);
  close(w.fuelWetness,ongoing.fuelWetness);
 }
});

test('a new shower wets gradually and the fine fuel dries after the surface has drained',()=>{
 const w=generated(clear);
 function advance(c,seconds){
  for(let i=0;i<seconds*10;i++)if(w.needsWaterStep(c))w.step(.1,c);
 }
 advance(rain,.1);
 assert.ok(w.surfaceWetness>0&&w.surfaceWetness<.01&&w.fuelWetness<w.surfaceWetness);
 advance(rain,59.9);
 close(w.surfaceWetness,.6657,.0001);
 close(w.fuelWetness,.5776,.0001);
 advance(clear,12);
 assert.equal(w.surfaceWetness,0);
 const damp=w.fuelWetness;
 assert.ok(damp>.3);
 advance(clear,45);
 close(w.fuelWetness,damp/Math.E);
 assert.equal(w.rainRateMmHr,0);
});

test('wetness carried into newly visited fuel raises the cost of ignition without duplicating water',()=>{
 const material=seedLibrary().materials.find(m=>m.id==='wood');
 function pulse(c){
  const w=new MaterialWorld([material]);
  w.lightning={weather:generated(c),sites:new Map()};
  const fire=w.fire=new FireDynamics(w);
  const p={key:'wood',position:new Vector3(),material,r:.15,area:.08,mass:.1};
  const s=fire.admit(p),water=s.water;
  assert.equal(fire.admit(p).water,water);
  heat(s,(750-s.t)*s.mass*material.heatCapacity);
  react(s,w.air,w.air.at(s.position),.125,1,fire);
  return s;
 }
 const dry=pulse(clear),wet=pulse(rain);
 assert.ok(dry.burning>0);
 assert.ok(wet.water>0&&wet.t<380&&!wet.burning);
});
