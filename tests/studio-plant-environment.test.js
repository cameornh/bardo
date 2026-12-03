import test from 'node:test';
import assert from 'node:assert/strict';
import {plantEnvironment} from '../src/asset-studio/plant-environment.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';

test('native vegetation keeps shadows and terrain anchored while water and edits move',()=>{
 let samples=0,edit=0;
 const land={seed:2187,climate:DEFAULT_COASTAL_CLIMATE,height(x,z){samples++;return 2*x-z;}};
 const sim={time:0,wind:{speed:4,heading:17},pondSea:{seaLevel:0,height:(x,z)=>.1*Math.sin(x+z+sim.time)},
  sand:{driftHeight:()=>.25},sandTerrain:{offset:()=>edit}};
 const field=plantEnvironment(land);
 function atOrigin(x,z){
  const {data,grid}=field.update(sim,{position:{x,z}},[-.6,1,.5]);
  const k=-4*(grid[0]+129*grid[1]);
  return Array.from(data.slice(k,k+3));
 }
 const first=atOrigin(-1,-2);
 assert.equal(samples,129*129);
 assert.equal(first[1],.25);
 assert(first[2]>0&&first[2]<=1);
 assert.deepEqual(atOrigin(0,-2),first);
 assert.equal(samples,129*130);
 assert.deepEqual(atOrigin(-3,3),first);
 sim.time=1;edit=-.125;
 const changed=atOrigin(-3,3);
 assert.equal(changed[1],.125);
 assert(Math.abs(changed[0]-.1*Math.sin(1))<1e-7);
});
