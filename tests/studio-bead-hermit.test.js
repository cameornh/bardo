import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {stanceGrip,createCrabRig} from '../src/asset-studio/coastal-kinematics.js';
import {exposure} from '../src/asset-studio/hermit-house.js';
import {seekHouse,releaseShell} from '../src/asset-studio/coastal-hermits.js';
import {growCrab} from '../src/asset-studio/crab-development.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {notice} from '../src/asset-studio/animal-attention.js';

function beach(){
 const land=new Wetland(2187,{dayOfYear:195}),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,ecology:eco});
 sim.spawnSector(0,land,'gulf');
 const beads=sim.agents.filter(a=>a.speciesId==='bead-hermit');
 const a=beads.find(a=>a.lifeStage==='adult');
 const ctx={land,ecology:eco,seaLevel:0,time:0,windSpd:0,windX:0,windZ:0,worldAtShoreFn:worldAtShore};
 const step=()=>{ctx.time+=1/60;updateAgentAI(a,1/60,ctx)};
 return {sim,land,eco,beads,a,ctx,step};
}

test('a tight house stalls the molt until a juvenile reaches a larger empty shell',()=>{
 const {sim,land,eco,ctx}=beach();
 sim.spawnSector(2,land,'gulf');
 const b=sim.agents.find(a=>a.speciesId==='bead-hermit'&&a.sectorIdx===2&&a.slot===4);
 const old=b.hermit.home,life=eco.crabCuticle;
 Object.assign(b.hermit,{progress:1,resting:false,budget:1e6,extension:1});
 b.energy=.95;b.retracted=false;ctx.shelters=sim._shelters;eco.airTempC=25;
 assert.equal(growCrab(b,1,eco,land,0),false);
 const p=seekHouse(b,ctx);
 assert.ok(p&&Math.hypot(b.x-p.x,b.z-p.z)>.5);
 const tick=()=>{ctx.time+=.05;updateAgentAI(b,.05,ctx)};
 for(let i=0;i<3000&&!life.changes;i++)tick();
 assert.equal(life.claimed?.[p.address],true);
 assert.equal(life.empties.at(-1).mass,old.mass);
 assert.ok(Math.hypot(b.x-p.x,b.z-p.z)<.03);
 for(let i=0;i<40;i++)tick();
 const n=life.casts.length;
 b.energy=.95;
 assert.ok(growCrab(b,.1,eco,land,0));
 assert.equal(b.hermit.stage,1);
 assert.equal(b.lifeStage,'juvenile');
 createCrabRig(b,land);
 assert.ok(growCrab(b,150,eco,land,0));
 assert.equal(b.lifeStage,'adult');
 assert.ok(Math.abs(b.sizeScale-1)<1e-9);
 assert.equal(growCrab(b,1e5,eco,land,0),false);
 assert.equal(b.hermit.stage,2);
 assert.equal(life.casts.length,n+2);
 assert.equal(seekHouse(b,ctx),undefined);
 const m=life.empties.length;
 releaseShell(b,[],eco);releaseShell(b,[],eco);
 assert.equal(life.empties.length,m+1);
});

test('settlers need a pair of their own species and a vacant small shell, even away',()=>{
 for(const away of [false,true])for(const control of ['pair','no vacancy','mixed']){
  const {sim,land,eco,beads}=beach();
  const key='gulf:0',rec=sim.sectorRecords.get(key);
  rec.vacantShells=control==='no vacancy'?[]:[.0084];
  rec.nurseries=[];
  const other=sim.agents.find(a=>a.speciesId==='hermit-crab'&&a.lifeStage==='adult'&&a.sex!==beads[0].sex);
  sim.agents=[beads[0],control==='mixed'?other:beads[1]];
  for(const b of sim.agents)Object.assign(b,{energy:1,age:10});
  if(away){
   archiveSector(sim,key);
   sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);sim.agents=[];
  }
  for(let i=0;i<160&&!eco.energyFlow.births;i++){sim.bioHours+=3;sim.exchangeHermits(3)}
  if(away)sim.spawnSector(0,land,'gulf');
  const young=sim.agents.filter(a=>a.speciesId==='bead-hermit'&&a.lifeStage==='juvenile');
  assert.equal(young.length,control==='pair'?1:0,control);
  if(young.length){
   assert.equal(young[0].hermit.stage,0);
   assert.ok(Math.abs(young[0].shellFit-.0084)<1e-10);
   assert.equal(sim.sectorRecords.get(key).vacantShells.length,0);
  }
 }
});

test('tiny hermits walk, attend, use support and withdraw after handling',()=>{
 const {sim,land,eco,beads,a,ctx,step}=beach();
 assert.ok(beads.length>1&&beads.every(b=>b.len>=.009&&b.len<=.012&&b.sizeScale<=1.000001));
 a.hermit.resting=false;a.hermit.budget=12;
 const start=[a.x,a.z];
 for(let i=0;i<120;i++){
  const yaw=a.yaw;
  step();
  assert.ok(Math.abs(Math.atan2(Math.sin(a.yaw-yaw),Math.cos(a.yaw-yaw)))<.3);
 }
 assert.ok(Math.hypot(a.x-start[0],a.z-start[1])>.001);
 assert.ok(stanceGrip(a,land)>0);
 assert.equal(stanceGrip(a,{height:()=>a.bedY-.3}),0);
 notice(a,42,'food',a.x-.05*Math.sin(a.yaw),a.y,a.z+.05*Math.cos(a.yaw),.9,ctx.time,2);
 for(let i=0;i<20;i++)step();
 assert.ok(a.gazeWeight>0&&Math.abs(a.gazeYaw)>.01);
 const pose=structuredClone(a.hermit);
 const camera=smallWildlifeView({agents:[a]},land,a.speciesId,a);
 assert.equal(camera.target[0],a.x);
 assert.equal(camera.target[2],a.z);
 assert.ok(camera.position.every(Number.isFinite));
 const lower=smallWildlifeView({agents:[a]},land,a.speciesId,a,{land:{height:()=>a.bedY-.035}});
 assert.ok(Math.abs(lower.target[1]-(a.bedY-.035+.5*a.hermit.home.len))<1e-8);
 for(const detail of [.1,2])assert.ok(collectFaunaEllipsoids({agents:[a]},null,68,[],null,null,detail).length);
 assert.deepEqual(a.hermit,pose);
 const next=beach().sim;
 next.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 const same=next.agents.find(r=>r.speciesId===a.speciesId&&r.slot===a.slot);
 assert.deepEqual(same.hermit,a.hermit);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=new Vector3(a.x,a.y,a.z);
 assert.equal(fauna.beginGrab(p,.008),1);
 fauna.moveGrab(p.add(new Vector3(.03,.09,0)));
 assert.ok(a.carried&&a.y>a.bedY+.05);
 fauna.endGrab();
 assert.ok(a.releaseAlarm);
 for(let i=0;i<40;i++)step();
 assert.equal(a.state,'shell-retracted');
 assert.ok(a.fear>0);
 assert.equal(exposure(a),0);
 assert.equal(a.speed,0);
});

test('a pre-survey save gains the new cohort once and respects subsequent losses',()=>{
 const {sim,land,eco,beads}=beach();
 const snap=sim.populationSnapshot(),record=snap.active.find(([key])=>key==='gulf:0')[1];
 delete record.hermitSpecies;
 record.rows=record.rows.filter(row=>row[0]!=='bead-hermit');
 record.vacantShells=[];
 const census=()=>sim.agents.filter(a=>a.speciesId==='bead-hermit');
 sim.restorePopulation(snap,land,eco);
 assert.equal(census().length,beads.length);
 const shells=sim.sectorRecords.get('gulf:0').vacantShells;
 assert.ok(shells.length>0);
 const homes=census().map(b=>[b.slot,b.hermit.home.mass,b.hermit.stage]);
 archiveSector(sim,'gulf:0');
 sim.agents=[];sim.sectorRecords.delete('gulf:0');sim.loadedSectors.delete('gulf:0');
 land.climate.seaLevelOffset=.35;
 sim.spawnSector(0,land,'gulf');
 assert.deepEqual(census().map(b=>[b.slot,b.hermit.home.mass,b.hermit.stage]),homes);
 assert.deepEqual(sim.sectorRecords.get('gulf:0').vacantShells,shells);
 sim.agents=sim.agents.filter(a=>a.speciesId!=='bead-hermit');
 sim.restorePopulation(sim.populationSnapshot(),land,eco);
 assert.equal(census().length,0);
});
