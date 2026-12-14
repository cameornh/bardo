import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, validateClothMesh} from 'nedo-web-sim';
import {nedoSurface, nedoNodes} from '../src/experiments/nedo-deformables.js';
import {FabricPatch} from '../src/fabric.js';
import {Groom} from '../src/fibers.js';

test('an authored sheet and an existing hair guide can join the same running CPU NeDO world',async()=>{
  const world=await createWorld({backend:'cpu-ref',precision:'fp32',solverIterations:2});
  try{
    const patch=new FabricPatch(0,undefined,{rows:2,cols:2});
    const triangles=Uint32Array.from(patch.cells.flatMap(({nodes:[a,b,c,d]})=>[a,c,b,b,c,d]));
    const pins=Array.from(patch.pinned.keys()).filter(i=>patch.pinned[i]);
    const fabric=world.addCloth(nedoSurface({positions:patch.rest,initialPositions:patch.positions,
      initialVelocities:patch.velocities,triangles,pins,material:{density:patch.parameters.density}}));
    world.step(2);
    const groom=new Groom(3,undefined,{guides:1});
    const strand={positions:groom.rest,initialPositions:groom.positions,initialVelocities:groom.velocities,
      pins:[0,1],width:.012,lineDensity:.0024};
    const surface=nedoSurface(strand),hair=world.addCloth(surface);
    assert.ok(validateClothMesh(surface.positions,surface.triangles).valid);
    assert.deepEqual(surface.pinnedVertices,[0,1,2,3]);
    const center=nedoNodes(strand,surface.positions);
    assert.ok(center.every((x,i)=>Math.abs(x-groom.rest[i])<1e-6));
    world.step(2);
    assert.equal(world.getStats().bodyCount,2);
    for(const [b,initial] of [[fabric,patch.positions],[hair,surface.positions]]){
      const poses=await b.readPositions();
      assert.ok(poses.every(Number.isFinite));
      assert.ok(poses.some((v,i)=>Math.abs(v-initial[i])>1e-6));
    }
    world.removeBody(fabric);world.step();
    assert.equal(world.getStats().bodyCount,1);
    const live=nedoNodes(strand,await hair.readPositions());
    assert.ok(live.subarray(0,6).every((x,i)=>Math.abs(x-groom.positions[i])<1e-6));
  }finally{world.dispose();}
});

test('a generated curved strand retains its pose, width, anchors and initial velocity',()=>{
  const positions=Float32Array.of(0,0,0, 0,.1,0, .02,.2,.1, .1,.1,.2);
  const initialPositions=positions.map((v,i)=>v+(i%3===0?.03:0)),initialVelocities=positions.map((v,i)=>i*.01);
  const strand={positions,initialPositions,initialVelocities,width:.014,lineDensity:.028,pins:[2]};
  const surface=nedoSurface(strand);
  assert.equal(surface.material.density,2);assert.deepEqual(surface.pinnedVertices,[4,5]);
  assert.ok(validateClothMesh(surface.positions,surface.triangles).valid);
  for(let i=0;i<positions.length/3;i++){
    const a=surface.positions.subarray(6*i,6*i+3),b=surface.positions.subarray(6*i+3,6*i+6);
    assert.ok(Math.abs(Math.hypot(...a.map((x,j)=>x-b[j]))-strand.width)<1e-6);
  }
  for(const [p,q] of [[surface.initialPositions,initialPositions],[surface.initialVelocities,initialVelocities]])
    assert.ok(nedoNodes(strand,p).every((x,i)=>Math.abs(x-q[i])<1e-6));
  assert.throws(()=>nedoSurface({...strand,initialPositions:new Float32Array(1)}),/same nodes/);
  assert.throws(()=>nedoSurface({...strand,width:0}),/width/);
  assert.throws(()=>nedoSurface({...strand,positions:new Float32Array(12)}),/distinct/);
});
