import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {stepBird,beginBird,finishBird,initBird,sampleBird} from '../src/asset-studio/shorebird-motion.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {shorebirdForms} from '../src/asset-studio/shorebird-form.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {advanceGaze,notice} from '../src/asset-studio/animal-attention.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
const flat={height:()=>0};
function bird(id='sanderling',L=.19,z=0){
 const a={x:0,y:.36*L,z,yaw:0,speciesId:id,len:L,height:.30*L,width:L*.28,wingSpan:2.2*L,bedY:0};
 createBipedRig(a,flat);initBird(a);return a;
}
const action={speed:.27,heading:0},still={heading:0,speed:0},lift={heading:0,speed:2,vy:1,flight:true};
function move(a,order,n=30,ctx={land:flat},rate=30){
 for(let i=0;i<n;i++)stepBird(a,1/rate,ctx,order);
 return a;
}
const box=(y,hy=.01)=>({x:0,y,z:0,hx:.48,hy,hz:.46,id:1,handle:2,
 axes:[1,0,0,0,1,0,0,0,1],g:{box:[.48,hy,.46]}});
function beach(){
const land=new Wetland(2187,{},null,1,initialRunup);
const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
eco.reset(2187,land.climate);
const sim=Object.assign(new CoastalFaunaSim(2187),{smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,articulatedBirds:true,sketchWildlife:true,ecology:eco,joinAnimals:true});
const wind={speed:2,x:1,z:1};
sim.spawnSector(0,land,'gulf');
const tick=(dt=.05)=>sim.step(dt,land,wind,null,eco);
const birds=()=>sim.agents.filter(a=>a.bipedRig);
 return {land,sim,wind,tick,eco,birds};
}
test('all five bodies turn from traction, retain loaded footfalls and come to rest',()=>{
 for(const id of Object.keys(shorebirdForms)){
  const L=id==='sanderling'||id==='wilsons-plover'?.19:.41;
  const a=bird(id,L),slick=bird(id,L);
  move(a,still,15);
  const old=a.bipedRig.motion.feet[0].x;
  move(a,{...action,speed:.04},1);
  assert.equal(a.bipedRig.motion.feet[0].x,old);
  move(a,action);
  assert.ok(a.x>.18,id);
  let change=0;
  for(let i=0;i<50;i++){
   const before=a.yaw;
   move(a,{heading:1.5,speed:.2},1);
   change=Math.max(change,Math.abs(a.yaw-before));
  }
  assert.ok(change<.44&&a.z>.13&&Math.abs(a.yaw-1.5)<.08,id);
  move(a,{heading:1.5,speed:0});
  assert.ok(a.speed<.01&&a.bipedRig.supportCount>0,id);
  move(slick,{heading:1.5,speed:.2},60,{land:{...flat,frictionAt:()=>0}});
  assert.equal(slick.yaw,0);assert.equal(slick.x,0);
  assert.ok(slick.bipedRig.motion.feet.some(f=>f.slip>0));
 }
});
test('contact time steps converge and an intended heading cannot snap the entire body',()=>{
 const path=rate=>{
  const a=move(bird(),action,rate,undefined,rate);
  move(a,{heading:1.5,speed:.27},rate*2,undefined,rate);
  return a;
 };
 const a=path(15),b=path(60);
 assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.025);
 const start=a.yaw;
 beginBird(a);a.yaw=-1.5;a.x+=5;a.vx=0;a.vz=-.25;finishBird(a,1/30,{land:flat});
 assert.ok(a.x<1&&Math.abs(a.yaw-start)<.4);
 const before=structuredClone(a),v=sampleBird(a,.5);
 assert.equal(v.bipedRig.legs[0].footX,(a.bipedRig.legs[0].footX+a.bipedRig.motion.previous.legs[0].footX)/2);
 assert.deepEqual(a,before);
 stepBird(a,0,{land:flat},lift);
 assert.deepEqual(a,before);
 const pose=checkpointPose(a),copy=bird();
 restoreCheckpointPose({},copy,pose);
 move(a,action);move(copy,action);
 assert.deepEqual(a.bipedRig,copy.bipedRig);
 assert.notDeepEqual(a.bipedRig,pose.bipedRig);
});
test('a shifting support takes the opposing impulse and a lost one removes ground control',()=>{
 const a=bird(),support=box(-.01);
 const ctx={land:{height:()=>-.5},physics:{animalLoads:[]}};
 setBarriers(ctx.land,{version:1,parts:[support]});
 move(a,still,8,ctx);
 const f=a.bipedRig.motion.feet[0],x=f.x;
 assert.ok(f.anchor);
 support.x+=.004;
 move(a,still,1,ctx);
 assert.ok(Math.abs(f.x-x-.004)<1e-6&&a.vx>0);
 const J=ctx.physics.animalLoads.reduce((s,p)=>s+p.impulse.x,0);
 assert.ok(Math.abs(J+animalMass(a)*a.vx)<1e-7);
 setBarriers(ctx.land,{version:2,parts:[]});
 const y=a.y;
 move(a,still,3,ctx);
 assert.ok(a.y<y-.01&&a.bipedRig.supportCount===0);
});
test('wing loading, flight feather growth, a roof and atmosphere limit takeoff, then feet regain support',()=>{
 for(const id of Object.keys(shorebirdForms)){
  const a=bird(id,id==='sanderling'||id==='wilsons-plover'?.19:.41);
  const down=structuredClone(a),noAir=structuredClone(a),caged=structuredClone(a);
  down.plumageAge=3;
  const land={...flat};
  setBarriers(land,{version:1,parts:[box(a.y+.26*a.len)]});
  move(a,lift);move(noAir,lift,30,{land:flat,airDensity:0});move(down,lift);move(caged,{...lift,speed:0},30,{land});
  assert.ok(a.airborne&&a.y>.68&&a.bipedRig.spread>.9,id);
  assert.ok(noAir.y<.20&&down.y<.20&&caged.y<.20,id);
  assert.equal(noAir.bipedRig.motion.lift,0);
  assert.equal(down.bipedRig.motion.lift,0);
  move(a,still,74);
  assert.ok(!a.airborne&&a.bipedRig.spread<.05&&a.bipedRig.supportCount>0);
 }
});
test('an afloat gull paddles against finite water and drifts with reversing flow',()=>{
 for(const sign of [-1,1]){
  const a=bird('laughing-gull',.39);
  const ctx={land:flat,seaLevel:.32,flow:{x:.24*sign,z:0},physics:{animalLoads:[]}};
  for(let i=0;i<50;i++){
   ctx.exchange=new WaterExchange(ctx,1/30);
   move(a,still,1,ctx);
   ctx.exchange.finish();
  }
  const loads=ctx.physics.animalLoads;
  assert.ok(a.x*sign>.11&&a.bipedRig.motion.paddling>.1);
  assert.ok(Math.abs(loads.reduce((s,l)=>s+l.jx,0)+animalMass(a)*a.vx)<1e-7);
  const prev=a.bipedRig.motion.stroke;
  move(a,action,20,ctx);
  assert.ok(a.bipedRig.motion.stroke>prev);
 }
});
test('a power stroke crossing a cell edge loads the water at the web',()=>{
 const a=bird('laughing-gull',.39,.0625);
 const ctx={land:flat,seaLevel:.32,physics:{animalLoads:[]}};
 move(a,still,30,ctx);
 ctx.exchange=new WaterExchange(ctx,1/30);
 const initial=a.vx;
 move(a,action,1,ctx);
 ctx.exchange.finish();
 const loads=ctx.physics.animalLoads;
 assert.ok(loads.some(l=>l.z<.0625&&l.jx)&&loads.some(l=>l.z>=.0625&&l.jx));
 assert.ok(Math.abs(loads.reduce((s,l)=>s+l.jx,0)+animalMass(a)*(a.vx-initial))<1e-8);
});
test('attention moves the eye before the stance and the lowered bill reaches the bed',()=>{
 for(const id of Object.keys(shorebirdForms)){
  const a=move(bird(id,id==='wilsons-plover'||id==='sanderling'?.19:.41),still);
  notice(a,17,'prey',a.x+.2,0,a.z+.2,1,0,2);
  for(let i=0;i<6;i++)advanceGaze(a,1/30,i/30);
  assert.ok(billLandmarks(a).eye.z>0&&Math.abs(a.yaw)<.02,id);
  const y=billLandmarks(a).tip.y;
  move(a,{...still,probing:true});
  const tip=billLandmarks(a).tip;
  assert.ok(tip.y<y&&Math.abs(tip.y)<.04*a.len,id+' '+tip.y);
  a.bedY=-10;
  assert.ok(billLandmarks(a).tip.y>a.y-a.len,id);
 }
});
test('a long bill takes prey at the visible tip, never at a predicted pose',()=>{
 const a=bird('american-oystercatcher',.43);
 Object.assign(a,{guild:'oystercatchers',sizeScale:1,energy:.4});
 move(a,{...still,probing:true});
 const ctx={land:flat,seaLevel:-1};
 const prey={...billLandmarks(a).tip,guild:'coquinaClams',width:.011,alive:true};
 beginBird(a);
 a.x+=.1;
 assert.equal(consumePrey(a,{...prey,x:prey.x+.1},.2,ctx),false);
 assert.equal(consumePrey(a,prey,.2,ctx),true);
 assert.equal(prey.alive,false);
});

test('resident grips move the solved stance, release starts evasion and worker replay matches',()=>{
 const {land,sim,eco,birds,tick,wind}=beach();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 const poses=s=>s.agents.filter(b=>b.bipedRig).map(b=>[b.speciesId,b.x,b.y,b.z,b.yaw,b.bipedRig.motion.rate,b.bipedRig.spread,...b.bipedRig.legs.map(l=>l.footX)]).sort();
 for(let i=0;i<5;i++){
  eco.advanceRealSeconds(.05,land.climate,wind);
  tick();worker.step({...input,dt:.05,tick:i+1});
 }
 assert.deepEqual(poses(sim),poses(worker.root.sim));
 const active=poses(sim),save=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(save,land,eco);
 assert.deepEqual(poses(sim),active);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const a=birds().find(b=>b.speciesId==='wilsons-plover');
 assert.ok(a);
 const p=new Vector3().copy(a);
 assert.equal(fauna.beginGrab(p,.006),1);
 const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
 p.y+=.3;
 for(let i=0;i<12;i++){
  grip.struggle(new Vector3(0,9.81,0),{position:p,velocity:new Vector3()},1/60);
  fauna.moveGrab(p);
 }
 const rig=a.bipedRig;
 assert.ok(a.carried&&rig.supportCount===0&&Math.abs(rig.legs[0].hipY-a.y)<.1);
 release();fauna.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm&&a.handMemory);
 const from=new Vector3().copy(a);
 for(let i=0;i<10;i++)tick();
 assert.ok(a.fear>0&&from.distanceTo(a)>.04);
});
