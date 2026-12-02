import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coastalAirColumn,makeCloudNoise,cloudTransmission,cloudDensity,CLOUD_PERIOD} from '../src/asset-studio/coastal-air.js';
import {shBasis} from '../src/sh.js';
import {climateAtmosphere,DEFAULT_COASTAL_CLIMATE as climate} from '../src/asset-studio/coastal-climate.js';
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

test('a noon cloud deck transfers energy from the beam to a less saturated sky and reduces total irradiance',()=>{
 const cases=[0,.55,1].map(cloudCover=>climateAtmosphere({...climate,solarHour:12,cloudCover}));
 const [clear,broken,overcast]=cases;
 for(const a of cases){
  const b=shBasis([0,1,0]);
  const up=[0,0,0];
  a.environment.forEach((v,i)=>v.toArray().forEach((c,k)=>up[k]+=c*b[i]*(i===0?1:i<4?2/3:.25)));
  const y=.2126*up[0]+.7152*up[1]+.0722*up[2];
  assert.ok(Math.abs(y-a.solar.diffuseWm2/900)<.001);
  a.skyRatio=up[2]/up[0];
  assert.deepEqual(a.keyLight.color,clear.keyLight.color); // openings admit the clear beam
 }
 assert.ok(clear.solar.globalWm2>broken.solar.globalWm2&&broken.solar.globalWm2>overcast.solar.globalWm2);
 assert.ok(clear.solar.diffuseWm2/clear.solar.globalWm2<.25);
 assert.ok(overcast.solar.diffuseWm2/overcast.solar.globalWm2>.95);
 assert.ok(overcast.solar.globalWm2/clear.solar.globalWm2<.5);
 assert.ok(clear.skyRatio>broken.skyRatio&&broken.skyRatio>overcast.skyRatio);
});

test('moonlit breaks use the lunar direction, while solar forcing stays zero at night',()=>{
 const night=climateAtmosphere({...climate,solarHour:23,dayOfYear:211,cloudCover:.58});
 assert.ok(night.lunar.moonDirection[1]>0&&night.solar.sunDirection[1]<0);
 assert.equal(night.solar.directWm2,0);
 assert.deepEqual(night.keyLight.direction,night.lunar.moonDirection);
 assert.ok(night.keyLight.color.every(k=>k>0&&k<.06));
 const c=air({cloudCover:.58},night.solar.sunDirection[1]),data=makeCloudNoise(2187);
 const beams=Array.from({length:80},(_,i)=>cloudTransmission(data,c,i*.13,0,night.keyLight.direction));
 assert.ok(Math.min(...beams)<.2&&Math.max(...beams)>.6);
});

test('middle and ice decks clear together under dry skies and thicken above frontal cloud',()=>{
 const clear=air({cloudCover:0,surfacePressure:1015});
 const fair=air({cloudCover:.4,surfacePressure:1015});
 const storm=air({cloudCover:.65,surfacePressure:997},-.035,10,{rainRateMmHr:8});
 for(const c of [clear,fair,storm]){
  assert.ok(c.middleHeight>c.base+c.depth&&c.iceHeight>c.middleHeight);
 }
 assert.equal(clear.middleCover+clear.iceCover,0);
 assert.ok(storm.middleCover>fair.middleCover&&storm.iceCover>fair.iceCover);
 assert.ok(storm.depth>fair.depth&&storm.convective>fair.convective);
});
