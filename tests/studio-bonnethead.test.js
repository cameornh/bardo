import test from 'node:test';
import assert from 'node:assert/strict';
import {collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {growCoastalFaunaAsset} from '../src/asset-studio/coastal-fauna-assets.js';
import {solveFishSpine} from '../src/asset-studio/coastal-kinematics.js';

const shark=()=>({speciesId:'bonnethead-shark',x:0,y:0,z:0,yaw:0,len:1,width:.24,height:.2,visibility:1});
const render=(animal,distance)=>collectFaunaEllipsoids({agents:[animal]},{x:0,y:0,z:distance});
const extent=(rows,axis)=>Math.max(...rows.map(p=>Math.abs(p[axis])));

test('the shovel, swept fins and unequal tail lobes survive distant sampling',()=>{
 const fish=shark(),near=render(fish,1),far=render(fish,45);
 assert.ok(far.length<near.length/2);
 for(const rows of [near,far]){
  const section=s=>rows.filter(p=>p.bend && Math.abs(.36-p.cx-s)<.025);
  const head=section(.08),neck=section(.155),trunk=section(.34);
  assert.ok(extent(head,'cz')>1.85*extent(neck,'cz'));
  assert.ok(extent(head,'cy')<.5*extent(trunk,'cy'));
  assert.ok(extent(section(.75),'cz')<.25*extent(trunk,'cz'));
  const tail=rows.filter(p=>p.cx<-.43);
  assert.ok(Math.max(...tail.map(p=>p.cy))>.13);
  assert.ok(Math.min(...tail.map(p=>p.cy))<-.045);
  assert.ok(Math.min(...tail.map(p=>p.cx))<-.61);
  const pectorals=rows.filter(p=>p.cx>-.02&&p.cx<.11);
  assert.ok(extent(pectorals,'cz')>.13);
  for(const p of rows){
   assert.ok(Number.isFinite(p.thirdRatio) && p.thirdRatio>0);
   if(p.nx!==undefined)assert.ok(Math.abs(Math.hypot(p.nx,p.ny,p.nz)-1)<1e-6);
  }
 }
 const eyes=near.filter(p=>p.rough===.09);
 assert.equal(eyes.length,2);
 assert.ok(eyes[0].cz*eyes[1].cz<-.013);
 assert.equal(render(fish,100).length,0);
});

test('the caudal stroke bends the surface progressively and rendering leaves the rig alone',()=>{
 const fish=shark(),rest=render(fish,1);
 solveFishSpine(fish,0,.7,0,0,1,0);
 function phase(angle){
  fish.fishSpine.swimPhase=angle;
  solveFishSpine(fish,0,.7,0,0,1,0);
  const before=structuredClone(fish),rows=render(fish,1);
  assert.deepEqual(fish,before);
  return rows;
 }
 const a=phase(0),b=phase(2);
 const sweep=select=>Math.max(...rest.map((p,i)=>select(p)?Math.abs(a[i].cz-b[i].cz):0));
 assert.ok(sweep(p=>p.cx<-.55)>.10);
 assert.ok(sweep(p=>p.rough===.09)<.035);
});

test('editable bonnethead carries its fin rig, five gills per flank and underside paint',()=>{
 const {parts}=growCoastalFaunaAsset('bonnethead-shark');
 assert.equal(parts.length,1);
 const [body]=parts,marks=new Set(body.marks.map(m=>m.id));
 for(const fin of ['tail-up','tail-dn','dorsal-fin','dorsal-2','anal-fin','pec-l','pec-r','pelvic-l','pelvic-r'])assert.ok(marks.has(fin),fin);
 for(const side of ['l','r'])for(let i=0;i<5;i++)assert.ok(marks.has('gill-'+side+i));
 assert.equal(body.stamps.filter(s=>s.materialId==='fauna-eye-gloss').length,2);
 assert.ok(body.stamps.some(s=>s.materialId==='shark-ventrum' && s.mode==='paint'));
});
