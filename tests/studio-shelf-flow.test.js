import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {coastalPropsForTile,naturalShelf} from '../src/asset-studio/coastal-props.js';
import {SHELF_REACH} from '../src/asset-studio/island-shore/shell-bed.js';
import {Pools,key,CELL,AREA} from '../src/asset-studio/island-shore/pools.js';
import {seatShelf,spillLevels,shelfSurface,fallingSheets} from '../src/asset-studio/island-shore/shelf-flow.js';

const land=new Wetland(2187,undefined,null,1,initialRunup);
const budget=p=>assert.ok(Math.abs(p.volume()+p.transit+p.infiltration-p.exchange-p.initial)<1e-9);
test('a terrace retains water only up to the lowest escape route',()=>{
 const cells=new Map();
 for(let i=0;i<7;i++)for(let j=0;j<7;j++){
  const k=key(i,j),r=Math.max(Math.abs(i-3),Math.abs(j-3));
  cells.set(k,{k,bed:r===2?(i===5&&j===4?.17:.53):0});
 }
 spillLevels(cells);
 assert.equal(cells.get(key(3,3)).sill,.17);
 assert.equal(cells.get(key(0,3)).sill,0);
});

test('distant and near shelves agree on the floor and extent of protruding ledges and low pavements',()=>{
 for(const [i,j,high] of [[2,-6,true],[7,-9,false]]){
  const full=coastalPropsForTile(land,i,j,null,true,true),tile=naturalShelf(land,i,j);
  const g=tile.groups.find(g=>g.outcrop);
  assert.ok(g.platform.length>=7);
  const cells=shelfSurface(tile,g);
  assert.deepEqual(cells,shelfSurface(full,full.groups.find(h=>h.outcrop)));
  const rows=[...cells.values()],heights=rows.map(c=>c.h-land.height(c.x,c.z));
  assert.ok(rows.some(c=>land.shoreDistance(c.x,c.z)<0));
  assert.ok(rows.some(c=>land.shoreDistance(c.x,c.z)>0));
  assert.ok(cells.size*AREA>20);
  if(high)assert.ok(Math.max(...heights)>1);
  else assert.ok(heights.filter(h=>h>0&&h<.18).length>heights.length*.3);
 }
});

test('incident water overtops solids, falls, foams and stays accounted for after partial removal',()=>{
 let level=0;
 const pools=new Pools({openHeight:()=>level},(x,z)=>land.height(x,z));
 const tile=naturalShelf(land,2,-6),g=tile.groups.find(g=>g.outcrop);
 seatShelf(pools,'s',tile,g,initialRunup);
 const cells=[...pools.cells.values()];
 assert.ok(cells.some(c=>c.rock===c.bed&&c.bed>level&&c.d>.004));
 let peak=0,impact=false;
 for(let i=0;i<66;i++){
  level=.57*Math.sin(i*.12);
  pools.advance(1/24);
  if(pools.falls.length){
   const f=pools.falls[0],rows=fallingSheets(pools.falls,f.from,[]);
   assert.ok(rows.length&&rows.every(r=>r.ay<0&&r.maxRange<0));
   assert.ok(f.top>f.into.head&&f.drop>CELL*.55&&pools.transit>0);
   peak=Math.max(peak,pools.transit);
  }
  if(cells.some(c=>c.foam>.02))impact=true;
  budget(pools);
 }
 assert.ok(peak>.0001&&impact);
 const before=pools.volume(),old=new Map(cells.map(c=>[c.k,c.bed]));
 g.indices=g.indices.filter((_,i)=>i%3);
 seatShelf(pools,'s',tile,g,initialRunup);
 assert.ok(cells.some(c=>c.bed<old.get(c.k)-.02));
 assert.ok(Math.abs(pools.volume()-before)<1e-8);
 pools.barriers([]);
 pools.advance(1/24,true);
 assert.ok(cells.some(c=>c.finite===1&&c.rock===c.bed));
 budget(pools);
});

test('a cold shelf fills the same pans as a live one without activating its simulation',async()=>{
 const {restingWater}=await import('../src/asset-studio/island-shore/resting-water.js');
 const basins=restingWater(land);
 const tile=naturalShelf(land,2,-6),g=tile.groups.find(g=>g.outcrop);
 const p=g.platform,open=-.5;
 const pools=new Pools({openHeight:()=>open},(x,z)=>land.height(x,z));
 pools.basins=basins;
 const visible=basins.visible(p.x,p.z,12);
 const full=[...visible.values()].find(c=>c.bias>.4);
 assert.ok(full);
 const {x,z,bias}=full;
 assert.equal(pools.surface(x,z,open),bias);
 assert.equal(pools.surface(x,z,1.8),1.8);
 assert.equal(pools.cells.size,0);
 seatShelf(pools,'s',tile,g,initialRunup);
 assert.ok(Math.abs(pools.surface(x,z,open)-bias)<1e-8);
 const active=pools.get(x,z);
 active.d=0;pools.advance(1/24);
 assert.ok(pools.surface(x,z,open)<bias);
});

test('a regional pavement connects across streaming boundaries in actual exposed stone',()=>{
 const sites=[[5,-8],[6,-8],[7,-9],[8,-9],[9,-10]];
 const bed=new Map();
 let previous,source;
 for(const [i,j] of sites){
  const tile=naturalShelf(land,i,j),g=tile.groups.find(g=>g.outcrop);
  assert.equal(g.formation,3);
  source??=g.platform.source;
  assert.equal(g.platform.source,source);
  assert.ok(g.r<SHELF_REACH);
  const cells=shelfSurface(tile,g);
  if(previous)assert.ok([...cells.keys()].some(k=>previous.has(k)));
  previous=cells;
  for(const [k,p] of cells)if(p.h>land.height(p.x,p.z))bed.set(k,p);
 }
 // Re-enter in reverse, with the full prop generator.
 for(const [i,j] of sites.reverse()){
  const tile=coastalPropsForTile(land,i,j,null,true,true);
  const loose=naturalShelf(land,i,j);
  const surface=t=>shelfSurface(t,t.groups.find(g=>g.outcrop));
  assert.deepEqual(surface(tile),surface(loose));
 }
 let widest=0,largest=0;
 while(bed.size){
  const queue=[bed.values().next().value];
  let min=Infinity,max=-Infinity;
  bed.delete(queue[0].k);
  for(const p of queue){
   min=Math.min(min,p.x);max=Math.max(max,p.x);
   for(const d of [-1,1,key(0,1),key(0,-1)]){
    const c=bed.get(p.k+d);
    if(c){queue.push(c);bed.delete(c.k);}
   }
  }
  widest=Math.max(widest,max-min);
  largest=Math.max(largest,queue.length*AREA);
 }
 assert.ok(widest>80&&largest>500);
});
