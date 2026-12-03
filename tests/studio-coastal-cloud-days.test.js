import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {coastalAirColumn} from '../src/asset-studio/coastal-air.js';

test('automatic daylight cloud tenths track Pensacola across 30 synthetic years',()=>{
 const years=30,clear=new Array(12).fill(0);
 let nearlyEmpty=0,overcast=0,tropical=0;
 for(let i=0;i<years;i++){
  const w=new CoastalWeatherSim(2187+i);
  w.setMode('auto');
  for(let dayOfYear=1;dayOfYear<=365;dayOfYear++){
   const month=new Date(Date.UTC(2025,0,dayOfYear)).getUTCMonth();
   let mean=0;
   for(let j=0;j<48;j++){
    const solarHour=j/2;
    w.step(1,{dayOfYear,solarHour,airTemperature:22-7*Math.cos((dayOfYear-25)*Math.PI/182.5)},null,1800);
    if(solarHour>=6&&solarHour<18)mean+=w.cloudCover/24;
    if(j===24&&['hurricane','tropical-storm'].includes(w.regime))tropical++;
   }
   if(mean<.35)clear[month]++;
   if(mean<.05)nearlyEmpty++;
   if(mean>=.75)overcast++;
  }
 }
 const annual=clear.reduce((a,b)=>a+b)/years;
 assert.ok(Math.abs(annual-105)<7 && Math.abs(overcast/years-137)<12);
 assert.ok(nearlyEmpty/years>15 && tropical/years<2);
 const normals=[8,9,9,10,9,7,4,6,10,13,11,9];
 clear.forEach((n,i)=>assert.ok(Math.abs(n/years-normals[i])<3));
});

test('cool marine layers favour sheets, warm humid afternoons favour vertical growth',()=>{
 const air=(dayOfYear,airTemperature,sun)=>coastalAirColumn({dayOfYear,airTemperature,cloudCover:.54,relativeHumidity:.75},sun,6);
 const cool=air(35,16,.45),warm=air(225,29,.85);
 assert.ok(cool.middleCover>warm.middleCover);
 assert.ok(warm.convective>cool.convective && warm.depth>air(225,29,.04).depth);
});
