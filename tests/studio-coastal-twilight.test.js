import test from 'node:test';
import assert from 'node:assert/strict';
import {twilightProfile} from '../src/asset-studio/coastal-twilight.js';
import {solarGeometry} from '../src/asset-studio/coastal-climate.js';

const profile=(degrees,h=0,haze=.035)=>twilightProfile(Math.sin(degrees*Math.PI/180),h,haze);
test('twilight is isolated from noon and night, including above the cloud layer',()=>{
 for(const altitude of [0,2,5,10]){
  for(const sun of [-30,-18,12,45])assert.equal(profile(sun,altitude)[0],0);
  assert.ok(profile(0,altitude)[0]>.98);
 }
 assert.ok(profile(-6,3)[0]>profile(-6)[0]);
 assert.ok(profile(-6)[1]<profile(-2)[1]);
 assert.ok(profile(-2,3)[2]<profile(-2)[2]);
 assert.ok(profile(-2,0,.06)[2]>profile(-2,0,.02)[2]);
 assert.ok(profile(-2)[3]>profile(2)[3]);
});
test('a complete low-sun sweep has continuous weights in both directions',()=>{
 for(const altitude of [0,2.25,5]){
  let prev=profile(-18,altitude);
  for(let i=-1799;i<=1800;i++){
   const p=profile(i/100,altitude);
   for(let k=0;k<p.length;k++){
    assert.ok(p[k]>=0&&p[k]<=1);
    assert.ok(Math.abs(p[k]-prev[k])<.006);
   }
   prev=p;
  }
 }
 for(const dayOfYear of [1,80,172,290]){
  const at=solarHour=>profile(solarGeometry({solarHour,dayOfYear}).elevationDeg);
  for(let hour=4;hour<=9;hour+=.125)assert.deepEqual(at(hour),at(24-hour));
 }
});
