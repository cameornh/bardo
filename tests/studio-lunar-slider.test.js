import test from 'node:test';
import assert from 'node:assert/strict';
import {phaseOffsetDeg} from '../src/asset-studio/coastal-astronomy.js';
import {normalizeClimate,lunarGeometry,solarGeometry,gulfTideState,validateClimate} from '../src/asset-studio/coastal-climate.js';

const c=normalizeClimate({dayOfYear:201,solarHour:12});
const setPhase=degrees=>({...c,moonOffsetDeg:phaseOffsetDeg(c,degrees)});

test('phase slider covers waxing and waning, moves the Moon and leaves solar time alone',()=>{
 for(const deg of [0,45,90,135,180,225,270,315,360]){
  const changed=setPhase(deg);
  validateClimate(changed);
  const moon=lunarGeometry(changed);
  assert.ok(Math.abs(Math.sin(Math.PI*(moon.phase-deg/360)))<1e-8);
  assert.ok(Math.abs(moon.illumination-(1-Math.cos(Math.PI*deg/180))/2)<1e-8);
  assert.deepEqual(solarGeometry(changed),solarGeometry(c));
 }
 assert.ok(lunarGeometry(setPhase(0)).elevationDeg>50);
 assert.ok(lunarGeometry(setPhase(180)).elevationDeg< -50);
 assert.deepEqual(setPhase(0),setPhase(360));
});
test('phase adjustment tracks the orbit and lunar tides and resets exactly',()=>{
 const chosen=setPhase(90);
 const tomorrow=lunarGeometry(chosen,24);
 assert.ok(tomorrow.phase>.27&&tomorrow.phase<.3);
 assert.ok(Math.abs(gulfTideState(chosen).astroTideM-gulfTideState(c).astroTideM)>.001);
 const reset={...chosen,moonOffsetDeg:0};
 assert.deepEqual(lunarGeometry(reset),lunarGeometry(c));
 assert.deepEqual(gulfTideState(reset),gulfTideState(c));
});
