import test from 'node:test';
import assert from 'node:assert/strict';
import {leafHabitat,packLeafTraits} from '../src/asset-studio/coastal-leaf-life.js';
import {fitStands} from '../src/asset-studio/stand-lod.js';

test('needlerush keeps its own pigment without changing marsh water or nutrient response',()=>{
 const bank={moisture:.7,depthToWater:.16,salinity:.56,saltSpray:.05,organicMatter:.7,sandMobility:.02};
 const rush=leafHabitat('needlerush',bank),grass=leafHabitat('smooth-cordgrass',bank);
 assert.deepEqual(rush.slice(0,3),grass.slice(0,3));
 assert.ok(rush[3]>0&&grass[3]===0);
 assert.equal(packLeafTraits(grass),grass[1]);

 // A rush occupies four times the area of a half-size neighbour.
 const row={x:0,y:0,z:0,variant:0,size:1,leafSite:rush};
 const meta=[{guild:'wetland',specMax:80,footprint:{area:1,y:.5,hh:.2,rr:.04,rgb:[.1,.1,.1],ao:1}}];
 const [stand]=fitStands([row,{...row,size:.5,leafSite:grass}],meta);
 assert.ok(Math.abs(stand.leafSite[3]-rush[3]*.8)<1e-12);
 for(const site of [rush,grass,stand.leafSite,[0,.375,.84,.6]]){
  const value=Math.fround(packLeafTraits(site)),pigment=Math.floor(value*.5);
  assert.equal(value-2*pigment,site[1]);
  assert.ok(Math.abs(pigment/255-site[3])<=.5/255);
 }
});
