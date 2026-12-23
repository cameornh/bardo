import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalGroundContact} from '../src/asset-studio/coastal-ground-contact.js';
import {faunaContact} from '../src/asset-studio/island-shore/support.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

for(const key of ['wilsons-plover','american-oystercatcher','diamondback-terrapin','beetle']){
 test(`the ${key} camera samples distant sand without moving the live terrain grid`,()=>{
  const land={height:(x,z)=>.2+.001*x-.002*z,climate:{dayOfYear:155,seaLevelOffset:0}};
  const wind={driftHeight:()=>.035};
  const edits={version:1,offset:()=>.012,shoreBed:{version:2,islands:[]}};
  const grid=new CoastalGroundContact(),origin={x:25,z:-37};
  grid.update(land,origin,wind,edits);
  const live=faunaContact(grid);
  const height=live.height(origin.x,origin.z),xs=grid.x.slice(),zs=grid.z.slice();
  // Beyond the current camera's fine sand range, a local sample must
  // still include both the wind deposit and the sculpted surface.
  const x=-70,z=31,y=land.height(x,z)+.006;
  const animal={speciesId:key==='beetle'?'tiger-beetle':key,x,y,z,yaw:.3,len:key==='beetle'?.014:.2,lifeStage:'adult'};
  const sim={land,agents:[animal]};
  for(const bed of [live,grid,{land,wind,edits},null]){
   const shot=smallWildlifeView(sim,land,key,origin,bed);
   assert.ok(shot.position.every(Number.isFinite));
   assert.ok(Math.abs(shot.target[1]-y-(bed ? .047 : 0))<1e-8);
   assert.equal(animal.y,y);
   assert.deepEqual([grid.ex,grid.ez,grid.editVersion,live.editVersion],[origin.x,origin.z,1,3]);
   assert.deepEqual(grid.x,xs);
   assert.deepEqual(grid.z,zs);
   assert.equal(live.height(origin.x,origin.z),height);
  }
 });
}
