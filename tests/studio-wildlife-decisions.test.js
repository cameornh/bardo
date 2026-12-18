import test from 'node:test';
import assert from 'node:assert/strict';
import {Worker} from 'node:worker_threads';
import {once} from 'node:events';
import {Vector3} from 'three';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionRunner} from '../src/asset-studio/wildlife-decision-runner.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {CoastalFaunaSim,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';

function fixture(keepBird=false){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(),eco=new CoastalEcologySim();
 eco.reset(2187,land.climate);sim.ecology=eco;sim.spawn(land);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim});
 const camera={position:new Vector3()};
 sim.ensureSectorsAround(0,0,land);
 const [hunter,bait,crab]=['pompano','baitfish','mole-crab'].map(id=>sim.agents.find(a=>a.speciesId===id));
 const bird=sim.agents.find(a=>a.speciesId==='laughing-gull');
 sim.agents=keepBird?[bird]:[hunter,bait,crab];for(const a of sim.agents)a.rank=.01;
 const physics={stand:{},islandClock:{}},wind={speed:2,x:1,z:1},dt=.01;
 const view={garden:{fauna,ecology:eco,land,calendarHours:null},camera,firstPerson:false,sea:null};
 function local(){
  eco.advanceRealSeconds(dt,land.climate,wind);
  sim.stimuli.setPlayer(view.firstPerson?camera.position:null,dt);
  for(const a of sim.agents){a.prevSimX=a.x;a.prevSimY=a.y;a.prevSimZ=a.z;}
  fauna.advance(land,camera,wind,null,dt,eco,physics);
 }
 local();
 Object.assign(hunter,{fear:0,digestUntil:0,satiation:.05,energy:.4,y:land.height(hunter.x,hunter.z)+.09});
 for(const prey of [bait,crab])Object.assign(prey,{x:hunter.x+.14,y:hunter.y,z:hunter.z,visibility:1});
 return {view,physics,wind,dt,local,fauna,sim,eco,hunter,bait,crab,bird};
}

test('worker publishes a sustained flight away from the handler after a two-hand switch',{timeout:30000},async t=>{
 const w=fixture(true),{bird,fauna,sim,view,physics,wind,local}=w;
 const {runner,thread}=testWorker(t);
 const tick=async()=>{
  runner.enqueue(view,physics,wind,1/15,local);
  while(runner.pending.length)await once(thread,'message');
  assert.equal(runner.reason,undefined);
 };
 fauna.view={islandShore:{}};
 const {x,z}=bird,y=view.garden.land.height(x,z)+.3;
 Object.assign(bird,{x,y,z,airborne:false,tucked:true,emerged:true,visibility:1,state:'loafing'});
 const hand=new Vector3(x,y,z);
 assert.equal(fauna.beginGrab(hand,.1),1);
 const handler={x:x-1,z};
 const release=struggle({},fauna.hand,null,handler);
 const parked=fauna.hand;fauna.hand=null;
 await tick();
 assert.equal(runner.stats.localTicks,1);
 assert.ok(sim.handSectors.size&&bird.carried);
 fauna.hand=parked;release();fauna.endGrab();
 handler.x=x+10;
 for(let i=0;i<12;i++)await tick();
 assert.equal(bird.state,'flushing');
 assert.ok(bird.x>x+2&&bird.y>y+1&&bird.airborne&&!bird.tucked&&bird.fear>.85);
 for(let i=0;i<40;i++)await tick();
 assert.ok(!bird.releaseAlarm&&bird.state!=='flushing');
 assert.ok(runner.stats.ticks>=52);
 assert.ok(bird.handMemory.until>sim.time+29);
 const first=bird.handMemory.until,invalidations=runner.stats.invalidations;
 fauna.view.activePhysics=physics;
 physics.islandClock.decisions=runner;
 const miss=new Vector3(bird.x+1,bird.y,bird.z);
 assert.equal(fauna.beginGrab(miss,.1),0);
 miss.x+=40;
 await tick();
 assert.ok(bird.handMemory.until>first&&bird.releaseAlarm&&bird.vx<0);
 assert.equal(runner.stats.invalidations,invalidations);
 assert.equal(runner.stats.localTicks,1);
});

function testWorker(t){
 const module=new URL('../src/asset-studio/wildlife-decision-worker.js',import.meta.url);
 const shim="import {parentPort} from 'node:worker_threads';globalThis.self=globalThis;globalThis.postMessage=(m,b)=>parentPort.postMessage(m,b);await import("+JSON.stringify(module.href)+");parentPort.on('message',data=>self.onmessage({data}));";
 const thread=new Worker(new URL('data:text/javascript,'+encodeURIComponent(shim)));
 const adapter={postMessage:m=>thread.postMessage(m),terminate:()=>thread.terminate()};
 const runner=new DecisionRunner(adapter);
 thread.on('message',data=>adapter.onmessage({data}));
 t.after(()=>runner.dispose());
 return {runner,thread};
}

test('warming the beach leaves the first real meal and clocks untouched',{timeout:30000},async t=>{
 const {runner,thread}=testWorker(t),w=fixture(),reference=fixture();
 const before=w.sim.time;
 await runner.prepare(w.view.garden,w.view,w.physics,w.wind);
 assert.equal(runner.reason,undefined);
 assert.equal(w.sim.time,before);
 assert.deepEqual(w.eco.resources,reference.eco.resources);
 reference.local();
 runner.enqueue(w.view,w.physics,w.wind,w.dt,()=>assert.fail('Expected a prepared worker'));
 while(runner.pending.length)await once(thread,'message');
 assert.equal(runner.stats.ticks,1);
 assert.equal(w.sim.time,reference.sim.time);
 const poses=w=>w.sim.agents.map(a=>[a.id,a.energy,a.fear,a.x,a.z]);
 assert.deepEqual(poses(w),poses(reference));
 assert.deepEqual(w.eco.energyFlow,reference.eco.energyFlow);
});

for(const wait of [true,false])test('worker catches up to preview meals and disturbances on '+(wait?'prepared':'immediate')+' Play',{timeout:30000},async t=>{
 const {runner,thread}=testWorker(t);
 const w=fixture(),reference=fixture();
 const before=w.sim.beforeWorldEdit;
 const prepared=runner.prepare(w.view.garden);
 if(wait)await prepared;
 assert.ok(runner.preview);
 assert.equal(w.sim.beforeWorldEdit,before);
 assert.equal(runner.ready,undefined);
 for(const f of [w,reference]){
  f.local();
  assert.equal(f.crab.alive,false);
  f.eco.recordDisturbance('water',.85);
  f.sim.stimuli.emit(f.bait.x,f.bait.y,f.bait.z,'splash',.85,4.5);
  f.hunter.energy=.31;
 }
 for(let i=0;i<3;i++){
  reference.local();
  runner.enqueue(w.view,w.physics,w.wind,w.dt,w.local);
  while(runner.pending.length)await once(thread,'message');
  assert.equal(runner.reason,undefined);
  assert.equal(runner.stats.ticks,i+1);
  assert.equal(w.sim.time,reference.sim.time);
  assert.deepEqual(w.sim.agents.map(a=>[a.id,a.energy,a.fear,a.x,a.z]),reference.sim.agents.map(a=>[a.id,a.energy,a.fear,a.x,a.z]));
  assert.deepEqual(w.eco.resources,reference.eco.resources);
  assert.deepEqual(w.eco.energyFlow,reference.eco.energyFlow);
 }
 await prepared;
 assert.equal(runner.preview,null);
 assert.equal(runner.finishPreview,null);
});

test('worker publishes prey removal, meals, sector debit and player edits in simulation order',{timeout:30000},async t=>{
 const {runner,thread}=testWorker(t);
 const w=fixture(),r=fixture(),before=w.eco.foodAt('moleCrabs',w.hunter.foodSector);
 const submit=()=>runner.enqueue(w.view,w.physics,w.wind,w.dt,w.local);
 async function advance(){
  r.local();submit();
  while(runner.pending.length)await once(thread,'message');
  assert.equal(runner.reason,undefined);
  for(const key of ['hunter','bait','crab'])for(const field of ['x','y','z','energy','satiation','state','fear','alive','carried']){
   assert.equal(w[key][field],r[key][field],key+' '+field);
  }
  assert.deepEqual(w.sim.agents.map(a=>a.id),r.sim.agents.map(a=>a.id));
  assert.deepEqual(w.eco.resources,r.eco.resources);
  assert.deepEqual(w.eco.energyFlow,r.eco.energyFlow);
  assert.equal(w.eco.foodAt('moleCrabs',w.hunter.foodSector),r.eco.foodAt('moleCrabs',r.hunter.foodSector));
 }
 await advance();
 assert.equal(w.crab.alive,false);
 assert.equal(w.bait.alive,true);
 assert.ok(w.hunter.satiation>.05);
 assert.ok(w.eco.foodAt('moleCrabs',w.hunter.foodSector)<before);
 // Waking a beach prop used to send a method across the worker boundary,
 // silently falling back to local decisions for the rest of the session.
 w.physics.shore={};
 const pose={travel:.2,dx:.05,dy:.01,dz:.02,angle:1,bedRise:.03,identity(){return this;}};
 w.view.garden.props={dynamicGroups:new Map([['shell',{swashHeld:pose}]])};
 const stimulus=[w.bait.x,w.bait.y,w.bait.z,'splash',.85,4.5];
 r.eco.recordDisturbance('water',.85);r.sim.stimuli.emit(...stimulus);
 assert.ok(runner.queueDisturbance(stimulus,'water'));
 await advance();
 assert.deepEqual(w.eco.externalState,r.eco.externalState);
 assert.equal(runner.stats.invalidations,0);
 assert.ok(runner.worker);
 delete w.view.garden.props;
 // A pending reply and a second, still unsubmitted event must survive a grab.
 submit();r.local();
 r.eco.recordDisturbance('sand',.85);r.sim.stimuli.emit(...stimulus);
 assert.ok(runner.queueDisturbance(stimulus,'sand'));
 for(const f of [r,w]){
  const {fauna,sim,bait}=f;
  const hand=new Vector3(bait.x,bait.y,bait.z);
  assert.ok(fauna.beginGrab(hand,.06)>0);
  const offset=fauna.hand.find(entry=>entry.animal===bait).offset.x;
  hand.x+=3;fauna.moveGrab(hand);assert.equal(bait.x,hand.x+offset);
  fauna.endGrab();assert.equal(bait.carried,false);assert.equal(bait.forageX,bait.x);
  sim.emitStimulus(bait.x,bait.y,bait.z,'splash',2,4);
  f.view.firstPerson=true;f.view.camera.position.copy(hand);
 }
 // Return to this streamed sector after placing the fish.
 r.view.camera.position.set(0,0,0);w.view.camera.position.set(0,0,0);
 await advance();await advance();
 assert.ok(runner.stats.ticks>=3);
 assert.ok(runner.stats.invalidations>0);
});

test('state publications preserve aliasing, removals and same-size shape changes',()=>{
 const source=new WildlifeState(),dest=new WildlifeState();
 const a={x:1},root={a,list:[a],m:new Map([[a,3]]),s:new Set([a])};a.owner=root;
 const copy=dest.apply(source.encode(root)),old=copy.a;
 delete a.x;a.y=2;root.m.clear();root.list.length=0;
 dest.apply(source.encode(root));
 assert.equal(old.y,2);assert.equal('x' in old,false);
 assert.equal(copy.a.owner,copy);assert.equal(copy.m.size,0);assert.equal(copy.list.length,0);
 assert.ok(copy.s.has(old));
});

test('neighbouring fish share an opening stock check and see the next tick’s depletion',()=>{
 const {sim,eco,bait,view,wind,physics}=fixture();
 const other={...bait,id:sim.nextId++};
 sim.agents=[bait,other];
 const original=eco.foodAt;
 let reads=0,stock=1;
 eco.foodAt=function(source,sector){
  if(source==='baitfish'&&sector){reads++;return stock;}
  return original.call(this,source,sector);
 };
 for(const expected of [true,false,true]){
  stock=expected?1:.02;
  reads=0;
  sim.step(0,view.garden.land,wind,null,eco,physics);
  assert.equal(reads,1);
  assert.deepEqual(sim.agents.map(a=>a.emerged),[expected,expected]);
 }
});

test('full seeded resident population and spatial food ledger follow the local tick',async()=>{
 const {DecisionWorld}=await import('../src/asset-studio/wildlife-decisions.js');
 const land=new Wetland(2187),eco=new CoastalEcologySim(),sim=new CoastalFaunaSim();
 eco.reset(2187,land.climate);sim.ecology=eco;sim.spawn(land);
 const graph=new WildlifeState(),wind={speed:2,x:1,z:1},root={sim,eco};
 const world=new DecisionWorld({seed:2187,climate:land.climate,state:structuredClone(graph.encode(root))});
 for(let i=0;i<3;i++){
  const input={dt:1/15,climate:land.climate,wind,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
  eco.advanceRealSeconds(input.dt,land.climate,wind);
  sim.stimuli.setPlayer(null,input.dt);sim.step(input.dt,land,wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.equal(world.root.sim.agents.length,sim.agents.length);
  for(let j=0;j<sim.agents.length;j++){
   const a=sim.agents[j],b=world.root.sim.agents[j];
   for(const k of ['id','x','y','z','state','satiation','energy','fear','alive'])
    assert.equal(b[k],a[k],a.speciesId+' '+a.id+' '+k+' tick '+i);
  }
  assert.deepEqual(world.root.eco.foodPatches,eco.foodPatches);
 }
});

test('worker habitat reproduces coastal waves, current and edited sand under a moving fish',async()=>{
 const {WindSea}=await import('../src/asset-studio/ocean.js');
 const {WindSand}=await import('../src/asset-studio/wind-sand.js');
 const {SandTerrain}=await import('../src/asset-studio/sand-terrain.js');
 const {habitatInput,createHabitat}=await import('../src/asset-studio/wildlife-habitat.js');
 const {view,sim,eco,wind,physics}=fixture(),{land}=view.garden;
 const sea=view.sea=new WindSea(7,38,.2);
 sea.coastal={land,waveDecayLen:10.5};sea.seaLevel=.21;
 const sand=physics.sandTerrain=new SandTerrain(new WindSand(land),
  {friction:.5,moisture:.2,cohesion:2,density:1600,adhesion:.1});
 sea.bedHeight=(x,z)=>sand.height(x,z);
 sand.change(0,0,.25);sea.ripple(-3,-1,.12);sea.sampleTime(.4);
 const habitat=createHabitat(land.seed,land.climate);
 const input=structuredClone(habitatInput(view,physics,wind));
 const copy=habitat.apply(input,sim,eco);
 assert.equal(copy.physics.sandTerrain.height(0,0),sand.height(0,0));
 assert.equal(copy.physics.sandTerrain.offset(0,0),.25);
 for(const [x,z] of [[-3,-1],[0,0],[21,2]]){
  assert.equal(copy.sea.height(x,z),sea.height(x,z));
  assert.deepEqual(copy.sea.flow(x,z),sea.flow(x,z));
 }
 assert.ok(Math.hypot(...Object.values(copy.sea.flow(-3,-1)))>.0001);
});

test('an animal splash survives queued water snapshots and is applied once at its original age',async()=>{
 const {advanceDecisionTick,applyAnimalRipple}=await import('../src/asset-studio/wildlife-decisions.js');
 const {WindSea}=await import('../src/asset-studio/ocean.js');
 const sea=new WindSea(),owner=new WindSea();
 const forcing={apply(input){sea.ripples=input.rings.slice();sea.time=input.time;return {sea};}};
 const sim={stimuli:{setPlayer(){}},agents:[],step(){if(sea.time===1)sea.ripple(4,2,.055,false,4.5);}};
 const eco={advanceRealSeconds(){},setCanopyState(){}};
 const run=(tick,heardThrough,rings,time)=>advanceDecisionTick({sim,eco},forcing,{tick,heardThrough,rings,time,dt:.066},true);
 const [event]=run(1,0,[],1);
 run(2,0,[],1.1);
 assert.deepEqual(sea.ripples.map(r=>r.t),[1]);
 owner.time=1.2;applyAnimalRipple(owner,event);
 run(3,1,owner.ripples,1.2);
 assert.deepEqual(sea.ripples.map(r=>r.t),[1]);
 assert.equal(sea.height(4,2),owner.height(4,2));
});

test('a render refresh preserves the worker while authored wildlife moves and removals fence it',()=>{
 const sim=new CoastalFaunaSim(),land=new Wetland(2187);
 const library={assets:[{id:'fish',fauna:{speciesId:'baitfish'}}],world:{instances:[]}};
 sim.syncPlaced(library,land);
 let edits=0;sim.beforeWorldEdit=()=>edits++;
 sim.syncPlaced(library,land);assert.equal(edits,0);
 const inst={id:'placed-fish',assetId:'fish',transform:{position:[2,0,0],rotation:[0,0,0],scale:[1,1,1]}};
 library.world.instances.push(inst);sim.syncPlaced(library,land);
 const link=sim.placedLinks[0];link.x=4;
 sim.syncPlaced(structuredClone(library),land);assert.equal(edits,1);assert.equal(link.x,4);
 inst.transform.position[0]=8;sim.syncPlaced(library,land);assert.equal(edits,2);assert.equal(link.x,8);
 library.world.instances.length=0;sim.syncPlaced(library,land);assert.equal(edits,3);assert.equal(sim.placedLinks.length,0);
});

test('a released gull stays under a rigid roof on repeated worker ticks, then escapes when it moves',{timeout:30000},async t=>{
 const {bird,fauna,sim,view,physics,wind,local}=fixture(true);
 sim.habitatTravel=true;
 const {runner,thread}=testWorker(t);
 const {x,z}=bird,y=view.garden.land.height(x,z)+.3;
 const roof={x,y:y+.56,z};
 physics.bodies=new Map([['roof',{body:{isFixed:()=>true},colliders:[{
  shape:{halfExtents:{x:8,y:.012,z:8}},translation:()=>roof,rotation:()=>({x:0,y:0,z:0,w:1})
 }]}]]);
 const tick=async()=>{
  runner.enqueue(view,physics,wind,1/15,local);
  while(runner.pending.length)await once(thread,'message');
  assert.equal(runner.reason,undefined);
 };
 fauna.view={islandShore:{}};
 Object.assign(bird,{x,y,z,airborne:false,tucked:true,emerged:true,visibility:1,state:'loafing'});
 assert.equal(fauna.beginGrab(new Vector3(x,y,z),.1),1);
 const release=struggle({},fauna.hand,null,{x:x-1,z});
 release();fauna.endGrab();
 for(let i=0;i<8;i++){await tick();assert.ok(bird.y<roof.y);}
 roof.x+=18;
 for(let i=0;i<10;i++)await tick();
 assert.ok(bird.y>roof.y&&runner.stats.ticks>=18);
});
