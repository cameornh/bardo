import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {growCoastalFaunaAsset} from '../src/asset-studio/coastal-fauna-assets.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {coquinaPose,coquinaSeed,valveDepth} from '../src/asset-studio/coquina.js';
import {reduceActors} from '../src/asset-studio/gaussian-budget.js';
import {bindBedload,bedloadPose} from '../src/asset-studio/shore-bedload.js';

const flat={height:()=>0};
const clam={speciesId:'coquina-clam',x:0,y:.006,z:0,len:.020,width:.0136,height:.0088,
 yaw:1.21,phase:.7,color:[.7,.68,.8],accent:[.9,.86,.8],state:'filter-feeding'};
const sim={agents:[clam],land:flat,joinAnimals:true,coquinaValves:true,time:1};
const pose=(overrides={},eye=null,bed=null)=>collectFaunaEllipsoids(
 {...sim,agents:[{...clam,...overrides}]},eye,68,[],bed);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`);

test('both valves pivot about one ligament through growth, feeding and burial',()=>{
 for(const sizeScale of [.42,1])for(const burrowDepth of [0,.006,.016]){
  const [upper,lower]=pose({sizeScale,burrowDepth});
  const hinge=e=>{
   const a=new Vector3(e.ax,e.ay,e.az),b=new Vector3(e.sx,e.sy,e.sz);
   const n=a.clone().cross(b).normalize();
   close(a.length(),clam.len*.5*sizeScale);
   close(a.dot(b),0);
   return new Vector3(e.cx,e.cy,e.cz).addScaledVector(b,.91*Math.sign(e.coquina))
    .addScaledVector(n,-.5*b.length()*e.thirdRatio/valveDepth);
  };
  close(hinge(upper).distanceTo(hinge(lower)),0);
  close(upper.coquina,coquinaSeed(clam.len));
  close(lower.coquina,-upper.coquina);
  assert.equal(upper.mate,undefined);
 }
 const old=collectFaunaEllipsoids({...sim,coquinaValves:false});
 assert.ok(old.length&&!old.some(e=>e.coquina));
});

test('siphons extend while feeding, the foot leads while digging and a grab closes the valves',()=>{
 const feeding=pose({yaw:0});
 assert.equal(feeding.length,7);
 assert.ok(feeding[3].cz!==feeding[5].cz&&feeding[4].cx<-.5*clam.len&&feeding[6].cx<-.5*clam.len);
 const digging=pose({yaw:0,state:'burrowing'});
 assert.equal(digging.length,3);
 assert.ok(digging[2].cx+digging[2].ax>feeding[2].cx+feeding[2].ax);
 for(const state of [{carried:true},{fear:.9},{state:'resting'}]){
  assert.equal(pose(state).length,2);
  assert.ok(coquinaPose({...clam,...state}).angle<coquinaPose(clam).angle);
 }
 const far=pose({},{x:14,y:1,z:0});
 assert.equal(far.length,2);
 assert.deepEqual(reduceActors(far,[clam,clam],{x:14,y:1,z:0},1,[]),far);
 const bed={land:flat,height:()=>.012};
 const anchored=pose({burrowDepth:.006,y:0},null,bed);
 close((anchored[0].cy+anchored[1].cy)*.5,.012);
});

test('the transect selects a visible clam and leaves deeply buried and carried animals alone',()=>{
 const hidden=[{...clam,burrowDepth:.022},{...clam,carried:true},{...clam,alive:false}];
 const shot=agents=>smallWildlifeView({agents},flat,'coquina-clam',clam);
 assert.equal(shot(hidden),null);
 const visible={...clam,x:1,z:2,burrowDepth:.005};
 const view=shot([...hidden,visible]);
 assert.ok(view.sample);
 assert.equal(view.target[0],1);
 assert.equal(view.target[2],2);
 assert.ok(view.position[1]>.03);
});

test('single stranded valves can land either way up, rotate and keep the old shell sites',()=>{
 const land=new Wetland(2187,undefined,null,1);
 const orientations=new Set(),patterns=new Set();
 for(let i=0;i<18&&patterns.size<20;i++){
  const [tx,tz]=worldAtShore(land,8,i*REED_TILE).map(v=>Math.floor(v/REED_TILE));
  const tile=coastalPropsForTile(land,tx,tz,null,true,true,true);
  const old=coastalPropsForTile(land,tx,tz,null,true,false);
  for(const it of tile.items){
   if(it.materialId!=='shell-calc')continue;
   const g=it.anchor,prior=old.items.find(t=>t.materialId===it.materialId&&t.x===it.x&&t.z===it.z);
   assert.equal(g.id,prior.anchor.id);
   assert.equal(old.ellipsoids[prior.anchor.indices[0]].coquina,undefined);
   const e=tile.ellipsoids[g.indices[0]];
   if(g.origin==='spiral-shell'){assert.equal(e.coquina,undefined);continue;}
   assert.equal(g.origin,'coquina-shell');
   assert.equal(g.indices.length,1);
   const a=new Vector3(e.ax,e.ay,e.az),b=new Vector3(e.bx,e.by,e.bz),n=new Vector3(e.nx,e.ny,e.nz);
   close(a.length(),it.r);
   close(b.length(),.68*it.r);
   close(a.cross(b).normalize().dot(n.normalize()),1);
   close(g.grain.length,it.r*2);
   assert.ok(it.r>=.006&&it.r<=.011);
   close(e.coquina,coquinaSeed(it.r*2));
   assert.equal(n.y<0,it.concave);
   orientations.add(it.concave);
   patterns.add(e.coquina);
   const load=bindBedload(tile,g);
   const rotation=new Quaternion().setFromAxisAngle(new Vector3(1,0,0),Math.PI);
   bedloadPose(load,{stones:{body:()=>({rotation,travel:0,floor:g.baseH})}},land);
   close(load.parts[0].rotated[10],-e.ny);
  }
 }
 assert.equal(orientations.size,2);
 assert.ok(patterns.size>=10);
});

test('the editable live asset carries both siphons and rays on each side, snapshots keep their old sculpt',()=>{
 const model=growCoastalFaunaAsset(clam.speciesId,2187,true);
 const asset=model.parts[0];
 for(const name of ['foot','siphon','siphon-r']){
  assert.ok(asset.marks.some(m=>m.id===name&&m.root.every(Number.isFinite)));
 }
 const paint=asset.stamps.filter(s=>s.mode==='paint');
 assert.ok(paint.length>0&&paint.every(s=>s.size[1]>.043*model.fauna.sculptScale));
 const placement=new CoastalFaunaSim(2187);
 placement.coquinaValves=true;
 const transform={scale:Array(3).fill(model.fauna.defaultScale),position:[0,0,0],rotation:[0,0,0]};
 placement.syncPlaced({assets:[model],world:{instances:[{assetId:model.id,id:'local',transform}]}},flat);
 const link=placement.placedLinks[0];
 assert.ok(link.len>=.012&&link.len<=.022);
 close(link.width,.0132);
 assert.equal(growCoastalFaunaAsset(clam.speciesId,2187,false).parts[0].stamps.length,2);
});
