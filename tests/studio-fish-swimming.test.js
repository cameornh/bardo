import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {FishNeighborhood, pitchFishLobes} from '../src/asset-studio/fish-swimming.js';
import {wildlifeView,smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

const fish = (id,x,y,z) => ({id, speciesId:'baitfish', x,y,z, yaw:0, len:.07, vx:.4});

test('fish space themselves in three dimensions and only follow a recent local escape',()=>{
 const group = new FishNeighborhood(), a = fish(1,-.02,-1,0), b = fish(2,.02,-.95,0);
 b.podId=2; b.fishAlarmAt=3; b.escapeX=-1; b.escapeZ=0;
 group.add(a); group.add(b);
 let view=group.observe(a,3);
 assert.ok(view.x<0 && view.y<0 && view.pace<0,'brake and slip below the neighbor ahead');
 assert.equal(view.alarmAt,-Infinity,'reaction takes time');
 b.y=5; b.fishAlarmAt=-Infinity;
 assert.equal(group.observe(a,3.1).alarmAt,3,'read prior-step motion across the cell and pod boundary');
 assert.equal(group.observe(a,4).alarmAt,-Infinity,'old alarms expire');
 group.clear(); group.add(b);
 assert.equal(group.observe(a,4).nearest.length,0,'fish several metres overhead are out of range');
 b.y=-.6;b.x=.85;
 group.clear();group.add(b);
 view=group.observe(a,5);
 assert.ok(view.x>0 && view.y>0 && view.pace>0,'accelerate and ascend to regain contact');
});

test('gentle ripples attract inspection, an impact triggers a single fast escape followed by regrouping',()=>{
 const sim=new CoastalFaunaSim(2187),land=new Wetland(2187);
 sim.spawn(land);
 const a=sim.agents.find(f=>f.speciesId==='baitfish');
 // Run the real fauna step with an isolated resident to control the stimulus.
 sim.agents=[a]; a.rank=.1;a.fear=0;a.panicTimer=0;
 const wind={speed:2}, sea={seaLevel:0,height:()=>0};
 const step=(n)=>{for(let i=0;i<n;i++)sim.step(1/30,land,wind,sea);};
 sim.emitStimulus(a.x+.45,a.y+.08,a.z,'splash',.17,2,0,0,0,.4,'gentle');
 step(1); assert.equal(a.state,'investigating');
 step(18); assert.equal(a.state,'investigating','interest outlasts the ripple');
 const before=a.y;
 sim.emitStimulus(a.x+.28,a.y+.08,a.z,'splash',1.25,3,0,0,0,.9,'impact');
 step(1); const burstAt=a.lastFastStart;
 assert.ok(Number.isFinite(burstAt) && a.cStartTimer>0);
 let topSpeed=0;
 for(let i=0;i<30;i++){step(1);topSpeed=Math.max(topSpeed,a.speed);assert.ok(a.y>land.height(a.x,a.z)&&a.y<0);}
 assert.ok(topSpeed>1 && a.y<before-.035,`burst speed ${topSpeed}, dive ${before-a.y}`);
 assert.equal(a.lastFastStart,burstAt,'one impact cannot repeatedly retrigger the fast start');
 step(65);assert.equal(a.state,'schooling');assert.ok(a.speed<.65);
});

test('the school viewpoint frames a group of residents, and pitched fish point their fins and body along the same trajectory',()=>{
 for(const seed of [2187,43,1901]){
  const land=new Wetland(seed), sim=new CoastalFaunaSim(seed);
  sim.spawn(land);
  const v=wildlifeView(sim.agents,land,land.transectViewpoints().nearshore,true,true);
  const peers=sim.agents.filter(a=>a.emerged && a.speciesId==='baitfish' && Math.hypot(a.x-v.target[0],a.y-v.target[1],a.z-v.target[2])<1.65);
  assert.ok(peers.length>=3,'frame multiple fish at natural scale');
  assert.ok(v.position[1]<0 && v.position[1]>land.height(v.position[0],v.position[2]));
 }
 const poses=[1,-1].map(x=>({cx:x,cy:0,cz:0,ax:1,ay:0,az:0,sx:0,sy:0,sz:1}));
 pitchFishLobes(poses,0,{x:0,y:0,z:0,yaw:0,pitch:-.45});
 assert.ok(poses[0].cy>.4 && poses[1].cy<-.4);
 assert.ok(Math.abs(Math.hypot(poses[0].ax,poses[0].ay)-1)<1e-10);
});

test('pompano pursue prey at its actual depth and can only capture it on contact',()=>{
 const sim=new CoastalFaunaSim(2187), land=new Wetland(2187);
 sim.spawn(land);
 const hunter=sim.agents.find(a=>a.speciesId==='pompano'), prey=sim.agents.find(a=>a.speciesId==='baitfish');
 sim.agents=[hunter,prey];
 const wind={speed:2}, sea={seaLevel:0,height:()=>0};
 hunter.rank=prey.rank=.01; hunter.satiation=.05; hunter.energy=.4;
 prey.x=hunter.x; prey.z=hunter.z;
 const bed=land.height(hunter.x,hunter.z);
 hunter.y=bed+.09; prey.y=-.09;
 assert.ok(prey.y-hunter.y>.25);
 sim.step(.03,land,wind,sea);
 assert.equal(prey.alive,true,'overlapping from above is insufficient for capture');
 assert.equal(hunter.state,'hunting');
 assert.ok(hunter.vy>0,'hunter climbs toward prey');
 prey.x=hunter.x+.03; prey.z=hunter.z; prey.y=hunter.y+.02;
 sim.step(.03,land,wind,sea);
 assert.equal(prey.alive,false);
});

test('a startled school expands, dives, and recovers its spacing',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 const leader=sim.agents.find(a=>a.speciesId==='baitfish');
 const school=sim.agents.filter(a=>a.speciesId==='baitfish' && a.podObj===leader.podObj);
 sim.agents=[...school];
 const step=n=>{for(let i=0;i<n;i++)sim.step(1/30,land,{speed:2},{seaLevel:0,height:()=>0});};
 const mean=f=>school.reduce((sum,a)=>sum+f(a),0)/school.length;
 const spacing=()=>mean(a=>Math.min(...school.filter(b=>a!==b).map(b=>Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z))));
 step(130);
 const cruise=mean(a=>a.speed), initialY=mean(a=>a.y), initialSpacing=spacing();
 sim.emitStimulus(leader.x+.3,leader.y+.1,leader.z,'splash',1.3,1.05,0,0,0,.45,'impact');
 step(8);assert.ok(mean(a=>a.speed)>cruise*1.5);
 step(17);
 const spread=spacing();
 assert.ok(spread>initialSpacing*1.1 && mean(a=>a.y)<initialY-.08);
 step(100);
 assert.ok(spacing()<spread*.9 && Math.abs(mean(a=>a.speed)-cruise)<.15);
});

test('surf schools track a rising tide while offshore schools remain and close views use existing animals',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 const pods=[...new Set(sim.agents.filter(a=>a.speciesId==='baitfish').map(a=>a.podObj))];
 const surf=pods.filter(p=>p.inSurf);
 assert.ok(surf.length && pods.some(p=>!p.inSurf && p.centerD<=-10));
 const before=surf.map(p=>p.centerD);
 for(const key of ['minnows','gnats','drifters']){
  const v=smallWildlifeView(sim,land,key,{x:0,z:0});
  assert.ok(v && [...v.position,...v.target].every(Number.isFinite),key);
 }
 sim.agents=sim.agents.filter(a=>a.speciesId==='baitfish');
 for(let i=0;i<40;i++)sim.step(.05,land,{speed:2},{seaLevel:.2,height:()=>.2});
 assert.ok(surf.filter((p,i)=>p.centerD>before[i]+.5).length>surf.length/2);
});

test('juvenile pompano favor an accessible mole crab over nearby baitfish',()=>{
 const sim=new CoastalFaunaSim(2187),land=new Wetland(2187);
 sim.spawn(land);
 const [hunter,bait,crab]=['pompano','baitfish','mole-crab'].map(id=>sim.agents.find(a=>a.speciesId===id));
 sim.agents=[hunter,bait,crab];
 hunter.rank=.01; hunter.satiation=.05; hunter.energy=.4;
 hunter.y=land.height(hunter.x,hunter.z)+.09;
 for(const prey of [bait,crab])Object.assign(prey,{rank:.01,x:hunter.x+.14,y:hunter.y,z:hunter.z,visibility:1});
 sim.step(.01,land,{speed:2},{seaLevel:0,height:()=>0});
 assert.equal(crab.alive,false);
 assert.equal(bait.alive,true);
});
