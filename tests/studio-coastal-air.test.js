import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coastalAirColumn,makeCloudNoise,cloudTransmission,cloudDensity,CLOUD_PERIOD} from '../src/asset-studio/coastal-air.js';
import {DEFAULT_COASTAL_CLIMATE as climate} from '../src/asset-studio/coastal-climate.js';
import {windWhitecapFraction} from '../src/asset-studio/coastal-sea.js';
const air=(edit={},sun=.42,wind=8,weather)=>coastalAirColumn({...climate,...edit},sun,wind,weather);
test('marine parcel lifts to condensation sooner when moist; fog needs near-surface cooling or saturation',()=>{
 const dry=air({relativeHumidity:.45}),moist=air({relativeHumidity:.85});
 assert.ok(dry.base>moist.base&&moist.base>.15);
 assert.equal(dry.fog,0);
 const winter={dayOfYear:45,relativeHumidity:.98,airTemperature:24};
 assert.ok(air(winter).fog>5);
 assert.ok(air({...winter,dayOfYear:225}).fog<.1);
 assert.deepEqual(air({precipitation:3}),air({precipitation:.1}));
 assert.ok(air({},.42,8,{pressureHpa:995,rainRateMmHr:8}).depth>moist.depth);
});
test('seeded finite cloud layer leaves holes, casts directional shadows and transmits at zero cover',()=>{
 const data=makeCloudNoise(2187),c=air({cloudCover:.53}),clear=air({cloudCover:0}),sun=[.6,.8,0];
 let gaps=0,dark=0,angleChange=0;
 for(let i=0;i<24;i++)for(let j=0;j<24;j++){
  const x=i*1.4,z=j*1.4,t=cloudTransmission(data,c,x,z,sun);
  assert.equal(cloudDensity(data,c,x,c.base-.01,z),0);
  assert.equal(cloudDensity(data,c,x,c.base+c.depth+.01,z),0);
  assert.equal(cloudTransmission(data,clear,x,z,sun),1);
  assert.ok(Math.abs(t-cloudTransmission(data,c,x+CLOUD_PERIOD,z,sun))<1e-11);
  gaps+=t>.8;dark+=t<.3;angleChange+=Math.abs(t-cloudTransmission(data,c,x,z,[-.6,.8,0]));
 }
 assert.ok(gaps>5&&dark>5&&angleChange>5);
});
test('wind-sea breaking increases continuously and stays bounded',()=>{
 assert.equal(windWhitecapFraction(0),0);assert.ok(windWhitecapFraction(14)>8*windWhitecapFraction(6));
 assert.ok(windWhitecapFraction(100)<.5);
});
