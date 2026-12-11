import test from 'node:test';
import assert from 'node:assert/strict';
import {advanceCloudLayers as step,evolveCloudColumn as apply} from '../src/asset-studio/coastal-cloud-evolution.js';
import {coastalAirColumn,cloudTransmission,makeCloudNoise} from '../src/asset-studio/coastal-air.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {DEFAULT_COASTAL_CLIMATE as climate} from '../src/asset-studio/coastal-climate.js';
import {partitionDaylight} from '../src/asset-studio/coastal-irradiance.js';
const sun={solarY:.90,airC:28,seaC:27,onshoreMs:1,windMs:3,rain:0,regime:'fair'};
const storm={...sun,rain:1,regime:'thunderstorm'};
const base=coastalAirColumn({...climate,cloudCover:.48},.90,3);
test('thermal growth needs accessible cloud base, while saturated air over cooler water favours a sheet',()=>{
 const layer=step(null,0,sun);
 const wet=apply({...base,base:.6},layer,'fair');
 const dry=apply({...base,base:2.6},layer,'fair');
 const stable=apply({...base,base:.6,dewPoint:24,sst:20},layer,'fair');
 assert.ok(wet.depth>dry.depth && wet.convective>dry.convective && wet.cover>dry.cover);
 assert.ok(stable.depth<wet.depth && stable.convective<wet.convective);
 assert.ok(layer.mixedKm>step(null,0,{...sun,onshoreMs:16,windMs:18}).mixedKm);
 assert.ok(layer.mixedKm>step(layer,3,{...sun,solarY:-.3}).mixedKm);
 assert.equal(apply({...base,cover:0},layer,'fair').cover,0);
});
test('ice outlives convection, decays on weather time, and never grows from drizzle alone',()=>{
 const start=step(null,1,sun),peak=step(start,2,storm);
 assert.ok(peak.ice>.98);
 const remnant=step(peak,1,sun),late=step(remnant,9,sun);
 assert.ok(remnant.ice>.5 && late.ice<.02);
 assert.equal(step(peak,0,sun),peak);
 let split=peak;
 for(let i=0;i<60;i++)split=step(split,1/60,sun);
 assert.ok(Math.abs(split.ice-remnant.ice)<1e-12);
 assert.equal(step(start,2,{...sun,rain:1,regime:'fog'}).ice,0);
 const col=apply({...base,cover:0,iceCover:0,middleCover:0},remnant,'fair');
 const noise=makeCloudNoise(2187),ray=[0,1,0];
 assert.ok(Array.from({length:16},(_,i)=>cloudTransmission(noise,col,i,i*.7,ray)).some(x=>x<.99));
 const irr=partitionDaylight(600,100,.7,col);assert.ok(irr.direct<600&&irr.diffuse>100);
});
test('the live weather clock drives the layers, preserves station cloud climatology and restores manual sky',()=>{
 const season=new CoastalWeatherSim(2187,{evolvingClouds:true}),legacy=new CoastalWeatherSim(2187);
 for(const mode of ['auto','thunderstorm','fair']){
  for(const w of [season,legacy]){
   w.setMode(mode);
   for(let i=0;i<90;i++)w.step(.12,climate,null,1800);
  }
  assert.deepEqual(season.cloudCover,legacy.cloudCover);
  assert.ok(season.cloudLayers&&legacy.cloudLayers===null);
 }
 assert.ok(season.cloudLayers.ice>0&&season.cloudLayers.ice<.2);
 season.setMode('steady');
 assert.equal(season.cloudLayers,null);
 assert.deepEqual(coastalAirColumn(climate,.4,5,season),coastalAirColumn(climate,.4,5,{...season,cloudLayers:undefined}));
 season.reset(2,'auto');assert.equal(season.cloudLayers,null);
});
