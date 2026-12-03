import test from 'node:test';
import assert from 'node:assert/strict';
import {checkFrame,summarize,comparePhase,regression} from './coastal-endurance-metrics.js';

test('uses wall time and nearest-rank tails, including a single slow frame',()=>{
 const times=Array.from({length:100},(_,i)=>100-i);
 const result=summarize(times,2.525);
 assert.equal(result.wallSeconds,5.05);
 assert.equal(result.realtime,.5);
 assert.equal(result.fps,100/5.05);
 assert.equal(result.p95,95);
 assert.equal(result.p99,99);
 assert.equal(result.maxMs,100);
 assert.equal(times[0],100);
 assert.equal(summarize([16,16,400],.1).p99,400);
});
test('rejects stalls, missing work, nonfinite values, and clock resets',()=>{
 for(const ms of [NaN,Infinity,0,-1,2501])assert.throws(()=>checkFrame(ms,1,0,{}));
 for(const clock of [NaN,Infinity,.2])assert.throws(()=>checkFrame(16,clock,1,{}));
 for(const count of [undefined,NaN,-1])assert.throws(()=>checkFrame(16,1,1,{water:count}));
 checkFrame(16,1,1,{water:0});
 for(const times of [[],[NaN],[0]])assert.throws(()=>summarize(times,1));
 assert.throws(()=>summarize([16,16],0));
});
test('compares only equivalent phases against the warm lap',()=>{
 const row={lap:3,phase:'edit',frames:120,fps:15,realtime:.5,end:{programs:40,parcels:9}};
 const cold={...row,lap:1,fps:1},other={...row,lap:2,phase:'wind'};
 assert.deepEqual(comparePhase(row,[cold,other]),{});
 const baseline={...row,lap:2,fps:30,realtime:1,end:{programs:38,parcels:4}};
 const delta=comparePhase(row,[cold,other,baseline]);
 assert.deepEqual(delta,{fpsRatio:.5,speedRatio:.5,programs:2,parcels:5});
 assert.equal(regression({...row,delta}),undefined);
 for(const change of [{programs:17},{textures:65},{geometries:513},{fpsRatio:.3}]){
  assert.ok(regression({...row,delta:{...delta,...change}}));
 }
});

test('Shell Island trace stops on the second slow view, tolerating an isolated hitch',()=>{
 const phase=(fps,speed,warmFps,warmSpeed)=>({frames:24,delta:{fpsRatio:fps/warmFps,speedRatio:speed/warmSpeed}});
 const dune=phase(2.50,.38,3.64,.55),wildlife=phase(2.66,.40,7.82,.92),shore=phase(3.11,.46,6.69,.89);
 assert.equal(regression(wildlife,dune),undefined);
 assert.equal(regression(dune,wildlife),undefined);
 assert.match(regression(shore,wildlife),/consecutive/);
});
