import test from 'node:test';
import assert from 'node:assert/strict';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {stepRayUndulation} from '../src/asset-studio/coastal-kinematics.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';

const land={height:(x,z)=>-1+.15*x-.07*z};
const display={land,height:(x,z)=>land.height(x,z)-.12};
const ray=()=>({speciesId:'atlantic-stingray',state:'buried-resting',x:0,y:-.987,z:0,yaw:0,
 bedY:-1,len:.368,width:.32,height:.0416,color:[.42,.34,.2],accent:[.76,.72,.6]});
const draw=(a,d=0)=>collectFaunaEllipsoids({agents:[a],land},{x:0,y:0,z:d},68,[],display);
const above=e=>e.cy-display.height(e.cx,e.cz);

test('resting disc and whip meet sloping displayed sand without changing the rig',()=>{
 const a=ray();
 stepRayUndulation(a,.04,0,land);
 const before=structuredClone(a);
 for(const node of [...a.rayRig.left,...a.rayRig.right,...a.rayRig.tail])
  assert.ok(node.y>=land.height(node.x,node.z));
 for(const d of [0,30]){
  const lobes=draw(a,d);
  assert.ok(lobes.every(e=>e.bedAligned&&e.underwater===1));
  assert.ok(Math.abs(above(lobes[0])-.0054)<.001);
  const tip=lobes.at(-1);
  assert.ok(tip.cx<-.5&&Math.abs(above(tip))<.004);
 }
 assert.deepEqual(a,before);
});
test('lower scallop valve sits in the sand until a swimming jet lifts it',()=>{
 const a={...ray(),speciesId:'bay-scallop',state:'filter-feeding',len:.07,width:.073,height:.0266};
 for(const yaw of [0,1.7,3]){
  a.yaw=yaw;
  const lower=draw(a)[1];
  assert.ok(Math.abs(above(lower)-.31*a.height)<.001);
 }
 a.jetLift=.2;a.y+=a.jetLift;
 assert.ok(draw(a)[1].cy>-.81);
});
test('cownose rays cruise in the water column and dive to feed',()=>{
 const ctx={land:{height:()=>-2},seaLevel:0};
 for(const dive of [0,1]){
  const v={speciesId:'cownose-ray',size:.46,homeX:0,homeZ:0,route:0,phase:1,dive,visibility:1};
  stepVisitors([v],.02,ctx);
  if(dive)assert.ok(Math.abs(v.y-v.bed-.126*v.size)<1e-6);
  else assert.ok(v.y-v.bed>.8);
  const sim={agents:[],land:ctx.land,sectorRecords:new Map([['study',{visitors:[v]}]])};
  const lobes=collectFaunaEllipsoids(sim);
  assert.ok(lobes.length>10&&lobes.every(e=>Number.isFinite(e.cy)&&e.cy>=v.bed));
 }
});
