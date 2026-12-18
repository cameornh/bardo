import assert from 'node:assert/strict';
import test from 'node:test';
import R from '@dimforge/rapier3d-compat';
import {barriers,blocked,bindBarriers,setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {checkReturnStep,travelPocket,placeReturn,archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {recordBedAbsence,returnBedPose} from '../src/asset-studio/coastal-bed-travel.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {bedAnimals} from '../src/asset-studio/coastal-bed-stocks.js';
import {floorBelow} from '../src/asset-studio/wildlife-routes.js';

await R.init();
function cage(t){
 const world=new R.World({x:0,y:0,z:0}),physics={bodies:new Map()};
 t.after(()=>world.free());
 function add(x,y,z,shape,mobile=false){
  const body=world.createRigidBody((mobile?R.RigidBodyDesc.dynamic():R.RigidBodyDesc.fixed()).setTranslation(x,y,z));
  physics.bodies.set(body.handle,{body,colliders:[world.createCollider(shape,body)]});
  return body;
 }
 const box=R.ColliderDesc.cuboid;
 const door=add(7,1.5,0,box(.008,1.5,7),true);
 add(-7,1.5,0,box(.008,1.5,7));
 for(const z of [-7,7])add(0,1.5,z,box(7,1.5,.008));
 const roof=add(0,3,0,box(7,.01,7));
 const land={height:()=>0,faunaHeight:()=>0,shoreDistance:()=>-9};
 const update=()=>{world.propagateModifiedBodyPositionsToColliders();return bindBarriers(land,physics);};
 update();
 return {land,add,door,roof,update};
}
const actor=speciesId=>({speciesId,x:0,z:0,y:1.1,yaw:0,len:.2,width:.042,height:.04,size:.1});
const sim={seed:42,time:60,bioHours:.3};
test('a thin moving wall and a roof block active steps, including fast flight, until opened',t=>{
 const {land,door,roof,update}=cage(t),bird=actor('laughing-gull');
 const frame=update();assert.equal(update(),frame);
 const remote={...land};
 setBarriers(remote,structuredClone(frame));
 assert.deepEqual(travelPocket(bird,remote,0),[0,0,1.1]);
 for(const [x,y] of [[0,5],[9,1.1]]){
  Object.assign(bird,{x,y});
  checkReturnStep(bird,0,1.1,0,remote,0,1);
  assert.deepEqual([bird.x,bird.y],[0,1.1]);
 }
 roof.setTranslation({x:16,y:3,z:0},true);
 const changed=update();assert.notEqual(frame,changed);
 assert.equal(travelPocket(bird,land,0),undefined);
 assert.ok(travelPocket(bird,remote,0));
 const crab=actor('hobbleshell');
 assert.ok(travelPocket(crab,land,0));
 door.setTranslation({x:7,y:6,z:0},true);
 update();
 assert.equal(travelPocket(crab,land,0),undefined);
 crab.x=8;checkReturnStep(crab,0,1.1,0,land,0,1);assert.equal(crab.x,8);
});
test('ground, swimming, drifting and flying animals travel beyond the old probe without crossing a closed cage',t=>{
 const {land}=cage(t);
 for(const id of ['hobbleshell','pinfish','moon-jelly','laughing-gull','dragonlet']){
  const a=actor(id),level=['moon-jelly','pinfish'].includes(id)?2:-1;
  const anchor=travelPocket(a,land,level);
  assert.deepEqual(anchor,[0,0,1.1],id);
  let far=0;
  for(let i=0;i<64;i++){
   const b={...a};
   placeReturn(sim,'gulf:2',b,i,400,anchor,level,land);
   assert.ok(b.confined&&Math.abs(b.x)<6.99&&Math.abs(b.z)<6.99&&b.y<2.99&&b.y>0,id);
   far=Math.max(far,Math.hypot(b.x,b.z));
  }
  assert.ok(far>2.4,id);
 }
 const entry={hour:.3,visitors:[actor('moon-jelly')]};
 archiveSites(entry,land,2,0);
 const [jelly]=returnSites(sim,land,'gulf:2',JSON.parse(JSON.stringify(entry)),'visitors',2,()=>[actor('moon-jelly')]);
 assert.ok(jelly.confined&&Math.abs(jelly.x)<7&&Math.abs(jelly.z)<7);
 for(const s of bedAnimals){
  const row=[s.id];row[8]=s.span;row[9]=s.width*s.span;row[10]=s.height*s.span;
  row[24]={x:0,z:0,y:row[10]/2};
  recordBedAbsence({rows:[row],bedResidents:true},land,2,0);
  const result=returnBedPose(land,[],s,row[24].pocket,2,row[10]/2,3000,randomSequence(421));
  assert.ok(result.confined&&Math.abs(result.x)<7&&Math.abs(result.z)<7);
 }
});
test('wide sand ramparts constrain paths and a short absence limits distance',()=>{
 const a=actor('hobbleshell'),land={height:(x,z)=>Math.abs(Math.hypot(x,z)-8)<.2?3:0};
 a.y=.02;
 const anchor=travelPocket(a,land,-1);
 assert.deepEqual(anchor,[0,0,.02]);
 placeReturn(sim,'dune:1',a,1,.5,anchor,-1,land);
 assert.ok(Math.hypot(a.x,a.z)<=.036001);
 for(let i=0;i<64;i++){
  placeReturn(sim,'dune:1',a,i,900,anchor,-1,land);
  assert.ok(Math.hypot(a.x,a.z)<7.8);
 }
});
test('compound rigid parts leave gaps, convex and rounded pieces use their actual orientation',t=>{
 const {land,add,update}=cage(t);
 add(-1,1,0,R.ColliderDesc.capsule(.5,.04).setRotation({x:0,y:0,z:Math.SQRT1_2,w:Math.SQRT1_2}));
 add(1,1,0,R.ColliderDesc.convexHull(new Float32Array([0,0,0,0,1,0,1,0,0,0,0,1])));
 update();
 const through=(x,y)=>blocked(barriers(land),x,y,-2,x,y,2,.005);
 assert.ok(through(-1.35,1));
 assert.ok(!through(-1,1.25));
 assert.ok(!through(0,1));
 assert.ok(through(1.1,1.1));
 assert.ok(!through(1.9,1.9));
});
test('a suspended sand ceiling leaves a passage beneath and stops vertical movement',()=>{
 const sand={version:1,islands:[{packets:[{radius:.35,position:{x:0,y:2,z:0}}]}]};
 const land={_baseLandForSand:{height:()=>0},height:()=>2.35,_sandTerrainRef:{shoreBed:sand}};
 setBarriers(land,null,sand);
 assert.equal(floorBelow(land,0,0,1),0);
 assert.equal(floorBelow(land,0,0,3),2.35);
 const bird={...actor('dragonlet'),y:3};
 checkReturnStep(bird,0,1,0,land,0,1);
 assert.equal(bird.y,1);
 bird.x=2;checkReturnStep(bird,0,1,0,land,0,2);assert.equal(bird.x,2);
});

test('a multi-tile sand wall contains a resident even across negative tile boundaries',async()=>{
 const {SandTerrain}=await import('../src/asset-studio/sand-terrain.js');
 const {resolveEffectiveLand}=await import('../src/asset-studio/coastal-fauna.js');
 const sandTerrain=Object.assign(Object.create(SandTerrain.prototype),{
  tiles:new Map(),active:new Map(),mobile:new Map(),contactRevisions:new Map(),version:0,maxOffset:0
 });
 for(let i=-40;i<=40;i++)for(const sign of [-1,1]){
  sandTerrain.change(i,40*sign,1.25);sandTerrain.change(40*sign,i,1.25);
 }
 const land=resolveEffectiveLand({faunaHeight:()=>0},{sandTerrain});
 const a={...actor('hobbleshell'),y:.02};
 const anchor=travelPocket(a,land,-1);
 assert.deepEqual(anchor,[0,0,.02]);
 for(let i=0;i<20;i++){
  placeReturn(sim,'dune:1',a,i,1000,anchor,-1,land);
  assert.ok(Math.max(Math.abs(a.x),Math.abs(a.z))<15);
 }
 sandTerrain.change(40,0,-1.25);
 assert.equal(travelPocket({...a,x:0,z:0},land,-1),undefined);
});

test('a release can separate from overlapping sand but cannot cross it or a cage',t=>{
 const {land,update}=cage(t);
 const frame=update(),p={position:{x:0,y:1.1,z:0},radius:.10};
 setBarriers(land,frame,{version:1,islands:[{packets:[p]}]});
 for(const speciesId of ['wilsons-plover','ghost-crab','pinfish']){
  const a=actor(speciesId);
  const move=(from,to)=>{
   a.x=to;
   checkReturnStep(a,from,1.1,0,land,0,1);
   return a.x;
  };
  assert.equal(move(.11,.22),.11);
  a.releaseAlarm={x:-1,z:0};
  assert.equal(move(.11,-.3),.11);
  assert.ok(a.releaseAlarm.x>0);
  assert.equal(move(.11,.22),.22);
  assert.equal(move(.22,-.3),.22);
  assert.equal(move(.22,8),.22);
  a.y=4;checkReturnStep(a,.22,1.1,0,land,0,1);
  assert.equal(a.y,1.1);
 }
});
