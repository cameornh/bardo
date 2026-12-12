import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {Worker} from 'node:worker_threads';
import {WildlifeRunner} from '../src/asset-studio/wildlife-runner.js';
import {Vector3} from 'three';
import {CoastalFaunaSim,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {StimulusField,consumePrey} from '../src/asset-studio/coastal-ai.js';

async function workerRunner(){
 const module=new URL('../src/asset-studio/wildlife-worker.js',import.meta.url);
 const code=`import {parentPort} from 'node:worker_threads';
  globalThis.self=globalThis;
  globalThis.postMessage=(message,buffers)=>parentPort.postMessage(message,buffers);
  await import(${JSON.stringify(module.href)});
  parentPort.on('message',data=>self.onmessage({data}));`;
 const worker=new Worker(new URL('data:text/javascript,'+encodeURIComponent(code)));
 const adapter={postMessage:(message,buffers)=>worker.postMessage(message,buffers),terminate:()=>worker.terminate()};
 const runner=new WildlifeRunner(adapter);
 worker.on('message',data=>adapter.onmessage({data}));
 await once(worker,'message');
 return {runner,worker};
}

test('dedicated worker and local island agree through feeding, alarm, capture, carry and release',async t=>{
 const {runner,worker}=await workerRunner();
 t.after(()=>runner.dispose());
 const make=()=>{
  const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
  eco.reset(2187,land.climate);sim.spawn(land);
  const held=sim.agents.find(a=>a.speciesId==='baitfish');
  const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim});
  return {sim,eco,land,held,view};
 };
 const reference=make(),remote=make(),wind={speed:2,x:1,z:1},sea={seaLevel:0,height:()=>0};
 let capture=false;
 for(let tick=0;tick<14;tick++){
  for(const w of [reference,remote]){
   const {sim,eco,land,held,view}=w;
   if(tick===3){
    sim.stimuli.emit(held.x,held.y,held.z,'splash',2,4);
    sim.stimuli.setPlayer({x:held.x+.1,y:held.y,z:held.z},.05);
   }
   if(tick===4){
    const hand=new Vector3(held.x,held.y,held.z);
    assert.ok(view.beginGrab(hand,.05)>0);
    assert.equal(held.carried,true);
    hand.x+=2.5;
    view.moveGrab(hand);
    assert.equal(held.x,hand.x);
   }
   if(tick===6){
    view.endGrab();
    assert.equal(held.carried,false);
    assert.equal(held.forageX,held.x);
    sim.stimuli.setPlayer(null,.05);
   }
   if(tick===9){
    const predator=sim.agents.find(a=>a.speciesId==='pompano');
    const prey=sim.agents.find(a=>a.speciesId==='baitfish'&&a!==held&&a.emerged&&!a.isPlaced);
    const ctx={ecology:eco,time:sim.time,land,sea,seaLevel:0};
    Object.assign(predator,{x:prey.x,y:prey.y,z:prey.z,digestUntil:0});
    const before=eco.foodAt('baitfish',prey.foodSector),gut=predator.satiation;
    assert.ok(consumePrey(predator,prey,.28,ctx));
    assert.ok(eco.foodAt('baitfish',prey.foodSector)<before);
    assert.ok(predator.satiation>gut);
    assert.equal(consumePrey(predator,prey,.28,ctx),false);
    capture=true;
   }
   eco.step(.004,land.climate,wind);
   sim.step(.05,land,wind,sea,eco,w===remote?{islandClock:{wildlife:runner}}:null);
  }
  if(runner.flight)await once(worker,'message');
  const state=w=>w.sim.agents.map(a=>[a.id,a.x,a.y,a.z,a.yaw,a.fear,a.energy,a.satiation,a.alive,a.state,a.carried]);
  assert.deepEqual(state(remote),state(reference),'resident state on tick '+tick);
  const insects=w=>Array.from(w.sim.sectorRecords.values(),sector=>sector.callSites?.map(
   a=>[a.x,a.y,a.z,a.yaw,a.phase,a.hop,a.gait,a.alarm,a.state,a.present]));
  assert.deepEqual(insects(remote),insects(reference),'calling insect state on tick '+tick);
  assert.deepEqual(remote.eco.resources,reference.eco.resources);
  assert.deepEqual(remote.eco.energyFlow,reference.eco.energyFlow);
 }
 assert.ok(capture);
 for(const metric of ['batches','hearingQueries','reserveHits','schoolTicks','spinePoses','insectUpdates'])assert.ok(runner.stats[metric]>0,metric);
});

test('an alarm or a grab between worker batches takes effect immediately',()=>{
 const field=new StimulusField(),fish={id:1,speciesId:'baitfish',x:0,y:0,z:0};
 const runner=new WildlifeRunner({terminate(){}});
 const sources=new Float64Array(48*4);
 for(let i=3;i<sources.length;i+=4)sources[i]=-1;
 runner.hearing={index:new WeakMap([[fish,0]]),positions:new Float64Array(3),sources,mask:new Uint32Array(2)};
 field.wildlife=runner;
 assert.equal(field.senseThreat(fish,null,0).threat,0);
 field.emit(0,0,0,'splash',1,2);
 assert.ok(field.senseThreat(fish,null,0).threat>1);
 fish.x=4;
 assert.equal(runner.audible(fish,field),null);
 assert.equal(field.senseThreat(fish,null,0).threat,0);
 runner.dispose();
});

test('a worker-backed pompano finds and pays for prey moved between updates',async t=>{
 const {runner,worker}=await workerRunner();
 t.after(()=>runner.dispose());
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 eco.reset(2187,land.climate);
 sim.spawn(land);
 const [hunter,bait,crab]=['pompano','baitfish','mole-crab'].map(id=>sim.agents.find(a=>a.speciesId===id));
 sim.agents=[hunter,bait,crab];
 const step=()=>sim.step(.01,land,{speed:2},{seaLevel:0,height:()=>0},eco,{islandClock:{wildlife:runner}});
 for(const a of sim.agents)a.rank=.01;
 step();
 await once(worker,'message');
 const bed=land.height(hunter.x,hunter.z);
 Object.assign(hunter,{fear:0,digestUntil:0,satiation:.05,energy:.4,y:bed+.09});
 for(const prey of [crab,bait])Object.assign(prey,{x:hunter.x+.14,y:hunter.y,z:hunter.z,visibility:1});
 const stock=eco.foodAt('moleCrabs',hunter.foodSector);
 step();
 assert.equal(crab.alive,false);
 assert.equal(bait.alive,true);
 assert.ok(hunter.satiation>.05);
 assert.ok(eco.foodAt('moleCrabs',hunter.foodSector)<stock);
});
