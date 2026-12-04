import test from 'node:test';
import assert from 'node:assert/strict';
import {planktonPigment} from '../src/asset-studio/coastal-water-column.js';
import {visitSuspension,MAX_SUSPENSION} from '../src/asset-studio/coastal-bubbles.js';

function sample(time=5,pigment=0,x=0,speed=3){
 const out=[];
 visitSuspension({time,speed,organicLoad:.1},{x,y:-3,z:0},pigment,(...p)=>out.push(p));
 return out;
}

test('pigment begins above background stock and saturates smoothly',()=>{
 assert.equal(planktonPigment(),0);
 assert.equal(planktonPigment(.7),0);
 assert.equal(planktonPigment(1.625),.5);
 assert.equal(planktonPigment(12),1);
 assert.ok(planktonPigment(1.001)<.00001);
});

test('advection is repeatable and moving the eye across cells leaves nearby particles in place',()=>{
 const a=sample(),b=sample(5,0,.7);
 assert.deepEqual(sample(),a);
 const positions=new Set(b.map(p=>p.slice(0,4).join()));
 const inner=a.filter(([x,y,z])=>Math.hypot(x,y+3,z)<3);
 assert.ok(inner.length>30);
 for(const p of inner)assert.ok(positions.has(p.slice(0,4).join()));
});

test('air rises and grains settle independently with bounded counts',()=>{
 const a=sample(),b=new Map(sample(6).map(p=>[p[3],p]));
 let air=0,grains=0;
 for(const p of a){
  const next=b.get(p[3]);
  if(!next)continue;
  assert.ok(Math.abs(next[1]-p[1]-(p[5]?.092:-.012))<1e-9);
  if(p[5])air++;else grains++;
 }
 assert.ok(air>10&&grains>10);
 const bloom=sample(5,1),storm=sample(5,1,0,50);
 assert.ok(bloom.length>a.length&&storm.length>bloom.length&&storm.length<=MAX_SUSPENSION);
 assert.equal(bloom.filter(p=>p[5]).length,a.filter(p=>p[5]).length);
 for(const p of storm)assert.ok(p[4]>0&&p[4]<=1&&p.slice(0,5).every(Number.isFinite));
});
