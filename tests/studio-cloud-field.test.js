import test from 'node:test';
import assert from 'node:assert/strict';
import {FIELD_KM,FIELD_SIZE,moistureAt,moistureField} from '../src/asset-studio/coastal-cloud-field.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {DEFAULT_COASTAL_CLIMATE,stationPressure,gulfTideState} from '../src/asset-studio/coastal-climate.js';

test('moisture samples interpolate continuously at the repeat boundary',()=>{
 const field=moistureField(2187);
 assert.deepEqual(field,moistureField(2187));
 assert.notDeepEqual(field,moistureField(2188));
 assert.equal(moistureAt(field,0,0),field[0]/255);
 const half=FIELD_KM/FIELD_SIZE/2;
 assert.equal(moistureAt(field,-half,0),moistureAt(field,FIELD_KM-half,0));
 assert.ok(Math.abs(moistureAt(field,-half,0)-(field[0]+field[FIELD_SIZE-1])/510)<1e-7);
});

test('an upwind patch reaches the island without jumping at regime changes',()=>{
 const w=new CoastalWeatherSim(2187);
 const patch=moistureAt(w.moisture,-36,18);
 w.advect(3600,10,-5);
 w.setMode('auto');
 assert.equal(moistureAt(w.moisture,-w.airXKm,-w.airZKm),patch);
 w.step(.1,DEFAULT_COASTAL_CLIMATE,null,240);
 assert.ok(Math.abs(w.airXKm-36-w.wx*.024)<1e-9);
 assert.ok(Math.abs(w.airZKm+18-w.wz*.024)<1e-9);
 w.reset(2187);
 assert.equal(w.airXKm,0);
 assert.equal(w.airZKm,0);
});

test('live pressure drives surge while preserving the manual offset and barometer',()=>{
 const w=new CoastalWeatherSim(2187);
 const c={...DEFAULT_COASTAL_CLIMATE,surfacePressure:1004,seaLevelOffset:.12};
 w.step(.1,c);
 assert.equal(stationPressure(c,w),1004);
 w.setMode('auto');
 for(let i=0;i<120;i++)w.step(.1,c,null,240);
 const p=stationPressure(c,w);
 assert.equal(p,w.pressureHpa);
 assert.notEqual(p,1004);
 const level=(pressure,h=0)=>gulfTideState(c,h,null,pressure).effectiveDatumM;
 assert.ok(Math.abs(level(1004)-level(p)-(p-1004)*.01)<1e-8);
 assert.notEqual(level(p),level(p,3));
 w.setMode('steady');
 assert.equal(stationPressure(c,w),1004);
 assert.equal(c.seaLevelOffset,.12);
});
