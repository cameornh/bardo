import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioClock} from '../src/asset-studio/studio-clock.js';
import {DrawQueue} from '../src/asset-studio/playback-pacing.js';
import {vertexWobbleControls,bindVertexWobble} from '../src/asset-studio/vertex-wobble.js';
import {prepareAeolianBed} from '../src/asset-studio/island-shore/aeolian.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {seedLibrary} from '../src/asset-studio/model.js';

function grid(query){
 const fields={};
 for(const [,key,value] of vertexWobbleControls.matchAll(/<input id="studio-(\w+)"[^>]*value="(\d+)"/g)){
  fields[key]={value,defaultValue:value,get valueAsNumber(){return Number(this.value);}};
  fields[key+'-value']={};
 }
 const grid=bindVertexWobble(k=>fields[k],new URLSearchParams(query));
 grid.resize(16/9);
 return grid.value;
}

test('the live grid defaults to 100% at 280 rows, preserving explicit off and custom grids',()=>{
 assert.deepEqual(grid(''),[498,280,1]);
 assert.deepEqual(grid('wobble=0'),[498,280,0]);
 assert.deepEqual(grid('wobble=30&wobbleRows=180'),[320,180,.3]);
});

test('a busy graphics queue yields without waiting, advancing or holding the island clock',()=>{
 let busy=true,lost=false,deleted=0,submitted=0;
 const gl={TIMEOUT_EXPIRED:1,SYNC_GPU_COMMANDS_COMPLETE:2,
  fenceSync:()=>({id:++submitted}),isContextLost:()=>lost,
  clientWaitSync:(f,flags,timeout)=>{
   assert.equal(flags,0);assert.equal(timeout,0);assert.equal(f.id,submitted);
   return busy?1:0;
  },
  deleteSync:()=>deleted++};
 const queue=new DrawQueue(gl),clock=new StudioClock(0);
 assert.ok(queue.ready());
 queue.submitted();
 let elapsed=0;
 for(let t=25;t<=100;t+=25){
  assert.equal(queue.ready(),false);
  elapsed+=clock.island(t);
 }
 assert.equal(elapsed,.1);
 busy=false;
 assert.ok(queue.ready());
 assert.equal(deleted,1);
 queue.submitted();
 lost=true;
 assert.ok(queue.ready());
 queue.clear();
 assert.equal(deleted,submitted);
 assert.ok(new DrawQueue({}).ready());
});

test('wildlife handoffs reuse formation work without carrying wind or losses between equal revisions',()=>{
 const material=seedLibrary().materials.find(m=>m.id==='sand'),survey={};
 function create(cache,x=-8){
  const land=new Wetland(2187,undefined,material,1,.6),sand=new WindSand(land);
  prepareAeolianBed(sand,land,{assets:[{speciesId:'sea-oats'}],placed:[{x,z:-15,variant:0,size:1.5}],survey:cache});
  return sand.aeolian;
 }
 const first=create(survey),initial=first.page(-1,-1);
 first.advance(2,1,0,8);
 const prior=first.page(-1,-1);
 first.history.shelter({x:-8,z:-15},0);
 const second=create(survey),reference=create();
 assert.equal(second.page(-1,-1),initial);
 assert.equal(second.history.state.losses.length,0);
 for(const bed of [second,reference])bed.advance(2,0,1,8);
 assert.deepEqual(second.page(-1,-1),reference.page(-1,-1));
 assert.notDeepEqual(second.page(-1,-1).relief,prior.relief);
 assert.equal(second.page(-1,-1,true),initial);
 const moved=create(survey,-11);
 assert.notEqual(moved.page(-1,-1),initial);
 assert.deepEqual(moved.page(-1,-1),create(null,-11).page(-1,-1));
});
