import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector2} from 'three';
import {BED_SPACING,BED_SIDE,updateWaterColumn} from '../src/asset-studio/coastal-water-column.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../src/asset-studio/coastal-climate.js';

test('the optical bed survey stays world-anchored and follows terrain edits and drift',()=>{
 let reads=0;
 const ground={version:0,base:{version:0},height(x,z){reads++;return x/8-z/4+this.version+this.base.version;}};
 const bed={value:new Float32Array(BED_SIDE**2)},u={columnBed:bed,columnOrigin:{value:new Vector2()}};
 const survey=x=>updateWaterColumn(u,ground,{x,z:.5});
 survey(.2);
 const old=bed.value.slice(),count=old.length;
 assert.equal(reads,count);
 survey(BED_SPACING-.1);assert.equal(reads,count);
 survey(BED_SPACING+.1);
 assert.equal(reads,2*count);
 for(let j=0;j<BED_SIDE;j++)for(let i=0;i<BED_SIDE-1;i++)assert.equal(bed.value[j*BED_SIDE+i],old[j*BED_SIDE+i+1]);
 const first=bed.value[0];
 ground.version++;survey(BED_SPACING+.1);assert.equal(bed.value[0],first+1);
 ground.base.version++;survey(BED_SPACING+.1);assert.equal(bed.value[0],first+2);
});

test('the Gulf shelf deepens smoothly beyond the existing nearshore sandbar',()=>{
 const land=new Wetland(2187),[sx,,sz]=land.transectViewpoints().nearshore.target;
 const shore=land.shoreDistance(sx,sz);
 function elevation(offshore){
  const distance=shore+offshore;
  return land.height(sx-INLAND_DIR_X*distance,sz-INLAND_DIR_Z*distance);
 }
 assert.ok(elevation(4)>-.31&&elevation(4)<-.20);
 assert.ok(elevation(33)>elevation(23));
 assert.ok(elevation(125)<-6&&elevation(125)>-7);
 assert.ok(elevation(275)<-9&&elevation(275)>-10.5);
 assert.ok(Math.abs(elevation(126)-elevation(125))<.08);
});
