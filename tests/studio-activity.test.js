import assert from 'node:assert/strict';
import test from 'node:test';
import {PerspectiveCamera,Vector3} from 'three';
import {activityExamples} from './studio-activity-fixture.js';
import {StudioActivity} from '../src/asset-studio/sound-activity.js';
import {reactionSounds,workSound} from '../src/asset-studio/sound-work.js';
import {StudioWalk} from '../src/asset-studio/walk.js';
import {material} from '../src/asset-studio/model.js';
import {MaterialBed} from '../src/asset-studio/material-bed.js';
import {activityKinds,synthesize} from '../src/asset-studio/sound-synthesis.js';

test('animated joints, chemical reactions, circuit transients and flowing deposits excite the mixer from real physics',async()=>{
 const events=await activityExamples();
 assert.deepEqual(events.map(e=>e.kind),['creak','crackle','hiss','electric','flow','scrape']);
 for(const e of events)assert.ok(e.energy>0&&e.level>.008&&e.material&&Number.isFinite(e.point.y),e.kind);
});
test('steady current and quiet material states stop emitting, and combustion follows fuel rate',()=>{
 const s={material:{fuelEnergy:12e6},area:.25,burning:0,watts:0,position:new Vector3()},events=[];
 const sample=(v=0)=>reactionSounds(s,v,.125,e=>events.push(e));
 sample();assert.equal(events.length,0);
 s.watts=5;sample();sample();assert.deepEqual(events.map(e=>e.kind),['electric']);
 s.burning=.02;sample();s.burning=.1;sample(.02);
 assert.ok(events[2].level>events[1].level);assert.equal(events.at(-1).kind,'hiss');
 assert.equal(workSound('flow',{x:0,y:NaN,z:0},{},{},1,8,2),null);
});
test('moving native and placed wildlife couple to air, water and ground and stay quiet when still',()=>{
 const activity=new StudioActivity(),ground={id:'sand'},water={id:'water'},ear=new Vector3(),sea={height:()=>0};
 const shapes=[{y:-.2,bedY:-1},{y:0,bedY:.1},{y:2,bedY:0,wingSpan:.7}];
 const agents=shapes.map(a=>({...a,x:0,z:0,len:.36})),placedLinks=agents.map(a=>({...a,z:.6}));
 const sim={agents,placedLinks,time:0},events=[];
 const sample=()=>{activity.animals(sim,ear,sea,ground,water,e=>events.push(e));sim.time+=.25;};
 sample();ear.z+=.1;sample();assert.equal(events.length,0);
 for(const a of [...agents,...placedLinks])a.x+=.2;
 sample();assert.deepEqual(events.map(e=>e.kind),['swish','scrape','flutter','swish','scrape','flutter']);
 sample();agents[0].x+=6;sample();assert.equal(events.length,6);
});
test('a stable granular deposit and a frozen film are quiet',()=>{
 const sand=material('granular','Grains','#888888'),ice=material('ice','Ice','#cccccc');
 for(const [m,liquid,depth] of [[sand,false,.001],[ice,true,.3]]){
  const bed=new MaterialBed(m,liquid);const c=bed.node(0,0);c.h=depth;if(liquid)c.thermal={melt:0};
  const events=[];for(let t=0;t<12;t++)bed.advance(.04,{speed:0,heading:0},()=>0,undefined,e=>events.push(e),m);
  assert.equal(events.length,0);assert.equal(c.h,depth);
 }
});
test('landing after a jump emits once from the ground with the measured downward speed',()=>{
 const view={camera:new PerspectiveCamera(),controls:{target:new Vector3()}};
 const contacts=[],walk=new StudioWalk(view,(p,v,wet)=>contacts.push({p,v,wet}));
 walk.enter();const idle=new Set();
 walk.step(1/120,new Set(['Space']));for(let i=0;i<200;i++)walk.step(1/120,idle);
 assert.equal(contacts.length,1);assert.ok(contacts[0].v>4);assert.equal(contacts[0].wet,false);
});
test('procedural activity signals have finite samples, quiet boundaries and depend on the driving speed',()=>{
 for(const kind of activityKinds){
  const render=speed=>synthesize(kind,{density:700,youngModulus:8e9},.45,543,16000,undefined,0,speed);
  const a=render(.45),b=render(3);
  assert.ok(a.some(v=>Math.abs(v)>.01)&&a.every(Number.isFinite),kind);
  assert.ok(Math.abs(a[0])===0&&Math.abs(a.at(-1))===0,kind);
  assert.notDeepEqual(a,b,kind);
 }
});

test('a hover can beat its wings in place, while a translating glide stays quiet',()=>{
 const activity=new StudioActivity(),ear=new Vector3(),bird={x:0,y:.8,z:0,len:.36,wingSpan:.9,airborne:true,bipedRig:{wingFlap:0}};
 const fauna={agents:[bird],placedLinks:[],time:0},events=[];
 const sample=()=>{activity.animals(fauna,ear,null,{},null,e=>events.push(e));fauna.time+=.25;};
 sample();bird.x+=.4;sample();assert.equal(events.length,0);
 bird.bipedRig.wingFlap=.65;sample();assert.equal(events[0]?.kind,'flutter');
});

test('wind in real crowns, windborne grains and rain on the exposed surface have independent sources',()=>{
 const activity=new StudioActivity(),ear=new Vector3(),events=[];
 const sand={id:'sand',density:1600},water={id:'water',phase:'liquid',density:1000},leaf={id:'leaf'};
 const crown={variant:0,x:1,y:2,z:0,size:1.5},garden={
  land:{crowns:()=>[],height:()=>2},reeds:{assets:[{parts:[{marks:[{materialId:'leaf'}]}]}],placed:[crown]},
  weather:{rainRateMmHr:20}
 };
 const view={garden,library:{materials:[leaf]},groundSurface:sand,waterMaterial:water,sea:{height:x=>x<.5?3:-1},
  sand:{height:()=>2,grains:[{x:1,y:.4,z:1,load:.001,vx:2,vy:.5,vz:1}]}};
 activity.sample(view,null,ear,8,e=>events.push(e));
 assert.deepEqual(events.map(e=>[e.kind,e.material.id]),[['rustle','leaf'],['rustle','sand'],['patter','water']]);
 assert.ok(events[2].point.y>3&&events[2].other===water);
 view.sea=null;activity.sample(view,null,ear,0,e=>events.push(e));
 assert.equal(events.at(-1).other,sand);
 garden.weather.rainRateMmHr=0;view.sand.grains=[];events.length=0;
 activity.sample(view,null,ear,0,e=>events.push(e));assert.equal(events.length,0);
});

test('loose material directly grabbed or pushed has a mass-dependent response before it lands',async()=>{
 const {studioTests}=await import('../src/asset-studio/workbenches.js');
 const {StudioPhysics}=await import('../src/asset-studio/physics.js');
 const {heldMass}=await import('../src/asset-studio/sound-work.js');
 const sim=await StudioPhysics.create(studioTests.find(t=>t.id==='runoff').create(),'world',null),events=[];
 try{
  sim.setImpactListener(e=>events.push(e));
  const group=[...sim.matter.parts.values()].find(g=>g.material.id==='brine');
  const point=group.packets[0].position.clone();
  sim.setDrag(group.key,point,new Vector3(140,0,0),true);sim.step();
  assert.ok(events.some(e=>e.kind==='flow'&&e.material===group.material));
  sim.clearDrag();sim.sphereGrip={items:group.packets.map(p=>({body:p.body})),packets:[]};
  const mass=heldMass(sim,null,null,1000);
  assert.ok(Math.abs(mass-group.packets.reduce((a,p)=>a+p.volume*group.material.density,0))<.001);
 }finally{sim.dispose();}
});
