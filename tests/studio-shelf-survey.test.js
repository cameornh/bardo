import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {naturalShelf} from '../src/asset-studio/coastal-props.js';
import {facePlanes,rockTop} from '../src/asset-studio/island-shore/rock-shape.js';
import {shelfSurface,shelfPatch} from '../src/asset-studio/island-shore/shelf-flow.js';
import {restingSurface} from '../src/asset-studio/island-shore/waterline.js';
import {CELL,key} from '../src/asset-studio/island-shore/pools.js';

// Independent exhaustive reference. Try every column in the full survey
// rectangle against every plane, including those behind the visible face.
function exhaustive(tile,group){
 const tops=new Map();
 for(const index of group.indices){
  const e=tile.ellipsoids[index],planes=facePlanes(e),skin=rockTop(e,planes);
  const rx=1.6*Math.hypot(e.ax,e.bx,e.nx),rz=1.6*Math.hypot(e.az,e.bz,e.nz);
  for(let j=Math.ceil((e.cz-rz)/CELL);j*CELL<=e.cz+rz;j++)
   for(let i=Math.ceil((e.cx-rx)/CELL);i*CELL<=e.cx+rx;i++){
    const x=i*CELL,z=j*CELL;
    let lo=-Infinity,hi=Infinity;
    for(const {n,d} of planes){
     const room=d-n.x*(x-e.cx)-n.z*(z-e.cz);
     if(n.y>1e-7)hi=Math.min(hi,room/n.y);
     else if(n.y< -1e-7)lo=Math.max(lo,room/n.y);
     else if(room<0)lo=Infinity;
    }
    const k=key(i,j),h=lo<=hi?e.cy+hi:-Infinity;
    assert.equal(skin.height(x,z,true),lo<=hi?e.cy+lo:-Infinity);
    if(h>(tops.get(k)?.h??-Infinity))tops.set(k,{x,z,k,h});
   }
 }
 return tops;
}

test('row clipping preserves exposed shelves, solution pans and outlet levels',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 let wet=0;
 for(const [i,j] of [[-3,-4],[2,-6],[7,-9]]){
  const tile=naturalShelf(land,i,j),g=tile.groups.find(g=>g.outcrop);
  const slow=exhaustive(tile,g),fast=shelfSurface(tile,g);
  assert.deepEqual([...fast],[...slow]);
  const fill=surface=>restingSurface(shelfPatch(surface,(x,z)=>land.height(x,z)),g.datum+land.barrierRunup);
  const pans=fill(fast);
  assert.deepEqual(pans,fill(slow));
  wet+=pans.size;
 }
 assert.ok(wet>0);
});

test('grazing grid points survive exact edges, tilt and inverted axes',()=>{
 const planes=[[1,0,0,1],[-1,0,0,1],[0,1,0,1],[0,-1,0,1],[0,0,1,1],[0,0,-1,1]];
 const e={cx:-.25,cy:.4,cz:0,ax:.5,ay:0,az:0,bx:0,by:0,bz:.25,nx:0,ny:-.25,nz:0,planes};
 const tile={ellipsoids:[e]},g={indices:[0]};
 assert.equal(shelfSurface(tile,g).size,9*5);
 for(const tilt of [0,1e-9,-.25,.4]){
  e.ay=tilt;e.nx=tilt;
  assert.deepEqual([...shelfSurface(tile,g)],[...exhaustive(tile,g)]);
 }
});
