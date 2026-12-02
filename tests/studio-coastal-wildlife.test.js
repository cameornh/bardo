import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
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
