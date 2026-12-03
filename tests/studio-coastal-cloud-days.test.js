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

test('regional clouds can pass a clear beach without changing local weather',()=>{
 const climate={dayOfYear:215,airTemperature:28,relativeHumidity:.78,cloudCover:0};
 const auto=Object.freeze({mode:'auto',regime:'fair',cloudCover:0});
 const air=coastalAirColumn(climate,.3,4,auto);
 assert.equal(air.cover,0);
 assert.ok(air.regional[0]>.6);
 assert.equal(air.regional[3],0);
 assert.deepEqual(coastalAirColumn(climate,.3,4,{mode:'steady'}).regional,[0,0,0,0]);
 assert.equal(coastalAirColumn({...climate,relativeHumidity:.24},.3,4,auto,14).regional[0],0);
});

test('the regional bank tracks the passing front or eyewall and fades after passage',()=>{
 const air=w=>coastalAirColumn({dayOfYear:127,airTemperature:25,relativeHumidity:.7,cloudCover:.2},.2,6,{mode:'auto',...w}).regional.slice(1);
 const front=frontPhaseHours=>air({regime:'cold-front',frontPhaseHours});
 assert.ok(front(.25)[0]<0 && front(1.5)[0]>0);
 assert.deepEqual(front(5),[0,0,0]);
 for(const regime of ['hurricane','tropical-storm']){
  const storm=stormTrackKm=>air({regime,stormRMaxKm:26,stormTrackKm});
  assert.deepEqual(storm(-32),[-32,26,1]);
  assert.deepEqual(storm(32),[32,26,1]);
  assert.deepEqual(storm(95),[0,0,0]);
 }
});
