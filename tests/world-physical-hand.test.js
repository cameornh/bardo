import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray} from 'three';
import {StudioPhysics,loadPhysics} from '../src/asset-studio/physics.js';
import {physicalGrip,softGrip,advancePhysicalGrip,fixtureDepth,gripDisplayCenter,handForce} from '../src/asset-studio/physical-hand.js';
import {clampHandDepth,handReach,handSizes} from '../src/asset-studio/grab-gesture.js';
import {seedLibrary,stamp,transform} from '../src/asset-studio/model.js';
import {jointDefaults} from '../src/asset-studio/physics-data.js';
import {liftGround,moveChunk,releaseChunk} from '../src/asset-studio/ground-interaction.js';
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
  assert.ok(fixed.isFixed());assert.ok(record.forceSamples[0].force.length()>.99*handForce);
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
   sim.sphereGrip.target.x+=.3;advancePhysicalGrip(sim,1/60);if(body===rod)sim.paintedHinges.rodWorld.advance(1/60);dropBodies(sim);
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

test('the indicator follows actual resistance and remains between the anchor and the requested depth',()=>{
 const sim=new StudioPhysics(R,0),center=new Vector3(0,1,0),out=new Vector3();
 try{
  const fixed=sim.world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(0,1,0));
  sim.world.createCollider(R.ColliderDesc.ball(.1),fixed);
  physicalGrip(sim,center,.15);
  const target=center.clone().add(new Vector3(2,0,0));
  gripDisplayCenter(sim,target,.15,out);assert.ok(out.x>0&&out.x<.4);
  fixed.setTranslation(target,true);
  gripDisplayCenter(sim,target,.15,out);assert.ok(out.distanceTo(target)<1e-6);
  assert.equal(handReach,18);assert.equal(handForce,825);
 }finally{sim.world.free();}
});
test('a visible follower is pickable and a pinned hair bundle bends under the hand',()=>{
 const sim=new StudioPhysics(R,0),study=new RodMaterialStudy('hair'),rod=study.groom[0];
 try{
  for(const r of study.groom)sim.addRod(r);
  const mid=rod.p[5].clone(),origin=mid.clone();origin.x+=.006;origin.z+=1;
  const ray=new Ray(origin,new Vector3(0,0,-1)),d=fixtureDepth(sim,ray,4,.002);
  assert.ok(Math.abs(d-1)<.3);
  const center=ray.at(d,new Vector3());
  assert.ok(physicalGrip(sim,center,.08)>0);
  const s=sim.sphereGrip.soft.find(s=>s.body===rod)??sim.sphereGrip.soft[0],id=s.ids[s.w.indexOf(Math.max(...s.w))];
  const start=s.body.p[id].clone(),root=s.body.p[0].clone();
  sim.sphereGrip.target.x+=.2;
  for(let i=0;i<50;i++){advancePhysicalGrip(sim,1/60);study.step();}
  assert.ok(s.body.p[id].x>start.x+.04);
  assert.deepEqual(s.body.p[0],root);
  dropBodies(sim);study.releaseSupports();for(let i=0;i<35;i++)study.step();
  assert.ok(s.body.p[0].y<root.y-.4);
 }finally{sim.world.free();}
});
test('releasing fixture supports clears both translation and twist clamps and is repeatable',()=>{
 for(const kind of ['vine','spring','hair','fur','paper','foil','fabric']){
  const s=new RodMaterialStudy(kind);
  if(kind==='vine'||kind==='foil')s.excite();
  assert.ok(s.hasSupports);
  s.releaseSupports();s.releaseSupports();assert.equal(s.hasSupports,false);
  for(const r of s.world.rods)assert.ok(r.edges.every(e=>e.iw>0)&&r.w.every(w=>w>0));
  s.step();assert.equal(s.hasSupports,false);
 }
});
test('a heavy held handful keeps its volume and cut until release, including wet sand',async()=>{
 for(const wet of [0,1]){
  const lib=seedLibrary();lib.world.instances=[];lib.world.groundMaterialId='sand';lib.world.wind={speed:0,heading:0};
  lib.materials.find(m=>m.id==='sand').moisture=wet;
  const sim=await StudioPhysics.create(lib,'world','arch'),bed=sim.sandTerrain;
  try{
   const point=new Vector3(0,bed.height(0,0),0);
   physicalGrip(sim,point,.8);assert.ok(liftGround(sim,point,.8));
   const c=sim.heldChunk,volume=c.cut.volume,heldHeight=bed.height(0,0);
   sim.sphereGrip.mass=c.body.mass();assert.ok(c.body.mass()*9.81>handForce);
   const target=point.clone();target.y+=2;moveChunk(sim,target);
   for(let i=0;i<140;i++)sim.step();
   assert.equal(sim.heldChunk,c);assert.equal(bed.height(0,0),heldHeight);
   assert.equal(sim.matter.count,0);assert.ok(c.body.translation().y<target.y-.5);
   dropBodies(sim);releaseChunk(sim);
   const group=[...sim.matter.parts.values()][0];
   assert.equal(group.capillary,!!wet);
   assert.ok(Math.abs(group.packets.reduce((s,p)=>s+p.volume,0)-volume)<1e-8);
   assert.equal(bed.heldCut,null);
   for(let i=0;i<60;i++)sim.step();
   if(wet)assert.ok(group.packets.some(p=>p.contacts>0));
   else assert.notEqual(bed.height(0,0),heldHeight);
  }finally{sim.dispose();}
 }
});

test('regrabbing loose sand holds grain spacing until the hand opens',async()=>{
 const lib=seedLibrary();lib.world.instances=[];lib.world.groundMaterialId='sand';
 const sim=await StudioPhysics.create(lib,'world','arch'),m=sim.groundMaterial;
 try{
  const center=new Vector3(0,1,0),packets=[-.08,.08].map(x=>({
   position:center.clone().add(new Vector3(x,0,0)),radius:.06,volume:.001,material:m
  }));
  sim.matter.addPackets(sim,'handful',m,packets);
  assert.equal(physicalGrip(sim,center,.22),2);
  const joint=sim.sphereGrip.grainJoints[0];assert.ok(joint.isValid());
  sim.sphereGrip.target.y+=.5;
  for(let i=0;i<50;i++)sim.step();
  const [a,b]=packets.map(p=>new Vector3().copy(p.body.translation()));
  assert.ok(a.y>1.25&&Math.abs(a.distanceTo(b)-.16)<.002);
  dropBodies(sim);assert.equal(joint.isValid(),false);assert.ok(packets.every(p=>!p.sphereHeld));
 }finally{sim.dispose();}
});

test('a folded foil sheet crumples, can be lifted by its layers, and settles after a second drop',()=>{
 const study=new RodMaterialStudy('foil'),body=study.body;
 const sim={paintedHinges:{},world:{gravity:new Vector3(0,-9.81,0)},
  fabrics:{contacts:study.surfaceContacts,objects:new Set([body])}};
 const waitForRest=()=>{
  for(let i=0;i<720;i++){
   study.step();
   if(!study.squeeze&&body.contactSleeping)return;
  }
  assert.fail('foil did not settle within twelve simulated seconds');
 };
 study.excite();for(let i=0;i<100;i++)study.step();
 study.crumple();waitForRest();
 const start=new Vector3().fromArray(body.positions,24),height=()=>Math.max(...body.positions.filter((_,i)=>i%3===1)),before=height();
 assert.equal(softGrip(sim,start,.08),1);
 for(let i=0;i<90;i++){
  sim.sphereGrip.target.y=start.y+Math.min(.65,i*.01);
  advancePhysicalGrip(sim,1/60);study.step();
 }
 assert.ok(height()>before+.3);
 dropBodies(sim);waitForRest();
 assert.equal(sheetContactGuard(body,study.descriptor.triangles).intersections(),0);
 const rest=body.positions.slice();for(let i=0;i<60;i++)study.step();assert.deepEqual(body.positions,rest);
});
