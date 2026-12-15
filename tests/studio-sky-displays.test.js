import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix3,PerspectiveCamera,Vector3} from 'three';
import {climateAtmosphere,solarGeometry} from '../src/asset-studio/coastal-climate.js';
import {frameObservation,skyObservation} from '../src/asset-studio/sky-observations.js';
import {UpperSky} from '../src/asset-studio/upper-sky.js';
import {diamondDust,spaceWeather,spriteVisibility} from '../src/asset-studio/upper-atmosphere.js';
import {polarIrradiance,polarSheets,polarShear,PolarLighting} from '../src/asset-studio/polar-light.js';

const study=id=>skyObservation(id,{latitude:30.13,seaLevelOffset:0});
function observe(id){
 const {climate,settings}=study(id);
 const garden={
  land:{seed:2187,transectViewpoints:()=>({beach:{target:[30,0,10]}}),height:()=>1},
  airClimate:climateAtmosphere(climate),weather:{mode:'steady'},
  starlight:{spin:0,hours:0}
 };
 const camera=new PerspectiveCamera(),controls={target:new Vector3(),update(){camera.lookAt(this.target);}};
 frameObservation({camera,controls,garden},{},{climate,settings,id});
 const sky=new UpperSky({defines:{},uniforms:{equatorToSky:{value:new Matrix3()}}},settings);
 const update=()=>sky.update(garden,1,null,camera.position);
 update();
 return {sky,settings,camera,garden,update};
}

test('held sprites share a distant parent, field of view and time, with dimmer emission at shore',()=>{
 const low=observe('sprite'),high=observe('sprite-high');
 assert.deepEqual(low.settings.pulses,high.settings.pulses);
 assert.equal(low.settings.age,high.settings.age);
 assert.equal(low.camera.fov,high.camera.fov);
 assert.ok(low.camera.fov>=55);
 assert.equal(high.camera.position.y,11000);
 assert.equal(low.sky.report.discharge,'sprite');
 const {x,y}=low.sky.u.discharge.value;
 const eye=low.camera.position;
 const km=Math.hypot(x-eye.x*.001,y-eye.z*.001);
 assert.ok(Math.abs(km-350)<.001);
 const ground=low.sky.u.emission.value.z,air=high.sky.u.emission.value.z;
 assert.ok(ground>0&&ground<.04&&air>ground*2&&air<.15);
 assert.ok(spriteVisibility(450,0,43,88)<ground);
 assert.ok(spriteVisibility(0,0,43,88)<ground);
 assert.equal(spriteVisibility(0,90,43,88),0);
 low.camera.position.y=11000;low.update();
 assert.equal(low.sky.u.emission.value.z,air);
 low.settings.age=1;low.update();
 assert.equal(low.sky.u.emission.value.z,0);
});

test('suspended ice fades continuously with humidity, altitude and the available crystal fraction',()=>{
 const {sky,camera,settings,garden,update}=observe('zenith');
 const full=sky.report.ice;
 assert.ok(full>.9);
 for(const fraction of [0,.05,.34,.75,1]){
  settings.iceFraction=fraction;update();
  assert.ok(Math.abs(sky.u.upperAir.value.w-full*fraction)<1e-8);
 }
 camera.position.y=250;update();
 assert.ok(Math.abs(sky.report.ice-full*.5)<1e-8);
 camera.position.y=420;update();assert.equal(sky.report.ice,0);
 camera.position.y=1;garden.airClimate.climate.airTemperature=20;update();
 assert.equal(sky.report.ice,0);
 let previous=0;
 for(let step=0;step<=1000;step++){
  const amount=diamondDust(-22,step*.001,.6);
  assert.ok(amount>=previous&&amount-previous<.024);
  previous=amount;
 }
 assert.equal(previous,1);
 assert.ok(solarGeometry(study('pillar').climate).elevationDeg<15);
 assert.ok(solarGeometry(study('circumscribed').climate).elevationDeg>29);
});

test('polar observations use one parameterization with distinct geometry and lighting',()=>{
 const sample=id=>{
  const {climate,settings}=study(id);
  const space=spaceWeather(climate,0,settings);
  const {sky}=observe(id);
  assert.deepEqual(sky.u.polarSheets.value,polarSheets(sky.report));
  assert.deepEqual(sky.u.polarShear.value,polarShear(sky.report,1));
  const sh=polarIrradiance(space,0);
  assert.ok(sh.every(Number.isFinite));
  return {space,sh};
 };
 const regular=sample('aurora'),glow=sample('aurora-glow'),storm=sample('aurora-storm');
 const overhead=sample('aurora-corona'),ribbon=sample('steve');
 assert.ok(glow.sh[1]<regular.sh[1]&&regular.sh[1]<overhead.sh[1]);
 assert.ok(storm.sh[0]>storm.sh[1]&&regular.sh[0]<regular.sh[1]);
 assert.ok(ribbon.space.aurora>0&&ribbon.space.steve>.9&&ribbon.sh[2]>ribbon.sh[1]);
 const off={...ribbon.space,steve:0};
 assert.deepEqual(polarSheets(off),polarSheets(ribbon.space));
 assert.ok(polarIrradiance(off,0)[2]<ribbon.sh[2]);
 const light=new PolarLighting();
 light.update(regular.space,0,1,0,0,0);
 const first=light.sh;
 light.update({...regular.space,flow:.98},0,1,0,0,0);
 assert.notDeepEqual(light.sh,first);
});
