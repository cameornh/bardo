import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {setCrabStage} from '../src/asset-studio/crab-development.js';
import {packJoinPigment} from '../src/asset-studio/fauna-joins.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';
import {shoreSketchById} from '../src/asset-studio/sketch-fauna/residents.js';

function specimen(growth,yaw){
 const s=shoreSketchById.get('eyed-crab'),land={height:()=>0,frictionAt:()=>.74};
 const a={id:2,speciesId:s.id,guild:s.guild,clubbed:s.clubbed,densityKgM3:s.densityKgM3,
  len:s.length,width:s.width*s.length,height:s.height*s.length,color:s.color,
  x:0,z:0,bedY:0,homeX:0,homeZ:0,phase:0,gait:0,yaw,visibility:1,emerged:true,fear:0,energy:1};
 setCrabStage(a,growth);
 a.y=.5*a.height*a.sizeScale;
 driveWalker(a,0,{land,seaLevel:-1,time:0});
 const sim=Object.assign(new CoastalFaunaSim(2187),{
  smallBedWildlife:true,habitatTravel:true,sketchWildlife:true,joinAnimals:true,land,agents:[a]});
 return (gazeYaw,gazePitch)=>{
  Object.assign(a,{gazeWeight:1,gazeYaw,gazePitch});
  return collectFaunaEllipsoids(sim,a,80,[]);
 };
}

const radius=e=>Math.hypot(e.ax,e.ay,e.az);
const distance=(a,b)=>Math.hypot(a.cx-b.cx,a.cy-b.cy,a.cz-b.cz);
test('crab pupils turn behind fixed, intersecting rims at both ends of growth',()=>{
 for(const [growth,yaw] of [[0,1.3],[1,0]]){
  const draw=specimen(growth,yaw);
  const left=draw(-.41,.24),right=draw(.52,.77);
  const rims=left.filter(e=>e.eye),eyes=left.filter(e=>e.iris);
  assert.equal(eyes.length,2);
  assert.equal(rims.length,2);
  assert.deepEqual(right.filter(e=>e.eye),rims);
  for(const eye of eyes){
   const other=right.find(e=>e.iris?.side===eye.iris.side);
   assert.equal(distance(eye,other),0);
   assert.notEqual(eye.iris.f,other.iris.f);
   assert.notEqual(eye.iris.h,other.iris.h);
   const lip=rims.find(e=>distance(e,eye)<radius(eye));
   assert.ok(lip&&!lip.mate&&!eye.mate);
   // On level sand the upper pole sits inside the socket. The forward
   // pole remains exposed so the pupil can look straight ahead.
   const r=radius(eye);
   assert.ok(distance(lip,{...eye,cy:eye.cy+r})<radius(lip));
   assert.ok(distance(lip,{...eye,cx:eye.cx+r*Math.cos(yaw),cz:eye.cz+r*Math.sin(yaw)})>radius(lip));
  }
 }
});

// Match the three channels recovered from the float instance attribute.
function channels(part){
 const packed=Math.fround(packJoinPigment(part));
 return [1,256,65536].map(scale=>Math.floor(packed/scale)%256);
}

test('joined pigments saturate independently and preserve ordinary untinted colors',()=>{
 assert.deepEqual(channels({r:1.05,g:.5,b:.8}),[255,128,204]);
 assert.deepEqual(channels({r:.2,g:1.1,b:-.2}),[51,255,0]);
 assert.deepEqual(channels({r:1,g:1,b:1.05}),[255,255,255]);
 assert.deepEqual(channels({r:.4,g:.2,b:.6}),[102,51,153]);
});

test('a bright beach phenotype has warm cream at both shell and limb joins',()=>{
 const rows=specimen(1,0)(0,.45),shell=rows[0];
 assert.ok(shell.r>1,'this individual reproduces the red overflow');
 const parents=new Set(rows.filter(e=>e.mate).map(e=>e.mate));
 assert.ok(parents.has(shell)&&parents.size>1);
 for(const p of parents){
  const [r,g,b]=channels(p);
  assert.ok(r>g&&g>b&&b>100);
  assert.ok(b<p.b*255&&g<p.g*255);
 }
 assert.ok(rows.filter(e=>e.eye||e.iris).every(e=>!e.joinTint));
});
