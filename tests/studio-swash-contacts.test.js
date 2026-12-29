import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SwashBodies,makeBody} from '../src/asset-studio/island-shore/rigid-swash.js';
import {RockContacts} from '../src/asset-studio/island-shore/rock-contact.js';
import {bindCase} from '../src/asset-studio/island-shore/case-contact.js';

const dt=1/24,bed=()=>0,dry={height:()=>-1,seaLevel:-1,flow:()=>({x:0,z:0})};
function grain(x,speed=0){
 const g={x,z:0,baseH:0,grain:{length:.08,thickness:.04,relativeDensity:2.6,ux:1,uz:0,slopeX:0,slopeZ:0}};
 return makeBody(g,0,speed);
}
const state=s=>[s.px,s.pz,s.floor,s.lift,s.vx,s.vy,s.vz,s.wx,s.wy,s.wz,...s.rotation.toArray()];
const step=(world,list)=>world.advance(list,dry,bed,dt,true);

test('a struck sleeper participates in the remaining substeps while a distant traveller advances once',()=>{
 for(const sign of [-1,1]){
  const world=new SwashBodies(),records=[];
  world.observeContacts=row=>records.push(row);
  const sleeper=grain(0),shot=grain(-sign*.16,sign*7),free=grain(4,.8),reference=grain(4,.8);
  const list=sign<0?[shot,free,sleeper]:[sleeper,free,shot];
  step(world,list);
  const trace=records[0];
  assert.ok(trace.steps>2&&trace.overlaps>0);
  assert.equal(trace.active,2);assert.equal(trace.paired,2);
  assert.deepEqual(world.repeated,list.filter(s=>s!==free));
  assert.ok(sign*sleeper.px>.04&&sign*sleeper.vx>0);
  step(new SwashBodies(),[reference]);
  assert.deepEqual(state(free),state(reference));
  // An idle tick followed by a different moving body must not reuse
  // either the membership or the sweep count from the collision.
  const saved=list.map(state);
  step(world,[grain(1)]);
  assert.equal(records[1].steps,0);assert.equal(world.repeated.length,0);
  step(world,[grain(-2,.9)]);
  assert.equal(records[2].steps,1);assert.equal(records[2].paired,0);
  assert.deepEqual(list.map(state),saved);
 }
});

test('fitted contact preparation follows a resting chain and stops at a gap',()=>{
 const world=new SwashBodies();
 const cases=[0,.057,.114,.5].map(x=>{
  const s=grain(x),r=.029;
  bindCase(s,{x,z:0,baseH:0,grain:s},[{cx:x,cy:r,cz:0,ax:r,ay:0,az:0,bx:0,by:r,bz:0,nx:0,ny:0,nz:r}]);
  return s;
 });
 const shot=grain(-.1,2);
 const list=[cases[1],shot,cases[3],cases[0],cases[2]];
 step(world,list);
 assert.ok(list.flatMap(state).every(Number.isFinite));
 assert.deepEqual(world.fitted,list.filter(s=>s!==cases[3]));
 assert.deepEqual(world.repeated,world.fitted);
 assert.equal(cases[3].contactStart,undefined);
 step(world,[shot]);
 assert.equal(world.fitted.length,0);
});

test('tension alone can wake a section outside collision range and the survey leaves its momentum alone',()=>{
 function trial(broken,observe){
  const world=new SwashBodies(),rows=[];
  const strip=[0,1].map(section=>{
   const s=makeBody({x:.06*section,z:0,grain:{matKey:'strip',section,gel:'wrack-gel',
    length:.03,thickness:.012,relativeDensity:1.07,ux:1,uz:0}},0,0);
   world.mats.register(s,0);
   return s;
  });
  const [left,right]=strip;
  left.mat.active=true;left.mat.edges[0].broken=broken;
  left.peeled=right.peeled=true;
  right.px+=.018;right.lift=.006;
  if(observe)world.observeContacts=row=>rows.push(row);
  step(world,strip);
  assert.equal(world.pairs.length,0);
  assert.equal(world.repeated.length,broken?0:2);
  if(observe){
   assert.equal(rows[0].active,1);
   assert.equal(rows[0].links,broken?0:1);
   assert.equal(rows[0].paired,broken?0:2);
  }
  assert.ok(Math.abs(left.vx/left.invMass+right.vx/right.invMass)<1e-12);
  if(broken)assert.equal(left.px,0);
  else assert.ok(left.px>0);
  return strip.map(state);
 }
 for(const broken of [true,false])assert.deepEqual(trial(broken,true),trial(broken,false));
});

function shelf(){
 const rocks=new RockContacts({});
 const e={cx:0,cy:0,cz:0,ax:.5,ay:0,az:0,bx:0,by:.5,bz:0,nx:0,ny:0,nz:.5,boundR:.9,
  planes:[[1,0,0,.7],[-1,0,0,.7],[0,0,1,.6],[0,0,-1,.6],[0,-1,0,.6],[.2,1,.3,.4]]};
 rocks.shelf('slope',{ellipsoids:[e]},{id:0,x:0,z:0,r:1,indices:[0]});
 return {rocks,e,lobe:rocks.shelves[0].lobes[0]};
}

test('shelf projections survive sliding and invalidate on resizing or a cut to the tilted face',()=>{
 const {rocks,e,lobe}=shelf(),s=grain(0);
 function probe(x,r,h,cut,expected){
  if(cut){
   e.planes[5]=cut;
   rocks.refit(lobe,e);
  }
  const fresh=shelf();
  fresh.rocks.refit(fresh.lobe,e);
  const control=grain(0);
  const result=(world,b)=>{
   Object.assign(b,{px:x,pz:.02,thickness:h,radius:r,floor:0,lift:.166});
   world.near=[b,world.shelves[0]];
   const counts={faceTests:0,projections:0,rockHits:0};
   world.solve(counts);
   return counts;
  };
  const a=result(rocks,s),b=result(fresh.rocks,control);
  assert.equal(a.rockHits,b.rockHits);assert.equal(a.faceTests,b.faceTests);
  assert.deepEqual(state(s),state(control));
  assert.equal(a.projections,expected?b.faceTests:0);
  assert.ok(b.faceTests>0);
  return a.rockHits;
 }
 assert.equal(probe(.01,.035,.04,null,true),1);
 assert.equal(probe(.035,.035,.04,null,false),1);
 assert.equal(probe(.035,.058,.04,null,true),1);
 assert.equal(probe(.035,.058,.06,null,true),1);
 assert.equal(probe(.035,.058,.06,[-.1,1,.2,.21],true),0);
 assert.equal(probe(.035,.058,.06,null,false),0);
});
