import assert from 'node:assert/strict';
import test from 'node:test';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {canopyRings} from '../src/asset-studio/canopy-rings.js';
import {HORIZON_TILE,horizonStandsForCell} from '../src/asset-studio/coastal-lod.js';

test('a uniform marsh preserves fractional cover and stem height across canopy rings',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 // Repeat the same patch of the distant marsh across each lattice. Hold
 // recruitment fixed while varying the contour direction and sample size.
 const env=land.environment(4282,-1221);
 land.shoreDistance=()=>env.shoreDistance;
 land.height=()=>env.elevation;
 land.nebkhaPatch=()=>.5;
 land.environment=()=>env;
 function stand(stride,cover,slopeX=0,slopeZ=0){
  land.cloneCover=()=>cover;
  Object.assign(env,{slopeX,slopeZ,slope:Math.hypot(slopeX,slopeZ)});
  return horizonStandsForCell(land,0,0,true,stride);
 }
 const area=r=>Math.PI*r.radXZ**2*r.thickRatio;
 const reference=stand(1,1),control=stand(1,0);
 const clones=reference.flatMap((r,i)=>area(r)>area(control[i])?[i]:[]);
 assert.ok(clones.length>0&&clones.length<reference.length);
 for(const {stride} of canopyRings){
  const flat=stand(stride,1),bare=stand(stride,0);
  assert.equal(flat.length,reference.length);
  for(const [sx,sz] of [[.13,0],[0,-.13]]){
   const tilted=stand(stride,1,sx,sz);
   for(const i of clones){
    const r=tilted[i];
    assert.equal(r.halfH,reference[i].halfH);
    assert.ok(Math.abs(area(r)/stride**2-area(reference[i]))<1e-10);
    assert.ok(Math.abs(area(r)-area(flat[i]))<1e-10);
    assert.ok(Math.abs(area(bare[i])/stride**2-area(control[i]))<1e-10);
    assert.ok(r.radXZ>flat[i].radXZ&&r.thickRatio<flat[i].thickRatio);
    assert.ok(Math.abs(sx*Math.cos(r.yaw)+sz*Math.sin(r.yaw))<1e-10);
   }
  }
 }
});

test('remote vegetation stays local to its sample on the main thread and worker',()=>{
 for(const seed of [2187,3,8143]){
  const land=new Wetland(seed,undefined,null,1,initialRunup);
  const worker=Object.assign(Object.create(Wetland.prototype),canopyHabitat(land));
  for(const {stride} of canopyRings){
   const size=HORIZON_TILE*stride;
   const tile=[Math.floor(4282/size),Math.floor(-1221/size),true,stride];
   const rows=horizonStandsForCell(land,...tile);
   assert.deepEqual(horizonStandsForCell(worker,...tile),rows);
   assert.ok(rows.length);
   for(const r of rows){
    assert.ok(r.radXZ>0&&r.radXZ<size/12);
    if(stride>1)assert.ok(r.radXZ<=.43*land.shoreDistance(r.x,r.z));
   }
  }
 }
});
