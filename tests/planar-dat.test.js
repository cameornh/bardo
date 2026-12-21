import test from 'node:test';
import assert from 'node:assert/strict';
import {foldTrial,cordTrial} from '../src/experiments/dat-trials.js';
import {node,truncate} from '../src/experiments/planar-dat.js';

for(const kind of ['double','edges'])test(kind+' crossing needs the accepted subpaths, not just a final endpoint',()=>{
 const measure=passes=>foldTrial(kind,{passes}).measure();
 const base=measure(0),first=measure(1),refresh=measure(10);
 assert.ok(base.minGap<-.0044);
 assert.ok(first.minGap>0&&first.advance<.01);
 assert.ok(refresh.minGap>0&&refresh.advance>.089);
 assert.ok(refresh.chord<0);
});
test('free motion, frictionless tangents and an ordinary single crossing',()=>{
 for(const passes of [0,1,5]){
  const slide=foldTrial('slide',{passes}).measure();
  assert.ok(Math.abs(slide.advance-.03)<1e-7&&!slide.limits);
  assert.ok(foldTrial('single',{passes}).measure().minGap>0);
 }
});
test('independent limits alter momentum, a common translation preserves it only for a free assembly',()=>{
 const run=recenter=>foldTrial('double',{passes:1,mass:3,recenter}).measure();
 const raw=run(false),free=run(true);
 assert.ok(raw.momentumError>1&&free.momentumError<1e-5);
 assert.ok(Math.abs(raw.chord-free.chord)<1e-6);
});
test('an existing intersection reports no usable separator and can move apart',()=>{
 const nodes=Array.from({length:4},node);
 nodes[1].at.set(1,0,0);nodes[2].at.set(0,1,0);nodes[3].at.set(-1,-1,0);
 for(const p of nodes)p.goal.copy(p.at);
 nodes[0].goal.z=.05;
 const r=truncate(nodes,[[nodes.slice(0,1),nodes.slice(1)]],2);
 assert.equal(r.overlaps,1);assert.equal(nodes[0].at.z,.05);
});
test('cord crossing, pull-through with and without friction and a rotating capsule',()=>{
 const base=cordTrial('crossing'),guard=cordTrial('crossing',{passes:5});
 assert.ok(base.height<0&&guard.height>=.044);
 const pull=(passes,friction)=>cordTrial('withdraw',{passes,friction}).travel;
 assert.ok(pull(0,0)>pull(0,.45));
 assert.ok(pull(5,0)>pull(1,0)&&pull(5,0)<pull(0,0));
 const full=cordTrial('wrap'),limited=cordTrial('wrap',{passes:5});
 assert.ok(full.contacts>0&&limited.contacts>0);
 assert.ok(limited.maxStrain<.1&&limited.minGap>-.00001);
 assert.ok(limited.angle>0&&limited.angle<full.angle);
});
test('half-space projection preserves more slip and reduces the fold momentum residual',()=>{
 const project={passes:5,sweeps:8};
 for(const friction of [0,.45]){
  const control=cordTrial('withdraw',{friction});
  const projected=cordTrial('withdraw',{...project,friction});
  assert.ok(Math.abs(projected.travel-control.travel)<.012);
 }
 assert.ok(cordTrial('crossing',project).height>=.044);
 const fold=sweeps=>foldTrial('double',{passes:3,sweeps}).measure();
 const projected=fold(8);
 assert.ok(projected.chord>0&&projected.minGap>0);
 assert.ok(projected.momentumError<.05*fold(0).momentumError);
 const wrap=cordTrial('wrap',project);
 assert.ok(Number.isFinite(wrap.minGap)&&Number.isFinite(wrap.maxStrain));
 assert.ok(wrap.contacts>0&&wrap.angle>0);
});
