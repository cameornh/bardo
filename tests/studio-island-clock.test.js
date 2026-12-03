import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceIsland} from '../src/asset-studio/island-clock.js';
import {windQueue} from '../src/asset-studio/wind-runner.js';
import {packWind,runWind,windLayout} from '../src/asset-studio/wind-frame.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedRootSampler} from '../src/asset-studio/wetland-reeds.js';
import {groundGridTriangleHeight} from '../src/asset-studio/wetland-surface.js';
import {Wetland} from '../src/asset-studio/wetland.js';

test('island catches up across slow draws with bounded animal and solver steps',()=>{
 const runner={active:true,queued:0};
 const sim={stand:{windRunner:runner},islandClock:{animalSteps:0},accumulator:0,
  advance:StudioPhysics.prototype.advance,step(){runner.queued++;}};
 let animals=0;
 const view={garden:{fauna:{sim:{stimuli:{setPlayer(){}}},advance(l,c,w,s,dt){assert.ok(dt<=.08);animals+=dt;}}}};
 let elapsed=0;
 for(const dt of [.14,.16,.042,.06,.014,.019,.15]){
  runner.queued=0;
  elapsed+=advanceIsland(sim,view,{},dt);
  assert.ok(Math.abs(animals-elapsed)<4/120);
 }
 assert.ok(Math.abs(elapsed-.585)<1/120);
 runner.queued=36;
 assert.equal(advanceIsland(sim,view,{},10),0);
 runner.queued=0;
 assert.ok(advanceIsland(sim,view,{},10)<=.2);
});

test('one transferred frame matches synchronous plant poses, and a worker failure replays only outstanding work',async()=>{
 const library=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 const island=await StudioPhysics.create(library,'world',null);
 const stand=island.stand,mirror=stand.windWorld;
 const reference=await StudioPhysics.create({...library,world:{...library.world,wetlandSeed:undefined,instances:stand.samples.map(s=>s.instance)}},'world',null,9.81,null,null,true);
 const layout=windLayout(mirror);
 let sent,stopped=false;
 const worker={postMessage(msg,transfer){assert.ok(!sent);sent=structuredClone(msg,{transfer});},terminate(){stopped=true;}};
 const queue=windQueue(worker,mirror,layout.size);
 try{
  assert.deepEqual(layout,windLayout(reference));
  for(let i=0;i<12;i++)queue.step(1/120,{speed:i<7?8:26,heading:65,turbulence:1});
  await Promise.resolve();
  assert.deepEqual(sent.batch.map(b=>b.count),[7,5]);
  runWind(reference,sent.batch);
  const frame=packWind(reference,sent.buffer);
  const expected=structuredClone(frame);
  sent=null;
  queue.step(1/120,{speed:19,heading:62});
  worker.onmessage({data:frame});
  assert.equal(queue.queued,1);
  const copy=packWind(mirror,new Float64Array(layout.size));
  assert.equal(frame.data.byteLength,0); // buffer was recycled for the queued step
  assert.deepEqual(copy,expected);
  assert.ok(copy.data.some(x=>Math.abs(x)>.001));
  queue.step(1/120,{speed:10,heading:60});
  worker.onerror({preventDefault(){}});
  assert.ok(stopped&&!queue.active);
  assert.equal(mirror.steps,14);
  worker.onmessage({data:frame});
  assert.equal(mirror.steps,14);
 }finally{queue.dispose();island.dispose();reference.dispose();}
});

test('root sampling follows terrain triangles, wind sand and the far fade',()=>{
 const land=new Wetland(2187),sand={transportHeight:(x,z)=>.02*Math.cos(x-z)};
 const sample=reedRootSampler(land,sand,0,0);
 assert.equal(sample({x:7,z:2},0),sand.transportHeight(7,2));
 const bed={height:(x,z)=>land.height(x,z)+sand.transportHeight(x,z)};
 assert.equal(sample({x:14,z:8},1),groundGridTriangleHeight(bed,0,0,14,8)-land.height(14,8));
 assert.equal(sample({x:126,z:0},2),.5*(groundGridTriangleHeight(land,0,0,126,0)-land.height(126,0)));
 assert.equal(sample({x:180,z:0},2),0);
});
