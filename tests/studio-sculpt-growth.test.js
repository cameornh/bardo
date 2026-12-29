import test from 'node:test';
import assert from 'node:assert/strict';
import {stamp,LIMITS} from '../src/asset-studio/model.js';
import {gridSpec,sampleGridCPU} from '../src/asset-studio/sculpt.js';
import {sampleGridFast,extractSurfaceFast} from '../src/asset-studio/sculpt-fast.js';
import {SculptCheckpoints,SculptFieldPool,sampleCheckpointCPU,sampleCollisionCells} from '../src/asset-studio/sculpt-checkpoints.js';
import {coilVase,growRim,localPaint} from './studio-long-sculpt-fixture.js';

function apply(pool,key,ops,g,full=true){
 const field=pool.take(key,g);
 const data=sampleCheckpointCPU(field,key,g,ops);
 pool.retain(field);
 assert.equal(field.values,null);
 if(full)assert.deepEqual(data,sampleGridFast(ops,g));
 return {data,...field.stats};
}

test('undo and redo revisit exact grids, including three different low sides and new spacing',()=>{
 const pool=new SculptFieldPool();
 const original=coilVase().assets[0].parts[0].stamps.slice(0,602);
 const g=gridSpec(original,.192);
 const reference=apply(pool,'vase',original,g);
 for(const axis of [0,1,2]){
  const rim=growRim();
  rim.position[axis]=g.origin[axis]-.075;
  const ops=original.concat(rim),shifted=gridSpec(ops,.192);
  assert.ok(shifted.origin[axis]<g.origin[axis]);
  const edit=apply(pool,'vase',ops,shifted);
  assert.equal(edit.reusedSamples,0);
  const undo=apply(pool,'vase',original,g,false);
  assert.deepEqual(undo.data,reference.data);
  assert.equal(undo.reusedSamples,g.count);
  assert.equal(undo.stampEvaluations,0);
  const redo=apply(pool,'vase',ops,shifted,false);
  assert.deepEqual(redo.data,edit.data);
  assert.equal(redo.reusedSamples,shifted.count);
 }
 const coarser=gridSpec(original,.217);
 assert.equal(apply(pool,'vase',original,coarser).reusedSamples,0);
 assert.deepEqual(apply(pool,'vase',original,g,false).data,reference.data);
 const rim=growRim();rim.position[0]*=-1;
 const vase=coilVase().assets[0].parts[0].stamps;
 assert.ok(gridSpec(vase.concat(rim),.05).h>gridSpec(vase,.05).h);
});

test('revisiting a part respects changed prefixes and absolute paint order, including a tie',()=>{
 const pool=new SculptFieldPool(),base=stamp('box','add',[0,0,0],[.6,.7,.8],'clay',0);
 const ops=[base,...Array.from({length:575},(_,i)=>localPaint(i))];
 const grid=gridSpec(ops,.2);
 const old=apply(pool,'a',ops,grid);
 for(const key of ['b','c'])assert.equal(apply(pool,key,ops,grid,false).reusedSamples,0);
 const cut=stamp('capsule','subtract',[.22,.6,0],[.28,.32,.28],'clay',.056);
 const paint=stamp('box','paint',[0,0,.8],[.5,.75,.23],'wood',0);
 const edited=ops.concat(cut,paint,{...base,materialId:'bronze'});
 const fresh=apply(pool,'a',edited,grid);
 assert.equal(fresh.reusedSamples,grid.count);
 assert.ok(extractSurfaceFast(fresh.data,grid,edited).materials.includes('wood'));
 assert.deepEqual(apply(pool,'a',ops,grid).data,old.data);
 // Change the earlier marks on another branch, then ask for the original
 // length again. The material at the previous index can no longer win.
 apply(pool,'b',ops,grid,false);
 const branch=ops.slice();
 branch[13]=cut;branch[15]=paint;
 const changed=apply(pool,'a',branch,grid);
 assert.notDeepEqual(changed.data,old.data);
 assert.equal(changed.reusedSamples,0);
 assert.equal(apply(pool,'a',edited,grid).reusedSamples,0);
 assert.equal(apply(pool,null,edited,grid,false).reusedSamples,0);
 assert.equal(apply(pool,'b',ops,grid,false).reusedSamples,grid.count);
});

test('influence bounds preserve small, elongated and smooth marks beyond their visible extent',()=>{
 const grid={origin:[-1,-1,-1],h:.125,dims:[17,17,17],count:17**3};
 const ops=[stamp('box','add',[0,0,0],[.51,.52,.53],'clay',0)];
 const before=sampleGridCPU(ops,grid);
 for(let i=0;i<71;i++)ops.push(stamp('sphere','paint',[3,4,5],[.025,.025,.025]));
 // Each new mark is outside at least one brick that it still affects.
 ops.push(stamp('sphere','add',[1.3,0,0],[.025,.92,.16],'bronze',.85),
  stamp('box','subtract',[-1.08,0,0],[.21,.28,.6],'clay',.92),
  stamp('capsule','add',[.7,.48,-.15],[.05,.92,.05],'wood',.28),
  stamp('sphere','paint',[.75,.875,-.125],[.025,.61,.51],'clay',0));
 const cache=new SculptCheckpoints();
 sampleCheckpointCPU(cache,'p',grid,ops.slice(0,71));
 const values=sampleCheckpointCPU(cache,'p',grid,ops);
 assert.deepEqual(values,sampleGridCPU(ops,grid));
 assert.notDeepEqual(values,before);
 assert.deepEqual(sampleCollisionCells(ops,grid).map(Math.fround),
  new Float64Array(sampleGridCPU(ops,{...grid,origin:grid.origin.map(x=>x+.0625)})));
 // Remote operations cannot change the field or any winning mark.
 const far=ops.concat(...['subtract','paint','add'].map(mode=>stamp('box',mode,[60,30,2],[1,.35,1],'wood',2)));
 assert.deepEqual(sampleCheckpointCPU(cache,'p',grid,far),values);
 assert.equal(cache.stats.stampEvaluations,0);
});

test('the four-grid working set shares the old byte limit and evicts least recent grids first',()=>{
 const pool=new SculptFieldPool(),grid={h:.05,origin:[-1,-1,-1],dims:[56,50,50],count:LIMITS.grid};
 const ops=[stamp('box','add',[0,0,0],[2,2,2])];
 // Cover every page at each retained checkpoint. Intervening paint
 // leaves the pages unchanged so shared data must be counted only once.
 while(ops.length<193)ops.push(ops.length%64===0?
  stamp('box','paint',[0,0,0],[4,4,4],'wood'):stamp('box','paint',[100,100,100],[1,1,1]));
 const run=key=>{
  const result=apply(pool,key,ops,grid,false);
  let bytes=0;
  for(const c of pool.recent)for(const p of c.pages.values()){
   const arrays=new Set([...p.saved,p.head].map(v=>v.data));
   for(const data of arrays)bytes+=data.byteLength;
  }
  assert.equal(result.retainedBytes,bytes);
  assert.ok(bytes<=4*LIMITS.grid*16);
  assert.ok(result.retainedFields<=4);
  return result;
 };
 for(const k of ['a','b','c','d'])run(k);
 assert.equal(run('a').reusedSamples,grid.count);
 assert.equal(run('e').reusedSamples,0);
 assert.equal(run('a').reusedSamples,grid.count);
 assert.equal(run('b').reusedSamples,0);
 pool.clear();
 assert.equal(pool.recent.length,0);
});
