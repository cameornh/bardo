import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {northAngle,panamaTide,skyDate,skyFrame} from '../src/asset-studio/coastal-astronomy.js';
import {CoastalStars,starVector} from '../src/asset-studio/coastal-stars.js';
import {climateAtmosphere,gulfTideState} from '../src/asset-studio/coastal-climate.js';

test('Panama City tidal phase and range across a lunar month',()=>{
 // NOAA 8729210 predictions, metres MSL, every 31 hours from 2026-01-01 00 UTC.
 const samples=[.277,-.254,-.444,-.076,.193,-.185,-.127,-.101,-.266,-.136,.15,-.148,
  -.4,-.113,.2,-.225,-.273,-.142,-.128,-.168,.109,-.168,-.505,-.176];
 let sum=0;
 samples.forEach((v,i)=>{
  const h=i*31,t=panamaTide(h);
  sum+=(t.astroTideM+t.stericM-v)**2;
  const slope=(panamaTide(h+.01).astroTideM-panamaTide(h-.01).astroTideM)/.02;
  assert.ok(Math.abs(t.tideRateMPerHr-slope)<.0001);
 });
 assert.ok(Math.sqrt(sum/samples.length)<.03);
 const c={lunarHours:312,solarHour:0};
 assert.equal(gulfTideState(c).astroTideM,gulfTideState({...c,solarHour:12}).astroTideM);
 assert.ok(Math.abs(gulfTideState(c,12).astroTideM-gulfTideState(c).astroTideM)>.05);
});

test('Polaris stays north and the Galactic centre transits the southern summer sky',()=>{
 for(const day of [166,343]){
  const {matrix}=skyFrame(skyDate((day-1)*24),30.13);
  const sky=(ra,dec)=>new T.Vector3(...starVector(ra,dec)).applyMatrix3(new T.Matrix3().fromArray(matrix)).applyAxisAngle(new T.Vector3(0,1,0),-northAngle);
  if(day===343)assert.ok(sky(101.29,-16.72).x<sky(83.82,-5.39).x,'Sirius left of Orion facing south');
  const pole=sky(37.95,89.264),centre=sky(266.4,-28.94);
  assert.ok(Math.abs(pole.x)<.02&&pole.z>.85&&Math.abs(pole.y-.502)<.015);
  assert.ok(day===166?centre.y>.5&&centre.z<-.84:centre.y<-.95);
 }
});

test('catalogue and planets track the sky and fade in daylight',()=>{
 const scene=new T.Scene();
 const stars=new CoastalStars(scene,{equatorToSky:{value:new T.Matrix3()},moonParams:{value:new T.Vector4()}});
 const update=(solarHour,dayOfYear)=>{
  const a=climateAtmosphere({solarHour,dayOfYear,cloudCover:0});
  stars.update(a.climate,a);
 };
 update(0,166);
 assert.equal(stars.stars.geometry.instanceCount,8404);
 assert.equal(stars.u.moonParams.value.w,1);
 const a=stars.planets.geometry.attributes;
 assert.equal(a.magnitude.count,7);
 for(let i=0;i<7;i++){
  assert.ok(Math.abs(new T.Vector3().fromBufferAttribute(a.equatorial,i).length()-1)<1e-6);
  assert.ok(Number.isFinite(a.magnitude.getX(i)));
 }
 const before=a.equatorial.array.slice();
 update(0,343);
 assert.notDeepEqual(a.equatorial.array,before);
 update(12,343);
 assert.ok(!stars.stars.visible&&!stars.planets.visible);
 assert.equal(stars.u.moonParams.value.w,0);
 stars.dispose();
 assert.equal(scene.children.length,0);
});

test('all seven planets follow local horizon coordinates and apparent magnitudes across seasons',async()=>{
 const {Equator,Horizon,Illumination,Observer}=await import('astronomy-engine');
 const observer=new Observer(30.13,-85.73,0);
 const sky=new CoastalStars(new T.Scene(),{equatorToSky:{value:new T.Matrix3()},moonParams:{value:new T.Vector4()}});
 const a=sky.planets.geometry.attributes;
 for(const dayOfYear of [15,105,195,285])for(const solarHour of [0,4,21]){
  const atmosphere=climateAtmosphere({solarHour,dayOfYear,cloudCover:0,latitude:30.13});
  sky.update(atmosphere.climate,atmosphere);
  assert.ok(sky.planets.visible);
  const date=skyDate((dayOfYear-1)*24+solarHour);
  for(const [i,name] of ['Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune'].entries()){
   const {ra,dec}=Equator(name,date,observer,true,true);
   const {altitude,azimuth}=Horizon(date,observer,ra,dec);
   const dir=new T.Vector3().fromBufferAttribute(a.equatorial,i).applyMatrix3(sky.u.equatorToSky.value);
   const alt=altitude*Math.PI/180,angle=northAngle-azimuth*Math.PI/180;
   const expected=new T.Vector3(Math.cos(alt)*Math.sin(angle),Math.sin(alt),Math.cos(alt)*Math.cos(angle));
   assert.ok(dir.angleTo(expected)<1e-5,name+' horizon direction');
   assert.ok(Math.abs(a.magnitude.getX(i)-Illumination(name,date).mag)<1e-5,name+' magnitude');
  }
 }
 sky.dispose();
});
