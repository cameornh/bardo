import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';

test('shallow shelf deposits follow the bed, reproduce and fit the coastal tile budget',()=>{
 const land=new Wetland(2187);
 const [x,,z]=land.transectViewpoints().nearshore.target;
 const kinds=new Set();
 let deep=false,checkedRepeat=false;
 for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
  const tx=Math.floor(x/REED_TILE)+i,tz=Math.floor(z/REED_TILE)+j;
  const tile=coastalPropsForTile(land,tx,tz);
  assert.ok(tile.ellipsoids.length<=340);
  const deposits=tile.items.filter(item=>item.anchor?.seafloor);
  if(deposits.length && !checkedRepeat){
   assert.deepEqual(coastalPropsForTile(land,tx,tz).items,tile.items);
   checkedRepeat=true;
  }
  for(const item of deposits){
   kinds.add(item.materialId);
   const {baseH,indices}=item.anchor;
   deep ||= baseH < -3.2;
   const base=tile.ellipsoids[indices[0]];
   assert.ok(Math.abs(base.cy-baseH)<Math.abs(base.ny));
   for(const index of indices)assert.ok(tile.ellipsoids[index].deposit.every(Number.isFinite));
   if(item.materialId==='pore-sponge')assert.ok(indices.some(index=>tile.ellipsoids[index].porous));
  }
 }
 assert.ok(deep);
 assert.deepEqual(kinds,new Set(['pore-sponge','algal-crust','reef-chip','ribbed-valve','shell-grit']));
});
