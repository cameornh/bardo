import test from 'node:test';
import assert from 'node:assert/strict';
import {waveDensity,waveSaturation} from '../src/asset-studio/lenticular-cloud.js';

test('stable layer must lift through saturation, and lifting a drier layer condenses less',()=>{
 assert.equal(waveSaturation(0,.80),0);
 assert.equal(waveSaturation(250,.80),0);
 assert.equal(waveSaturation(650,.52),0);
 const weak=waveSaturation(440,.80),full=waveSaturation(650,.80);
 assert.ok(weak>0 && weak<full && full<1);
 assert.equal(waveSaturation(850,.95),1);
});

test('a fixed crest has several strata, a broader crown and clear surroundings',()=>{
 const sat=waveSaturation(650,.8);
 const widths=[];
 for(const y of [.46,.11,-.21,-.51]){
  let width=0;
  for(let x=-2.5;x<=2.5;x+=.025)if(waveDensity(x,y+.05,0,sat)>.2)width+=.025;
  widths.push(width);
 }
 assert.ok(widths.every((w,i)=>w>1 && (!i || w<widths[i-1]-.25)));
 for(const p of [[3,0,0],[0,1,0],[0,-1,0],[0,0,2]])assert.equal(waveDensity(...p,sat),0);
 for(const sat of [0,.2,.8,1])for(let y=-.9;y<.9;y+=.05){
  const d=waveDensity(0,y,0,sat);
  assert.ok(d>=0 && d<=sat);
  assert.ok(waveDensity(0,y,0,1)>=d);
 }
 assert.equal(waveDensity(0,.5,0,0),0);
});
