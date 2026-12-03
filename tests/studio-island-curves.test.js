import test from 'node:test';
import assert from 'node:assert/strict';
import {growCoastalSpecies} from '../src/asset-studio/coastal-flora.js';
import {bladePath,coastalStudy,sweep} from '../src/asset-studio/coastal-curves.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';

test('growth-plane frame is stable through straight, upturned and drooping sections',()=>{
 for(const curl of [-1,0,1]){
  const path=bladePath({root:[0,0,0],axis:[1,0,0],up:[0,1,0],length:2,curl,width:.08,bias:.5,taper:.85});
  for(let k=0;k<=12;k++){
   const f=path(k/12);
   assert.ok(f.radius>0);
   assert.ok(Math.abs(f.side.dot(f.tangent))<1e-6);
   assert.equal(f.side.z,1);
  }
  assert.equal(path(1).point.y,.96*curl);
 }
});
test('sections share vertices and tubular seams close',()=>{
 for(const sides of [2,3,5]){
  let count=0;const indices=[];
  sweep(t=>t,4,sides,()=>count++,indices);
  assert.equal(count,5*sides);
  assert.equal(indices.length,4*6*(sides<=3?sides-1:sides));
  if(sides===5)assert.deepEqual(indices.slice(-6),[19,24,20,19,20,15]);
 }
});
for(const id of ['sea-oats','railroad-vine'])test(id+' keeps authored poses and distant coverage across switches',()=>{
 const asset=growCoastalSpecies(id,2187),original=structuredClone(asset);
 const base=crownGeometry(asset,[],0),far=crownGeometry(asset,[],1);
 for(const mode of ['chain','ribbon','hybrid','coastal']){
  const study=coastalStudy(mode),g=crownGeometry(asset,[],0,study);
  assert.ok(g.userData.curves>0);
  assert.ok(g.attributes.position.count<base.attributes.position.count);
  assert.ok(g.index.array.every(i=>i<g.attributes.position.count));
  assert.equal(g.userData.primaryIndexCount%3,0);
  for(const a of Object.values(g.attributes)){
   assert.equal(a.count,g.attributes.position.count);
   assert.ok(a.array.every(Number.isFinite));
  }
  let swept=0;
  for(let i=0;i<g.index.count;i+=3){
   const type=k=>g.attributes.foliageOptics.getZ(g.index.array[i+k]);
   assert.equal(type(0),type(1));assert.equal(type(1),type(2));
   if(type(0)<0)swept++;
  }
  assert.equal(swept>0,mode!=='chain');
  const distant=crownGeometry(asset,[],1,study);
  for(const key of Object.keys(far.attributes))assert.deepEqual(distant.attributes[key].array,far.attributes[key].array);
 }
 assert.deepEqual(asset,original);
});
