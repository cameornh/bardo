import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import R from '@dimforge/rapier3d-compat';
import {StimulusField,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {bindBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {exert,respondToCue} from '../src/asset-studio/wildlife-defence.js';
import {startEscape,stepEscape} from '../src/asset-studio/island-shore/release-response.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {rememberHand,watchHandler} from '../src/asset-studio/island-shore/handling-memory.js';

const step=1/60;
const flat=()=>({height:()=>0,shoreDistance:()=>-12});
const threat={id:'hunter',x:-.1,z:0,y:.026,width:.08,vx:1,vz:0};
// Deliberately absent from every species table.
function runner(stamina=1){
 return {speciesId:'test-runner',id:'prey',alive:true,len:.18,width:.07,height:.05,
  x:0,z:0,y:.026,yaw:0,phase:0,stamina,locomotion:{run:1,water:0,flight:0}};
}
function flee(a,land,seaLevel,source){
 if(source==='hand')startEscape(a,0,threat);
 else{
  const field=new StimulusField();
  field.senseThreat(a,[threat],seaLevel);
  assert.equal(a.attention.kind,'predator');
  respondToCue(a,a.attention,field.time);
 }
 for(let i=0;i<45;i++)stepEscape(a,step,{time:i*step,land,seaLevel});
 return a;
}

test('equal danger uses the same gait and effort on sand, under water and when exhausted',t=>{
 const land=flat();
 let control;
 for(const source of ['hand','predator']){
  const dry=flee(runner(),land,-1,source),wet=flee(runner(),land,.3,source);
  const tired=flee(runner(.05),land,-1,source),swimmer=runner();
  swimmer.locomotion.water=1.4;
  flee(swimmer,land,.3,source);
  assert.ok(wet.x>0&&wet.x<dry.x*.3&&swimmer.x>dry.x&&swimmer.y>.026);
  assert.ok(tired.x<dry.x*.4&&tired.stamina>.05);
  assert.ok(dry.stamina<1&&dry.releaseAlarm.risk>0);
  const distance=[dry,wet,tired,swimmer].map(a=>a.x);
  t.diagnostic(source+' distances in 0.75 s (dry, immersed, exhausted, swimmer) '+distance.map(x=>x.toFixed(3)));
  if(source==='hand')control=distance;
  else assert.deepEqual(distance,control);
 }
 const quiet=runner(),field=new StimulusField();
 field.senseThreat(quiet,[{...threat,x:-22}],-1);
 respondToCue(quiet,quiet.attention,field.time);
 assert.equal(quiet.releaseAlarm,undefined);
});

test('a blocking wall deflects a dash, confinement prolongs alarm and moving the wall restores escape',async t=>{
 await R.init();
 const world=new R.World({x:0,y:0,z:0}),physics={bodies:new Map()},land=flat();
 t.after(()=>world.free());
 function wall(x,z,w,l){
  const body=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(x,.5,z));
  const shape=world.createCollider(R.ColliderDesc.cuboid(w,.6,l),body);
  physics.bodies.set(body.handle,{body,colliders:[shape]});
  return body;
 }
 const door=wall(.13,0,.006,1);
 bindBarriers(land,physics);
 const field=new StimulusField(),p={...threat,x:.24,vx:-1};
 field.land=land;
 assert.equal(field.senseThreat(runner(),[p],-1).threat,0);
 const open=flee(runner(),flat(),-1,'hand');
 const along=flee(runner(),land,-1,'hand');
 assert.ok(along.x<.11&&Math.abs(along.z)>.4);
 wall(-.13,0,.006,1);wall(0,-.13,1,.006);wall(0,.13,1,.006);
 bindBarriers(land,physics);
 const trapped=flee(runner(),land,-1,'predator');
 assert.ok(Math.hypot(trapped.x,trapped.z)<.17&&trapped.releaseAlarm.risk>open.releaseAlarm.risk);
 door.setTranslation({x:5,y:.5,z:0},true);
 world.propagateModifiedBodyPositionsToColliders();bindBarriers(land,physics);
 for(let i=0;i<30;i++)stepEscape(trapped,step,{time:1+i*step,land,seaLevel:-1});
 assert.ok(trapped.x>.3);
 assert.ok(field.senseThreat(runner(),[p],-1).threat>.8);
});

test('grip gets more reaction with purchase, costs stamina even when stationary and does not refill it on release',()=>{
 function hold(y,water=-1,share=1){
  const a=runner(),grip={mass:1/share};
  a.y=y;
  const drop=struggle(grip,[{animal:a,offset:new Vector3(),mass:1}],null,threat,null,null,
   {pools:{ground:()=>0},sea:{height:()=>water}});
  let first=0,last=0;
  for(let i=0;i<600;i++){
   const force=new Vector3(60,9.81,0);
   grip.struggle(force,{velocity:new Vector3()},step);
   assert.ok(force.x<60&&Number.isFinite(force.y+force.z));
   if(i<60)first+=60-force.x;
   if(i>=540)last+=60-force.x;
  }
  const before=a.stamina;
  drop();
  assert.equal(a.stamina,before);
  assert.ok(last<first*.9&&a.releaseAlarm.speed<.9);
  assert.equal(a.releaseAlarm.speed,Math.sqrt(before));
  exert(a,0,8);
  assert.equal(a.stamina,1);
  return {first,before};
 }
 const braced=hold(.026),mixed=hold(.026,-1,.5);
 assert.ok(braced.first>hold(.026,1).first&&braced.first>hold(.7).first);
 assert.ok(Math.abs(braced.first-2*mixed.first)<1e-8);
 assert.equal(braced.before,mixed.before);
});

test('a moving pursuer renews evidence and changes the bearing without restarting the gait',()=>{
 const a=runner(),field=new StimulusField(),land=flat();
 const p={...threat};
 const ctx={land,seaLevel:-1,time:0,windSpd:0,stimuli:field,resolveThreat:id=>id===p.id?p:null};
 field.senseThreat(a,[p],-1);
 respondToCue(a,a.attention,ctx.time);
 const alarm=a.releaseAlarm;
 for(let i=0;i<175;i++){
  p.x=a.x+(i<80?-.1:.1);p.vx=i<80?2:-2;
  ctx.time+=step;field.step(step,ctx.time);
  updateAgentAI(a,step,ctx);
  assert.equal(a.releaseAlarm,alarm);
  if(i===70)assert.ok(a.vx>0);
 }
 assert.ok(a.vx<0&&alarm.age>alarm.duration);
 p.alive=false;
 for(let i=0;i<180&&a.releaseAlarm;i++){
  ctx.time+=step;field.step(step,ctx.time);
  updateAgentAI(a,step,ctx);
 }
 assert.ok(!a.releaseAlarm);
});

test('an ordinary disturbance reaches the same response through a live beach step',()=>{
 const seed=2187,land=new Wetland(seed,undefined,null,1,initialRunup);
 const sim=new CoastalFaunaSim(seed),eco=new CoastalEcologySim({sketchWildlife:true,barrierWildlife:true});
 eco.reset(seed,land.climate);
 Object.assign(sim,{smallBedWildlife:true,speciesCare:true,sketchWildlife:true,spectralWildlife:true,habitatTravel:true});
 sim.spawn(land,eco);
 const tick=()=>sim.step(.05,land,{speed:2,x:1,z:1},null,eco,{});
 tick();
 const a=sim.agents.find(a=>a.speciesId==='racerunner'&&a.emerged&&!a.releaseAlarm&&!a.refuge);
 assert.ok(a);
 const start=a.x;
 sim.stimuli.emit(start-.18,a.y,a.z,'vibration',1.9,1,0,0,0,.45,'test-source');
 tick();
 assert.equal(a.releaseAlarm.kind,'vibration');
 const reserve=a.stamina;
 for(let i=0;i<7;i++)tick();
 assert.ok(a.x>start+.1&&a.stamina<reserve&&!a.handMemory);
});

test('repeat handling changes a later choice after unloading, saving and regenerating the beach',()=>{
 const seed=2187,land=new Wetland(seed,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(seed,land.climate);
 const sim=new CoastalFaunaSim(seed);
 Object.assign(sim,{habitatTravel:true,spectralWildlife:true,sketchWildlife:true,smallBedWildlife:true,ecology:eco});
 function load(along){
  sim.ensureSectorsAround(...worldAtShore(land,152,along),land);
  sim.syncCalendar(land);
  return sim.agents.filter(a=>a.speciesId==='laughing-gull');
 }
 const gulls=load(12);
 assert.ok(gulls.length>=2);
 for(const [index,a] of gulls.slice(0,2).entries()){
  startEscape(a,0);rememberHand(a,sim.time,35,true);
  if(index)rememberHand(a,sim.time,35,true);
  a.stamina=.24;a.fatigue=.76;
 }
 const save=()=>JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(save(),land,eco);
 const active=load(12).filter(a=>a.handMemory);
 assert.equal(active.length,2);
 assert.ok(active.every(a=>a.releaseAlarm&&a.stamina===.24));
 load(1600);sim.time+=4;
 sim.restorePopulation(save(),land,eco);
 const back=load(12).filter(a=>a.handMemory).sort((a,b)=>a.handMemory.until-b.handMemory.until);
 assert.equal(back.length,2);
 for(const a of back){
  assert.ok(!a.releaseAlarm&&a.stamina>.24&&a.stamina<1);
  const field=new StimulusField();
  field.step(.1,sim.time);
  field.setPlayer({x:a.x+6,y:a.y+1.62,z:a.z},.1);
  watchHandler(a,field,-1);
 }
 assert.ok(!back[0].releaseAlarm&&back[1].releaseAlarm?.x<0);
});
