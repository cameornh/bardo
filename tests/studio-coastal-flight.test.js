import test from 'node:test';
import assert from 'node:assert/strict';
import {cloudInterval} from '../src/asset-studio/coastal-flight.js';
import {cloudDensity,makeCloudNoise,coastalAirColumn} from '../src/asset-studio/coastal-air.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {lampAir} from '../src/asset-studio/camera-light.js';
import {crownCut} from '../src/asset-studio/crown-budget.js';
import {plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';

test('up, down, horizontal and occluded paths clip at the first surface',()=>{
 assert.deepEqual(cloudInterval(0,1,1,2,5),[1,3]);
 assert.deepEqual(cloudInterval(4,-1,1,2,5),[1,3]);
 assert.deepEqual(cloudInterval(2,-.5,1,2,.3),[0,.3]);
 assert.deepEqual(cloudInterval(2,0,1,2,12),[0,12]);
 assert.equal(cloudInterval(4,0,1,2,12),null);
 assert.equal(cloudInterval(4,-1,1,2,.9),null);
 assert.equal(cloudInterval(4,1,1,2,12),null);
});

test('opposite vertical paths cross the same cloud mass and a short interior ray retains contrast',()=>{
 const c=coastalAirColumn({...DEFAULT_COASTAL_CLIMATE,cloudCover:1},.6,3);
 const data=makeCloudNoise(2187);
 function transmission(y,dy,length){
  const span=cloudInterval(y,dy,c.base,c.depth,length);
  if(!span)return 1;
  const ds=(span[1]-span[0])/128;
  let tau=0;
  for(let i=0;i<128;i++)tau+=cloudDensity(data,c,0,y+dy*(span[0]+(i+.5)*ds),0)*ds*c.extinction;
  return Math.exp(-tau);
 }
 const up=transmission(0,1,10),down=transmission(10,-1,10);
 assert.ok(Math.abs(up-down)<1e-8&&up<.5);
 const eye=c.base+c.depth*.4;
 assert.ok(transmission(eye,0,.01)>transmission(eye,0,1));
 c.cover=0;
 assert.equal(transmission(eye,0,10),1);
});

test('fog attenuates a lamp near the surface and thins with altitude',()=>{
 const c={seaLevel:.25,haze:.02,fog:9,fogHeight:.05};
 assert.equal(lampAir(null,1),0);
 assert.ok(Math.abs(lampAir(c,.25)-.00902)<1e-10);
 assert.ok(lampAir(c,250)<.0001);
});

test('dormant cuts skip invisible organs without losing partial days or winter fruit',()=>{
 const code=plantWindow('wax-myrtle','fruit-0');
 const layers=[0,code].map(season=>Object.assign([{season}],{cuts:new Map()}));
 const source={layers,count:2};
 for(let day=0;day<365;day++){
  const cut=crownCut(source,1,.5,day,-2,4);
  for(let j=0;j<=12;j++)if(growthOnDay(code,day+j/12,-2,4)>0)assert.equal(cut.length,2);
 }
 assert.equal(crownCut(source,1,.5,100,0,0).length,1);
 assert.equal(crownCut(source,1,.5,10,0,0).length,2);
});
