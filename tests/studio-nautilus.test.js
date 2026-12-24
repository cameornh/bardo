import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {advanceGaze} from '../src/asset-studio/animal-attention.js';
import {immersed} from '../src/asset-studio/mantle-motion.js';
import {canHunt} from '../src/asset-studio/coastal-diets.js';
import {stepSketch} from '../src/asset-studio/sketch-fauna/behavior.js';
import {eyePoint,pupil,arm} from '../src/asset-studio/sketch-fauna/nautilus.js';
import {nautilusSkin} from '../src/asset-studio/sketch-fauna/shell.js';
import {consumePrey,StimulusField} from '../src/asset-studio/coastal-ai.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {collectFaunaEllipsoids,CoastalFaunaSim,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';

const close=(x,y,tol=1e-9)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
function shoal(L=.119,depth=.51){
 const a={x:0,y:Math.max(-.12,-depth+.385*L),z:0,len:L,height:L*.77,width:L*.49,sizeScale:1,id:2,bedY:-depth,
  homeX:0,homeZ:0,gait:6.16,vx:0,vy:0,vz:0,fear:0,yaw:0,speciesId:'checker-curl',guild:'checkerCurls',
  densityKgM3:405,alive:true,satiation:.5,energy:.73,emerged:true,visibility:1};
 const ctx={land:{height:()=>-depth},seaLevel:0,time:8,stimuli:new StimulusField(),birds:[]};
 function run(n,dt=1/60){
  for(let i=0;i<n;i++){
   ctx.stimuli.time=ctx.time+=dt;
   stepSketch(a,dt,ctx,false,consumePrey);
   advanceGaze(a,dt,ctx.time);
  }
  return a;
 }
 return {a,ctx,run};
}

function floating(){
 const q=shoal();
 q.run(240);
 assert.equal(q.a.state,'afloat');
 return q;
}

test('the aperture, chamber and hood share one closed skin across scales',()=>{
 for(let lod=0;lod<4;lod++){
  const rows=nautilusSkin(lod);
  assert.ok(rows.length>50&&rows.length<3400);
  assert.equal(rows,nautilusSkin(lod));
  const byId=new Set(rows.map(e=>e.index));
  // Follow all cells of the baked SDF by adjacency, including the flared lip.
  const pitch=Math.hypot(...rows[0].a)/.776,n=2*(Math.ceil(.68/pitch)+2)+1;
  const queue=[rows[0].index];
  byId.delete(queue[0]);
  for(const i of queue)for(const j of [-1,1,n,-n,n*n,-n*n])if(byId.delete(i+j))queue.push(i+j);
  assert.equal(byId.size,0);
  for(const row of rows){
   close(Math.hypot(...row.normal),1);
   assert.ok(row.checkered&&[...row.etch,...row.p,...row.bend,...row.color].every(Number.isFinite));
  }
  assert.ok(rows.some(r=>r.p[0]>.36)&&rows.some(r=>r.p[1]>.32)&&rows.some(r=>r.p[0]<-.34));
 }
});

test('trim, displacement, gravity and relative drag set draft and drift, with no vertical lock',()=>{
 for(const L of [.085,.136]){
  const {a,ctx,run}=shoal(L);
  ctx.flow={x:.1,y:0,z:-.04};
  run(300);
  assert.equal(a.state,'afloat');
  close(immersed(a.y,0,.5*a.height),.405,.004);
  close(a.vx,.1,1e-5);close(a.vz,-.04,1e-5);
  assert.equal(a.speed,0);
  assert.ok(eyePoint(a).y>.1*L&&a.y<.18*L);
  const prior=a.y;
  ctx.seaLevel=.07;
  run(1);
  assert.ok(a.y>prior&&a.y<prior+.012);
  run(100);
  close(a.y,prior+.07,.002);
 }
 const shallow=shoal(.12,.071);
 assert.ok(shallow.run(240).grounded);
 const heavy=shoal();
 heavy.a.densityKgM3=1250;
 heavy.run(300);
 assert.ok(heavy.a.y<-.35&&!heavy.a.mantle.rest);
});

test('a local wave train lifts the eyes above crests and troughs at different tick rates',()=>{
 for(const hz of [20,60]){
  const {a,ctx,run}=shoal();
  const height=()=>.049*Math.sin(3*ctx.time);
  ctx.sea={height,flow:()=>({x:0,y:.147*Math.cos(3*ctx.time),z:0})};
  run(hz*4,1/hz);
  const samples=[];
  for(let j=0;j<hz*3;j++){
   run(1,1/hz);
   samples.push(a.y);
   assert.ok(eyePoint(a).y>height()&&a.y-height()<.02&&a.y-height()>-.01);
  }
  assert.ok(Math.max(...samples)-Math.min(...samples)>.085);
 }
});

test('a standing observer on dry sand, a swimmer, a low crossing and a hunting plunge all provoke submergence',()=>{
 for(const cue of ['player','swimmer','flyby','swoop','strike']){
  const {a,ctx,run}=floating();
  const p={id:50,x:a.x+.8,y:a.y,z:a.z,len:.51,width:.14,height:.15,wingSpan:1.1,airborne:true};
  if(cue==='player')ctx.stimuli.setPlayer({...p,y:1.89},.02);
  else{
   ctx.birds=[p];
   if(cue==='swimmer')Object.assign(p,{wingSpan:0,airborne:false,y:-.22,vx:-.4});
   if(cue==='flyby')Object.assign(p,{y:1.3,x:a.x+2.2,vx:-7});
   if(cue==='swoop')Object.assign(p,{y:3.3,vy:-7});
   if(cue==='strike')Object.assign(p,{y:3.5,preyTarget:a});
  }
  const y=a.y,yaw=a.yaw;
  run(1);
  assert.equal(a.state,'jetting away',cue);
  assert.ok(Math.abs(a.y-y)<.01&&Math.abs(a.yaw-yaw)<.11);
  ctx.birds=[];ctx.stimuli.setPlayer(null,.02);
  run(20);
  assert.ok(a.y<-.13&&a.vx<0&&a.fear>0&&a.gazeWeight>0,cue);
  assert.ok(a.y>a.bedY+.5*a.height);
  run(48);
  assert.ok(!a.mantle.rest);
 }
});

test('overflight high above, small neighbors and a hidden silhouette leave a floater alone',()=>{
 const {a,ctx,run}=floating();
 ctx.birds=[{id:5,x:a.x,y:5,z:a.z,len:.37,wingSpan:1,airborne:true,vx:5},
  {id:6,x:a.x+.12,y:a.y,z:a.z,len:.05},
  {id:7,x:a.x+.12,y:a.y,z:a.z,len:.7,alive:false}];
 run(12);
 assert.equal(a.state,'afloat');
 ctx.land.height=(x)=>x>.2&&x<.9?1.5:-.51;
 ctx.stimuli.setPlayer({x:a.x+1,y:1.94,z:a.z},.02);
 run(12);
 assert.equal(a.state,'afloat');
});

test('the jet returns momentum to the same water mass, including vertical pressure',()=>{
 const {a,ctx,run}=floating(),dt=1/30;
 ctx.stimuli.setPlayer({x:1,y:1.84,z:0},dt);
 const mass=animalMass(a);
 for(let i=0;i<10;i++){
  ctx.exchange=new WaterExchange(ctx,dt);
  const {vx,vy,vz}=a;
  run(1,dt);
  const [c]=ctx.exchange.cells.values();
  close((a.vx-vx)*mass,-c.jx);
  close((a.vy-vy+9.81*dt)*mass,-c.jy);
  close((a.vz-vz)*mass,-c.jz);
 }
 assert.ok(a.y<-.18);
});


function beach(){
 const land=new Wetland(2187,{},null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,articulatedBirds:true,sketchWildlife:true,ecology:eco,joinAnimals:true});
 const wind={speed:2,x:1,z:1};
 sim.spawnSector(0,land,'gulf');
 const tick=(dt=.05)=>sim.step(dt,land,wind,null,eco);
 const a=sim.agents.find(a=>a.speciesId==='checker-curl');
 return {land,sim,wind,tick,eco,a};
}

function resident({sim,a,tick}){
 // Isolate a resident with swimming work to recover and no immediate prey.
 sim.agents=[a];
 a.gait=6.18;a.satiation=.9;
 sim.time=39-((a.id*5.23+18)%39);
 for(let i=0;i<65;i++)tick();
 assert.equal(a.state,'afloat');
}

test('a plunge feeder is limited by gape and must reach the exposed animal with its bill',()=>{
 const q=beach(),{a,sim,land,eco}=q;
 const b=sim.agents.find(b=>b.speciesId==='royal-tern');
 resident(q);
 const ctx={land,ecology:eco,time:sim.time};
 const stock=eco.guilds.checkerCurls;
 assert.ok(canHunt(b,a,eco));
 assert.ok(!canHunt(b,{...a,width:.14},eco));
 const {tip}=billLandmarks(b);
 b.x+=a.x-tip.x;b.y+=a.y-tip.y;b.z+=a.z-tip.z;
 b.y+=.07;
 assert.equal(consumePrey(b,a,.1,ctx),false);
 assert.ok(a.alive&&eco.guilds.checkerCurls===stock);
 b.y-=.07;
 assert.ok(consumePrey(b,a,.1,ctx));
 assert.ok(!a.alive&&eco.guilds.checkerCurls<stock);
});

test('the resident keeps its trim through worker replay, visual detail and save, then dives after release',()=>{
 const q=beach(),{land,sim,eco,wind,tick}=q;
 resident(q);
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 for(let i=0;i<5;i++){
  eco.advanceRealSeconds(.05,land.climate,wind);
  tick();worker.step({...input,dt:.05,tick:i+1});
 }
 const pose=checkpointPose(q.a);
 const live=s=>s.agents.find(a=>a.speciesId===q.a.speciesId&&a.slot===q.a.slot&&a.sectorKey===q.a.sectorKey);
 assert.deepEqual(checkpointPose(live(worker.root.sim)),pose);
 const near=collectFaunaEllipsoids(sim,q.a);
 const far=collectFaunaEllipsoids(sim,{x:q.a.x+21,y:q.a.y,z:q.a.z},68,[],null,null,1,470);
 assert.ok(near.length>far.length);
 assert.deepEqual(checkpointPose(q.a),pose);
 const save=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(save,land,eco);
 const a=live(sim);
 assert.deepEqual(checkpointPose(a),pose);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=new Vector3().copy(a);
 assert.equal(fauna.beginGrab(p,.006),1);
 p.y+=.08;
 fauna.moveGrab(p);
 assert.ok(a.carried);
 fauna.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm&&a.handMemory);
 for(let i=0;i<12;i++)tick();
 assert.ok(a.fear>0&&a.y<-.05&&!a.mantle.rest);
});

test('a saved mid-dive resumes with the same gaze, arm drag and motion',()=>{
 const {a,ctx,run}=floating();
 ctx.stimuli.setPlayer({x:1,y:1.62,z:-.2},1/60);
 run(4);
 const pose=checkpointPose(a),q=shoal();
 restoreCheckpointPose({},q.a,pose);
 assert.notEqual(q.a.mantle,pose.mantle);
 ctx.stimuli.setPlayer(null,1/60);
 q.ctx.time=ctx.time;
 run(12);q.run(12);
 assert.deepEqual(q.a.mantle,a.mantle);
 assert.deepEqual(arm(q.a,3),arm(a,3));
 assert.deepEqual(pupil(q.a,1),pupil(a,1));
 close(q.a.y,a.y);
});


test('a patrolling tern locates the resident through the live neighborhood and the nautilus sounds',()=>{
 const q=beach(),{a,sim,tick}=q;
 const b=sim.agents.find(b=>b.speciesId==='royal-tern');
 resident(q);
 Object.assign(b,{x:a.x+1.1,y:3.34,z:a.z,airborne:true,energy:.16,fear:0,satiation:.04,
  divePhase:'patrol',diveCooldown:0,brood:null,vy:0});
 sim.agents.push(b);
 tick();
 assert.equal(b.preyTarget?.id,a.id);
 assert.equal(b.divePhase,'diving');
 for(let i=0;i<6;i++)tick();
 assert.equal(a.attention?.id,b.id);
 assert.ok(a.alive&&a.y<-.13&&a.state==='jetting away');
});
