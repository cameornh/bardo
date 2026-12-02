import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blendPixel} from './studio-screen-blend-reference.js';

test('a painted wash softens small colour changes and preserves a lone highlight, a hard boundary and flat fields',()=>{
 const side=32, data=new Uint8Array(side*side*4);
 for(let y=0;y<side;y++)for(let x=0;x<side;x++){
  const v=x<8?64:x<16?192:100+12*((x+y)%2);
  data.set([v,v,v,255],4*(y*side+x));
 }
 data.set([255,255,255,255],4*(7*side+24));
 const shade=(x,y,strength=1)=>blendPixel(data,side,side,x,y,4,strength)[0];
 assert.equal(shade(2,16),64);
 assert.ok(shade(7,16)<=65 && shade(8,16)>=191);
 assert.equal(shade(24,7),255);
 assert.ok(shade(25,20)-shade(24,20)<5);
 assert.equal(shade(24,20,0),100);
 assert.ok(shade(24,20,.5)>100 && shade(24,20,.5)<shade(24,20));
});
