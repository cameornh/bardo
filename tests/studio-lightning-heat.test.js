import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {asset,part,stamp,transform} from '../src/asset-studio/model.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';

async function island(t,wood=false){
 const lib=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 if(wood){
  const a=asset('Target');
  a.parts=[part('Wood',[stamp('box','add',[0,0,0],[.18,.18,.18],'wood')])];
  lib.assets.push(a);
  for(const x of [0,5])lib.world.instances.push({id:'target'+x,assetId:a.id,transform:{...transform(),position:[x,10,0]}});
 }
 const sim=await StudioPhysics.create(lib,'world',null);
 t.after(()=>sim.dispose());
 const world=sim.materialWorld,weather=new CoastalWeatherSim(2187);
 const storm=world.lightning=new LightningHeat(weather);
 weather.onGroundStrike=(...args)=>storm.strike(sim,...args);
 return {sim,world,weather,storm,land:sim.sand.landscape};
}

test('one bolt heats exposed sea oats immediately and the existing reaction produces fire and smoke',async t=>{
 const {sim,world,weather,storm,land}=await island(t);
 const p=land.crowns(-5,1,sim.stand.assets).find(p=>p.speciesId==='sea-oats'&&land.environment(p.x,p.z).moisture<.08);
 assert.ok(p);
 const bolt=weather.triggerLightning(p.x,p.z);
 const s=storm.sites.get('crown/'+p.id);
 assert.ok(s.t>s.material.ignitionTemperature);
 assert.ok([...world.tiles.values()].some(t=>t.material.id==="sand"&&t.t>400&&!t.fuel));
 assert.ok(world.air.read(world.air.at({x:p.x,y:bolt.groundY,z:p.z})).temperature>1200);
 const initial=s.h;
 weather._spawnSheetFlash();
 for(let i=0;i<10;i++)weather.step(.05,land.climate,sim.wind,1);
 assert.equal(s.h,initial);
 for(let i=0;i<8;i++)world.step(sim,.125);
 assert.ok(s.burning>0&&s.fuel<1);
 assert.ok(world.plume.particles.some(a=>a.kind===1));
 sim.pondSea.height=()=>10;
 world.step(sim,.125);
 assert.equal(s.burning,0);
 assert.equal(s.submerged,true);
 assert.equal(world.plume.sources.length,0);
});

test('rain-soaked stand flashes water to steam without igniting, open water heats only air',async t=>{
 const {sim,world,weather,storm,land}=await island(t);
 const p=land.crowns(-5,1,sim.stand.assets).find(p=>p.speciesId==='sea-oats'&&land.environment(p.x,p.z).moisture<.08);
 weather.setMode('thunderstorm');
 weather.lightningCooldown=60;
 for(let i=0;i<300;i++)weather.step(.1,land.climate,sim.wind,1);
 assert.ok(weather.fuelWetness>.9);
 weather.triggerLightning(p.x,p.z);
 const s=storm.sites.get('crown/'+p.id),wet=s.water;
 world.step(sim,.125);
 assert.ok(s.water<wet&&s.water>0);
 assert.ok(s.t<400);
 assert.equal(world.plume.sources.length,0);
 const n=world.tiles.size,count=storm.sites.size;
 sim.pondSea.height=()=>6;
 assert.equal(weather.triggerLightning(0,0).groundY,6);
 assert.equal(world.tiles.size,n);
 assert.equal(storm.sites.size,count);
});

test('the highest struck collider takes the pulse and distant objects stay cool',async t=>{
 const {sim,world,weather}=await island(t,true);
 const bolt=weather.triggerLightning(0,0);
 assert.ok(Math.abs(bolt.groundY-10.18)<.05,bolt.groundY);
 assert.equal(bolt.segments[21].y1,bolt.groundY);
 world.step(sim,.125);
 const burning=world.nodes.filter(s=>s.burning);
 assert.ok(burning.length>0);
 assert.ok(burning.every(s=>s.record.instance.id==='target0'));
 assert.ok(world.nodes.filter(s=>s.record?.instance.id==='target5').every(s=>s.t<320));
});

test('storm bolts reach inland terrain and fine fuels lag the first rain',()=>{
 const weather=new CoastalWeatherSim(2187);
 weather.setMode('thunderstorm');
 const strikes=[];
 weather.onGroundStrike=(x,z,intensity)=>{strikes.push({x,z,intensity});return 3;};
 for(let i=0;i<20;i++)weather.step(.1);
 assert.ok(weather.surfaceWetness>weather.fuelWetness&&weather.fuelWetness<.25);
 for(let i=0;i<1800;i++)weather.step(.1);
 assert.ok(strikes.length>0);
 assert.ok(strikes.some(({x,z})=>x*.422618+z*.906308>15));
 assert.ok(strikes.every(s=>s.intensity>0));
});
