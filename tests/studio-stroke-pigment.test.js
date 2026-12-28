import test from 'node:test';
import assert from 'node:assert/strict';
import {Color,Group,Scene} from 'three';
import {material,newStudioLibrary,stamp,validateLibrary} from '../src/asset-studio/model.js';
import {gridSpec,sampleGridCPU,bakeCPU} from '../src/asset-studio/sculpt.js';
import {bakeFast} from '../src/asset-studio/sculpt-fast.js';
import {IncrementalSculpt} from '../src/asset-studio/sculpt-incremental.js';
import {studioGeometry,updateMaterialAttribute} from '../src/asset-studio/surface-attributes.js';
import {planarSurface} from '../src/asset-studio/surface-support.js';
import {ImplicitSurfaces} from '../src/asset-studio/implicit-surface.js';
import {partField} from '../src/asset-studio/part-union.js';

const a=[1,.2,.3],b=[.25,.5,1];
const tint=(base,p)=>new Color(base).toArray().map((x,i)=>Math.fround(x*(p?.[i]??1)));

test('a pigment follows its own stroke through paint, incremental edits and material changes without moving samples',()=>{
 const m=material('clay','Clay','#d4ad8c'),stamps=[stamp()];
 const h=.1,cache=new IncrementalSculpt();
 cache.update(stamps,h);
 for(const [x,pigment] of [[-.5,a],[.5,b]]){
  stamps.push({...stamp('sphere','paint',[x,1,0],[.43,.43,.43]),pigment});
  assert.deepEqual(cache.update(stamps,h).surface,bakeCPU(stamps,h));
 }
 const s=bakeCPU(stamps,h),grid=gridSpec(stamps,h),values=sampleGridCPU(stamps,grid);
 assert.deepEqual(bakeFast(stamps,h),s);
 assert.deepEqual(new IncrementalSculpt().update(stamps,h,{grid,values}).surface,s);
 const {pigments,...shape}=s;
 assert.deepEqual(shape,bakeCPU(stamps.map(({pigment,...rest})=>rest),h));
 const g=studioGeometry(s,[m]);
 const marked=new Set();
 for(const color of [m.color,'#57fbca']){
  m.color=color;
  if(marked.size)updateMaterialAttribute(g,s,[m],m,'color');
  const colors=g.attributes.tint.array;
  for(let i=0;i<s.materials.length;i++){
   const p=pigments[i];
   marked.add(p);
   if(p)assert.equal(p,s.positions[3*i]<0?a:b);
   assert.deepEqual(Array.from(colors.subarray(3*i,3*i+3)),tint(color,p));
  }
 }
 assert.deepEqual(marked,new Set([undefined,a,b]));
 g.dispose();
 stamps[1].pigment=[0,0,0];
 assert.deepEqual(cache.update(stamps,h).surface,bakeCPU(stamps,h));
});

test('sharp planes, part unions and instanced solids retain local pigments and combine them with surface wear',t=>{
 const m=material('clay','Clay','#ce894b'),materials=new Map([[m.id,m]]);
 const scene=new Scene(),batch=new ImplicitSurfaces(scene,{},'',null,{});
 t.after(()=>batch.dispose());
 for(const shape of ['box','sphere']){
  const s={...stamp(shape),pigment:a},plain=stamp(shape);
  if(shape==='box'){
   const surface=planarSurface([s],.14);
   assert.equal(surface.pigments.length,surface.materials.length);
   assert.ok(surface.pigments.every(p=>p===a));
  }
  const field=partField({stamps:[s],partBlend:.1},materials);
  assert.deepEqual(field.color.toArray().map(Math.fround),tint(m.color,a));
  const part=new Group();
  new Group().add(part);
  part.add(batch.mesh(s,m),batch.mesh(plain,m));
 }
 batch.update({get:()=>({field:{sites:[{area:1,finish:.25}]}})});
 for(const {mesh} of batch.batches.values()){
  assert.equal(mesh.count,2);
  assert.deepEqual(Array.from(mesh.instanceColor.array.slice(0,6)),[...a,1,1,1].map(x=>Math.fround(.75*x)));
 }
});

test('library validation rejects invalid reflectance on both volumes and brush marks',()=>{
 for(const pigment of [null,[1,2,0],[.3,-.2,.1],[0,0,NaN],new Array(3),[1,1],'#ff0000']){
  const library=newStudioLibrary(),part=library.assets[0].parts[0];
  part.stamps[0].pigment=pigment;
  assert.throws(()=>validateLibrary(library),/pigment/);
  delete part.stamps[0].pigment;
  part.marks=[{pigment}];
  assert.throws(()=>validateLibrary(library),/pigment/);
 }
});
