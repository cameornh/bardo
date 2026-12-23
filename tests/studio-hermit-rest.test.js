import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {restBout,shellProtection} from '../src/asset-studio/coastal-hermits.js';
import {exposure,housePose,whorls,spiralHouse} from '../src/asset-studio/hermit-house.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {growCrab} from '../src/asset-studio/crab-development.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';

function coast(){
 const land=new Wetland(2187,{dayOfYear:195}),sim=new CoastalFaunaSim(2187);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 ecology.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,land,ecology});
 sim.spawnSector(0,land,'gulf');
 const ctx={land,ecology,time:0,seaLevel:0,windSpd:0,windX:0,windZ:0,worldAtShoreFn:worldAtShore};
 return {sim,land,ecology,ctx};
}

test('rest bouts are asynchronous, mostly withdrawn, and respond to light, tide and feeding opportunity',()=>{
 const {sim,land}=coast();
 for(let i=1;i<5;i++)for(const band of ['gulf','bay'])sim.spawnSector(i,land,band);
 const hermits=sim.agents.filter(a=>a.hermit);
 const quiet=hermits.filter(a=>a.retracted);
 assert.ok(quiet.length>hermits.length*.6&&quiet.length<hermits.length);
 assert.ok(quiet.every(a=>exposure(a)===0&&a.speed===0));
 function fraction(solarHour,energy,level,food=0){
  const shore={climate:{solarHour}};
  let still=0;
  for(const {slot,len,sectorIdx} of hermits){
   const a={hermit:{},len,sectorIdx,slot,energy,satiation:.5,bedY:.08};
   for(let j=0;j<1200;j++)still+=+restBout(a,.1,shore,food,false,level);
  }
  return still/(hermits.length*1200);
 }
 const day=fraction(12,.87,0),night=fraction(23,.87,0);
 assert.ok(day>.8&&day<.98&&night>.45&&night<day-.22);
 assert.ok(fraction(12,.87,.2)<day);
 assert.ok(fraction(12,.46,0)<day);
 assert.ok(fraction(12,.46,0,1)<fraction(12,.46,0));
 assert.equal(fraction(12,.87,0,1),day);
});

test('a resting crab stays put, gradually opens before walking, and draws back faster under threat',()=>{
 const {sim,land,ctx}=coast();
 const a=sim.agents.find(b=>b.hermit?.home.spiral&&b.retracted);
 const single={...sim,agents:[a],sectorRecords:new Map(),carcasses:[]};
 const count=()=>envelope(a,dimensions(a),land).length;
 const tick=()=>{ctx.time+=.05;updateAgentAI(a,.05,ctx);};
 const {x,z}=a;
 a.hermit.budget=1;
 for(let i=0;i<20;i++)tick();
 assert.equal(a.state,'shell-retracted');
 assert.deepEqual([a.x,a.z],[x,z]);
 assert.equal(count(),2);
 assert.equal(collectFaunaEllipsoids(single,a).length,2);
 assert.ok(shellProtection(a)>.9);
 const low=housePose(a)[1];
 a.hermit.budget=.00001;
 tick();
 assert.ok(exposure(a)>0&&exposure(a)<.1);
 assert.deepEqual([a.x,a.z],[x,z]);
 const before=structuredClone(a.hermit);
 const visible=collectFaunaEllipsoids(single,a);
 collectFaunaEllipsoids(single,{x:x+8,y:1,z},68,[],null,null,1,320);
 assert.deepEqual(a.hermit,before);
 assert.ok(visible.length>2&&count()>2);
 let open=1;
 while(exposure(a)<1&&open<45){
  const prior=exposure(a);
  tick();open++;
  assert.ok(exposure(a)>=prior&&exposure(a)-prior<.15);
 }
 assert.ok(Math.hypot(a.x-x,a.z-z)>0);
 assert.equal(exposure(a),1);
 assert.equal(shellProtection(a),0);
 assert.ok(housePose(a)[1]>low);
 a.fear=1;
 let close=0;
 while(exposure(a)>0&&close<open){tick();close++;}
 assert.ok(close>1&&close<open);
 assert.equal(count(),2);
 assert.equal(a.speed,0);
});

test('the shell, rest clock and partial pose survive a save and a change of rendering detail',()=>{
 const {sim,land,ctx}=coast();
 const a=sim.agents.find(b=>b.hermit?.home.spiral&&b.retracted);
 a.hermit.budget=.00001;
 updateAgentAI(a,.05,ctx);
 const pose=structuredClone(a.hermit);
 assert.ok(pose.extension>0&&pose.extension<1);
 const next=coast();
 next.sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,next.ecology);
 const revived=next.sim.agents.find(b=>b.hermit&&b.slot===a.slot);
 assert.deepEqual(revived.hermit,pose);
 assert.deepEqual(housePose(revived),housePose(a));
});

test('a quiet molt still needs space and reserves, and a new cuticle stays protected',()=>{
 const {sim,ecology,land,ctx}=coast();
 const a=sim.agents.find(b=>b.hermit?.home.spiral&&b.retracted&&b.len*b.sizeScale<.056);
 Object.assign(a,{energy:1,softHours:0,fear:0});
 a.hermit.progress=1;
 ecology.airTempC=25;
 assert.equal(growCrab(a,1,ecology,land,0),false);
 a.hermit.home=spiralHouse(.062);
 a.shellFit=a.hermit.home.fit;
 const shell=structuredClone(a.hermit.home);
 assert.ok(growCrab(a,1,ecology,land,0));
 a.hermit.resting=false;
 updateAgentAI(a,.05,ctx);
 assert.ok(a.softHours>0&&a.retracted);
 assert.deepEqual(a.hermit.home,shell);
 const [small,medium,large]=[.023,.043,.062].map(d=>whorls(d)[0]).map(([,l,w])=>w/l);
 assert.ok(small>medium&&medium>large);
});

test('daylight changes the foraging clock without removing inactive shells',()=>{
 const {sim,land,ecology}=coast();
 const housed=sim.agents.filter(a=>a.hermit);
 for(const solarHour of [12,23]){
  land.climate.solarHour=solarHour;
  sim.step(.05,land,null,null,ecology);
  assert.ok(housed.every(a=>a.emerged));
  assert.ok(housed.some(a=>a.retracted));
 }
});

test('substeps do not resample a rest bout',()=>{
 const run=dt=>{
  const a={len:.03,slot:1,sectorIdx:2,energy:.7,satiation:.3,hermit:{}};
  for(let i=0;i<300/dt;i++)restBout(a,dt,{climate:{solarHour:19}});
  return a.hermit;
 };
 const a=run(.125),b=run(.03125);
 assert.equal(a.resting,b.resting);
 assert.equal(a.stream,b.stream);
 assert.ok(Math.abs(a.budget-b.budget)<1e-9);
});

test('the same colony spends more time fully inside its shells by day',t=>{
 function observe(solarHour){
  const {sim,land,ctx}=coast();
  for(let i=1;i<5;i++)for(const band of ['gulf','bay'])sim.spawnSector(i,land,band);
  land.climate.solarHour=solarHour;
  const animals=sim.agents.filter(a=>a.hermit);
  let closed=0,total=0;
  for(let tick=0;tick<1400;tick++){
   ctx.time+=.1;
   for(const a of animals){
    updateAgentAI(a,.1,ctx);
    if(tick<200)continue;
    total++;
    if(exposure(a)===0)closed++;
   }
  }
  t.diagnostic(`${animals.length} crabs at solar hour ${solarHour} fully withdrawn for ${(100*closed/total).toFixed(1)}% of sampled time`);
  return closed/total;
 }
 const day=observe(12),night=observe(23);
 assert.ok(day>.5&&day<1&&night>0&&night<day);
});
