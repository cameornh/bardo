import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {StudioPhysics,loadPhysics} from '../src/asset-studio/physics.js';
import {RodRigidContacts} from '../src/asset-studio/rod-rigid-contact.js';
import {driftwoodRig,pullRig} from '../src/experiments/driftwood-rig.js';
import {RodMaterialStudy} from '../src/experiments/rod-material-study.js';

const R=await loadPhysics();
function scene(){
  const sim=new StudioPhysics(R,9.81);
  sim.flatFloor=sim.world.createCollider(R.ColliderDesc.cuboid(4,.02,4).setTranslation(0,-.02,0));
  return sim;
}
function clock(sim){
  const rods=sim.paintedHinges.rodWorld;
  rods.rigidContacts=new RodRigidContacts(sim);rods.floor=()=>0;
  return ()=>{sim.world.step();rods.advance(sim.world.timestep);};
}
test('a held cord moves the loose fork, and a held fork carries the weighted cord through contact',()=>{
  for(const kind of ['wood','cord']){
    const sim=scene();
    try{
      const rig=driftwoodRig(sim,new Vector3()),step=clock(sim);
      for(let i=0;i<60;i++)step();
      const initial=new Vector3().copy(rig.body.translation()),node=rig.rod.p[12].clone();
      const grab={kind,local:new Vector3(0,.2,0),index:12,target:new Vector3()};
      for(let i=0;i<100;i++){
        grab.target.copy(kind==='wood'?initial:node);
        if(kind==='wood')grab.target.y+=.2;
        grab.target.x+=Math.min(1,i/75)*.55;grab.target.y+=Math.min(1,i/75)*.28;
        pullRig(rig,grab,sim.world.timestep);step();
      }
      assert.ok(rig.body.translation().x-initial.x>.22);
      assert.ok(rig.rod.p[12].x-node.x>.22);
      assert.ok(rig.rod.maxStrain()<.2);
      assert.ok(sim.paintedHinges.rodWorld.rigidContacts.count>0);
      pullRig(rig,null,sim.world.timestep);assert.equal(rig.rod.grab,null);
      rig.remove();assert.equal(sim.freeRodProps.size,0);
    }finally{sim.world.free();}
  }
});
test('the same finite segment contacts balls, boxes, convex hulls and triangle meshes, skipping sensors',()=>{
  for(const kind of ['ball','box','hull','mesh','sensor']){
    const sim=scene();
    try{
      const dynamic=kind!=='mesh',desc=dynamic?R.RigidBodyDesc.dynamic():R.RigidBodyDesc.fixed();
      const b=sim.world.createRigidBody(desc.setTranslation(0,.5,0));
      const shape=kind==='box'?R.ColliderDesc.cuboid(.1,.10,.16):
        kind==='hull'?R.ColliderDesc.convexHull(new Float32Array([-.1,-.1,-.12,.1,-.1,-.12,0,.12,-.12,0,0,.14])):
        kind==='mesh'?R.ColliderDesc.trimesh(new Float32Array([-.2,.09,-.2,0,.09,.2,.2,.09,-.2]),new Uint32Array([0,1,2])):
        R.ColliderDesc.ball(.15);
      sim.world.createCollider(shape.setSensor(kind==='sensor').setDensity(110),b);
      const rod=sim.addRod({points:[[-.4,.61,-.09],[.4,.61,-.09]],radius:.04,lineDensity:1});
      const step=clock(sim);step();
      const count=sim.paintedHinges.rodWorld.rigidContacts.count;
      if(kind==='sensor')assert.equal(count,0);else assert.ok(count>0,kind);
      if(dynamic&&kind!=='sensor')assert.ok(b.linvel().y<-.09,kind+' reacts');
      assert.ok(rod.p.every(p=>Number.isFinite(p.y)));
    }finally{sim.world.free();}
  }
});
test('after the hand releases a crumple both materials keep multiple creases and fabric and grooms respond to a sweep',()=>{
  for(const kind of ['foil','paper']){
    const s=new RodMaterialStudy(kind);s.crumple();
    for(let i=0;i<130;i++)s.step();
    assert.equal(s.squeeze,null);
    assert.ok(s.body.folds.filter(f=>Math.abs(f.rest)>.2).length>5);
    assert.ok(s.body.positions.every(Number.isFinite));
  }
  for(const kind of ['fabric','hair','fur']){
    const s=new RodMaterialStudy(kind);
    const point=()=>s.rod?s.rod.p.at(-1).toArray():Array.from(s.body.positions.slice(-3));
    const start=new Vector3(...point());s.excite();let excursion=0;
    for(let i=0;i<30;i++){s.step();excursion=Math.max(excursion,start.distanceTo(new Vector3(...point())));}
    assert.ok(excursion>.015,kind);
  }
});
