import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {DecisionRunner} from '../src/asset-studio/wildlife-decision-runner.js';
import {WildlifeRunner} from '../src/asset-studio/wildlife-runner.js';
import {BeachPresentation,WildlifePacing} from '../src/asset-studio/playback-pacing.js';
import {advanceIsland} from '../src/asset-studio/island-clock.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {createHabitat,habitatInput} from '../src/asset-studio/wildlife-habitat.js';

test('a failed fish-pose check preserves validated schooling and hearing work',()=>{
 const port={},runner=new WildlifeRunner(port,true);
 port.onmessage({data:{ready:true,validation:false,backend:'WebGPU + CPU worker',gpuKernels:['school','hearing']}});
 assert.equal(runner.ready,true);
 assert.equal(runner.validation,false);
 runner.begin(12,1/15);
 assert.ok(runner.capture);
 port.onmessage({data:{ready:true,validation:false,backend:'CPU worker',gpuKernels:[]}});
 assert.equal(runner.ready,false);
});

test('cached wildlife soundings follow new wave frames and same-tick splashes exactly',()=>{
 const land=new Wetland(2187),sea=new WindSea(7),sim={agents:[]};
 const habitat=createHabitat(2187,land.climate,null,null);
 sea.coastal={land,waveDecayLen:10};
 const view={garden:{land,fauna:{sim}},sea,camera:{position:{x:0,z:0}}};
 const sites=[[0,0],[128,0],[.0003,.0001],[0,0]];
 for(const time of [0,.22,1.1]){
  sea.sampleTime(time);
  const {sea:copy}=habitat.apply(structuredClone(habitatInput(view,{},{})),sim,{});
  for(const [x,z] of sites){
   assert.equal(habitat.land.height(x,z),land.height(x,z));
   assert.equal(habitat.land.shoreDistance(x,z),land.shoreDistance(x,z));
   assert.equal(copy.height(x,z),sea.height(x,z));
  }
  const h=copy.height(0,0);
  copy.ripple(0,0,.21);sea.ripple(0,0,.21);
  assert.notEqual(copy.height(0,0),h);
  assert.equal(copy.height(0,0),sea.height(0,0));
 }
});

test('a late decision publication leaves room for partial physics strides',()=>{
 const decisions=new DecisionRunner({});
 decisions.pending=Array(5).fill(null);
 const clock={decisions,wildlifeStride:8,animalSteps:0};
 const sim={stand:{},islandClock:clock,accumulator:0,advance:StudioPhysics.prototype.advance,step(){}};
 assert.equal(decisions.capacity,0);
 assert.ok(Math.abs(advanceIsland(sim,{}, {}, .2)-7/120)<1e-9);
 assert.equal(clock.animalSteps,7);
 assert.equal(advanceIsland(sim,{}, {}, .2),0);
 decisions.receive({epoch:-1,solved:3});
 assert.equal(decisions.capacity,0);
 decisions.receive({epoch:0,solved:3});
 assert.equal(decisions.capacity,2);
 decisions.pending.push(null,null);
 assert.equal(decisions.capacity,0);
});

test('worker replies change the admitted pace gradually and long pauses remain bounded',()=>{
 const pacing=new WildlifePacing();
 for(let i=0;i<24;i++)pacing.record(4,520,1/15);
 for(let i=0;i<30;i++)pacing.seconds(.05,4);
 const slow=pacing.seconds(.05,4);
 assert.ok(slow>.024 && slow<.028);
 const reply=pacing.seconds(.05,0);
 assert.ok(reply>slow && reply<.036);
 assert.equal(pacing.seconds(0,0),0);
 assert.ok(pacing.seconds(60,0)<=.2);
});

test('the busy presentation clock retains its phase through jitter and releases the cap when pressure clears',()=>{
 const clock=new BeachPresentation();
 assert.equal(clock.due(1,true),true);
 assert.equal(clock.due(51,true),true);
 assert.equal(clock.due(75,true),false);
 assert.equal(clock.due(109,true),true);
 assert.equal(clock.due(149,true),false);
 assert.equal(clock.due(151,true),true);
 assert.equal(clock.due(317,true),true);
 assert.equal(clock.due(320,true),false);
 assert.equal(clock.due(322,false),true);
 assert.equal(clock.due(337,true),true);
});

test('half-hour exchange publishes residents, food and continuing random streams together',()=>{
 const land=new Wetland(2187),eco=new CoastalEcologySim(),sim=new CoastalFaunaSim();
 eco.reset(2187,land.climate);sim.spawn(land);sim.ecology=eco;
 sim._recruitClock=.499;
 const graph=new WildlifeState(),state=graph.encode({sim,eco});
 const makeWorld=()=>new DecisionWorld({seed:2187,climate:land.climate,state:structuredClone(state)});
 const worker=makeWorld(),wind={speed:2,x:1,z:1};
 const input={dt:1/15,climate:land.climate,wind,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 const before=sim.nextId;
 for(let i=0;i<3;i++){
  sim._recruitClock=worker.root.sim._recruitClock=.499;
  eco.advanceRealSeconds(input.dt,land.climate,wind);sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,wind,null,eco,{stand:{},islandClock:{}});
  worker.step(input);
  assert.deepEqual(worker.root.sim.agents.map(a=>[a.id,a.state,a.x,a.energy]),sim.agents.map(a=>[a.id,a.state,a.x,a.energy]));
  for(const [key,rec] of sim.sectorRecords)assert.deepEqual(worker.root.sim.sectorRecords.get(key).creation,rec.creation);
  assert.deepEqual(worker.root.eco.foodPatches,eco.foodPatches);
 }
 assert.ok(sim.nextId>before,'exercised actual recruitment');
});

test('streaming a new coastline sector archives and recruits the same residents as the local scene',()=>{
 const land=new Wetland(2187),eco=new CoastalEcologySim(),sim=new CoastalFaunaSim();
 eco.reset(2187,land.climate);sim.spawn(land);sim.ecology=eco;
 const graph=new WildlifeState(),state=graph.encode({sim,eco});
 const worker=new DecisionWorld({seed:2187,climate:land.climate,state:structuredClone(state)});
 const wind={speed:2,x:1,z:1},dt=1/15;
 for(const stream of [{x:184,z:17},{x:0,z:0}]){
  eco.advanceRealSeconds(dt,land.climate,wind);sim.stimuli.setPlayer(null,dt);
  sim.ensureSectorsAround(stream.x,stream.z,land);sim.step(dt,land,wind,null,eco,{stand:{},islandClock:{}});
  worker.step({stream,dt,wind,climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[]});
  assert.deepEqual([...worker.root.sim.loadedSectors],[...sim.loadedSectors]);
  assert.deepEqual([...worker.root.sim.archive.keys()],[...sim.archive.keys()]);
  assert.deepEqual(worker.root.sim.agents.map(a=>[a.id,a.x,a.y,a.energy,a.state]),sim.agents.map(a=>[a.id,a.x,a.y,a.energy,a.state]));
  assert.deepEqual(worker.root.eco.foodPatches,eco.foodPatches);
 }
});

test('editing before a sector publication replays outstanding food and residents exactly once',()=>{
 const land=new Wetland(2187),eco=new CoastalEcologySim(),sim=new CoastalFaunaSim();
 eco.reset(2187,land.climate);sim.spawn(land);sim.ecology=eco;
 const view={garden:{fauna:{sim},land,ecology:eco,calendarHours:null},camera:{position:{x:0,z:0}}};
 const physics={stand:{},islandClock:{}},wind={speed:2,x:1,z:1};
 let reference;
 const runner=new DecisionRunner({postMessage(packet){
  if(packet.init)reference=new DecisionWorld(structuredClone(packet.init));
 },terminate(){}});
 try{
  for(const x of [184,0]){
   view.camera.position.x=x;
   runner.enqueue(view,physics,wind,1/15,()=>assert.fail('Unexpected synchronous tick'));
   reference.step(structuredClone(runner.pending.at(-1).input));
  }
  const epoch=runner.epoch;
  runner.sync('pickup');
  runner.receive({epoch,solved:2});
  const peers=sim=>sim.agents.map(a=>[a.id,a.x,a.y,a.energy,a.state]);
  assert.deepEqual(peers(sim),peers(reference.root.sim));
  assert.deepEqual([...sim.archive.keys()],[...reference.root.sim.archive.keys()]);
  assert.deepEqual(eco.foodPatches,reference.root.eco.foodPatches);
  assert.equal(runner.stats.localTicks,2);
  assert.equal(runner.pending.length,0);
  assert.ok([...sim.sectorRecords.values()].every(s=>typeof s.create==='function'));
 }finally{runner.discard();}
});
