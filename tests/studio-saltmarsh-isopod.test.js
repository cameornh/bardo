import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {bankFrame,bankPose,bankShape,burrower} from '../src/asset-studio/bank-form.js';
import {pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {connectPose} from '../src/asset-studio/fauna-joins.js';
import {stepStride} from '../src/asset-studio/ground-stride.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope,nearestPoint} from '../src/asset-studio/wildlife-envelope.js';

const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const center=e=>new Vector3(e.cx,e.cy,e.cz);
function pose(size=.016,yaw=0,pitch=0){
 const a={kind:burrower,bodyMaterial:'crab-chitin',pigment:.62,phase:0,densityKgM3:1105,
  size,sizeScale:1,width:.14*size,height:.16*size,x:0,y:.084*size,z:0,yaw};
 const frame=bankFrame(a);
 stepStride(a,0,{},null,frame);
 a.stride.pitch=pitch;
 stepStride(a,0,{},null,frame);
 return a;
}
function draw(a,fine=true,dy=0){
 const parts=[];
 bankShape(a,parts,pushSegment,dy,fine);
 connectPose(parts,0,a.size*a.sizeScale);
 return parts;
}

test('seven dorsal shields span the walking pairs with exposed joints and no raised pigment',()=>{
 for(const a of [pose(.012),pose(.020,1.13,.18)]){
  const frame=bankFrame(a),L=frame.length,parts=draw(a),{point}=bankPose(a);
  const plates=parts.filter(e=>e.spotPigment&&Math.abs(e.ay)<1e-10&&Math.hypot(e.ax,e.az)>.045*L
   &&Math.abs(e.ax*Math.cos(a.yaw)+e.az*Math.sin(a.yaw))<1e-10);
  assert.equal(plates.length,7);
  assert.equal(new Set(plates.map(e=>e.spotSeed)).size,7);
  for(const [i,b] of frame.feet.entries()){
   const f=a.stride.feet[i],socket=new Vector3(...point(b.hip/L,b.up/L,b.hipZ/L));
   near(socket.distanceTo(new Vector3(f.hx,f.hy,f.hz)),0);
   const station=new Vector3(...point(b.hip/L,.01));
   const plate=plates.find(e=>center(e).distanceTo(station)<1e-10);
   assert.ok(plate&&!plate.mate);
   assert.ok(Math.hypot(plate.ax,plate.az)>Math.abs(b.hipZ));
  }
  const altered=draw({...a,pigment:.09});
  assert.deepEqual(altered.map(center),parts.map(center));
  assert.notDeepEqual(altered.map(e=>e.spotSeed),parts.map(e=>e.spotSeed));
 }
});

test('hand and drawing agree at the eyes, tail, limbs and all planted tips across detail changes',()=>{
 const a=pose(.015,.92),frame=bankFrame(a),ctx={land:{height:()=>0},seaLevel:-1};
 for(let i=1;i<=12;i++)stepStride(a,1/60,{...ctx,time:i/60},{heading:a.yaw,speed:0},frame);
 assert.equal(a.stride.contacts,14);
 const snapshot=structuredClone(a),dy=.006,parts=draw(a,true,dy),hits=envelope(a,dimensions(a));
 assert.equal(hits.length,parts.length);
 for(const [i,e] of parts.entries()){
  const b=hits[i];
  near(b.center.distanceTo(center(e).setY(e.cy-dy)),0);
  near(b.l,Math.hypot(e.ax,e.ay,e.az));
  near(b.w,Math.hypot(e.sx,e.sy,e.sz));
  near(b.h,b.w*e.thirdRatio);
  assert.ok(e.micro&&['crab-chitin','fauna-eye-gloss'].includes(e.materialId));
 }
 for(const f of a.stride.feet){
  const tip=new Vector3(f.x,f.y,f.z);
  assert.ok(hits.some(b=>nearestPoint(b,tip).distanceTo(tip)<1e-10));
 }
 assert.ok(draw(a,false).length<parts.length);
 assert.deepEqual(a,snapshot);
 assert.deepEqual(draw(snapshot,true,dy),parts);
});

test('both eyes and the outer feelers turn with the feeding end while the shell stays put',()=>{
 const a=pose(),front=draw(a),eyes=rows=>rows.filter(e=>e.materialId==='fauna-eye-gloss').map(center);
 const pivot=new Vector3(...bankPose(a).head(0,0));
 const tips=rows=>rows.filter(e=>e.cx>pivot.x&&center(e).distanceTo(pivot)>.25*a.size).map(center);
 a.gazeYaw=.85;a.gazeWeight=.92;
 const looking=draw(a);
 for(const get of [eyes,tips]){
  const before=get(front),after=get(looking);
  assert.equal(before.length,2);assert.equal(after.length,2);
  for(let j=0;j<2;j++)assert.ok(after[j].z>before[j].z+.01*a.size);
 }
 assert.deepEqual(looking.filter(e=>e.cx<.3*a.size),front.filter(e=>e.cx<.3*a.size));
 const jaw=new Vector3(...bankPose(a).jaw);
 assert.ok(envelope(a,dimensions(a)).some(b=>nearestPoint(b,jaw).distanceTo(jaw)<1e-10));
});

test('grasping legs take real steps through a turn and regain support on stopping',()=>{
 const a=pose(),frame=bankFrame(a),ctx={land:{height:()=>0},seaLevel:-1};
 const front=frame.feet.flatMap((leg,i)=>leg.grasping?[i]:[]);
 assert.equal(front.length,2);
 const lifted=new Set(),loaded=new Set();
 for(let i=1;i<=200;i++){
  stepStride(a,1/120,{...ctx,time:i/120},{heading:Math.min(.68,i*.009),speed:i<=100?.018:0},frame);
  const parts=envelope(a,dimensions(a));
  for(const j of front){
   const f=a.stride.feet[j],b=frame.feet[j],tip=new Vector3(f.x,f.y,f.z);
   if(f.load>0)loaded.add(j);
   if(!f.plant&&f.y>frame.sole)lifted.add(j);
   assert.ok(tip.distanceTo(new Vector3(f.hx,f.hy,f.hz))<=b.l1+b.l2+1e-10);
   assert.ok(parts.some(e=>nearestPoint(e,tip).distanceTo(tip)<1e-10));
  }
 }
 assert.equal(lifted.size,2);assert.equal(loaded.size,2);
 assert.ok(a.x>a.size*.5&&a.yaw>.5&&Math.hypot(a.vx,a.vz)<1e-5);
 assert.equal(a.stride.contacts,14);
});
