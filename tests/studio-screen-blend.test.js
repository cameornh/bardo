import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blendPixel} from './studio-screen-blend-reference.js';

function fixture(paint){
 const width=96,height=96,data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)data.set([...paint(x,y),255],4*(y*width+x));
 return (x,y,radius=6,strength=1)=>blendPixel(data,width,height,x,y,radius,strength);
}

test('the contour moves to both sides of a straight silhouette while either interior retains its original texture',()=>{
 const color=(x,y)=>x<48?[30+9*((x+y)%2),54,66]:[220,184+11*((x+y)%2),199];
 const shade=fixture(color);
 let left=0,right=0;
 for(let y=8;y<88;y++){
  if(shade(47,y)[0]>125)left++;
  if(shade(48,y)[0]<125)right++;
  for(const x of [17,44,51,69])assert.deepEqual(shade(x,y),color(x,y));
  assert.deepEqual(shade(47,y,6,0),color(47,y));
 }
 assert.ok(left>10&&right>10,`both sides of geometric edge moved: ${left}, ${right}`);
});

test('corners round, including inside notches, and swapping the two colours preserves the geometry',()=>{
 const mask=(x,y)=>x>=48&&y>=48;
 const dark=[32,32,32],light=[222,222,222];
 const outer=fixture((x,y)=>mask(x,y)?light:dark),inner=fixture((x,y)=>mask(x,y)?dark:light);
 const adjacent=outer(48,48,7)[0];
 assert.ok(adjacent<125,`corner remained square at ${adjacent}`);
 for(let x=46;x<=52;x++)for(let y=46;y<=52;y++)assert.ok(Math.abs(outer(x,y,7)[0]+inner(x,y,7)[0]-254)<=1);
});

test('isolated highlights, one-pixel stems and fine patterned interiors keep their original samples',()=>{
 const color=(x,y)=>x===40||x===18&&y===40?[228,217,202]:[34+(x+y)%2*18,61,65];
 const shade=fixture(color);
 for(let x=12;x<56;x++)for(let y=30;y<50;y++)assert.deepEqual(shade(x,y),color(x,y));
});
