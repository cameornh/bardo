import test from 'node:test';
import assert from 'node:assert/strict';
import {graphicsProbe,breakdown} from './studio-frame-timing.js';
import {advanceIsland} from '../src/asset-studio/island-clock.js';

function fake(timer=true){
 let queries=0,fences=0;
 const gl={
  QUERY_RESULT_AVAILABLE:1,TIMEOUT_EXPIRED:2,WAIT_FAILED:3,
  getExtension:()=>timer?{GPU_DISJOINT_EXT:4,TIME_ELAPSED_EXT:5}:null,
  getParameter:()=>gl.invalid,beginQuery(){},endQuery(){},
  createQuery(){queries++;return {};},deleteQuery(){queries--;},
  getQueryParameter(q,k){
   if(k===1)return gl.ready;
   assert.ok(gl.ready&&!gl.invalid);
   return 12000000;
  },
  fenceSync(){fences++;return {};},deleteSync(){fences--;},
  clientWaitSync(f,flags,timeout){assert.equal(timeout,0);return gl.ready?0:2;},
  counts:()=>[queries,fences]
 };
 return gl;
}

test('asynchronous results follow the original draw and never block or grow beyond four queries',()=>{
 const gl=fake(),probe=graphicsProbe(gl),rows=[];
 for(let i=0;i<9;i++){const row={};probe.begin(row);probe.end();rows.push(row);}
 assert.deepEqual(gl.counts(),[4,1]);
 assert.equal(rows[0].gpu,undefined);
 assert.equal(rows[1].pending,true);
 gl.ready=true;probe.poll();
 assert.deepEqual(rows.slice(0,4).map(r=>r.gpu),[12,12,12,12]);
 assert.equal(rows[4].gpu,undefined);
 probe.dispose();assert.deepEqual(gl.counts(),[0,0]);
});

test('disjoint and unavailable timings stay missing and fences still work',()=>{
 for(const timer of [true,false]){
  const gl=fake(timer),probe=graphicsProbe(gl),a={},b={};
  probe.begin(a);probe.end();gl.invalid=true;gl.ready=true;
  probe.begin(b);probe.end();probe.dispose();
  assert.equal(a.gpu,undefined);assert.equal(b.pending,false);
  assert.deepEqual(gl.counts(),[0,0]);
 }
});

test('frame summaries weight elapsed seconds and exclude unobserved GPU work',()=>{
 const base={draw:4,physics:3,animals:2,wind:12,limited:0,sim:.02,clockLoss:0,windLoss:0};
 const peak={...base,ms:80,gpu:30,pending:true,limited:1,wind:36};
 const s=breakdown([{...base,ms:20},peak]);
 assert.equal(s.fps,20);assert.ok(Math.abs(s.realtime-.4)<1e-10);assert.equal(s.worst,peak);
 assert.equal(s.samples,1);assert.equal(s.gpu,30);assert.equal(s.busy,1);
 assert.equal(s.maxWind,36);assert.equal(s.limited,1);
});

test('clock instrumentation distinguishes queue pressure from ordinary catch-up limits',()=>{
 const calls=[],p={stand:{windRunner:{active:true,queued:36}},accumulator:.001,
  islandClock:{animalSteps:0,observeBudget:(...args)=>calls.push(args)},advance:()=>0};
 advanceIsland(p,null,null,.5);
 p.stand.windRunner.active=false;
 advanceIsland(p,null,null,.5);
 assert.deepEqual(calls,[[.5,0],[.5,.2]]);
});

import {windQueue} from '../src/asset-studio/wind-runner.js';

test('wind timing is opt-in and counts only returned batches',async()=>{
 const worker={postMessage(m){this.message=m;},terminate(){}};
 const queue=windQueue(worker,{bodies:new Map(),broken:0},0);
 const batches=[];
 try{
  for(const timed of [false,true]){
   if(timed)queue.observeBatch=(compute,roundTrip)=>batches.push({compute,roundTrip});
   queue.step(1/120,{speed:2});
   await Promise.resolve();
   assert.equal(!!worker.message.timed,timed);
   worker.onmessage({data:{data:worker.message.buffer,broken:0,computeMs:timed?1:undefined}});
   assert.equal(queue.queued,0);
  }
  const s=breakdown([{ms:50,sim:.05,batches,wind:0,limited:0,windLoss:0,clockLoss:0}]);
  assert.equal(s.batches,1);assert.equal(s.compute,1);assert.ok(s.roundTrip>=0);
 }finally{queue.dispose();}
});
