import test from 'node:test';
import assert from 'node:assert/strict';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {stepSketch,lookoutSeat} from '../src/asset-studio/sketch-fauna/behavior.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {CoastalGroundContact} from '../src/asset-studio/coastal-ground-contact.js';
import {faunaContact} from '../src/asset-studio/island-shore/support.js';
import {collectHand} from '../src/asset-studio/island-shore/animal-contact.js';
import {startEscape} from '../src/asset-studio/island-shore/release-response.js';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {sketches,sketchById} from '../src/asset-studio/sketch-fauna/residents.js';

function beach(on=true){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({sketchWildlife:on,barrierWildlife:true});
 eco.reset(2187,land.climate);
 const props=Object.assign(Object.create(CoastalPropsView.prototype),{tiles:new Map(),view:{spectralOptics:true,islandShore:true}});
 sim.assignSupport=(...args)=>props.assignSupport(...args);
 sim.sketchWildlife=on;sim.spectralWildlife=true;
 sim.ecology=eco;sim.spawn(land);
 const animals=()=>sim.agents.filter(a=>sketchById.has(a.speciesId));
 const tick=(dt=.05)=>{
  const wind={speed:2,x:1,z:1};
  eco.advanceRealSeconds(dt,land.climate,wind);
  sim.step(dt,land,wind,null,eco);
 };
 return {sim,land,eco,animals,tick};
}

test('only live opt-in sectors gain imagined fauna, four shell outlines and guide portraits',()=>{
 const base=beach(false),{sim,land,animals}=beach();
 assert.equal(base.animals().length,0);
 assert.equal(sim.agents.length-base.sim.agents.length,animals().length);
 const subjects=animals();
 assert.deepEqual(new Set(subjects.map(a=>a.speciesId)),new Set(sketchById.keys()));
 assert.deepEqual(new Set(subjects.filter(a=>a.speciesId==='hobbleshell').map(a=>a.shellForm)),new Set([0,1,2,3]));
 for(let i=0;i<4;i++){
  const shot=smallWildlifeView(sim,land,'hobbleshell',{x:0,z:0},null,i);
  assert.equal(shot.shellForm,i);
 }
 const ground=new CoastalGroundContact();ground.update(land,{x:0,z:0});
 const contact=faunaContact(ground);
 for(const {id,swims} of sketches){
  assert.ok(inventory.some(r=>r.id===id&&r.latin==='Imagined species'&&r.status==='Beach'));
  const vp=smallWildlifeView(sim,land,id,{x:0,z:0},contact);
  assert.ok(vp&&[...vp.target,...vp.position].every(Number.isFinite),id);
  assert.deepEqual([ground.ex,ground.ez],[0,0]);
  const a=subjects.find(b=>b.x===vp.target[0]&&b.z===vp.target[2]);
  assert.equal(a.speciesId,id);
  if(swims)assert.ok(a.y<land.climate.seaLevelOffset&&a.y>land.height(a.x,a.z));
  const pose=[a.x,a.y,a.z,a.gait,a.yaw];
  const hand=[];
  collectHand(sim,a,.002,hand);
  assert.ok(hand.some(h=>h.animal===a&&h.mass>0));
  for(const h of hand)h.animal.carried=false;
  const single={...sim,agents:[a],sectorRecords:new Map(),carcasses:[]};
  const rows=collectFaunaEllipsoids(single,a);
  assert.ok(rows.length>4,id);
  for(const e of rows)assert.ok(Number.isFinite(e.cx+e.cy+e.cz+e.ax+e.ay+e.az+e.sx+e.sy+e.sz+e.thirdRatio));
  collectFaunaEllipsoids(single,{x:a.x+45,y:a.y,z:a.z},68,[],null,null,1,470);
  assert.deepEqual([a.x,a.y,a.z,a.gait,a.yaw],pose);
 }
});

test('perched lookouts track a distant observer, jump, land, flee, and return after feeding',()=>{
 const {land,sim,animals,eco}=beach();
 const a=animals().find(b=>b.onPerch);
 const p=lookoutSeat(a);
 assert.ok(Math.abs(a.y-a.height*.5-p.y)<1e-7);
 const ctx={land,seaLevel:0,stimuli:sim.stimuli,ecology:eco,time:0};
 const run=(n,player)=>{
  for(let i=0;i<n;i++){
   ctx.time+=.025;
   sim.stimuli.setPlayer(player,.025);
   a.feedTimer=Math.max(0,a.feedTimer-.025);
   stepSketch(a,.025,ctx,false,consumePrey);
  }
 };
 a.satiation=.75;
 run(36,{x:p.x+4,y:p.y+1.6,z:p.z});
 assert.ok(a.onPerch&&a.stateLabel==='watching you'&&Math.cos(a.yaw)>.995);
 run(1,{x:p.x+1,y:p.y+1.6,z:p.z});
 assert.ok(!a.onPerch&&a.jumping&&a.vy>0&&a.vx<0);
 run(25,null);
 assert.ok(!a.jumping&&a.x<p.x-.35&&a.fear>0);
 assert.ok(Math.abs(a.y-land.height(a.x,a.z)-.5*a.height)<1e-7);
 a.satiation=.15;
 run(620,null);
 assert.ok(a.lastMeal&&a.onPerch);
 startEscape(a,0);
 assert.ok(a.releaseAlarm&&!a.onPerch&&!a.jumping);
});

test('grazing and predation draw from the local food ledger and cannot consume held prey',()=>{
 const {land,eco,animals}=beach();
 const get=id=>animals().find(b=>b.speciesId===id);
 const mite=get('petal-mite'),hunter=get('violet-lookout'),sector=mite.sectorKey;
 const ctx={land,seaLevel:0,ecology:eco,time:4,nearList:key=>key==='sketchPrey'?[mite]:[]};
 Object.assign(mite,{satiation:.1,feedTimer:0});
 const food=eco.foodAt('wrack',sector);
 stepSketch(mite,.02,ctx,false,consumePrey);
 assert.ok(mite.satiation>.1&&eco.foodAt('wrack',sector)<food);
 Object.assign(hunter,{x:mite.x,y:mite.y,z:mite.z,perch:null,onPerch:false,feedTimer:0,satiation:.1});
 const prey=eco.foodAt(mite.guild,sector);
 mite.carried=true;
 assert.equal(consumePrey(hunter,mite,.115,ctx),false);
 mite.carried=false;
 stepSketch(hunter,.02,ctx,false,consumePrey);
 assert.equal(mite.deathCause,'predation');
 assert.equal(hunter.captures,1);
 assert.ok(eco.foodAt(mite.guild,sector)<prey);
 assert.equal(consumePrey(hunter,mite,.115,ctx),false);
});

test('worker and local decisions agree through feeding, movement and a population round trip',()=>{
 const {sim,land,eco,animals,tick}=beach();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},{speed:2,x:1,z:1});
 for(let i=0;i<12;i++){
  tick();worker.step({...input,dt:.05,tick:i+1});
 }
 const poses=agents=>agents.filter(a=>sketchById.has(a.speciesId)).map(a=>[a.speciesId,a.x,a.y,a.z,a.satiation,a.state]);
 assert.deepEqual(poses(worker.root.sim.agents),poses(sim.agents));
 const ids=()=>animals().map(a=>a.speciesId).sort(),before=ids();
 sim.restorePopulation(sim.populationSnapshot(),land,eco);
 assert.deepEqual(ids(),before);
 tick();
 for(const a of animals())assert.ok(Number.isFinite(a.x+a.y+a.z+a.energy+a.satiation));
});

test('the shy grazer hides its feet and the tiny shell pauses between bursts',()=>{
 const {land,animals,sim}=beach();
 const shell=animals().find(a=>a.speciesId==='hobbleshell');
 const star=animals().find(a=>a.speciesId==='milk-star');
 const ctx={land,seaLevel:0,stimuli:sim.stimuli,time:1};
 const x=shell.x,z=shell.z;
 sim.stimuli.setPlayer({x:x-1,y:shell.y+1.6,z},.025);
 stepSketch(shell,.025,ctx,false,consumePrey);
 assert.ok(shell.retracted&&shell.x===x&&shell.z===z);
 sim.stimuli.setPlayer(null,.025);
 const steps=[];
 for(let i=0;i<44;i++){
  ctx.time+=.025;
  stepSketch(shell,.025,ctx,false,consumePrey);
  stepSketch(star,.025,ctx,false,consumePrey);
  steps.push(star.speed);
 }
 assert.ok(!shell.retracted&&Math.hypot(shell.x-x,shell.z-z)>.01);
 assert.ok(steps.includes(0)&&Math.max(...steps)>.055);
});
