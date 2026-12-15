import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {shBasis} from '../src/sh.js';
import {PolarLighting,polarIrradiance} from '../src/asset-studio/polar-light.js';
import {poleward,spaceWeather} from '../src/asset-studio/upper-atmosphere.js';
import {StudioView} from '../src/asset-studio/view.js';

const climate={latitude:30.13,dayOfYear:80,solarHour:22.5};
const display=spaceWeather(climate,0,{magneticLatitude:54.9,kp:5,flow:.32});
function diffuse(sh,n){
 const b=shBasis(n);
 return [0,1,2].map(c=>b.slice(0,9).reduce((sum,v,i)=>sum+v*sh[i*3+c]*(i===0?1:i<4?2/3:.25),0));
}
test('both magnetic hemispheres receive directional, coloured light from the curtains',()=>{
 for(const sign of [-1,1]){
  const sh=polarIrradiance({...display,latitude:sign*display.latitude},0);
  assert.ok(sh.every(Number.isFinite));
  const [r,g,b]=diffuse(sh,[0,1,0]);
  assert.ok(g>b&&b>r&&r>0);
  const n=poleward.clone().multiplyScalar(sign);
  assert.ok(diffuse(sh,n.toArray())[1]>diffuse(sh,n.negate().toArray())[1]);
 }
 const arc=polarIrradiance({...display,steve:1,offset:4.5,aurora:0},0);
 const [r,g,b]=diffuse(arc,[0,1,0]);
 assert.ok(b>r&&r>g&&g>0);
});
test('light tracks the display, dims through cloud, fog and rain, and clears by day or outside the oval',()=>{
 const light=new PolarLighting();
 const clear=()=>light.update(display,5,1,0,0,0);
 clear();const sh=light.sh;
 clear();assert.equal(sh,light.sh);
 light.update(display,5,1,.8,.1,.3);
 assert.ok(light.transmission<.25&&light.transmission>0);
 assert.equal(light.sh,sh);
 light.update({...display,aurora:display.aurora/2},5,1,0,0,0);
 assert.equal(light.sh[1],sh[1]/2);
 light.update(display,5,0,0,0,0);assert.equal(light.sh,null);
 light.update(spaceWeather(climate,5,{kp:4}),5,1,0,0,0);assert.equal(light.sh,null);
 clear();light.update(display,8,1,0,0,0);assert.notDeepEqual(sh,light.sh);
});
test('paused frames reset to the base sky and can add lightning without retaining either source',()=>{
 const env=Array.from({length:9},()=>new Vector3());
 const view={uniforms:{environment:{value:env}},baseEnvironment:env.map(()=>new Vector3(.003,.002,.001))};
 const light=new PolarLighting();
 light.update(display,6,1,0,0,0);
 const draw=flash=>{
  StudioView.prototype.applyLightningFlash.call(view,flash);
  light.addTo(env);
  return env.map(v=>v.clone());
 };
 const first=draw(0);
 assert.ok(first[0].y>.002);
 assert.deepEqual(draw(0),first);
 assert.ok(draw(.4)[0].z>first[0].z);
 assert.deepEqual(draw(0),first);
 light.update(display,6,0,0,0,0);
 assert.deepEqual(draw(0),view.baseEnvironment);
});
