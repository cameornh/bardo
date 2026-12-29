import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3 as V} from 'three';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {birdMaterials} from '../src/asset-studio/organism-materials.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,stepBird} from '../src/asset-studio/shorebird-motion.js';
import {birdAnatomy} from '../src/asset-studio/shorebird-form.js';
import {spans,throatPoint,throatRadius,throatDepth} from '../src/asset-studio/wader-neck.js';
import {raccoonHead,raccoonParts} from '../src/asset-studio/raccoon-form.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope,rayDistance} from '../src/asset-studio/wildlife-envelope.js';

const land={height:()=>0,climate:{dayOfYear:155}};
const center=e=>new V(e.cx,e.cy,e.cz);
const end=e=>center(e).add(new V(e.ax,e.ay,e.az));
const close=(a,b)=>assert.ok(a.distanceTo(b)<1e-9,JSON.stringify({a,b}));
const parts=(a,distance=1,dayOfYear=155)=>collectFaunaEllipsoids({
 agents:[a],seed:2187,land:{...land,climate:{dayOfYear}},shapedBeachBirds:true,birdMaterials
},{x:a.x,y:a.y,z:a.z+distance});
function egret(scale=1){
 const a={speciesId:'snowy-egret',len:.61,height:.1281,width:.119,wingSpan:1.01,sizeScale:scale,
  x:.4,y:.256*scale,z:.1,bedY:0,yaw:.38,phase:.22};
 createBipedRig(a,land);initBird(a);
 return a;
}

test('the rotated egret bill ends on its feeding point and the eyes straddle the sight line',()=>{
 for(const scale of [.54,1,1.6]){
  const a=egret(scale),L=a.len*scale;
  Object.assign(a,{gazePitch:-.28,gazeWeight:.88,gazeYaw:.72,pitch:.07,roll:-.12,strikeY:L*.076});
  for(const dip of [0,.37,.59,.78]){
   a.bipedRig.neckPitch=dip;
   const {tip,eye,neck}=billLandmarks(a),pose=structuredClone(a);
   const near=parts(a),far=parts(a,26);
   assert.deepEqual(a,pose);
   assert.deepEqual(new Set(near.map(r=>r.materialId)),new Set(Object.values(birdMaterials)));
   const [left,right]=near.filter(r=>r.bird.name==='iris');
   close(center(left).lerp(center(right),.5),eye);
   for(const rows of [near,far]){
    close(end(rows.find(r=>r.bird.name==='bill')),tip);
    const neckRow=rows.find(r=>r.bird.name==='throat');
    close(center(neckRow),new V(...neck.start).addScaledVector(new V(...neck.d),.5));
    assert.ok(rows.every(r=>Number.isFinite(r.ax+r.ay+r.az+r.sx+r.sy+r.sz+r.thirdRatio)));
   }
   if(dip===.78)assert.ok(Math.abs(tip.y-a.strikeY)<1e-10);
  }
 }
});

test('the folded neck maintains arc length through a stroke and a flight tuck, with real gaps around it',()=>{
 const a=egret(),p=birdAnatomy(a.speciesId);
 let min=Infinity,max=0;
 for(const spread of [0,.45,1])for(const t of [0,.23,.38,.58,.71,.78]){
  a.bipedRig.spread=spread;
  const {neck}=billLandmarks(a,t),{length,offset}=neck;
  let arc=0;
  for(let i=1;i<=spans;i++){
   arc+=new V(...throatPoint(neck,i/spans)).distanceTo(new V(...throatPoint(neck,(i-1)/spans)));
  }
  min=Math.min(min,arc);max=Math.max(max,arc);
  const tag=[offset/a.len,length/a.len];
  const ray=new V(0,0,1);
  for(const u of [.25,.5,.75]){
   const v=tag[0]*u*(1-u)*(1-2*u)/.16;
   const depth=throatDepth(tag,new V((u-.5)/.625,v,0),ray);
   assert.ok(Math.abs(depth*.079-throatRadius(u))<.0003);
  }
  assert.equal(throatDepth(tag,new V(0,1.37,0),ray),-Infinity);
 }
 assert.ok(max-min<.0002&&Math.abs(min-p.arc*a.len)<.0002);
});

test('side-on grabs meet the breast and bent neck but clear the space under the bill',()=>{
 for(const scale of [.6,1.3]){
  const a=egret(scale),{l}=dimensions(a);
  const forward=new V(Math.cos(a.yaw),0,Math.sin(a.yaw));
  const direction=new V(-forward.z,0,forward.x);
  const surfaces=envelope(a,dimensions(a),land);
  const hit=p=>{
   const origin=p.clone().addScaledVector(direction,-l);
   return surfaces.some(e=>Number.isFinite(rayDistance(e,{origin,direction})));
  };
  const breast=new V(a.x,a.y,a.z);
  assert.ok(hit(breast));
  const {neck}=billLandmarks(a);
  for(const t of [.25,.5,.75])assert.ok(hit(new V(...throatPoint(neck,t))));
  assert.ok(!hit(breast.addScaledVector(forward,.34*l)));
 }
});

test('wading, flushing and changing plumage preserve the same leg and wing joints',()=>{
 const a=egret(),order={heading:a.yaw,speed:.12};
 for(let i=0;i<75;i++){
  if(i===20)Object.assign(order,{speed:2,flight:true,vy:1});
  stepBird(a,1/60,{land},order);
  const winter=parts(a,1,335),summer=parts(a);
  for(const pin of ['leg','toe','bill','iris','throat','arm','hand']){
   const selected=rows=>rows.filter(e=>e.bird.name===pin);
   assert.deepEqual(selected(summer),selected(winter));
  }
  for(const row of summer){
   const u=new V(row.ax,row.ay,row.az),v=new V(row.sx,row.sy,row.sz);
   assert.ok(u.length()>0&&v.length()>0&&Math.abs(u.normalize().dot(v.normalize()))<1e-8,row.bird.name);
  }
  const legs=summer.filter(e=>e.bird.name==='leg');
  for(const [j,leg] of a.bipedRig.legs.entries()){
   close(end(legs[j*2]),new V(leg.kneeX,leg.kneeY,leg.kneeZ));
   close(end(legs[j*2+1]),new V(leg.footX,leg.footY,leg.footZ));
  }
  assert.notDeepEqual(winter.find(e=>e.bird.name==='crest'),summer.find(e=>e.bird.name==='crest'));
 }
 assert.ok(a.airborne&&a.bipedRig.spread>.9);
});

test('raccoon pupils converge independently in wide sockets as the head turns and stoops',()=>{
 for(const sizeScale of [.62,1.4]){
  const a={len:.55,sizeScale,x:.3,y:.4,z:.2,yaw:.6,gazeYaw:-.31,gazePitch:.28,gazeWeight:.94};
  for(const stoop of [0,.78]){
   a.stoop=stoop;
   a.attention={x:.85,y:.08,z:.32};
   const L=a.len*sizeScale,{socket,eye,nose}=raccoonHead(a);
   const eyes=detail=>raccoonParts(a,detail).filter(r=>r.materialId==='fauna-eye-gloss').map(e=>e.center);
   const [left,l,right,r]=eyes(true);
   assert.deepEqual(eyes(false),[left,l,right,r]);
   close(left,socket(-1));close(right,socket(1));
   close(eye,left.clone().lerp(right,.5));
   assert.ok(left.distanceTo(right)>.21*L);
   assert.ok(l.distanceTo(left)<.024*L&&r.distanceTo(right)<.024*L);
   const target=new V().copy(a.attention);
   assert.ok(l.distanceTo(target)<left.distanceTo(target)&&r.distanceTo(target)<right.distanceTo(target));
   assert.ok(Math.abs(left.distanceTo(nose)-right.distanceTo(nose))<1e-12);
  }
 }
});
