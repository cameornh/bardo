import test from 'node:test';
import assert from 'node:assert/strict';
import {BeachPresentation,WildlifePacing} from '../src/asset-studio/playback-pacing.js';

test('reserve presentation headroom before losing simulation time, without penalizing a single cold sector',()=>{
 const worker=new WildlifePacing(),display=new BeachPresentation();
 worker.record(4,640,1/15);
 assert.equal(worker.busy,false);
 for(let i=0;i<70;i++)worker.record(2,94,1/15);
 assert.equal(worker.busy,true);
 assert.equal(worker.rate,1);
 let frames=0,seconds=0;
 for(let i=1;i<=600;i++){
  if(display.due(1000*i/60,worker.busy))frames++;
  seconds+=worker.seconds(1/60,1);
 }
 assert.equal(frames,200);
 assert.ok(Math.abs(seconds-10)<1e-10);
 for(let i=0;i<60;i++)worker.record(2,66,1/15);
 assert.equal(worker.busy,true,'stay steady through the hysteresis band');
 for(let i=0;i<60;i++)worker.record(2,38,1/15);
 assert.equal(worker.busy,false);
 assert.ok(display.due(10001,worker.busy));
 assert.ok(display.due(10018,worker.busy));
});

test('a busy front end cannot manufacture more than 15 decisions or 120 physics steps a second',()=>{
 const worker=new WildlifePacing();
 for(let i=0;i<60;i++)worker.record(3,312,1/15);
 const admitted=Array.from({length:60},()=>worker.seconds(1/60,4)).reduce((a,b)=>a+b);
 assert.ok(admitted<.74&&admitted>.63);
 assert.equal(worker.busy,true);
});

test('sustained pressure can borrow one more refresh per draw and release it on recovery',()=>{
 const worker=new WildlifePacing(),display=new BeachPresentation();
 for(let i=0;i<50;i++)worker.record(2,104,1/15);
 assert.ok(worker.constrained&&worker.busy);
 let frames=0;
 for(let i=1;i<=600;i++)if(display.due(1000*i/60,worker.busy,worker.constrained))frames++;
 assert.equal(frames,150);
 assert.equal(worker.rate,1);
 for(let i=0;i<50;i++)worker.record(2,63,1/15);
 assert.ok(!worker.constrained&&worker.busy);
});
