import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray} from 'three';
import {StudioPhysics,loadPhysics} from '../src/asset-studio/physics.js';
import {physicalGrip,advancePhysicalGrip,fixtureDepth,handForce} from '../src/asset-studio/physical-hand.js';
import {clampHandDepth,handReach,handSizes} from '../src/asset-studio/grab-gesture.js';
import {seedLibrary,stamp,transform} from '../src/asset-studio/model.js';
import {jointDefaults} from '../src/asset-studio/physics-data.js';
import {dropBodies} from '../src/asset-studio/sphere-grip.js';
import {RodMaterialStudy} from '../src/experiments/rod-material-study.js';
import {sheetContactGuard} from '../src/experiments/sheet-contact-guard.js';
import {FabricContactWorld} from '../src/fabric-contact.js';

const R=await loadPhysics();
test('two heavy placed bodies share one force budget and an anchored fixture keeps its mount',()=>{
 const sim=new StudioPhysics(R,0),p=new Vector3();
 try{
  function box(x,mass,fixed=false){
   const b=sim.world.createRigidBody((fixed?R.RigidBodyDesc.fixed():R.RigidBodyDesc.dynamic()).setTranslation(x,0,0));
   sim.world.createCollider(R.ColliderDesc.cuboid(.04,.04,.04).setMass(mass),b);return b;
  }
  const a=box(-.1,55),b=box(.1,45),fixed=box(1,10,true);
  const record={body:fixed,forceSamples:[]};sim.bodies.set('foundation',record);
  assert.equal(physicalGrip(sim,p,.2),2);
  sim.sphereGrip.target.y=100;
  const dt=1/60;advancePhysicalGrip(sim,dt);
  const applied=(a.linvel().y*a.mass()+b.linvel().y*b.mass())/dt;
  assert.ok(Math.abs(applied-handForce)<.01);assert.equal(b.translation().y,0);
  dropBodies(sim);assert.equal(physicalGrip(sim,p.set(1,0,0),.2),1);
  sim.sphereGrip.target.y+=6;advancePhysicalGrip(sim,dt);
  assert.ok(fixed.isFixed());assert.ok(record.forceSamples[0].force.length()>200);
 }finally{sim.world.free();}
});
test('pulling the same placed object releases a weak joint and preserves a stronger one',async()=>{
 for(const [strength,breaks] of [[35,true],[1500,false]]){
  const library=seedLibrary(),asset=library.assets[0],part=asset.parts[0];
  asset.parts=[part];part.physics={fixed:false};part.transform.position=[0,1,0];
  part.stamps=[stamp('sphere','add',[0,0,0],[.16,.16,.16],'wood')];
  part.joint={...jointDefaults(),parentId:'ground',type:'fixed',anchor:[0,1,0],breakForce:strength};
  library.world.instances=[{id:'test-body',assetId:asset.id,transform:transform()}];
  const sim=await StudioPhysics.create(library,'world',asset.id,0);
  try{
   assert.equal(physicalGrip(sim,new Vector3(0,1,0),.08),1);
   assert.equal(sim.joints.length,1);sim.sphereGrip.target.x+=3;
   for(let i=0;i<18;i++)sim.step();
   assert.equal(sim.joints.length,breaks?0:1);
  }finally{sim.dispose();}
 }
});
test('a sphere can contact the middle of a drawn segment or a sheet face without enclosing a node',()=>{
 const sim=new StudioPhysics(R,0);
 try{
  const rod=sim.addRod({points:[[0,1,0],[1,1,0]],radius:.01,lineDensity:1});
  const sheet=sim.addFabric({positions:[0,2,0,1,2,0,0,2,1],triangles:[0,1,2],material:{density:1}});
  const ray=new Ray(new Vector3(.25,3,.25),new Vector3(0,-1,0));
  assert.ok(Math.abs(fixtureDepth(sim,ray,5)-1)<1e-5);
  for(const [p,body] of [[new Vector3(.5,1,0),rod],[new Vector3(.25,2,.25),sheet]]){
   assert.equal(physicalGrip(sim,p,.03),1);assert.equal(sim.sphereGrip.soft[0].body,body);
   sim.sphereGrip.target.x+=.3;advancePhysicalGrip(sim,1/60);dropBodies(sim);
  }
  assert.ok(rod.vel.every(v=>v.x>0));assert.ok(sheet.velocities[0]>0);
  for(const r of handSizes){assert.ok(clampHandDepth(100,r)+r<=handReach);assert.ok(clampHandDepth(-1,r)>r);}
 }finally{sim.world.free();}
});
for(const kind of ['paper','foil'])test(kind+' crumples, clears every pin, settles without spin and wakes under load',()=>{
 for(const beach of [false,true]){
  const s=new RodMaterialStudy(kind),b=s.body,w=new FabricContactWorld(),floor=x=>.005*x;
  const ground=dt=>b.collide(null,dt,.002,[],floor);
  w.add(b,s.descriptor.triangles,{begin:dt=>{s.updateFold(dt,s.time);b.begin(dt,{gravity:9.81,damping:s.squeeze?28:s.crumpled?9:.5});},
   collide:ground,finish:dt=>{if(s.crumpled)ground(dt);b.finish(dt);}});
  function step(){if(beach){w.step(1/60,2);s.time+=1/60;}else s.step();}
  for(let i=0;i<70;i++)step();s.crumple();
  const mesh=sheetContactGuard(b,s.descriptor.triangles);
  for(let i=0;i<360;i++){
   step();if(i%12===0)assert.equal(mesh.intersections(),0);
  }
  assert.ok(b.inverseMass.every(x=>x>0));
  const pose=b.positions.slice();
  assert.ok(b.contactSleeping);
  for(let i=0;i<120;i++)step();
  assert.deepEqual(b.positions,pose);
  const spans=[0,1,2].map(k=>{const axis=pose.filter((v,i)=>i%3===k);return Math.max(...axis)-Math.min(...axis);});
  assert.ok(Math.max(...spans)<.35&&Math.min(...spans)>.1);
  for(let i=0;i<b.count;i++)assert.ok(pose[3*i+1]>=(beach?floor(pose[3*i])+.002:.006)-1e-6);
  b.impulse([0,.9,0]);step();assert.ok(b.positions.some((v,i)=>v>pose[i]+.002));
 }
});
