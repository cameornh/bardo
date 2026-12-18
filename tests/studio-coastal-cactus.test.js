import test from 'node:test';
import assert from 'node:assert/strict';
import {validateLibrary} from '../src/asset-studio/model.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {crownGeometry} from '../src/asset-studio/wetland-reeds.js';
import {sketchById} from '../src/asset-studio/sketch-fauna/residents.js';

const garden=exampleWorlds.find(t=>t.id==='wetland');
const cactus=l=>l.assets.find(a=>a.id==='example-prickly-pear');
test('only the live dune cactus grows flattened pads with attached bristle fields and seasonal marks',()=>{
 assert.ok(cactus(garden.create(null,2187)).parts.every(p=>!p.marks.some(m=>m.id.startsWith('cladode-face-'))));
 for(const seed of [0,2187,6677]){
  const l=garden.create(null,seed,{live:true}),a=cactus(l);
  validateLibrary(l);
  const palette=new Map(l.materials.map(m=>[m.id,m]));
  for(const p of a.parts){
   for(const id of ['areole-field-','cladode-face-'])assert.equal(p.marks.filter(m=>m.id.startsWith(id)).length,1);
   for(const m of p.marks)assert.ok(supportedMark(p,m,palette),m.id);
  }
  for(const id of ['bloom-calyx','fruit-tuna'])assert.ok(a.parts.some(p=>p.marks.some(m=>m.id===id)));
  const sizes=[0,1,2].map(lod=>{
   const g=crownGeometry(a,l.materials,lod);
   for(const attr of Object.values(g.attributes))assert.ok(attr.array.every(Number.isFinite));
   const n=g.attributes.position.count;
   g.dispose();
   return n;
  });
  assert.ok(sizes[0]>sizes[1]&&sizes[1]>sizes[2]&&sizes[2]>0);
 }
});
test('Fork crab keeps its identity and food ledger across the display rename',()=>{
 const crab=sketchById.get('mudbean');
 assert.equal(crab.name,'Fork crab');
 assert.equal(crab.guild,'mudbeans');
});
