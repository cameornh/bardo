import test from 'node:test';
import assert from 'node:assert/strict';
import {GUILD_KEYS} from '../src/asset-studio/coastal-ecology.js';
import {PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {site,residuals,advance,census,compareYears,contrasts,endurance,recovery,residency,shoreTrial,world} from '../tools/coastal-recovery.mjs';

function balanced(run){
 for(const [key,error] of Object.entries(run.errors))assert.ok(error<1e-7,key+' residual '+error);
}

test('recovery requires a full week after the last excursion, with no credit for a nonresponse',()=>{
 const base=Array.from({length:65},()=>({x:1})),trial=structuredClone(base);
 const measure=end=>recovery(base,trial,'x',0,end).recoveryHours;
 assert.equal(measure(65),null);
 trial[0].x=.5;
 assert.equal(measure(29),null);
 assert.equal(measure(30),12);
 trial[34].x=.8;
 assert.equal(measure(63),null);
 assert.equal(measure(64),216);
});

test('wrack landing, consumer exclusion and shortage have distinct effects',t=>{
 const base=shoreTrial(),landing=shoreTrial({pulse:.05}),shortage=shoreTrial({shortage:true});
 const low=shoreTrial({exclude:true}),lowLanding=shoreTrial({exclude:true,pulse:.05});
 for(const arm of [base,landing,shortage,low,lowLanding])balanced(arm);
 const pulse=contrasts(base,landing),excluded=contrasts(low,lowLanding),scarcity=contrasts(base,shortage);
 assert.ok(low.removed>0 && shortage.exported>0);
 assert.ok(pulse.hoppers.peak>0 && pulse.hoppers.peakHour>0);
 assert.ok(pulse.birdForaging.peak>excluded.birdForaging.peak && pulse.birdForaging.peakHour>pulse.hoppers.peakHour);
 assert.ok(pulse.crabIntake.peak>0 && pulse.birdIntake.peak>excluded.birdIntake.peak);
 assert.ok(pulse.guano.peak>excluded.guano.peak && pulse.crabForaging.peak>0);
 assert.ok(pulse.nutrients.peak>0 && pulse.vigor.peak>0);
 assert.ok(scarcity.hoppers.peak<0 && scarcity.birdForaging.peak<0);
 t.diagnostic(JSON.stringify({pulse,excluded,scarcity}));
});

test('a concentrated landing and its delayed plant response survive travel in either order',()=>{
 for(const seed of [2187,1,3,8527]){
  const {first,last}=residency(seed);
  for(const arm of [first,last]){
   balanced(arm);
   assert.ok(arm.before.wrack>6.4 && arm.after.wrack<arm.before.wrack);
   assert.ok(arm.after.vigor>arm.before.vigor);
  }
  // The finite background mixes small deposits. Compare local values to
  // within 0.5%, while requiring the same regional mass to roundoff.
  for(const time of ['before','after']){
   assert.ok(Math.abs(first[time].regionalWrack-last[time].regionalWrack)<1e-10);
   for(const k of ['wrack','nutrients','vigor','crabForaging'])
    assert.ok(Math.abs(first[time][k]/last[time][k]-1)<.005,seed+' '+time+' '+k);
  }
 }
});

test('revisiting a bank cannot replenish a meal or replay deposits across a save',()=>{
 const e=world(2187,155);
 e.depositFood('wrack',site,.05);
 const travel=(eco,n)=>{
  const before=eco.foodAt('wrack',site);
  for(let j=0;j<100;j++)eco.depositFood('wrack','bay:'+(100*n+j),.0001);
  assert.ok(Math.abs(eco.foodAt('wrack',site)-before)<1e-10);
  for(const f of Object.values(eco.foodPatches)){
   assert.ok(f.keys.length<=PATCH_COUNT/2);
   assert.equal(Object.keys(f.cells).length,f.keys.length);
   assert.ok(Math.abs(f.sum-f.keys.reduce((sum,k)=>sum+f.cells[k].weight,0))<1e-9);
  }
  balanced({errors:residuals(eco)});
 };
 travel(e,0);
 const before=e.foodAt('wrack',site);
 advance(e,155,6,1);
 assert.ok(e.foodAt('wrack',site)<before);
 travel(e,1);
 const copy=world();
 copy.restore(JSON.parse(JSON.stringify(e.snapshot())));
 for(const eco of [e,copy]){
  assert.ok(eco.transfer('wrack','beachHoppers',1,.28,undefined,site)>0);
  travel(eco,2);
  assert.equal(eco.transfer('wrack','beachHoppers',1,.28,undefined,site),0);
  advance(eco,155,7,.25);
  assert.ok(eco.foodAt('wrack',site)>.02);
  balanced({errors:residuals(eco)});
 }
 assert.deepEqual(copy.snapshot(),e.snapshot());
});

test('a storm damages the meadow and its shrimp and increases turbidity',()=>{
 const run=storm=>{
  const e=world(2187,245);
  for(let h=0;h<12;h+=6)advance(e,245,h,6,storm);
  return census(e);
 };
 const a=run(false),b=run(true);
 assert.ok(b.grass<a.grass && b.shrimp<a.shrimp && b.turbidity>a.turbidity && b.cover<a.cover);
});

if(process.env.BARDO_COASTAL_ENDURANCE==='1')test('paired twenty-year hurricane history',t=>{
 const result=compareYears(endurance(false),endurance(true));
 for(const arm of [result.control,result.storm]){
  balanced(arm);
  for(const k of GUILD_KEYS){
   const [min,max]=arm.ranges[k];
   assert.ok(min>.02 && max<3,k+' '+[min,max]);
  }
  assert.ok(arm.ranges.diversity[1]<=GUILD_KEYS.length && arm.ranges.turnover[1]<=1);
 }
 assert.equal(result.events.length,4);
 for(const event of result.events){
  assert.ok(event.grass.peak<0 && event.shrimp.peak<0 && event.cover.peak<0);
  assert.ok(event.grass.recoveryHours>event.grass.peakHour && event.shrimp.recoveryHours>event.shrimp.peakHour);
 }
 t.diagnostic(JSON.stringify(result));
});
