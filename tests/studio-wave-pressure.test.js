import test from 'node:test';
import assert from 'node:assert/strict';
import {AREA,CELL,key,Pools} from '../src/asset-studio/island-shore/pools.js';
import {FaceMomentum} from '../src/asset-studio/island-shore/face-momentum.js';
import {shelfSurge} from '../tools/asset-studio/shelf-pressure.mjs';

function tank(h,grid){
 const p=new Pools({openHeight:()=>h},()=>h+1);
 p.momentum=new FaceMomentum();
 const patch=new Map();
 for(const [i,j] of grid){
  const k=key(i,j);
  patch.set(k,{k,x:i*CELL,z:j*CELL,h:0,bed:0});
 }
 p.seat(patch,h);
 return p;
}
function box(h,width,length){
 const grid=[];
 for(let i=0;i<width;i++)for(let j=0;j<length;j++)grid.push([i,j]);
 return tank(h,grid);
}
// Linearised shallow-water energy up to a common factor. Use staggered
// discharges so opposite face speeds cannot cancel in the diagnostic.
function energy(p,h){
 let e=0;
 for(const c of p.cells.values())e+=(c.d-h)**2+(c.qx**2+c.qz**2)/(9.81*h);
 return e;
}

// Tiny perturbation around a flat rest surface in a closed 8 m channel.
// Track the fundamental by projection, interpolating its falling crossings.
function standing(h,hz,turn){
 const n=64,p=turn?box(h,3,n):box(h,n,3);
 const mode=[];
 for(const c of p.cells.values()){
  const w=Math.cos(Math.PI*((turn?c.z:c.x)/CELL+.5)/n);
  c.d+=.0001*w;
  mode.push([c,w]);
 }
 const theory=2*n*CELL/Math.sqrt(9.81*h);
 const initial=energy(p,h),crossings=[];
 let previous=.0001;
 for(let tick=1;tick<=Math.ceil(3.5*theory*hz);tick++){
  p.advance(1/hz);
  let sum=0;
  for(const [c,w] of mode)sum+=(c.d-h)*w;
  const amplitude=sum*2/mode.length;
  if(previous>0&&amplitude<=0)crossings.push((tick-1+previous/(previous-amplitude))/hz);
  previous=amplitude;
  assert.ok(Math.abs(p.volume()-p.initial)<1e-11);
  assert.ok(energy(p,h)<=initial*1.001);
 }
 assert.ok(crossings.length>=3);
 const period=(crossings.at(-1)-crossings[0])/(crossings.length-1);
 return {h,hz,theory,period};
}

test('standing waves follow gravity and depth under time subdivision and a quarter turn',t=>{
 for(const h of [.15,.55,1.25,2,3])for(const hz of [24,30]){
  const r=standing(h,hz,false);
  t.diagnostic(JSON.stringify(r));
  if(h===.55)assert.ok(Math.abs(standing(h,hz,true).period-r.period)<1e-10);
  const travel=Math.sqrt(9.81*h)/(CELL*hz);
  // Keep measuring the limit at depth. Improvements may reduce the error.
  assert.ok(Math.abs(r.period/r.theory-1)<.002+Math.max(0,travel/1.5-1));
 }
});

test('alternating column heights dissipate without gaining energy in a closed basin',()=>{
 for(const h of [.15,.55,.734,1.25,2,3])for(const hz of [24,30]){
  const p=box(h,16,16);
  for(const c of p.cells.values())c.d+=((c.x+c.z)/CELL%2?1:-1)*.0002;
  const initial=energy(p,h);
  for(let tick=0;tick<120;tick++){
   p.advance(1/hz);
   assert.ok(energy(p,h)<=initial);
  }
  assert.ok(energy(p,h)<initial*.001);
  assert.ok(Math.abs(p.volume()-p.initial)<1e-11);
 }
});

test('one or several outlets share the donor water and dye, with a reaction at a screen',()=>{
 function release(n,screen=0){
  const p=tank(0,[[0,0],[1,0],[-1,0],[0,1],[0,-1]].slice(0,n+1));
  const source=p.cells.get(0);
  source.d=.5;source.carried=.3;
  if(screen)p.screens(new Map([[1,{k:1,x:CELL,z:0,weight:1,spans:[[0,screen]]}]]));
  p.advance(1/24);
  assert.ok(Math.abs(p.volume()-.5*AREA)<1e-12);
  for(const c of p.cells.values()){
   assert.ok(c.d>=0&&Math.abs(c.carried-.6*c.d)<1e-12);
   if(c!==source)assert.ok(Math.abs(c.d-(.5-source.d)/n)<1e-12);
  }
  return {sent:.5-source.d,reaction:p.bedImpulse.x};
 }
 const single=release(1),partial=release(1,.25),closed=release(1,.5);
 assert.ok(single.sent>.2&&single.sent<.5);
 assert.equal(release(4).sent,single.sent);
 assert.equal(release(0).sent,0);
 assert.equal(closed.sent,0);
 assert.ok(partial.sent>0&&partial.sent<single.sent);
 assert.ok(closed.reaction>partial.reaction&&partial.reaction>0);
 assert.equal(single.reaction,0);
});

test('a pressure reversal uses the incoming waterline to measure the open part of a screen',()=>{
 function current(screen){
  const p=box(0,3,1);
  if(screen)p.screens(new Map([[0,{k:0,x:0,z:0,weight:1,spans:[[0,screen]]}]]));
  // The first face alone slopes right. The third column drives flow left
  // during the same step, from the shallower side of the screen.
  const depths=[.31,.30,1.2];
  for(const c of p.cells.values())c.d=depths[c.k];
  p.advance(1/24);
  assert.ok(Math.abs(p.volume()-1.81*AREA)<1e-12);
  return {q:p.cells.get(0).qx,reaction:p.bedImpulse.x};
 }
 const open=current(0),half=current(.15),shut=current(.30);
 assert.ok(open.q<half.q&&half.q<0);
 assert.equal(shut.q,0);
 assert.ok(shut.reaction<half.reaction&&half.reaction<0);
 assert.equal(open.reaction,0);
});

test('overtopping time and peak fill agree at 24 and 30 Hz across different surges',t=>{
 const run=shelfSurge();
 for(const height of [.54,.78,1.4]){
  const a=run(height,24),b=run(height,30);
  for(const r of [a,b]){
   t.diagnostic(JSON.stringify(r));
   assert.ok(r.residual<1e-9&&r.peak>r.initial+.1&&r.final<r.peak);
  }
  assert.ok(Math.abs(b.peak/a.peak-1)<.04);
  assert.ok(Math.abs(b.at-a.at)<.25);
 }
});
