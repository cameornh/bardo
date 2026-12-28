import test from 'node:test';
import assert from 'node:assert/strict';
import {vertexGrid,snapClip,bindVertexWobble,projectionGLSL} from '../src/asset-studio/vertex-wobble.js';

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-12,`${a} != ${b}`);

test('a pan crosses half-pixel thresholds, with no drift at rest or on the way back',()=>{
 const grid=vertexGrid(2,128,1);
 const path=[0,.125,.49,.5,.7,1.3,1.51,1.51,1.3,.7,.5,.49,.125,0];
 const projected=path.map(x=>snapClip([x/128,0,-.02,1],grid)[0]*128);
 const expected=[0,0,0,1,1,1,2,2,1,1,1,0,0,0];
 projected.forEach((x,i)=>close(x,expected[i]));
 assert.deepEqual(projected,[...projected].reverse());
});

test('perspective, aspect and scale give square steps without changing clip depth or scene coordinates',()=>{
 const grid=vertexGrid(16/9,240,1);
 assert.deepEqual(grid,[427,240,1]);
 for(const w of [.125,1,34,1600]){
  const p=Object.freeze([-.29*w,1.012*w,.61*w,w]);
  const q=snapClip(p,grid);
  assert.deepEqual(q.slice(2),p.slice(2));
  for(const axis of [0,1]){
   const pixel=(q[axis]/w+1)*grid[axis]/2;
   close(pixel,Math.round(pixel));
   assert.ok(Math.abs(q[axis]-p[axis])<=w/grid[axis]);
   close(q[axis]/w,snapClip([-.29,1.012,.61,1],grid)[axis]);
  }
 }
});

test('fractional strength blends between original and snapped projection, off and behind are exact identities',()=>{
 const p=[.133,-.22,.5,.94],grid=vertexGrid(1.5,120,1);
 const end=snapClip(p,grid),mid=snapClip(p,vertexGrid(1.5,120,.35));
 for(const i of [0,1])close(mid[i],.65*p[i]+.35*end[i]);
 assert.deepEqual(snapClip(p,vertexGrid(1.5,120,0)),p);
 for(const w of [0,-.5])assert.deepEqual(snapClip([1,2,3,w],grid),[1,2,3,w]);
 assert.doesNotMatch(projectionGLSL({}),/uniform/);
});

test('live controls keep one uniform across slider changes and viewport resizes',()=>{
 const fields={wobble:{value:'0'},wobbleRows:{value:'240'},'wobble-value':{},'wobbleRows-value':{}};
 for(const item of [fields.wobble,fields.wobbleRows])Object.defineProperty(item,'valueAsNumber',{get(){return Number(this.value)}});
 const bind=query=>bindVertexWobble(key=>fields[key],new URLSearchParams(query));
 assert.deepEqual(bind('wobble=NaN&wobbleRows=').value,[240,240,0]);
 const grid=bind('wobble=83&wobbleRows=180');
 grid.resize(16/9);
 assert.deepEqual(grid.value,[320,180,.83]);
 fields.wobble.value='100';fields.wobble.oninput();
 fields.wobbleRows.value='120';fields.wobbleRows.oninput();
 assert.deepEqual(grid.value,[213,120,1]);
 grid.resize(.75);
 assert.deepEqual(grid.value,[90,120,1]);
 assert.equal(fields['wobble-value'].textContent,'100%');
 assert.equal(fields['wobbleRows-value'].textContent,'120 rows');
});
