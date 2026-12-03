import {once} from 'node:events';
import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker as NodeWorker} from 'node:worker_threads';
import {PerspectiveCamera} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {WetlandReeds} from '../src/asset-studio/wetland-reeds.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';

// Run the browser entry point with real structured cloning, but control when
// completed batches reach the renderer so camera jumps are repeatable.
class TestWorker {
 constructor(url){
  this.worker=new NodeWorker(`
   const {parentPort,workerData}=require('node:worker_threads');
   globalThis.self={postMessage:data=>parentPort.postMessage(data)};
   import(workerData).then(()=>parentPort.on('message',data=>self.onmessage({data})));
  `,{eval:true,workerData:url.href});
 }
 postMessage(data){
  if(data.batch)assert.ok(data.batch.length<=32);
  this.worker.postMessage(data);
 }
 terminate(){this.worker.terminate();}
}

function snapshot(reeds){
 return reeds.group.children.map(({geometry:g})=>{
  if(!g.instanceCount)return [];
  return ['site','siteTrait','siteSlope','growthPose','rootDelta'].map(key=>{
   const attr=g.attributes[key];
   if(attr)return createHash('sha256').update(attr.array.subarray(0,g.instanceCount*attr.itemSize)).digest('hex');
  });
 });
}

test('distant vegetation catches up exactly after a turn and worker failure',async t=>{
 const original=globalThis.Worker;
 globalThis.Worker=TestWorker;
 t.after(()=>{if(original)globalThis.Worker=original;else delete globalThis.Worker;});
 const lib=exampleWorlds.find(w=>w.id==='wetland').create(null,2187);
 const land=new Wetland(2187,lib.world.climate,lib.materials.find(m=>m.id==='sand'));
 const assets=reedFamily(lib),vp=land.transectViewpoints().foredune;
 const camera=new PerspectiveCamera(48,1.5,.4,10000);
 camera.position.set(...vp.position);
 const view={oceanView:{uniforms:{}},uniforms:{clipHeights:{value:{y:1}}}};
 function create(streamCanopy){
  const reeds=new WetlandReeds({...view,streamCanopy},'');
  t.after(()=>reeds.dispose());
  reeds.configure(assets,lib.materials,[]);
  return reeds;
 }
 const live=create(true),reference=create(false);
 const update=reeds=>reeds.update(land,camera,lib.world.wind,1,view);
 camera.lookAt(...vp.target);
 camera.rotateY(Math.PI);
 update(live);
 assert.ok(live.tiles.size&&live.canopy.pending.size);
 const worker=live.canopy.worker;
 camera.lookAt(...vp.target);
 // Compare both views at rest, independent of the wall time spent in the worker.
 live.prevCamPos=null;
 live.smoothSpeed=0;
 update(live);
 update(reference);
 assert.ok(live.visible.length);
 assert.equal(live.macroTiles.size,0);
 let batches=0;
 while(live.canopy.pending.size){
  const [data]=await once(worker.worker,'message');
  worker.onmessage({data});
  if(++batches%4===0)update(live);
 }
 update(live);
 assert.ok(batches>4&&live.horizonTiles.size&&live.macroTiles.size);
 assert.deepEqual(snapshot(live),snapshot(reference));
 live.configure(assets,lib.materials,[]);
 update(live);
 live.canopy.worker.onerror({preventDefault(){}});
 update(live);
 assert.equal(live.canopy,null);
 assert.deepEqual(snapshot(live),snapshot(reference));
});
