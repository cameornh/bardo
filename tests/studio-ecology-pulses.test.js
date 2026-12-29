import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {changeFood,reserve} from '../src/asset-studio/coastal-food.js';
import {advancePlankton,marineBudget} from '../src/asset-studio/coastal-plankton.js';
import {seasonalRegime} from '../src/asset-studio/coastal-climate.js';
import {planktonPigment} from '../src/asset-studio/coastal-water-column.js';
import {baitTransferError} from '../src/asset-studio/coastal-baitfish.js';

function start(day=170){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(2187,{dayOfYear:day,airTemperature:seasonalRegime(day).meanAirTempC});
 return e;
}

const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-9,x+' vs '+y);
function hour(e,day,i){
 const airTemperature=seasonalRegime(day).meanAirTempC;
 e.step(1,{dayOfYear:day+Math.floor(i/24),solarHour:i%24,airTemperature},
  {speed:4,heading:65},null,{dated:true});
 for(const x of [e.marineBalance(),baitTransferError(e),...Object.values(e.baitfishBalance())])close(x);
}

// Keep the boundary and the opening community identical within each pair.
// Nutrient input is external. Clarity and pigment are separate optical inputs.
function run(day,dose,hours=1){
 const e=start(day),out=[];
 for(let i=0;i<72;i++){
  const r=e.resources;
  if(i<hours){
   const added=Math.min(dose,5-r.marineNutrients);
   r.marineNutrients+=added;
   e.marineBudget.deposits+=added;
  }
  hour(e,day,i);
  out.push({algae:r.phytoplankton,zoo:r.plankton,school:e.guilds.baitfish,
   jelly:e.drifters['moon-jelly'].adult,oxygen:r.marineOxygen,
   clarity:e.renderUniforms().waterClarity,pigment:planktonPigment(r.phytoplankton)});
 }
 return out;
}

function response(control,fed){
 const peaks={};
 for(const k of Object.keys(control[0])){
  const series=fed.map((row,i)=>row[k]-control[i][k]);
  const high=Math.max(...series),low=Math.min(...series);
  peaks[k]={high,peak:series.indexOf(high)+1,low,trough:series.indexOf(low)+1};
 }
 return peaks;
}
test('a short bloom passes through grazers, schooling fish and jellies before the oxygen deficit',t=>{
 const seasons=[170,15].map(day=>{
  const control=run(day,0),p=response(control,run(day,2));
  for(const k of ['algae','zoo','school','jelly','oxygen','clarity'])assert.ok(p[k].high>0,k);
  assert.ok(p.algae.peak<p.zoo.peak&&p.zoo.peak<p.school.peak&&p.school.peak<=p.jelly.peak);
  assert.ok(p.oxygen.low<0&&p.oxygen.trough>p.oxygen.peak);
  close(p.pigment.high);
  const sustained=response(control,run(day,2,24));
  t.diagnostic(JSON.stringify({day,hours:['algae','zoo','school','jelly'].map(k=>p[k].peak),
   oxygenLoss:-p.oxygen.low,lowAt:p.oxygen.trough,clarity:p.clarity.high,pigment24h:sustained.pigment.high}));
  return {p,sustained};
 });
 const [summer,winter]=seasons;
 assert.ok(summer.p.algae.high>winter.p.algae.high&&summer.p.oxygen.low<winter.p.oxygen.low);
 assert.ok(summer.sustained.pigment.high>.5&&winter.sustained.pigment.high<.1);
});

const pool='variegatedUrchins',keys=Array.from({length:8},(_,i)=>'gulf:'+i);
function meadow(count,reload=false){
 let e=start();
 const opening=e.resources[pool];
 const total=keys.reduce((sum,key)=>sum-changeFood(e,pool,key,-opening),0);
 for(const key of keys.slice(0,count))close(changeFood(e,pool,key,total/count),total/count);
 close(e.resources[pool],opening);
 const samples=[];
 for(let i=0;i<240;i++){
  hour(e,170,i);
  if(reload&&i===11){
   const copy=start();
   copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
   e=copy;
  }
  if(i===23||i===239)samples.push({center:e.canopyAt(keys[0]),away:e.canopyAt(keys[4]),
   grazing:e.marineBudget.urchinGrazing,local:e.foodAt(pool,keys[0])});
 }
 return samples;
}
test('moving the same urchins into one of eight stretches thins that meadow, sparing its neighbors',t=>{
 const one=meadow(1),two=meadow(2),eight=meadow(8);
 assert.deepEqual(meadow(1,true),one);
 const [a,b,c]=[one[0],two[0],eight[0]];
 assert.ok(a.center<b.center&&b.center<c.center&&c.center<a.away);
 // The stretches differ slightly in local conditions even in the control.
 assert.ok(Math.abs(c.center-c.away)<.01*(c.center-a.center));
 assert.ok(a.grazing>0&&a.grazing<c.grazing);
 assert.ok(one[1].local<a.local&&Math.abs(one[1].center-eight[1].center)<(c.center-a.center)*.25);
 t.diagnostic(JSON.stringify({day1:[a.center,b.center,c.center],other:a.away,day10:[one[1].center,eight[1].center]}));
});
test('there is no cropping without grazing stock or edible blades',()=>{
 for(const absent of [pool,'seagrassHealth',null]){
  const e=start();
  if(absent)(absent===pool?e.resources:e.cycles)[absent]=reserve(absent);
  e.marineBudget=marineBudget(e);
  advancePlankton(e,.25,e.forcing({solarHour:0}),0);
  close(e.marineBalance());
  if(absent)close(e.marineBudget.urchinGrazing);
  else assert.ok(e.marineBudget.urchinGrazing>0);
 }
});
