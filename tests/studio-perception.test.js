import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Perception} from '../src/asset-studio/perception.js';
import {StimulusField} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {FishNeighborhood} from '../src/asset-studio/fish-swimming.js';

const module=new WebAssembly.Module(readFileSync(new URL('../src/asset-studio/perception.wasm',import.meta.url)));
test('same-step alarms, replacements, player and expiry retain JS response',()=>{
 const fields=[new StimulusField(),new StimulusField()];
 fields[1].perception=new Perception(module);
 function compare(){
  const senses=fields.map(f=>f.senseThreat({speciesId:'fiddler-crab',id:200,x:0,y:0,z:0},[],0));
  assert.deepEqual(senses[1],senses[0]);
 }
 for(const f of fields){
  f.step(.04);
  f.setPlayer({x:1,y:1,z:0},.04);
 }
 for(let i=0;i<58;i++){
  for(const f of fields)f.emit(i%7,.1,-.1,'splash',1,2,-1,0,.2,.5,i);
  compare();
 }
 for(const f of fields)f.emitAlarmWave(.3,.2,0,66);
 compare();
 for(const f of fields)f.step(1);
 compare();
});

test('Rust school queries preserve tie order, reselect after predation and reject stale poses',()=>{
 const q=new Perception(module),school=new FishNeighborhood();
 for(let i=0;i<15;i++)school.add({speciesId:'baitfish',id:i,x:(i%3-1)*.25,y:0,z:0,yaw:0});
 const {rows,count}=school;
 const fish=rows[0].agent;
 const neighbors=()=>school.observe(fish,1).nearest.map(r=>r.agent.id);
 const original=neighbors();
 school.prepared=q.school(rows,count);
 assert.ok(school.prepared);
 assert.deepEqual(neighbors(),original);
 rows[original[0]].agent.alive=false;
 const after=neighbors();
 const prepared=school.prepared;
 school.prepared=null;
 assert.deepEqual(neighbors(),after);
 school.prepared=prepared;
 fish.x+=.00001;
 assert.equal(school.readPrepared(fish,rows[0].reach),false);
 assert.equal(q.school(rows,513),null);
});

test('seeded island trajectories match with live disturbances and Rust school batches',()=>{
 const reference=new CoastalFaunaSim(2187),candidate=new CoastalFaunaSim(2187);
 const perception=new Perception(module);
 const land=new Wetland(2187);
 for(const sim of [reference,candidate])sim.spawn(land);
 const state=sim=>sim.agents.map(a=>[a.id,a.x,a.y,a.z,a.yaw,a.fear,a.state,a.energy]);
 for(let i=0;i<24;i++){
  for(const sim of [reference,candidate]){
   const a=sim.agents[i];
   sim.stimuli.emit(a.x,a.y,a.z,'splash',1,2);
   sim.step(.05,land,null,null,null,sim===reference?null:{islandClock:{perception}});
  }
  assert.deepEqual(state(candidate),state(reference));
 }
 assert.ok(perception.batches>15);
});
