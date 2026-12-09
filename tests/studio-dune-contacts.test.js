import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '@dimforge/rapier3d-compat';
import {seedLibrary} from '../src/asset-studio/model.js';
import {WindSand,SAND_SIDE as N,SAND_METRES as L} from '../src/asset-studio/wind-sand.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {DuneContacts} from '../src/asset-studio/loose-matter.js';

test('sleeping tiles catch up on wake and small shared-edge edits reach both colliders',async t=>{
 await R.init();
 const world=new R.World({x:0,y:-9.81,z:0});
 t.after(()=>world.free());
 const sand=new WindSand({height:(x,z)=>.003*x+.005*z});
 const groundMaterial=seedLibrary().materials.find(m=>m.id==='sand');
 const terrain=new SandTerrain(sand,groundMaterial),dunes=new DuneContacts();
 const packet={position:{x:L/2,z:L/2},radius:.05,resting:true,body:world.createRigidBody(R.RigidBodyDesc.dynamic())};
 const sim={world,R,sand,groundMaterial,time:0,sandTerrain:terrain,ground:world.createRigidBody(R.RigidBodyDesc.fixed()),
  matter:{parts:new Map([[0,{capillary:true,packets:[packet]}]]),beds:new Map()},
  bodies:new Map([[0,{body:{translation:()=>({x:1.5*L,z:L/2})},probeRadius:1}]])};
 const update=()=>{sim.time+=.2;dunes.update(sim);};
 update();
 const left=dunes.tiles.get('0,0'),right=dunes.tiles.get('1,0');
 const original=left.heightfieldHeights();
 packet.body.sleep();
 sand.transfer(.6,.8,20,groundMaterial,.08);
 update();
 assert.ok(packet.body.isSleeping());
 assert.deepEqual(left.heightfieldHeights(),original);
 packet.body.wakeUp();
 update(); // No new wind event. Only the skipped tile needs to catch up.
 assert.notDeepEqual(left.heightfieldHeights(),original);
 const edge=N*(N+1)+N/2;
 const before=left.heightfieldHeights()[edge];
 assert.equal(before,right.heightfieldHeights()[N/2]);
 terrain.change(N,N/2,.0003);
 update();
 const after=left.heightfieldHeights()[edge];
 assert.ok(Math.abs(after-before-.0003)<1e-6);
 assert.equal(after,right.heightfieldHeights()[N/2]);
 for(const [tile,offset] of [[left,-1],[right,1]]){
  const x=L+offset*L/N,z=L/2;
  const ray=new R.Ray({x,y:2,z},{x:0,y:-1,z:0});
  assert.ok(Math.abs(2-tile.castRay(ray,5,true)-terrain.height(x,z))<1e-5);
 }
});
