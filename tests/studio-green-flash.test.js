import test from 'node:test';
import assert from 'node:assert/strict';
import {greenFlash,solarContact} from '../src/asset-studio/coastal-air.js';
import {solarGeometry,DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';

const peak=solarContact+.0000525;
const clear={haze:.013,fog:0};
function sample(y=peak,previous=y,h=1.6,fetch=1000,delta=3,wind=2,column=clear){
 return greenFlash(y,previous,h,fetch,delta,wind,column);
}

test('first and last visible solar limb last about two seconds in the Panhandle',()=>{
 for(const dayOfYear of [80,172,320,355]){
  for(const rising of [true,false]){
   const y=solarHour=>solarGeometry({...DEFAULT_COASTAL_CLIMATE,dayOfYear,solarHour}).sunDirection[1];
   let lo=rising?3:14,hi=rising?10:21;
   for(let i=0;i<32;i++){
    const hour=(lo+hi)/2;
    if((y(hour)<peak)===rising)lo=hour;
    else hi=hour;
   }
   assert.ok(sample(y(lo))>.99);
   let count=0;
   for(let i=-300;i<=300;i++)if(sample(y(lo+i/360000))>0)count++;
   assert.ok(count>=150 && count<=205,count);
  }
 }
});

test('sea path, eye height, warm water and clear, quiet air are required',()=>{
 assert.equal(sample(),1);
 for(const args of [[-1],[25],[1,0],[1,500,-2],[1,500,3,12],
  [1,500,3,2,{...clear,cover:1}],
  [1,500,3,2,{haze:.06,fog:0}],[1,500,3,2,{haze:.01,fog:.1}]])
  assert.equal(sample(peak,peak,...args),0);
 assert.ok(sample(peak,peak,1,500,1)>0 && sample(peak,peak,1,500,1)<1);
});

test('accelerated clocks can cross the entire interval in either direction',()=>{
 for(const d of [.002,-.002]){
  assert.equal(sample(peak+d,peak-d),1);
  assert.equal(sample(peak+2*d,peak+d),0);
  assert.equal(sample(peak+d,peak-10*d),0);
 }
});
