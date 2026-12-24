// A section through an extruded cylinder. No periodic forcing or left/right
// bias at the inlet. Scale lengths by diameter D, time by D/U, speed by U.
// Run with node tools/asset-studio/bench-currents.mjs [cells-per-diameter]
import assert from 'node:assert/strict';
import {cylinder} from './current-section.js';

const D=Number(process.argv[2]??8);
assert.ok(Number.isInteger(D)&&D>=6&&D<=32&&!(D%2));
function run(Re,obstacle){
 const start=performance.now();
 const section=cylinder(D,Re,obstacle);
 while(section.t<95)section.advance();
 return {...section.stats(),seconds:(performance.now()-start)/1000};
}
const cases=[run(100,true),run(20,true),run(100,false)];
console.table(cases);
const [street,steady,open]=cases;
assert.ok(street.rms>.05&&street.st>.1&&street.st<.25);
assert.ok(steady.rms<.001&&open.rms<.001);
assert.ok(cases.every(c=>c.error<.002));
