import test from 'node:test';
import assert from 'node:assert/strict';
import {seedLibrary,validateLibrary} from '../src/asset-studio/model.js';
import {installEquipment} from '../src/asset-studio/studio-equipment.js';
import {studioGeometry,updateMaterialAttribute} from '../src/asset-studio/surface-attributes.js';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';

test('old saves stay matte and the coating can be painted without changing emission',()=>{
 const l=seedLibrary();
 for(const m of l.materials)delete m.retroreflection;
 const lib=validateLibrary(l);
 assert.ok(lib.materials.every(m=>m.retroreflection===0));
 installEquipment(lib);installEquipment(lib);
 const beads=lib.materials.filter(m=>m.id==='reflective-beads');
 assert.equal(beads.length,1);
 const [m]=beads;
 assert.equal(m.emission,0);
 const s={positions:[0,0,0,1,0,0],normals:[0,1,0,0,1,0],materials:['clay',m.id],spacing:.1};
 const g=studioGeometry(s,lib.materials),a=g.getAttribute('retro').array;
 assert.deepEqual([...a],[0,Math.fround(m.retroreflection)]);
 m.retroreflection=.5;
 updateMaterialAttribute(g,s,lib.materials,m,'retroreflection');
 assert.deepEqual([...a],[0,.5]);
 assert.equal(validateLibrary(JSON.parse(JSON.stringify(lib))).materials.find(p=>p.id===m.id).retroreflection,.5);
 m.retroreflection=1.01;
 assert.throws(()=>validateLibrary(lib),/retroreflection/);
 g.dispose();
});

test('only the secondary eye pairs of the dune spider get the returning finish',()=>{
 const animal={x:0,y:0,z:0,bed:0,yaw:0,size:.027,phase:0,present:true};
 for(const kind of ['spiders','mice','bees','snakes']){
  const sectorRecords=new Map([['gulf:0',{duneSites:[{...animal,kind}]}]]);
  const rows=collectFaunaEllipsoids({agents:[],sectorRecords});
  assert.ok(rows.length>0);
  const eyes=rows.filter(e=>e.retroreflection);
  assert.equal(eyes.length,kind==='spiders'?4:0);
  assert.ok(eyes.every(e=>e.g>e.r && e.cx>0 && e.r<.05));
 }
});

test('nearby bonnetheads and rays have two reflective eye surfaces and ordinary skin',()=>{
 const a={x:0,y:0,z:0,bed:0,bedY:0,yaw:0,len:1,width:.38,height:.13,size:.4,visibility:1,phase:0,
  color:[.42,.34,.2],accent:[.76,.72,.6]};
 for(const speciesId of ['bonnethead-shark','atlantic-stingray','cownose-ray']){
  const animal={...a,speciesId};
  const sim=speciesId==='cownose-ray'?{agents:[],sectorRecords:new Map([['gulf:0',{visitors:[animal]}]])}:{agents:[animal]};
  const rows=collectFaunaEllipsoids(sim,{x:0,y:.2,z:.3});
  const eyes=rows.filter(e=>e.retroreflection);
  assert.equal(eyes.length,2,speciesId);
  assert.ok(eyes[0].cz*eyes[1].cz<0);
  assert.ok(rows.length>10);
 }
});

import {retroLobe} from '../src/asset-studio/retroreflection.js';
test('rougher finishes broaden the return without adding reflected power',()=>{
 for(const rough of [0,.29,.6,1]){
  const peak=retroLobe(1,rough);
  assert.ok(retroLobe(Math.cos(.1),rough)<peak);
  let integral=0;
  for(let i=0;i<10000;i++)integral+=retroLobe((i+.5)/10000,rough)/10000;
  assert.ok(Math.abs(integral-.078)<.0001);
 }
 assert.ok(retroLobe(1,0)>retroLobe(1,1));
 assert.ok(retroLobe(Math.cos(.2),0)<retroLobe(Math.cos(.2),1));
});
