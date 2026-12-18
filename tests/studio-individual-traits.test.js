import test from 'node:test';
import assert from 'node:assert/strict';
import {traits,pigmentAnimal,varyCrowns} from '../src/asset-studio/individual-traits.js';

test('variation within a species is modest and flat across its range',()=>{
 const samples=Array.from({length:5000},(_,i)=>traits(2187,'test',i));
 for(const value of [t=>t.size-1,t=>t.hue,t=>(t.r+t.b)/2-1,t=>(t.r-t.b)/2]){
  const moment=k=>samples.reduce((s,t)=>s+value(t)**k,0)/samples.length;
  const kurtosis=moment(4)/moment(2)**2;
  assert.ok(Math.abs(moment(1))<.004);
  assert.ok(kurtosis>1.68&&kurtosis<1.93);
 }
 assert.ok(samples.every(t=>Math.abs(t.size-1)<=.065));
});

test('all lobes share pigment through movement and reload, independent of draw order',()=>{
 const a={kind:'crab',id:7,x:1,z:2},b={...a,id:8};
 const stamp=actor=>{
  const out=[{r:1,g:1,b:1},{r:2,g:1,b:1},{r:1,g:1,b:1}];
  pigmentAnimal(2187,actor,out,0,2);
  assert.equal(out[1].r,2*out[0].r);
  assert.deepEqual(out[2],{r:1,g:1,b:1});
  return out[0];
 };
 const first=stamp(a);
 assert.notDeepEqual(stamp(b),first);
 a.x+=70;a.z-=40;
 assert.deepEqual(stamp(a),first);
 assert.deepEqual(stamp({...a}),first);
 const sites=[1,2,3].map(id=>({id,size:1,speciesId:'sea-oats'})),copy=structuredClone(sites);
 varyCrowns(2187,sites);varyCrowns(2187,copy.reverse());
 assert.deepEqual(copy.reverse(),sites);
 assert.notEqual(sites[0].size,sites[1].size);
});
