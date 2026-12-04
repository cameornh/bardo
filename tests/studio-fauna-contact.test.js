import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids,resolveEffectiveLand} from '../src/asset-studio/coastal-fauna.js';
import {seatPose} from '../src/asset-studio/fauna-contact.js';

const land=new Wetland(2187), sim=new CoastalFaunaSim(2187);
sim.spawn(land);
const wind={speed:3,x:1,z:1}, sea={seaLevel:0,height:()=>0};
let drift=0;
const sandTerrain={version:0,base:{version:0,driftHeight:()=>drift},offset:()=>.012};
const physics={sandTerrain};

test('swash riders clear moving sand after the wave carries them out of a burrow',()=>{
 let riders=0;
 for(let i=0;i<16;i++){
  drift=.025*Math.sin(i*.8);
  sandTerrain.base.version++;
  if(i===8)sandTerrain.version++;
  sim.step(.04,land,wind,sea,null,physics);
  const terrain=resolveEffectiveLand(land,physics);
  for(const a of sim.agents){
   if(a.speciesId!=='mole-crab'||a.state!=='swash-riding'||!a.alive)continue;
   const bed=land.faunaHeight(a.x,a.z)+drift+(i>=8?.012:0);
   assert.ok(Math.abs(terrain.height(a.x,a.z)-bed)<1e-8);
   assert.equal(a.burrowDepth,0);
   assert.ok(a.y>=bed+.5*a.height*(a.sizeScale??1)-1e-8);
   riders++;
  }
 }
 assert.ok(riders>20);
});

test('crab bodies, legs and claws clear a steep visible slope at every detail level',()=>{
 for(const speciesId of ['ghost-crab','fiddler-crab','mole-crab','hermit-crab','blue-crab','speckled-crab']){
  const original=sim.agents.find(a=>a.speciesId===speciesId&&a.alive);
  assert.ok(original,speciesId);
  const a={...original,visibility:1,burrowX:undefined,state:'active',burrowDepth:0};
  const y=a.y;
  for(const d of [.2,15,32]){
   const bed={land,height:(x,z)=>y+.14+.8*(x-a.x)-.45*(z-a.z)};
   const pose=collectFaunaEllipsoids({land:sim.land,agents:[a]},{x:a.x,y,z:a.z+d},68,[],bed);
   assert.ok(pose.length,speciesId);
   const n=new Vector3(-.8,1,.45);
   for(const e of pose){
    const u=new Vector3(e.ax,e.ay,e.az),v=new Vector3(e.sx,e.sy,e.sz);
    const w=new Vector3().crossVectors(u,v).setLength(Math.max(.0001,v.length()*Math.max(.05,e.thirdRatio)));
    const low=e.cy-Math.hypot(n.dot(u),n.dot(v),n.dot(w));
    assert.ok(low>=bed.height(e.cx,e.cz)-1e-7,speciesId+' at '+d);
   }
   assert.equal(a.y,y);
  }
 }
});

test('intentional burial and a held crab keep their vertical offsets',()=>{
 const bed={height:()=>0};
 for(const [state,carried,y] of [['burrowed',false,-.02],['foraging',true,.09]]){
  const e={cx:0,cy:y,cz:0,ax:.02,ay:0,az:0,sx:0,sy:0,sz:.01,thirdRatio:1};
  seatPose([e],0,{speciesId:'ghost-crab',width:.05,x:0,y,z:0,state,carried},bed,bed);
  assert.equal(e.cy,y);
 }
});

test('a pose already aligned to the visible bed only moves to clear actual penetration',()=>{
 const physical={height:()=>0},bed={height:()=>.12};
 const a={x:0,y:.02,z:0,width:.1};
 const e={bedAligned:true,cx:0,cy:.14,cz:0,ax:.03,ay:0,az:0,sx:0,sy:0,sz:.02,thirdRatio:1};
 seatPose([e],0,a,physical,bed);
 assert.equal(e.cy,.14);
 e.cy=.11;
 seatPose([e],0,a,physical,bed);
 assert.ok(Math.abs(e.cy-.14)<1e-8);
});
