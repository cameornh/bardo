import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {physicalGrip} from '../src/asset-studio/physical-hand.js';
import {grabBulkMaterials} from '../src/asset-studio/bulk-grip.js';
import {releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {heldMass} from '../src/asset-studio/sound-work.js';
import {MaterialBed} from '../src/asset-studio/material-bed.js';
import {WindSea} from '../src/asset-studio/ocean.js';

async function scene(material){
 const library=seedLibrary();
 library.world.instances=[];library.world.groundMaterialId=material;library.world.wind={speed:0,heading:0};
 return StudioPhysics.create(library,'world','arch');
}
function placeObject(sim,point){
 const R=sim.R,body=sim.world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(...point.toArray()));
 sim.world.createCollider(R.ColliderDesc.ball(.025).setMass(.08),body);
 return body;
}
const same=(a,b,eps=1e-8)=>assert.ok(Math.abs(a-b)<eps,`${a} differs from ${b}`);
const sphereVolume=r=>4*Math.PI*r**3/3;
const waterVolume=sea=>(sea.held??[]).reduce((v,{drop})=>v+sphereVolume(drop.r),0);

test('a single grip lifts a placed object, finite deposit and underlying sand, and releases each once',async()=>{
 const sim=await scene('sand');
 try{
  const ground=sim.matter.substrateHeight(sim,0,0),point=new Vector3(0,ground+.06,0);
  const bed=new MaterialBed(sim.waterMaterial,true);
  sim.matter.beds.set('water',bed);bed.node(0,0,'puddle').h=.045;
  const before=bed.volume(),body=placeObject(sim,point);
  assert.equal(physicalGrip(sim,point,.15),1);
  assert.ok(grabBulkMaterials(sim,null,point,.15));
  const chunk=sim.heldChunk,held=sim.sphereGrip.packets;
  assert.ok(chunk.cut.volume>0);assert.ok(held.length>0);
  assert.ok(sim.sphereGrip.items.some(i=>i.body.handle===body.handle));
  const liquid=held.reduce((v,p)=>v+p.volume,0);
  same(before-bed.volume(),liquid);
  same(heldMass(sim,null,null,1000),body.mass()+chunk.body.mass()+liquid*bed.material.density,1e-5);
  const sand=chunk.cut.volume;
  dropBodies(sim);releaseChunk(sim);releaseChunk(sim);
  assert.ok(held.every(p=>!p.sphereHeld));
  same(sim.matter.parts.get(chunk.key+'/'+chunk.material.id).packets.reduce((v,p)=>v+p.volume,0),sand);
  assert.equal(sim.heldChunk,null);assert.ok(body.isValid());
 }finally{sim.dispose();}
});

test('a floating or submerged object brings only the intersected sea water and keeps loose drops',async()=>{
 for(const depth of [0,.45]){
  const sim=await scene('water'),sea=sim.sea,point=new Vector3(0,sea.height(0,0)-depth,0),r=.15;
  try{
   const body=placeObject(sim,point);
   const loose={x:point.x+.02,y:point.y,z:point.z,r:.01,vx:0,vy:0,vz:0};
   sea.appendDrop(loose);
   assert.equal(physicalGrip(sim,point,r),1);assert.ok(grabBulkMaterials(sim,sea,point,r));
   assert.ok(sea.held.some(h=>h.drop===loose));
   const withdrawn=sphereVolume(r)*(depth?1:.5);
   same(waterVolume(sea),withdrawn+sphereVolume(loose.r));
   same(heldMass(sim,sea,null,1000),body.mass()+waterVolume(sea)*1000);
   const scoop=sea.ripples.find(s=>s.scoop);same(scoop.volume,withdrawn);
   const before=sea.held.map(({drop:d})=>[d.x,d.y,d.z]);
   sea.moveLift(point);
   sea.held.forEach(({drop:d},i)=>assert.deepEqual([d.x,d.y,d.z],before[i]));
   dropBodies(sim);sea.release();
   for(const d of sea.drops){assert.ok(!d.held);sea.returnDrop(d);}
   same(scoop.volume,0);assert.ok(body.isValid());assert.ok(!sim.heldChunk);
  }finally{sim.dispose();}
 }
});

test('a sphere above the shore catches an object alone, while shallow water and sand share a grip',async()=>{
 const sim=await scene('sand'),sea=new WindSea(0);
 try{
  const y=sim.matter.substrateHeight(sim,0,0),point=new Vector3(0,y+.5,0);
  sea.seaLevel=y+.04;
  const body=placeObject(sim,point);
  assert.equal(physicalGrip(sim,point,.12),1);
  assert.equal(grabBulkMaterials(sim,sea,point,.12),false);assert.ok(!sim.heldChunk&&!sea.held);
  dropBodies(sim);
  point.y=y+.04;body.setTranslation(point,true);sim.world.propagateModifiedBodyPositionsToColliders();
  assert.equal(physicalGrip(sim,point,.12),1);assert.ok(grabBulkMaterials(sim,sea,point,.12));
  assert.ok(sim.heldChunk.cut.volume>0);
  const water=waterVolume(sea);assert.ok(water>0&&water<sphereVolume(.12)*.5);
  const thinSlice=Math.PI*.04*(.12**2-.04**2/3);
  same(water,thinSlice,2e-4);
 }finally{sim.dispose();}
});

test('a large grab in shallow water withdraws just the wet layer and keeps the surface above the bed',()=>{
 const sea=new WindSea(0),point=new Vector3(),radius=.8,depth=.035;
 assert.ok(sea.liftSphere(point,radius,()=>-depth));
 same(waterVolume(sea),Math.PI*depth*(radius**2-depth**2/3));
 assert.ok(sea.height(0,0)>=-depth-1e-9);
 sea.release();for(const d of sea.drops)sea.returnDrop(d);
 same(sea.height(0,0),0);
});
