import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {wrackBanks} from '../src/asset-studio/coastal-detritus.js';
import {coastalPropsForTile,wrackCenter} from '../src/asset-studio/coastal-props.js';
import {bindBedload,bedloadPose} from '../src/asset-studio/shore-bedload.js';
import {INLAND_DIR_X as ix,INLAND_DIR_Z as iz} from '../src/asset-studio/coastal-climate.js';

test('dense and bare intervals of the same strandline survive streaming boundaries',()=>{
 const land={seed:2187,shoreDistance:(x,z)=>ix*x+iz*z,height:(x,z)=>.065*(ix*x+iz*z)};
 function survey(step){
  const rows=[];
  let strokes;
  const sink={height:land.height,remaining:()=>Infinity,begin(){strokes=[];},ribbon(...args){strokes.push(args);},
   end(x,z,r,id){if(id==='sargassum-wrack')rows.push({x,z,strokes});}};
  for(let x=-144;x<144;x+=step)for(let z=-144;z<144;z+=step)wrackBanks(land,x,z,step,0,wrackCenter,sink);
  return rows.sort((a,b)=>a.x-b.x);
 }
 const rows=survey(288);
 assert.deepEqual(rows,survey(18));
 const gaps=rows.slice(1).map((r,i)=>Math.hypot(r.x-rows[i].x,r.z-rows[i].z));
 assert.ok(gaps.some(d=>d>12));
 assert.ok(gaps.filter(d=>d<1).length>30);
 assert.ok(rows.every(r=>r.strokes.length>=4));
});

test('washed mats slide flat, stay intact and share the coastal geometry cap',()=>{
 const land=new Wetland(2187);
 let mats=0,ledges=0;
 for(let x=-4;x<=4;x++)for(let z=-5;z<=0;z++){
  const tile=coastalPropsForTile(land,x,z);
  assert.ok(tile.ellipsoids.length<=340);
  for(const e of tile.ellipsoids){
   // Ledges now have an anchor for the colonies they support. Continue
   // checking ungrouped deposits too, without counting living benthos.
   const ledge=tile.items[e.anchor?.itemIndices[0]]?.materialId==='limestone-ledge';
   if(e.cy<-.3&&(!e.anchor||ledge)&&!e.benthic&&e.cy-land.height(e.cx,e.cz)<.35){
    assert.ok(e.deposit.every(Number.isFinite));ledges++;
   }
  }
  for(const g of tile.groups??[])if(g.wrackBank){
   mats++;
   assert.ok(g.indices.length>=4);
   const load=bindBedload(tile,g);
   const pose=bedloadPose(load,{height:()=>2,seaLevel:0},land);
   assert.equal(pose.angle,0);
   assert.ok(pose.travel>0 && pose.travel<1.35);
  }
 }
 assert.ok(mats>10&&ledges>10);
});
