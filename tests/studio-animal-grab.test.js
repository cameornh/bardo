import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {stepInsects} from '../src/asset-studio/coastal-insects.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {REGIONAL_FAUNA,CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {stepVisitors,stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {groups} from '../src/asset-studio/island-shore/animal-contact.js';
import {stepEscape,startEscape,advanceSculpts} from '../src/asset-studio/island-shore/release-response.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {growCoastalFaunaAsset,installCoastalFaunaMaterials} from '../src/asset-studio/coastal-fauna-assets.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {physicalGrip,advancePhysicalGrip} from '../src/asset-studio/physical-hand.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {heldMass} from '../src/asset-studio/sound-work.js';

function view(sim){
 return Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
}
function grab(fauna,point){
 assert.equal(fauna.beginGrab(point,.08),1);
 const mass=heldMass(null,null,{fauna},1000);
 assert.ok(Number.isFinite(mass)&&mass>0);
 const grip={mass},release=struggle(grip,fauna.hand);
 return {mass,step(p){
  const force=new Vector3(60,9.81,0);
  grip.struggle(force,{velocity:new Vector3()},1/60);
  fauna.moveGrab(p);
  return force;
 },drop(){release();fauna.endGrab();}};
}

test('live hand carries the entire articulated pose and releases each mobile shoreline form',t=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),sim=new CoastalFaunaSim(2187),forms=new Map();
 sim.spectralWildlife=true;
 for(let i=-12;i<12;i++)for(const band of ['gulf','bay']){
  sim.spawnSector(i,land,band);
  const sector=sim.sectorRecords.get(band+':'+i);
  for(const group of groups)for(const a of sector?.[group]??[])forms.set(a.kind??a.speciesId,{a,group});
 }
 for(const a of sim.agents)forms.set(a.speciesId,{a});
 for(const {id} of REGIONAL_FAUNA)assert.ok(forms.has(id),id);
 const p=new Vector3(1,1,1),goal=new Vector3(3,4,-2);
 const world=new CoastalFaunaSim(2187),fauna=view(world);
 world.land={height:()=>0,climate:land.climate};
 const ecology=new CoastalEcologySim();
 ecology.reset(2187,land.climate);
 for(const [id,{a,group}] of forms){
  Object.assign(a,{x:p.x,y:p.y,z:p.z,bed:0,bedY:0,yaw:0,phase:.3,emerged:true,alive:true,present:true,
   visibility:1,presence:1,carried:false,burrowX:undefined,onPerch:false});
  if(!group)world._initAgentRig(a,world.land);
  world.agents=group?[]:[a];
  world.sectorRecords=new Map([['gulf:0',group?{[group]:[a]}:{}]]);
  const hand=grab(fauna,p);
  const passive=['sea-nettle','moon-jelly','portuguese-man-o-war'].includes(id);
  let first,animated=false;
  for(let k=0;k<15;k++){
   const force=hand.step(goal);
   assert.ok(passive?force.x===60:force.x<60,id+' resistance');
   if(k!==0&&k!==5&&k!==14)continue;
   const rows=collectFaunaEllipsoids(world,goal,68,[]);
   assert.ok(rows.length,id);
   for(const e of rows){
    const d=Math.hypot(e.cx-a.x,e.cy-a.y,e.cz-a.z);
    assert.ok(Number.isFinite(d)&&d<2.3,id+' detached primitive '+d);
   }
   const points=rows.map(e=>[e.cx-a.x,e.cy-a.y,e.cz-a.z]);
   if(!first)first=points;
   else if(points.some((coords,i)=>coords.some((v,j)=>Math.abs(v-first[i]?.[j])>1e-5)))animated=true;
  }
  assert.ok(a.carried&&Math.abs(a.y-goal.y)<.1,id);
  if(!passive)assert.equal(a.fear,1,id);
  if(a.fishSpine||a.bipedRig||a.crabRig||a.lizardSpine||a.rayRig)assert.ok(animated,id+' pose');
  if(a.bipedRig&&!a.downy)assert.ok(a.airborne,id);
  if(group==='squid'||group==='mackerel')stepGulfHunters([a],.1,{});
  if(group==='visitors')stepVisitors([a],.1,{});
  hand.drop();
  assert.ok(!a.carried&&!fauna.hand&&!world.handSectors,id);
  if(passive){
   assert.ok(!a.releaseAlarm,id);
   assert.equal(!!a.pulseTime,id!=='portuguese-man-o-war',id);
   continue;
  }
  assert.ok(a.vx<0&&a.alertStage===2&&a.releaseAlarm,id);
  if(group){
   const dune=group==='duneSites',insect=group==='callSites',x=a.x,y=insect?.28:.15;
   a.y=y;
   const ctx={land:world.land,seaLevel:dune||insect?-1:4,stimuli:{player:null,senseThreat:()=>null},bioHours:4,
    foodSector:'gulf:0',windSpeed:1,time:0,ecology:dune||insect?ecology:null};
   function advance(){
    ctx.time+=1/30;
    if(dune)stepDuneSites([a],1/30,ctx);
    else if(insect)stepInsects([a],1/30,ctx);
    else if(group==='visitors')stepVisitors([a],1/30,ctx);
    else stepGulfHunters([a],1/30,ctx);
   }
   for(let i=0;i<24;i++)advance();
   assert.ok(a.releaseAlarm&&a.fear>.8,id+' stays alarmed');
   if(id==='marsh-conehead')assert.ok(a.y<y&&a.alarm>0,id+' retreats down stem');
   else assert.ok(a.x<x-.01,id+' moves away '+(x-a.x));
   for(let i=0;i<75;i++)advance();
   assert.ok(!a.releaseAlarm&&!a.stateLabel,id+' returns to its own routine');
   continue;
  }
  const {bird,swim,duration}=a.releaseAlarm,x=a.x;
  const ctx={land:world.land,time:0,seaLevel:swim?2:-1};
  a.y=swim?1.9:a.height*.52;
  for(let i=0;i<30;i++)stepEscape(a,1/30,{...ctx,time:i/30});
  assert.ok(a.fear>.65&&a.alertStage===2,id+' stays alarmed');
  assert.ok(Number.isFinite(a.y+a.z+a.yaw),id);
  if(bird)assert.ok(a.airborne&&a.y>1&&x-a.x>3,id+' takes flight');
  else if(['coquina-clam','mole-crab'].includes(id))assert.ok(a.y<0&&a.burrowDepth>0,id);
  else if(id==='marsh-periwinkle')assert.ok(a.retracted,id);
  else assert.ok(x-a.x>.02,id+' moves away');
  if(swim)assert.ok(a.y<1.85&&a.y>0,id+' dives');
  for(let i=30;i<duration*30+2;i++)stepEscape(a,1/30,{...ctx,time:i/30});
  assert.ok(!a.releaseAlarm&&a.fear<.3&&!a.alertStage,id+' calms down');
 }
 assert.ok(forms.size>=43);
 t.diagnostic(forms.size+' mobile and drifting forms');
});

test('a fleeing fish turns along the waterline instead of charging onto dry sand',()=>{
 const a={x:0,y:-.2,z:0,yaw:0,speciesId:'pinfish',height:.04,len:.12};
 startEscape(a,0);
 const ctx={land:{height:x=>x>.15?.2:-.6},seaLevel:0,time:0};
 for(let i=0;i<30;i++)stepEscape(a,1/30,ctx);
 assert.ok(a.x<.15&&Math.abs(a.z)>.35&&a.y<0);
});

test('a high drop delays the dash until the animal lands',()=>{
 const a={x:0,y:3,z:0,yaw:0,speciesId:'ghost-crab',height:.04,len:.06};
 startEscape(a,0);
 const ctx={land:{height:()=>0},seaLevel:-1,time:0};
 for(let i=0;i<12;i++)stepEscape(a,1/30,ctx);
 assert.ok(a.y>1&&a.y<3&&a.x===0&&a.state==='falling');
 for(let i=0;i<24;i++)stepEscape(a,1/30,ctx);
 assert.ok(a.y<.04&&a.x>.4&&a.fear===1);
});

test('a chick runs, and a second grab replaces the escape direction and duration',()=>{
 const a={x:0,y:.02,z:0,yaw:0,speciesId:'laughing-gull',downy:true,len:.08,height:.04};
 const ctx={land:{height:()=>0},seaLevel:-1,time:0};
 startEscape(a,0,{x:2,z:0});
 for(let i=0;i<25;i++)stepEscape(a,.04,ctx);
 assert.ok(a.x<-.5&&!a.airborne&&a.y<.03);
 const release=struggle({mass:1},[{animal:a,offset:new Vector3()}],null,{x:-2,z:0});
 assert.ok(!a.releaseAlarm);
 release();
 assert.equal(a.releaseAlarm.left,a.releaseAlarm.duration);
 stepEscape(a,.04,ctx);
 assert.ok(a.vx>0&&!a.airborne);
});

test('an aimed wing is selectable without also collecting a nearby bird outside the hand',()=>{
 const bird={speciesId:'laughing-gull',x:0,y:1,z:0,emerged:true,visibility:1,len:.35,width:.18};
 const other={...bird,x:.08},p=new Vector3(.4,1,0);
 const fauna=view({agents:[bird,other],sectorRecords:new Map()});
 assert.equal(fauna.beginGrab(p,.04),0);
 assert.equal(fauna.beginGrab(p,.04,bird),1);
 assert.equal(fauna.hand[0].animal,bird);
 assert.ok(!other.carried);
 fauna.endGrab();
});

test('an empty grab leaves the wildlife worker running and mixed grabs ignore absent residents',()=>{
 let syncs=0;
 const mouse={kind:'mice',present:true,x:0,y:.1,z:0,size:.09,yaw:0};
 const hidden={...mouse,present:false},empty={speciesId:'brief-squid',size:.05,x:0,y:.1,z:0,presence:0,visibility:1};
 const sim={agents:[],sectorRecords:new Map([['gulf:0',{duneSites:[mouse,hidden],squid:[empty]}]]),beforeWorldEdit(){
  syncs++;
  if(!mouse.carried)mouse.x+=.3;
 }};
 const fauna=view(sim);
 assert.equal(fauna.beginGrab(new Vector3(3,0,0),.2),0);
 assert.equal(syncs,0);
 const hand=grab(fauna,new Vector3(0,.1,0));
 assert.equal(syncs,1);assert.equal(mouse.x,0);assert.ok(mouse.carried&&!hidden.carried&&!empty.carried);
 assert.ok(sim.handSectors.has('gulf:0'));hand.drop();assert.ok(mouse.escapeTime>0);
});

test('a placed crab pushes back on its own rigid grip while an inert sculpt follows the hand',async t=>{
 const lib=seedLibrary();
 installCoastalFaunaMaterials(lib);
 const crab=growCoastalFaunaAsset('ghost-crab',2187,true),cast={...crab,id:'cast'};
 delete cast.fauna;
 lib.assets.push(crab,cast);
 lib.world.instances=[crab,cast].map(({id},i)=>({id,assetId:id,
  transform:{position:[0,2,i*.4],rotation:[0,0,0],scale:Array(3).fill(crab.fauna.defaultScale)}}));
 const fauna=new CoastalFaunaSim(2187);
 fauna.syncPlaced(lib);
 const sim=await StudioPhysics.create(lib,'world','arch');
 t.after(()=>sim.dispose());
 physicalGrip(sim,new Vector3(0,2,.2),.5);
 const g=sim.sphereGrip;
 assert.equal(g.items.length,2);
 const animal=g.items.find(i=>i.record.instance.id===crab.id);
 const inert=g.items.find(i=>i!==animal);
 const escaping=new Map();
 const release=struggle(g,null,fauna.placedLinks,{x:1,z:0},escaping);
 assert.ok(animal.resist&&!inert.resist&&!g.carrier);
 g.target.x+=.32;
 advancePhysicalGrip(sim,1/120);
 t.diagnostic('Pull velocities in m/s · crab '+animal.body.linvel().x.toFixed(3)+' · cast '+inert.body.linvel().x.toFixed(3)); assert.ok(animal.body.linvel().x>0&&animal.body.linvel().x<inert.body.linvel().x);
 release();
 dropBodies(sim);
 assert.equal(sim.sphereGrip,null);
 assert.equal(escaping.size,1);
 const vx=animal.body.linvel().x;
 const shore={escaping,sim,pools:{ground:()=>2},sea:{height:()=>0}};
 for(let i=0;i<40;i++)advanceSculpts(shore,1/120);
 assert.ok(animal.body.linvel().x<0&&animal.body.linvel().x<vx);
 for(let i=0;i<240;i++)advanceSculpts(shore,1/120);
 assert.equal(escaping.size,0);
});
