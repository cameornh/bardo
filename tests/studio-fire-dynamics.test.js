import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {seedLibrary} from '../src/asset-studio/model.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {AIR_OXYGEN,OXYGEN_ENERGY} from '../src/asset-studio/material-air.js';
import {surfaceState,react,addWater,heat} from '../src/asset-studio/material-reactions.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {flameProfile} from '../src/asset-studio/fire-plume.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {duneFuel} from '../src/asset-studio/fire-controls.js';

const wood=seedLibrary().materials.find(m=>m.id==='wood');
const close=(x,y,eps=1e-8)=>assert.ok(Math.abs(x-y)<eps, x+' vs '+y);
function fuel(t=750,area=.08,mass){
 const s=surfaceState(wood,'fuel',new Vector3(.25,.2,.25),area,mass);
 s.radius=Math.sqrt(area/Math.PI);
 heat(s,(t-s.t)*s.mass*wood.heatCapacity);
 return s;
}
function rig(speed=1){
 const w=new MaterialWorld([wood]);
 w.ground=()=>null;
 const sim={materialWorld:w,matter:{groundHeight:()=>0},wind:{speed,heading:0}};
 const f=w.fire=new FireDynamics(w);
 function step(...sites){
  f.prepare(sim);
  for(const s of sites)react(s,w.air,w.air.at(s.position),.125,speed,f);
  f.transfer(sim,sites,.125);
  w.air.advance(.125,sim.wind);
  w.plume.setSources(sites);
  w.plume.step(.125,sim.wind,sim);
 }
 return {w,sim,f,step};
}
test('oxygen calorimetry scale, mean luminous length and puff frequency',()=>{
 // NIST FEWC522 wood crib. Measured mass and oxygen yield, not a
 // prediction of the time history of the burner or crib geometry.
 const q=4.336*1.193*OXYGEN_ENERGY/1e6;
 assert.ok(Math.abs(q-66.1)<4.3);
 const profile=flameProfile(100000,Math.PI*.25**2);
 close(profile.height,.235*100**.4-.51);
 close(profile.hz,1.5/Math.sqrt(.5));
 assert.equal(flameProfile(0,1).height,0);
});
test('wet fuel absorbs a pulse, low oxygen vents gas, char glows below ignition',()=>{
 const dry=fuel(),wet=fuel(),starved=fuel(),coal=fuel(485);
 addWater(wet,.12);
 const a=rig(),b=rig(),c=rig(),d=rig();
 c.w.air.at(starved.position).oxygenUsed=AIR_OXYGEN;
 coal.charFuel=coal.fuel=.1;
 a.step(dry);b.step(wet);c.step(starved);d.step(coal);
 assert.ok(dry.flameW>1000&&dry.charFuel>0);
 assert.ok(wet.water>0&&wet.t<380&&!wet.burning);
 assert.ok(!starved.burning&&c.f.totals.ventedKg>0&&starved.charFuel>0);
 assert.ok(!coal.flameW&&coal.glowW>0&&coal.fuel<.1);
 assert.ok(d.w.plume.totals[0]===0&&d.w.plume.glowW>0);
 addWater(dry,.12);a.step(dry);
 assert.equal(a.w.plume.sources.length,0);
 assert.ok(a.w.plume.particles.every(p=>p.kind===1));
});
test('finite solid, char and airborne fuel, oxygen and source heat through burnout',()=>{
 const {f,step}=rig(2),s=fuel(810,.08,.06);
 let afterglow=false;
 for(let i=0;i<900;i++){
  step(s);
  if(s.glowW>0&&!s.flameW)afterglow=true;
  assert.ok(s.fuel>=0&&s.fuel<=1&&(s.charFuel??0)<=s.fuel+1e-12);
 }
 const q=f.snapshot(),airborne=f.brands.list.reduce((m,b)=>m+b.kg,0);
 assert.ok(q.launched>0&&afterglow);
 close(s.mass*(1-s.fuel),q.burnedKg+q.ventedKg+q.shedKg);
 close(q.shedKg,q.oxidizedKg+q.residualKg+airborne);
 close(q.brandReleaseJ,q.oxidizedKg*wood.fuelEnergy,.0001);
 close(q.releasedJ,q.airJ+q.solidJ+q.transportJ+q.escapedJ,.0001);
 close(q.releasedJ,q.oxygenKg*OXYGEN_ENERGY,.0001);
 assert.equal(q.flameKW,0);
});
test('adjacent fuel receives more heat downwind, without multiplying incident power',()=>{
 const {f,step}=rig(5),s=fuel(),a=fuel(293),b=fuel(293);
 a.position.x+=.2;b.position.x-=.2;
 step(s,a,b);
 assert.ok(a.t>b.t&&b.t>293&&f.totals.transportJ>0);
 assert.ok(f.totals.transportJ<f.totals.releasedJ);
});
test('wind changes plume and real landing range independently of visual sample count',()=>{
 function trial(speed,empty=false){
  const {w,f,step}=rig(speed),s=fuel();
  for(let i=0;i<60;i++){
   if(empty)w.plume.particles.length=0;
   step(s);
  }
  const q=f.snapshot();
  assert.ok(q.landed>0&&q.oxidizedKg>0);
  return {q,tip:Math.max(...w.plume.particles.filter(p=>p.kind).map(p=>p.x))};
 }
 const calm=trial(0),wind=trial(6);
 assert.ok(wind.q.maxRange>calm.q.maxRange+1&&wind.tip>calm.tip+1);
 assert.deepEqual(wind.q,trial(6,true).q);
});
test('a cluster of landed brands heats dry tinder to flaming, water suppresses it',()=>{
 function trial(wet,submerged){
  const {step,f}=rig(1),s=fuel(293,.001,.001);
  if(wet)addWater(s,.001);
  s.submerged=submerged;
  for(let i=0;i<4;i++)f.brands.list.push({rest:s,age:0,t:980,d:.004,length:.05,kg:.00012,
   energy:wood.fuelEnergy,prev:[0,0,0],x:.25,y:.2,z:.25,vx:0,vy:0,vz:0});
  let flame=false;
  for(let i=0;i<32;i++){step(s);if(s.flameW)flame=true;}
  return {flame,...f.snapshot()};
 }
 const dry=trial(false,false),wet=trial(true,false),water=trial(false,true);
 assert.ok(dry.flame&&dry.impactJ>0&&!wet.flame);
 assert.ok(!water.flame&&water.quenched===4&&water.impactJ===0);
});
test('real beach lightning ignites a crown, sheds embers and can be doused',async()=>{
 const beach=exampleWorlds.find(e=>e.id==='wetland');
 const sim=await StudioPhysics.create(beach.create(null,2187),'world',null);
 try{
  const w=sim.materialWorld,weather=new CoastalWeatherSim(2187,{electricity:true});
  w.fire=new FireDynamics(w);w.lightning=new LightningHeat(weather);
  weather.attachmentHeight=(x,z)=>w.lightning.survey(sim,x,z).y;
  weather.depositLightning=(...args)=>w.lightning.deposit(sim,...args);
  const s=duneFuel(sim);assert.ok(s);
  weather.triggerLightning(s.position.x,s.position.z);
  for(let i=0;i<10;i++)weather.step(.1);
  const run=n=>{for(let i=0;i<n;i++){sim.time+=.025;w.step(sim,.025);}};
  run(160);
  assert.ok(s.burning>0&&w.fire.snapshot().launched>0);
  assert.ok(w.fire.scars.get(s.key).blackening>0);
  for(const site of w.lightning.sites.values())if(site.t>350)addWater(site,2*site.area);
  run(20);
  assert.ok(!s.burning&&s.water>0&&s.fuel<1);
 }finally{sim.dispose();}
});
