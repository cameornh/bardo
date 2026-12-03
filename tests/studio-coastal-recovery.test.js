import test from 'node:test';
import assert from 'node:assert/strict';
import {GUILD_KEYS} from '../src/asset-studio/coastal-ecology.js';
import {advance,census,compareYears,contrasts,endurance,recovery,residency,shoreTrial,world} from '../tools/coastal-recovery.mjs';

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

test('reordering identical deposits preserves regional stock and measures local memory',t=>{
 const {retained,evicted}=residency();
 for(const arm of [retained,evicted])balanced(arm);
 assert.ok(Math.abs(retained.before.regionalWrack-evicted.before.regionalWrack)<1e-10);
 t.diagnostic(JSON.stringify({retained,evicted}));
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
