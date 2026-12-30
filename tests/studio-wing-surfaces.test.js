import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3 as V,Ray} from 'three';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {standSongbird} from '../src/asset-studio/mockingbird.js';
import {FeatherCoat,downLimit} from '../src/asset-studio/feather-coat.js';
import {birdMaterials} from '../src/asset-studio/organism-materials.js';
import {buckeyePose} from '../src/asset-studio/buckeye.js';
import {envelope,nearestPoint} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions,animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {buckeyeWings,wingBoundary,wingChords} from '../src/asset-studio/buckeye-wing.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';

const land={height:()=>0};
const touches=(parts,q)=>parts.some(part=>nearestPoint(part,q).distanceTo(q)<1e-8);
const unit={r:1,g:1,b:1};
const along=e=>new V(e.ax,e.ay,e.az),across=e=>new V(e.sx,e.sy,e.sz);
function draw(a,distance,hover){
 const sites=a.buzz?{buckeyes:[a]}:{mockingbirds:[a]};
 const sim={sectorRecords:new Map([['gulf:0',sites]]),land,agents:[]};
 const camera=new V(a.x,a.y+distance,a.z);
 const rows=collectFaunaEllipsoids(sim,camera,68,[],null,hover?.record,1,820);
 for(const e of rows){
  const u=along(e),v=across(e);
  assert.ok(Number.isFinite(e.cx+e.cy+e.cz+u.length()+v.length()+e.thirdRatio));
  if(e.bird||e.scaleWing){
   assert.ok(u.length()>0&&v.length()>0&&e.thirdRatio>0);
   assert.ok(Math.abs(u.normalize().dot(v.normalize()))<1e-8);
  }
 }
 return rows;
}
function bird(){
 const len=.24;
 const a={kind:'northern-mockingbird',speciesId:'northern-mockingbird',adult:true,lifeStage:'adult',
  present:true,alive:true,x:0,y:0,z:0,bed:0,bedY:0,len,size:len,width:.205*len,height:.214*len,
  wingSpan:1.42*len,visibility:1,yaw:0,phase:0,tint:.38,state:'watching'};
 standSongbird(a,land);
 return a;
}
test('two ranks of pale-tipped coverts, pale primary bases and white outer tail vanes ride the pose',()=>{
 const a=bird(),mass=animalMass(a);
 for(const spread of [0,.27,.61,1]){
  Object.assign(a.bipedRig,{spread,wingFlap:.49,wingOuterFlap:-.035});
  const before=structuredClone(a);
  const rows=draw(a,.25),far=draw(a,28);
  assert.ok(far.length<rows.length);
  assert.deepEqual(a,before);
  for(const side of [-1,1]){
   const wing=rows.filter(e=>e.cz*side>0);
   const tips=wing.filter(e=>e.bird?.name==='covert');
   assert.equal(tips.length,18);
   for(const e of tips){
    assert.ok(e.bird.tag[2]>0&&e.bird.tag[2]<1);
    assert.equal(e.materialId,birdMaterials.feather);
    assert.ok(e.thirdRatio<.36);
   }
   const primaries=wing.filter(e=>e.bird?.name==='primary');
   assert.equal(primaries.length,9);
   assert.ok(primaries.every(e=>e.bird.tag[2]<0&&e.bird.tag[2]>-1));
   if(spread===1)assert.ok(primaries.some(e=>Math.abs(e.cz+e.az)>.45*a.len));
  }
  const parts=envelope(a,dimensions(a),land);
  assert.equal(animalMass(a),mass);
  const rectrices=rows.filter(e=>e.bird?.name==='rectrix');
  const count=a.bipedRig.motion.tail.nodes.length;
  assert.equal(rectrices.length,12*count);
  const last=rectrices[count-1],edge=new V(last.cx,last.cy,last.cz);
  assert.ok(touches(parts,edge));
  if(spread===1){
   const folded=structuredClone(a);
   folded.bipedRig.spread=0;
   assert.ok(!touches(envelope(folded,dimensions(folded),land),edge));
  }
  assert.ok(rectrices.slice(0,count).every(e=>e.r>.7));
  assert.ok(rectrices.slice(-count).every(e=>e.r>.7));
  assert.ok(rectrices.slice(4*count,7*count).every(e=>e.r<.25));
  assert.ok(rows.every(e=>e.materialId!==birdMaterials.feather||e.bird));
 }
 const rows=draw(a,.22);
 const coat=new FeatherCoat();
 coat.begin();
 for(const e of rows)if(e.down)coat.collect(e,new V(0,.24,0),820);
 const n=coat.finish(unit);
 assert.ok(n>1200&&n<=downLimit);
 const tips=coat.pool.slice(0,n).filter(e=>e.featherRoot.bird.name==='covert');
 assert.ok(tips.some(e=>e.r>.74)&&tips.some(e=>e.r<.21));
});

test('rolling the wrist through a steep upstroke keeps each feather continuous',()=>{
 const a=bird();
 for(const [wingFlap,wingOuterFlap] of [[.82,.67],[.48,-.19],[-.31,-.2]]){
  let previous;
  for(let i=0;i<=100;i++){
   Object.assign(a.bipedRig,{spread:i/100,wingFlap,wingOuterFlap});
   const current=draw(a,.25).filter(e=>['primary','secondary','covert'].includes(e.bird?.name));
   if(previous)for(const [j,e] of current.entries()){
    const angle=across(e).angleTo(across(previous[j]));
    assert.ok(angle<.1,e.bird.name+' rotated '+angle+' radians at step '+i);
   }
   previous=current;
  }
 }
});

function buckeye(size,fold){
 return {kind:'common-buckeye',commonName:'Common buckeye',size,present:true,x:.16,y:.1,z:0,
  bed:0,yaw:.53,buzz:{tilt:.1,amplitude:0,fold,phase:0,slopeZ:.08}};
}
test('a buckeye carries each continuous wing through folding, scaling and changes in detail',()=>{
 for(const [size,fold] of [[.018,0],[.022,.53],[.025,1]]){
  const a=buckeye(size,fold),before=structuredClone(a);
  const panels=rows=>rows.filter(e=>e.scaleWing);
  const near=panels(draw(a,.13));
  assert.equal(near.length,4);
  assert.deepEqual(panels(draw(a,6)),near);
  assert.deepEqual(panels(draw(JSON.parse(JSON.stringify(a)),.13)),near);
  assert.deepEqual(a,before);
  const {wing}=buckeyePose(a);
  const parts=envelope(a,dimensions(a),land);
  for(const side of [-1,1]){
   for(const {w,rear,front,fore,level} of wingChords){
    for(const f of [rear,front]){
     assert.ok(Math.abs(wingBoundary(f,w,fore))<.00003);
     assert.ok(touches(parts,new V(...wing(side,f,w,level))));
    }
   }
   assert.ok(!touches(parts,new V(...wing(side,-.55,1.16))));
  }
  for(const e of near){
   const {frame:[x,z,rx,rz],side,level,fore}=e.scaleWing;
   const u=along(e),v=across(e);
   const normal=new V().crossVectors(u,v).normalize();
   const hover=new WildlifeHover({surfacePicking:true});
   hover.record(a,0,1);
   for(const [f,w,inside] of [[x,z,true],fore?[.618,1.055,true]:[-.366,.7,true],[x-rx*.83,z+rz*.83,false]]){
    const surface=new V(...wing(side,f,w,level));
    const actual=new V(e.cx,e.cy,e.cz).addScaledVector(u,(f-x)/rx).addScaledVector(v,(w-z)/rz);
    assert.ok(surface.distanceTo(actual)<1e-12);
    for(const sign of [-1,1]){
     const ray=new Ray(surface.clone().addScaledVector(normal,sign*.18),normal.clone().multiplyScalar(-sign));
     const hit=hover.pick(ray,[e],null);
     if(inside){
      assert.equal(hit?.animal,a);
      assert.ok(hit.point.distanceTo(surface)<1e-10);
     }else assert.equal(hit,null);
    }
   }
  }
 }
});

test('both contours fit the projected support and have one connected chord at each station',()=>{
 for(const {frame:[x,z,rx,rz],fore} of buckeyeWings){
  let stations=0;
  for(let j=0;j<=260;j++){
   const w=j*.005;
   let seen=false,passed=false;
   for(let i=-175;i<=175;i++){
    const f=i*.005;
    if(wingBoundary(f,w,fore)>0){
     if(seen)passed=true;
     continue;
    }
    assert.ok(!passed);
    assert.ok(((f-x)/rx)**2+((w-z)/rz)**2<2.58);
    seen=true;
   }
   if(seen)stations++;
  }
  assert.ok(stations>=(fore?242:198));
 }
});
