import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {perchSurface} from '../src/asset-studio/coastal-props.js';
import {walkChick} from '../src/asset-studio/coastal-nurseries.js';
import {wildlifeView} from '../src/asset-studio/wildlife-camera.js';

test('shore and underwater views frame living residents at their real scale across island seeds',()=>{
 for(const seed of [2187,43,1901]){
  const land=new Wetland(seed),sim=new CoastalFaunaSim(seed);
  sim.spawn(land);
  for(const [preset,underwater] of [['wildlife',false],['nearshore',true]]){
   const fallback=land.transectViewpoints()[preset],vp=wildlifeView(sim.agents,land,fallback,underwater);
   const animal=sim.agents.find(a=>a.x===vp.target[0]&&a.y===vp.target[1]&&a.z===vp.target[2]);
   assert.ok(animal,`resident for ${preset}, seed ${seed}`);
   assert.ok(animal.emerged && animal.visibility>.5);
   assert.equal(animal.y<0,underwater);
   const [x,y,z]=vp.position;
   assert.ok(y>land.height(x,z),'camera clears the bed');
   if(underwater)assert.ok(y<0,'fish seen from within the water');
   assert.ok(Math.hypot(x-animal.x,z-animal.z)<5);
   assert.equal(wildlifeView([],land,fallback,underwater),fallback);
  }
 }
});

test('feather silhouettes articulate and share a trunk at the roots; distant wildlife stays bounded',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 const bird=sim.agents.find(a=>a.speciesId==='laughing-gull');
 const subject={...bird,airborne:true,visibility:1};
 const pose=(angle,distance)=>{
  subject.bipedRig={...bird.bipedRig,wingFlap:angle,wingOuterFlap:angle*.9};
  return collectFaunaEllipsoids({agents:[subject]},{x:bird.x+distance,y:bird.y,z:bird.z});
 };
 const up=pose(.8,1),down=pose(-.8,1);
 const primaries=rows=>rows.filter(e=>e.plumage&&e.soft===.09&&e.rough===.5);
 assert.equal(primaries(up).length,10);
 assert.ok(primaries(up).every((e,i)=>e.trunk && e.cy>primaries(down)[i].cy));
 assert.ok(up.some(e=>e.rough<=.28&&!e.trunk),'bill and eyes keep separate surface response');
 const middle=pose(.8,32),far=pose(.8,85);
 assert.equal(primaries(middle).length,0);
 assert.ok(far.length>0 && far.length<up.length);
 assert.equal(primaries(far).length,0);
 for(const level of [up,middle,far]){
  const skin=level.find(e=>e.plumage && e.trunk);
  assert.ok(skin,'feather shading keeps its surface normal as detail recedes');
  assert.equal(skin.trunk.width,subject.width*.5);
 }
 assert.equal(pose(.8,210).length,0);
});

test('the same incoming wash floats a gull, flushes a sanderling and prevents a tern roost',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 const bank=Object.create(land);bank.height=()=>0;
 let level=.6;
 const sea={height:(x,z)=>level+.05*x,flow:()=>({x:.5,z:.15})};
 const ctx={land:bank,sea,seaLevel:0,windSpd:0,windX:0,windZ:0,alongWorldFn:()=>0,
  waterHeightAtFn:(s,land,x,z)=>s.height(x,z),worldAtShoreFn:()=>[1,0]};
 function adult(species){
  const a=sim.agents.find(b=>b.speciesId===species&&!b.downy);
  assert.ok(a);
  return Object.assign(a,{x:0,y:.10,z:0,bedY:0,roostX:0,roostZ:0,anchorX:0,anchorZ:0,yaw:0,airborne:false,
   energy:.96,fatigue:.75,fear:0,state:'loafing',brood:null,perch:null,waterRestX:undefined,hasNest:false});
 }
 const gull=adult('laughing-gull'),sanderling=adult('sanderling'),tern=adult('royal-tern');
 for(let i=0;i<45;i++){
  ctx.time=i/30;
  for(const a of [gull,sanderling,tern]){
   updateAgentAI(a,1/30,ctx);
   assert.ok(a.y>=sea.height(a.x,a.z),a.speciesId+' clears the live waterline');
  }
 }
 assert.equal(gull.state,'afloat');assert.equal(gull.bipedRig.supportCount,0);
 assert.ok(gull.x>.25&&Math.abs(gull.pitch)+Math.abs(gull.roll)>.025);
 assert.equal(sanderling.state,'flushing');assert.equal(tern.state,'patrolling');
 level=-.8;ctx.time+=1/30;updateAgentAI(gull,1/30,ctx);
 assert.notEqual(gull.state,'afloat');
 const chick={x:0,y:0,z:0,len:.12,natalSite:{x:3,z:0,parent:gull}};
 bank.height=x=>.2*x;level=.4;
 for(let i=0;i<20;i++)walkChick(chick,.05,bank,i*.05,sea);
 assert.equal(chick.state,'seeking-dry-ground');assert.ok(chick.x>.2&&!chick.airborne);
 assert.ok(chick.y>=sea.height(chick.x,chick.z));
});


test('gull lands with both feet on a curved rock and follows it down until washed afloat',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 sim.spawn(land);
 const gull=sim.agents.find(a=>a.speciesId==='laughing-gull'&&!a.downy);
 sim.syncPlaced({assets:[{id:'gull',fauna:{speciesId:'laughing-gull',guild:'seabirds'}}],
  world:{instances:[{id:'placed',assetId:'gull',transform:{position:[0,3,0],scale:[1,1,1]}}]}},land);
 const placed=sim.placedLinks[0];
 for(const bird of [gull,placed]){
  assert.ok(Math.abs(bird.height/bird.len-.19)<1e-6);
  assert.ok(Math.abs(bird.width/bird.len-.205)<1e-6);
 }
 const rock={cx:0,cy:.31,cz:0,ax:.20,ay:.025,az:0,bx:0,by:0,bz:.09,nx:-.008,ny:.06,nz:.005};
 const support={read:()=>perchSurface(rock),material:'coquina-rock',displayOffset:()=>-.14};
 const bank=Object.create(land);bank.height=()=>0;
 let water=-.30;
 const ctx={land:bank,seaLevel:0,windSpd:0,windX:0,windZ:0,alongWorldFn:()=>0,
  waterHeightAtFn:()=>water,worldAtShoreFn:()=>[0,0],time:0};
 Object.assign(gull,{x:.43,z:0,y:.62,bedY:0,roostX:0,roostZ:0,perch:support,energy:.98,fatigue:.96,
  fear:0,airborne:true,state:'landing',waterRestX:undefined,brood:null,hasNest:false});
 const step=()=>{ctx.time+=1/30;updateAgentAI(gull,1/30,ctx);};
 const contact=()=>{
  assert.ok(gull.onPerch&&gull.bipedRig.supportCount===2,gull.stateLabel);
  const surf=support.read();
  for(const foot of gull.bipedRig.legs)assert.ok(Math.abs(foot.footY-.004-surf.height(foot.footX,foot.footZ))<1e-7);
 };
 assert.equal(support.read().height(.43,0),-Infinity);
 step();assert.ok(gull.airborne&&!gull.onPerch);
 for(let i=0;i<60;i++)step();
 contact();const high=gull.y;
 rock.cy-=.08;step();contact();assert.ok(gull.y<high-.07);
 const camera={x:gull.x+.7,y:gull.y+.1,z:gull.z},pose={agents:[gull],land:bank};
 const raw=collectFaunaEllipsoids(pose,camera),display=collectFaunaEllipsoids(pose,camera,68,[],{land:bank,height:bank.height});
 assert.equal(raw.length,display.length);assert.ok(raw.length>10);
 assert.ok(display.every((e,i)=>Math.abs(e.cy-raw[i].cy+.14)<1e-6));contact();
 water=.7;step();assert.equal(gull.state,'afloat');assert.equal(gull.bipedRig.supportCount,0);
});
