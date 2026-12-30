import assert from 'node:assert/strict';
import test from 'node:test';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {DEFAULT_COASTAL_CLIMATE as base,coastalDatum,gulfTideState} from '../src/asset-studio/coastal-climate.js';
import {crownScale} from '../src/asset-studio/coastal-succession.js';
import {establishEcology,regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {visitShoreWeather} from '../src/asset-studio/island-shore/strand-history.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {seedEncrusters,stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {run as replayRegion,first,last,spacing,seeds,years} from '../tools/asset-studio/build-coastal-history.mjs';
import {residuals} from '../tools/coastal-recovery.mjs';

const live={briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true,naturalOrigins:true};
const close=(x,y,eps=1e-9)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
// Reopening cumulative loss ledgers earlier changes floating-point
// subtraction in sediment and loose shell inputs at the last few bits.
function same(a,b,eps=1e-12){
 if(typeof a==='number')return close(a,b,eps);
 if(!a||typeof a!=='object')return assert.equal(a,b);
 assert.deepEqual(Object.keys(a),Object.keys(b));
 for(const key in a)same(a[key],b[key],eps);
}
function balanced(e){
 for(const [book,error] of Object.entries(residuals(e)))assert.ok(error<1e-7,book+' '+error);
}
function generate(seed,c,options=live,history){
 const e=new CoastalEcologySim(options);
 const w=new CoastalWeatherSim(seed);
 w.reset(seed,'steady',c);
 const clock=w.weatherClock;
 const open=e.rebaseAfterHistory;
 let checked=false;
 e.rebaseAfterHistory=function(){
  close(this.ecoHours,regionalSample(seed,c.dayOfYear).days*24+c.solarHour);
  balanced(this);
  checked=true;
  open.call(this);
 };
 establishEcology(e,seed,c,null,w,history);
 delete e.rebaseAfterHistory;
 assert.ok(checked);
 assert.equal(e.seed,seed);
 assert.equal(w.weatherClock,clock);
 assert.equal(e.ecoHours,0);
 assert.equal(e.energyFlow.mineralized,0);
 close(e.tide.effectiveDatumM,coastalDatum(gulfTideState(c)));
 balanced(e);
 return e;
}

test('the same coast one quarter hour earlier advances to the requested ecological state',()=>{
 const c={...base,solarHour:9.75};
 const previous={...c,solarHour:9.5};
 const e=generate(2187,previous),at=generate(2187,c);
 assert.ok(e.succession.history.length>=6);
 assert.ok(e.succession.days>6*365);
 assert.ok(e.succession.background.burial>0&&e.seedBank.buried>0);
 assert.ok(crownScale(e.succession,'pioneer',2,0)<1);
 assert.equal(crownScale(e.succession,'wetland',2,0),1);
 const sky=new CoastalWeatherSim(2187);
 sky.reset(2187,'steady',previous);
 e.step(.25,previous,null,sky,{dated:true});
 balanced(e);
 e.rebaseAfterHistory();
 for(const key of ['succession','resources','cycles','guilds','dunes','seedBank','seedLots','insects','mouseBurrow','beeNest',
  'migration','meadowBeds','carrionBudget','baitfishBudget','gelStock','origins','tide']){
  same(e[key],at[key]);
 }
 // A save after a disturbance keeps its own history even on a different coast.
 e.recordDisturbance('sand',1);
 const copy=new CoastalEcologySim(live);
 copy.restore(e.snapshot());
 for(const a of [e,copy]){
  a.step(.25,c,null,sky,{dated:true});
  balanced(a);
 }
 assert.deepEqual(copy.succession,e.succession);
 assert.deepEqual(copy.resources,e.resources);
 assert.deepEqual(copy.migration,e.migration);
});

test('a past storm affects dunes and the seabed under identical arrival conditions',()=>{
 const c={...base,solarHour:9.75};
 const before=generate(2187,c);
 const after=generate(2187,c,live,(land,visit)=>{
  visitShoreWeather(land,(day,past,h,sky,wind)=>{
   visit(day,past,h,sky,day===-7?{speed:25,heading:65}:wind);
  });
 });
 same(before.tide,after.tide);
 close(before.cycles.freshwaterLens,after.cycles.freshwaterLens);
 assert.ok(before.succession.cover.foredune-after.succession.cover.foredune>.05);
 assert.ok(before.succession.cover.scrub>after.succession.cover.scrub);
 assert.ok(before.resources.epiphytes>after.resources.epiphytes);
 assert.ok(before.resources.bedWorms<after.resources.bedWorms);
});

test('every regional checkpoint restores the dated, balanced food web',()=>{
 const e=new CoastalEcologySim(live),seen=new Set();
 for(const seed of [2187,9031,1,6]){
  const region=regionalSample(seed,1).state.seed;
  seen.add(region);
  for(let day=first;day<=last;day+=spacing){
   const {state,days}=regionalSample(seed,1+day-first);
   assert.equal(state.seed,region);
   assert.equal(days,-first);
   assert.equal(state.season.day,1+(day+365)%365);
   // The short control supplies four days before the regional run begins.
   close(state.succession.days,4+years*365+day,1e-6);
   e.restore(state);
   balanced(e);
  }
 }
 assert.deepEqual(seen,new Set(seeds));
});

test('a joint regional checkpoint evolves into the next one with no arrival correction',()=>{
 const {state}=regionalSample(2187,151);
 const next=regionalSample(2187,166).state;
 assert.equal(state.season.day,121);
 const e=replayRegion(state.seed,()=>{},{state,from:120,until:135});
 balanced(e);
 e.rebaseAfterHistory();
 const actual=e.snapshot();
 delete actual.origins.rafts.field;
 for(const key of Object.keys(next))same(actual[key],next[key],1e-9);
});

test('regional histories retain joint cohorts and are independent of traversal and later edits',()=>{
 const one=regionalSample(1,155),other=regionalSample(6,155);
 assert.notEqual(one.state.seed,other.state.seed);
 for(const key of ['succession','seedBank','beeNest','resources','guilds','meadowBeds']){
  assert.notDeepEqual(one.state[key],other.state[key],key);
 }
 one.state.resources.bedWorms=0;
 assert.ok(regionalSample(1,155).state.resources.bedWorms>0);
 const december=regionalSample(1,1);
 assert.equal(december.days,30);
 assert.equal(december.state.season.day,336);
 assert.equal(regionalSample(1,365).days,34);
});

test('a dry winter dawn keeps the independent lunar clock and the optional fauna setting',()=>{
 const c={...base,dayOfYear:1,solarHour:0,lunarHours:321.875,precipitation:.30,airTemperature:15};
 const e=generate(504,c,{...live,sketchWildlife:false});
 assert.ok(e.cycles.freshwaterLens<1);
 assert.ok(!('checkerCurls' in e.guilds));
 const before=e.succession.days;
 e.advanceRealSeconds(.0125,c);
 close(e.succession.days-before,.001/24);
 close(e.tide.effectiveDatumM,coastalDatum(gulfTideState(c)));
 balanced(e);
});

test('living shell colonies exchange material with the regional stocks at settlement, feeding and exposure',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),e=new CoastalEcologySim(live);
 const rec=seedEncrusters(land,1,worldAtShore);
 const ctx={land,ecology:e,seaLevel:-1,elapsedHours:.002};
 const step=()=>{
  stepEncrusters(rec,'gulf:1',.025,ctx);
  close(e.marineBalance(),0,1e-11);
 };
 for(let i=0;i<10;i++)step();
 assert.equal(e.marineBudget.filterFeeding,0);
 const meal=e.resources.plankton,bed=e.resources.sedimentFood;
 const previous=e.marineBudget.biodeposits;
 ctx.seaLevel=.4;
 for(let i=0;i<80;i++)step();
 assert.ok(e.marineBudget.filterFeeding>0&&e.marineBudget.biodeposits>previous);
 close(meal-e.resources.plankton,e.marineBudget.filterFeeding,1e-12);
 close(e.resources.sedimentFood-bed,e.marineBudget.biodeposits-previous,1e-12);
 rec.encrusters[0].cement=false;
 ctx.elapsedHours=2;
 for(let i=0;i<16;i++)step();
 assert.ok(rec.bases[0].cohort>0);
});
