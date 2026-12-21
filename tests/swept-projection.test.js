import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {foldTrial,cordTrial,freeStrike} from '../src/experiments/dat-trials.js';
import {sweptProject} from '../src/experiments/swept-projection.js';
import {node,edgeDistance} from '../src/experiments/planar-dat.js';

const options={projector:sweptProject,passes:3,sweeps:8};
test('whole tick clears the fold while conserving linear and angular momentum',()=>{
 for(const mass of [1,3])for(const kind of ['single','double','edges','slide']){
  const trial=foldTrial(kind,{...options,mass}).measure();
  assert.equal(trial.unresolved,0);
  assert.ok(trial.chord>.001);
  assert.ok(trial.momentumError<4e-6&&trial.angularError<2e-7);
  if(kind==='slide')assert.ok(Math.abs(trial.advance-.03)<1e-7&&!trial.limits);
  if(kind==='double'||kind==='edges')assert.ok(trial.advance>.085);
 }
});
test('full turns in either direction preserve cord pins and limit strain',()=>{
 for(const rotation of [.75,-.75]){
  const wrap=cordTrial('wrap',{...options,passes:5,rotation});
  assert.equal(wrap.unresolved,0);
  assert.equal(wrap.pinError,0);
  assert.ok(wrap.minGap>-1e-7&&wrap.maxStrain<.06&&wrap.contacts>0);
  assert.ok(Math.abs(wrap.angle-rotation)<1e-8);
 }
});
test('fast crossing stops at combined radii without sacrificing frictional slip',()=>{
 const guard={...options,passes:5};
 const fast=cordTrial('crossing',guard);
 assert.ok(Math.abs(fast.height-.044)<1e-6&&fast.minGap>-1e-7);
 for(const friction of [0,.45]){
  const base=cordTrial('withdraw',{friction});
  const projected=cordTrial('withdraw',{...guard,friction});
  assert.ok(Math.abs(projected.travel-base.travel)<.012);
  assert.ok(projected.minGap>-1e-7);
 }
});
test('a translating quarter turn hits between clear endpoints and reports an impossible pinned sweep',()=>{
 const axis=new Vector3(0,0,1),pivot=new Vector3(),travel=new Vector3(.015,0,0),angle=Math.PI/2;
 for(const inverseMass of [0,1]){
  const ps=Array.from({length:4},node);
  const drive={axis,pivot,travel,angle,nodes:ps.slice(0,2)};
  ps[0].at.x=-.14;ps[1].at.x=.14;
  ps[2].at.set(.07,.07,-.04);ps[3].at.set(.07,.07,.04);
  for(const p of ps){
   p.goal.copy(p.at);
   p.w=drive.nodes.includes(p)?0:inverseMass;
   if(drive.nodes.includes(p))p.goal.applyAxisAngle(axis,angle).add(travel);
  }
  const from=ps.map(p=>p.at.clone()),q=from.map(()=>new Vector3());
  const result=sweptProject(ps,[[drive.nodes,ps.slice(2)]],5,{drive,clearance:.01});
  if(!inverseMass){
   assert.equal(result.unresolved,1);
   ps.forEach(p=>assert.ok(p.goal.distanceTo(p.at)<1e-10));
   continue;
  }
  assert.ok(result.hits>0);
  assert.equal(result.unresolved,0);
  for(let j=0;j<=512;j++){
   const t=j/512;
   for(let i=0;i<2;i++)q[i].copy(from[i]).applyAxisAngle(axis,t*angle).addScaledVector(travel,t);
   for(let i=2;i<4;i++)q[i].lerpVectors(from[i],ps[i].at,t);
   assert.ok(edgeDistance(...q,new Vector3())>.01-1e-7);
  }
 }
});

test('a free support recoils and spins under an eccentric impulse with no net torque or energy gain',()=>{
 const center=freeStrike(sweptProject,{offset:0});
 const right=freeStrike(sweptProject),left=freeStrike(sweptProject,{offset:-.064});
 const heavy=freeStrike(sweptProject,{mass:.5});
 for(const r of [center,right,left,heavy,...[-20,20].map(spin=>freeStrike(sweptProject,{spin}))]){
  assert.ok(r.recoil<0&&r.hits>0&&r.minGap>=-1e-8);
  assert.equal(r.unresolved,0);
  assert.ok(r.momentumError<1e-9&&r.angularError<1e-9);
  assert.ok(r.energy<r.energyBefore);
 }
 assert.ok(Math.abs(center.omega)<1e-9);
 assert.ok(right.omega<0&&Math.abs(left.omega+right.omega)<1e-8);
 assert.ok(Math.abs(heavy.recoil)<Math.abs(right.recoil));
 const miss=freeStrike(sweptProject,{speed:3});
 assert.ok(!miss.hits&&!miss.recoil&&!miss.omega);
});
