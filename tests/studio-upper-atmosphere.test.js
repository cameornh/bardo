import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Matrix3,Vector4,Scene,Euler,PerspectiveCamera} from 'three';
import {activeShowers,diamondDust,magneticLatitude,meteorAt,meteorTrack,plateAngles,samplePulse,spaceWeather,upperPulses} from '../src/asset-studio/upper-atmosphere.js';
import {aimSky,skyObservation} from '../src/asset-studio/sky-observations.js';
import {CoastalStars,planetNames} from '../src/asset-studio/coastal-stars.js';
import {climateAtmosphere,solarGeometry} from '../src/asset-studio/coastal-climate.js';
import {skyFrame,skyDate,lunarClockHours} from '../src/asset-studio/coastal-astronomy.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {UpperSky} from '../src/asset-studio/upper-sky.js';

const c={latitude:30.13,dayOfYear:80,solarHour:0};
const near=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
function sky(){
 const u={equatorToSky:{value:new Matrix3()},moonParams:{value:new Vector4()},moonDir:{value:new Vector3()}};
 return new CoastalStars(new Scene(),u,true,true);
}
test('all seven planets use rendered coordinates by day and night, without moving the eye or clock',()=>{
 const s=sky(),camera=new PerspectiveCamera(),target=new Vector3();
 camera.position.set(40,28,-100);
 const controls={target,enableDamping:true,update(){camera.lookAt(target);}};
 const walk={angle:new Euler(0,0,0,'YXZ'),aim(){camera.quaternion.setFromEuler(this.angle);}};
 assert.equal(s.planets.material.defines.PLANET_RADIUS,'1.18');
 assert.equal(s.stars.material.defines.PLANET_RADIUS,undefined);
 for(const solarHour of [12,1]){
  const clock={...c,solarHour,lunarHours:735},a=climateAtmosphere(clock);
  s.update(clock,a);
  assert.equal(s.planets.visible,solarHour===1);
  const before=camera.position.clone();
  for(const [i,name] of planetNames.entries()){
   const p=s.planetAt(name);
   const v=new Vector3().fromBufferAttribute(s.planets.geometry.attributes.equatorial,i).applyMatrix3(s.u.equatorToSky.value);
   near(v.dot(p.direction),1);
   assert.ok(Number.isFinite(p.elevation+p.magnitude));
   for(const firstPerson of [false,true]){
    aimSky({camera,controls,firstPerson},walk,p.direction);
    near(camera.getWorldDirection(new Vector3()).dot(p.direction),1);
    assert.deepEqual(camera.position,before);
   }
  }
  assert.equal(clock.solarHour,solarHour);
 }
 assert.equal(s.planetAt('Earth'),null);s.dispose();
});

test('field alignment, disturbance and substorm flow gate separate magnetic features',()=>{
 near(magneticLatitude(c.latitude),39.07,.03);
 for(let kp=0;kp<=9;kp++){
  const gulf=spaceWeather({...c,airTemperature:-26},5,{kp,flow:1});
  assert.equal(gulf.aurora+gulf.steve,0);
 }
 for(const sign of [-1,1]){
  const pole={magneticLatitude:sign*56,kp:5,flow:1};
  assert.ok(spaceWeather(c,0,pole).aurora>.5);
  assert.equal(spaceWeather(c,0,pole).steve,0);
  const sub={...pole,magneticLatitude:sign*51.5};
  assert.ok(spaceWeather(c,0,sub).steve>.9);
  assert.equal(spaceWeather(c,0,{...sub,flow:0}).steve,0);
  assert.equal(spaceWeather(c,0,{...sub,kp:1}).steve,0);
 }
});

test('diamond dust requires cold, ice saturation and light wind, with distinct refractive paths',()=>{
 assert.equal(diamondDust(4,1,0),0);
 assert.equal(diamondDust(-23,.48,0),0);
 assert.equal(diamondDust(-23,.94,6),0);
 assert.ok(diamondDust(-23,.94,.5)>.95);
 const angles=d=>plateAngles(Math.sin(d*Math.PI/180));
 near(angles(0).dog*180/Math.PI,21.84,.1);
 assert.ok(angles(31).zenith>0&&angles(33).zenith===null);
 assert.ok(angles(57).horizontal===null&&angles(59).horizontal>0);
 assert.ok(angles(69).dog===null);
 const z=skyObservation('zenith',c),h=skyObservation('horizontal',c);
 assert.ok(solarGeometry(z.climate).elevationDeg<32&&solarGeometry(h.climate).elevationDeg>58);
 assert.equal(skyObservation('constructor',c),null);
});

test('season, hemisphere, radiant and velocity control deterministic shower tracks',()=>{
 const streams=(day,solarHour,latitude=30)=>activeShowers(day,skyFrame(skyDate(lunarClockHours({dayOfYear:day,solarHour})),latitude).matrix);
 const s=streams(225,4)[0];
 assert.equal(s.name,'Perseids');assert.ok(s.rate>65&&s.rate<=100);
 const south=streams(225,4,-65);
 assert.equal(south.find(x=>x.name==='Perseids').rate,0);
 assert.ok(south[0].name==='Southern Delta Aquariids'&&south[0].rate>0);
 assert.equal(streams(348,0)[0].name,'Geminids');
 assert.ok(!streams(100,1).some(x=>x.name==='Geminids'));
 const t=meteorTrack(s,11,.2);
 near(t.origin.dot(t.tangent),0);
 assert.ok(t.tangent.dot(s.radiant)<0&&t.theta>0);
 assert.ok(meteorTrack(s,11,.3).theta>t.theta);
 assert.equal(meteorTrack(s,11,2).light,0);
 let count=0;
 for(let i=0;i<3600;i+=.1)if(meteorAt([s],i,2187))count++;
 assert.ok(count>150&&count<1100);
 assert.equal(meteorAt([{...s,rate:0}],15,2187),null);
});

test('peak current, charge moment and convection trigger distinct layers, including sub-frame flashes',()=>{
 const bolt={kind:'ground',id:1,x:0,z:0,strokes:[{time:.05,peak:90000,charge:4}],sourceKm:10};
 const emp=upperPulses(bolt,{});
 assert.deepEqual(emp.map(p=>p.kind),['elves']);
 const flash=samplePulse(emp,0,.1);
 near(flash.phase,.5);near(flash.level,.1);assert.equal(flash.base,88);
 assert.equal(samplePulse(emp,.06,.07),null);
 const charge=upperPulses({...bolt,strokes:[{time:.05,peak:48000,charge:5}],continuing:{amps:220,duration:.2}},{});
 assert.deepEqual(charge.map(p=>p.kind),['halo','sprite']);
 assert.ok(charge[1].time>charge[0].time);
 for(const [escape,kind] of [[.0001,'gigantic'],[.017,'jet'],[.04,'starter']]){
  const cloud={...bolt,kind:'cloud',attachment:.01,escape};
  assert.equal(upperPulses(cloud,{windTurbulence:.08,rainIntensity:.95}).length,0);
  const [p]=upperPulses(cloud,{windTurbulence:.98,rainIntensity:.95});
  assert.equal(p.kind,kind);assert.ok(p.top>p.base);
 }
});
test('live storm history crosses physics substeps and expires without changing the discharge',()=>{
 const w=new CoastalWeatherSim(2187,{electricity:true}),storm=w.storm;
 w.rainIntensity=.98;w.windTurbulence=.97;
 let p;
 for(let i=0;i<200&&!p;i++){
  const b=storm.trigger(w,1000,0,0,'cloud');
  assert.equal(b.budget,0);p=b.upper[0];
 }
 assert.ok(p);
 for(let i=0;i<30;i++)storm.step(w,.01);
 assert.ok(samplePulse(storm.upper,0,storm.elapsed));
 for(let i=0;i<100;i++)storm.step(w,.01);
 assert.equal(storm.upper.length,0);
});
test('daylight hides night emission, repeated paused frames keep the same exposure and airglow',()=>{
 const s=sky(),material={uniforms:s.u,defines:{}},model=new UpperSky(material,{});
 const storm={elapsed:.13,upper:[{time:.129,duration:.001,kind:'elves',x:120,z:0,seed:5,base:88,top:92}]};
 const g={airClimate:climateAtmosphere(c),weather:{storm,mode:'steady',rainIntensity:0},land:{seed:2187},starlight:s};
 function refresh(){
  s.update(g.airClimate.climate,g.airClimate);model.update(g,1,null,3);
 }
 refresh();const v=s.u.emission.value.clone();
 assert.ok(v.z>0&&model.report.night>0);
 refresh();assert.deepEqual(s.u.emission.value,v);
 storm.elapsed+=.01;refresh();assert.equal(s.u.emission.value.z,0);
 g.airClimate=climateAtmosphere({...c,solarHour:12});refresh();
 assert.equal(model.report.night,0);assert.equal(model.report.ice,0);s.dispose();
});
