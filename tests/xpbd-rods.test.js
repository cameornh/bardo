import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Matrix4} from 'three';
import {RodWorld,XpbdRod} from '../src/xpbd-rod.js';
import {RodMaterialStudy} from '../src/experiments/rod-material-study.js';
import {loadedCord,slimeBall,foldingSheet} from '../src/experiments/rod-fixtures.js';
import {creaseMaterials} from '../src/xpbd-materials.js';
import {createFabricBody} from '../src/fabric-mesh.js';
import {measureRodStrains} from '../src/experiments/rod-strain-audit.js';
import {PaintedHinges} from '../src/asset-studio/painted-hinges.js';
import {curveSurface} from '../src/asset-studio/curve-stroke.js';
import {part,stamp,seedLibrary} from '../src/asset-studio/model.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {validateMarks} from '../src/asset-studio/gaussian-marks.js';
const repeat=(n,step)=>{for(let i=0;i<n;i++)step(i);};

test('a 90° turn distributes over seven material joints with zero centerline extension',()=>{
  const points=Array.from({length:9},(_,i)=>[0,0,i*.1]),world=new RodWorld({gravity:0});
  const rod=world.add({points,pins:[0,8],clampFrames:[0,7]});
  rod.edges.at(-1).frame.setFromAxisAngle(new Vector3(0,0,1),Math.PI/2);
  repeat(60,()=>world.advance(1/60));
  for(let i=0;i<7;i++)assert.ok(Math.abs(rod.twistAt(i)-Math.PI/14)<1e-6);
  assert.ok(rod.maxStrain()<1e-10);
});
test('a twisted and released vine recovers its drawn curl without gravity',()=>{
  const study=new RodMaterialStudy('vine',{gravity:0}),r=study.rod;
  const tip=r.p.at(-1).clone(),frame=r.edges.at(-1).frame.clone();study.excite();
  repeat(50,()=>study.step());
  assert.ok(frame.angleTo(r.edges.at(-1).frame)>1.5);
  repeat(550,()=>study.step());
  assert.ok(tip.distanceTo(r.p.at(-1))<.012);assert.ok(frame.angleTo(r.edges.at(-1).frame)<.07);
  assert.ok(study.peakStretch<.05);
});
test('cord friction limits material travel and a finite tip mass deflects the supporting branch',()=>{
  const low=new RodMaterialStudy('cord',{friction:0}),high=new RodMaterialStudy('cord',{friction:.5});
  const empty=new RodWorld(),support=empty.add(loadedCord().branch);let deflection=0;
  repeat(120,()=>{
    low.step();high.step();empty.advance(1/60);
    deflection=Math.max(deflection,support.p.at(-1).y-high.branch.p.at(-1).y);
  });
  assert.ok(low.slip>.35&&high.slip<.03);assert.ok(deflection>.008);
  assert.ok(high.peakStretch<.06);assert.ok(high.world.contacts>0);
  assert.ok(low.rod.p.at(-1).y>=low.rod.endRadius-1e-7);assert.ok(high.rod.p.at(-1).y>.55);
});
test('camera-free fixed scheduling gives the same loaded pose across frame rates, and rejects malformed inputs',()=>{
  const worlds=[30,120].map(hz=>{
    const w=new RodWorld(),{branch,cord}=loadedCord();w.add(branch);const r=w.add(cord);
    repeat(hz,()=>w.advance(1/hz));return [w.ticks,r.p.map(p=>p.toArray())];
  });assert.deepEqual(worlds[0],worlds[1]);
  assert.throws(()=>new XpbdRod({points:[[0,0,0],[0,0,0]]}),/zero-length/);
  assert.throws(()=>new RodWorld({hz:0}),/clock/);
});
test('a drawn rod follows its transformed mount, can drop free, pick up a tip load and publish a twisted ribbon',()=>{
  const palette=new Map(seedLibrary().materials.map(m=>[m.id,m]));
  const host=part('Support',[stamp('box','add',[0,0,0],[1,1,1],'wood',0)]);
  const m={id:'freehand',kind:'curve',rodModel:'xpbd',root:[0,0,1],axis:[0,0,1],up:[0,1,0],radius:.02,width:.1,length:.8,curl:0,flex:.8,materialId:'wood',section:'sheet',flatten:.75,taper:0,twist:0,points:[[0,0,0,1],[.15,.03,0,1],[.3,.16,.08,1],[.63,.1,.21,1]]};
  host.marks=[m,{...m,id:'loose',rodMount:'free',rodEndMass:.25}];validateMarks(host,palette);
  const h=new PaintedHinges(),record={key:'host',part:host,scale:new Vector3(1,1,1),matrix:new Matrix4().makeTranslation(2,2,0)};
  h.attach(record,palette);const arr=h.parts.get('host');const step=()=>h.step(1/60,{speed:0},-9.81,0,null);
  step();assert.equal(h.rodWorld.rods.size,2);assert.ok(arr[1].xpbd.rod.mass.at(-1)>.25);
  record.matrix.makeTranslation(3,2,0);repeat(18,step);
  assert.deepEqual(arr[0].xpbd.rod.p[0].toArray(),[3,2,1]);assert.ok(arr[1].xpbd.rod.p[0].y<1.9);
  const gripped=h.grab('host',m.id,arr[0].xpbd.rod.p.at(-1));assert.ok(gripped.grip>0);
  const original=curveSurface(m);const rotated=curveSurface({...m,directors:arr[0].directors});
  assert.notDeepEqual(rotated.positions,original.positions);assert.ok(rotated.positions.every(Number.isFinite));
  h.parts.delete('host');step();assert.equal(h.rodWorld.rods.size,0);
});
test('spring rebounds and both sheets keep a material-dependent crease after release',()=>{
  const coil=new RodMaterialStudy('spring');coil.excite();let lowest=Infinity,rebound=0;
  repeat(180,()=>{coil.step();const y=coil.rod.p.at(-1).y;lowest=Math.min(lowest,y);rebound=Math.max(rebound,y-lowest);});
  assert.ok(rebound>.12&&coil.peakStretch<.08);
  const folds=['paper','foil'].map(k=>{
    const s=new RodMaterialStudy(k,{gravity:0});s.excite();repeat(150,()=>s.step());
    assert.ok(s.body.positions.every(Number.isFinite));
    return Math.max(...s.body.folds.map(f=>Math.abs(f.rest)));
  });
  assert.ok(folds[0]>.85&&folds[1]>folds[0]+.55);
});
test('slime compresses, rebounds and preserves its rest volume; open shells are rejected',()=>{
  const s=new RodMaterialStudy('slime');let lowest=Infinity,rebound=0;
  repeat(100,()=>{
    s.step();const p=s.body.positions;let y=0;for(let i=1;i<p.length;i+=3)y+=p[i]/s.body.count;
    lowest=Math.min(lowest,y);rebound=Math.max(rebound,y-lowest);
  });
  assert.ok(lowest<.17&&rebound>.09);assert.ok(s.peakVolumeError<.025);
  const src=slimeBall();assert.throws(()=>createFabricBody({...src,triangles:src.triangles.slice(3)}),/closed oriented/);
});
test('the normal studio clock advances and removes registered rod, foil and volume objects',async()=>{
  const library=seedLibrary();library.world.instances=[];
  const physics=await StudioPhysics.create(library,'world');
  try{
    const rod=physics.addRod(loadedCord().cord),sheet=physics.addFabric(foldingSheet(creaseMaterials.foil)),ball=physics.addFabric(slimeBall());
    const y=rod.p.at(-1).y;physics.advance(1/60);assert.ok(rod.p.at(-1).y<y);
    assert.ok(Math.abs(ball.volume()/ball.restVolume-1)<.005);assert.ok(sheet.folds.length>0);
    physics.removeRod(rod);physics.removeFabric(sheet);physics.removeFabric(ball);
    const pose=rod.p.map(p=>p.toArray());physics.advance(1/60);assert.deepEqual(rod.p.map(p=>p.toArray()),pose);
  }finally{physics.dispose();}
});
test('bulk strain CPU fallback measures signed segment extension',async()=>{
  const result=await measureRodStrains(Float32Array.of(0,1,0,.25,0,1.5,0,0),null);
  assert.equal(result.backend,'CPU reference');assert.equal(result.peak,1);
});
