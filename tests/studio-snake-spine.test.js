import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {collectHand} from '../src/asset-studio/island-shore/animal-contact.js';
import {archiveSites} from '../src/asset-studio/wildlife-travel.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {stepDuneSites,drawDunes} from '../src/asset-studio/coastal-dune-fauna.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {fitSpine,crawl,links,rememberSpine,sampleSpine,spinePose} from '../src/asset-studio/serpentine.js';

const land={climate:{solarHour:12,airTemperature:26},height:(x,z)=>1+.1*z};
const snake=()=>({kind:'snakes',size:1.1,sizeScale:.93,x:0,y:1,z:0,bed:1,yaw:0,phase:0,
 visits:0,rest:0,rank:0,homeX:-4,homeZ:4,vacantUntil:0,present:true});

test('a turn propagates down a coachwhip by distance travelled and survives a save',()=>{
 const a=snake(),ctx={land,ecology:new CoastalEcologySim(),habitatTravel:true,seaLevel:0,
  foodSector:'gulf:0',time:0,bioHours:1};
 stepDuneSites([a],0,ctx);
 const tail=()=>spinePose(a,links,land),start=tail(),path=[];
 const tick=()=>stepDuneSites([a],1/60,ctx);
 for(let i=0;i<210;i++){
  const prev=tail();
  path.push([a.x,a.z]);
  tick();
  const now=tail();
  assert.ok(Math.hypot(prev[0]-now[0],prev[2]-now[2])<.011);
  for(let j=0;j<links;j++){
   const [x,y,z,r]=spinePose(a,j,land),[u,,v]=spinePose(a,j+1,land);
   assert.ok(Math.abs(Math.hypot(x-u,z-v)-dimensions(a).l/links)<1e-9);
   assert.ok(Math.abs(y-land.height(x,z)-r)<1e-9);
  }
 }
 assert.ok(a.z>.8&&a.z-start[2]>.8);
 assert.ok(path.some(([x,z])=>Math.hypot(x-tail()[0],z-tail()[2])<.008));
 assert.ok(a.spine.track.length<200);
 const saved=structuredClone(a);
 a.rest=1;tick();
 assert.deepEqual(a.spine.joints,saved.spine.joints);
 assert.deepEqual(a.spine.track,saved.spine.track);
 assert.deepEqual(a.spine.previous.joints,a.spine.joints);
 a.rest=0;tick();stepDuneSites([saved],1/60,ctx);
 assert.deepEqual(a.spine,saved.spine);
});

test('contact and skin follow the same curve through a carry, release and a blocked step',()=>{
 const a=snake();fitSpine(a);
 crawl(a,.8,-.9,land,.08);
 for(const held of [false,true,false]){
  a.carried=held;
  if(held){a.x+=2;a.y+=.5;}
  else a.y=a.bed=land.height(a.x,a.z);
  fitSpine(a);
  const hull=envelope(a,dimensions(a),land),lines=[];
  drawDunes([a],null,20,[],land,()=>{},(_, ...args)=>lines.push(args));
  assert.equal(lines.length,links);
  for(const [i,p] of lines.entries()){
   const q=hull[i+1];
   for(const [k,c] of q.center.toArray().entries())assert.ok(Math.abs(c-(p[k]+p[k+3])/2)<1e-8);
   assert.equal(q.w,p[6]);
  }
 }
 const before=structuredClone(a);
 crawl(a,.1,0,land,2);
 assert.equal(a.phase,before.phase);
 assert.deepEqual(a.spine.joints,before.spine.joints);
 assert.deepEqual(a.spine.track,before.spine.track);
});

test('fingertip selection follows the bend and remote populations discard the track',()=>{
 const a=snake();
 crawl(a,.67,Math.PI/2,land,.08);
 const site={duneSites:[a]},items=[];
 const sim={land,habitatTravel:true,agents:[],sectorRecords:new Map([['gulf:0',site]])};
 collectHand(sim,new Vector3(...spinePose(a,18,land)),.012,items);
 assert.equal(items[0]?.animal,a);
 a.carried=false;
 archiveSites(site,land,0,0);
 assert.equal(site.duneSites[0].spine,undefined);
});

test('between wildlife ticks every joint interpolates independently and the hand finds the visible tail',()=>{
 const a=snake();fitSpine(a);rememberSpine(a);
 const prev=a.spine.joints.slice();
 crawl(a,.082,Math.PI/2,land,.08);
 const state=structuredClone(a),pose=sampleSpine(a,.5);
 for(let i=0;i<=links;i++){
  const [x,,z]=spinePose(pose,i,land);
  assert.ok(Math.abs(x-(prev[2*i]+a.spine.joints[2*i])*.5)<1e-9);
  assert.ok(Math.abs(z-(prev[2*i+1]+a.spine.joints[2*i+1])*.5)<1e-9);
 }
 assert.deepEqual(a,state);
 const items=[],sim={land,habitatTravel:true,poseLag:.5,agents:[],sectorRecords:new Map([['gulf:0',{duneSites:[a]}]])};
 collectHand(sim,new Vector3(...spinePose(pose,links,land)),.01,items);
 assert.equal(items[0]?.animal,a);
});
