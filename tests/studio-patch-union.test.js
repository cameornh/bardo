import test from 'node:test';
import assert from 'node:assert/strict';
import {ColorPatches,smoothMinimum} from '../src/asset-studio/color-patches.js';

const rgba=values=>Uint8Array.from(values.flatMap(v=>Array.isArray(v)?[...v,255]:[v,v,v,255]));
test('neighbor tolerance is transitive in four directions and responds to chroma',()=>{
 const patches=new ColorPatches(),input=rgba([0,8,16,80,80,24,0,8,16]);
 patches.build(input,3,3,8);
 assert.equal(new Set(patches.labels).size,2);
 patches.build(input,3,3,7);
 assert.ok(new Set(patches.labels).size>2);
 patches.build(rgba([0,50,50,0]),2,2,0);
 assert.equal(new Set(patches.labels).size,4);
 patches.build(rgba([[70,22,19],[70,32,19]]),2,1,9);
 assert.equal(new Set(patches.labels).size,2);
});
test('row descriptors retain the two nearest distinct foreign components, including repeated runs',()=>{
 const w=45,h=30,grid=Array.from({length:w*h},(_,i)=>((i*37+i%13*(i%7)+Math.floor(i/w))%5<3?1:2)*78+i%3);
 const patches=new ColorPatches().build(rgba(grid),w,h,3),{labels}=patches,rows=patches.expand();
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const p=y*w+x,others=new Map();
  for(let q=0;q<w;q++){const id=labels[y*w+q];if(id!==labels[p])others.set(id,Math.min(others.get(id)??Infinity,Math.abs(q-x)));}
  const distances=Array.from(others.values()).sort((a,b)=>a-b);
  for(let k=0;k<Math.min(2,distances.length);k++){
   const dx=((rows[4*p+3]>>>(8*k))&255)-128;
   const id=k?labels[p+dx]:rows[4*p+1];
   assert.equal(Math.abs(dx),distances[k]);assert.equal(labels[p+dx],id);
   assert.notEqual(id,labels[p]);if(k)assert.notEqual(id,rows[4*p+1]);
  }
 }
});
test('smooth minimum has a neck between near objects and compact support',()=>{
 assert.equal(smoothMinimum(3,3,20),-2);
 assert.equal(smoothMinimum(8,8,20),3);
 assert.equal(smoothMinimum(2,24,20),2);
 assert.equal(smoothMinimum(-4,-2,0),-4);
});
