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

test('wander on a long straight edge stays locally smooth without a repeating wavelength',()=>{
 const width=32,height=2048,edge=width/2,data=new Uint8Array(width*height*4);
 for(let y=0;y<height;y++)data.fill(255,4*(y*width+edge),4*(y+1)*width);
 const offsets=[];
 for(let y=8;y<height-8;y+=2){
  let coverage=0;
  for(let x=edge-4;x<edge+4;x++)coverage+=blendPixel(data,width,height,x,y,6,1)[0]/255;
  offsets.push(coverage-4);
 }
 const mean=offsets.reduce((a,b)=>a+b,0)/offsets.length;
 const centered=offsets.map(x=>x-mean);
 const variance=centered.reduce((sum,x)=>sum+x*x,0)/centered.length;
 function correlation(lag){
  let sum=0;
  for(let i=lag;i<centered.length;i++)sum+=centered[i]*centered[i-lag];
  return sum/((centered.length-lag)*variance);
 }
 assert.ok(Math.abs(mean)<.25 && variance>.2,'the edge should wander appreciably in both directions');
 assert.ok(correlation(1)>.85,'nearby pixels should bend together');
 for(let lag=20;lag<=90;lag++)assert.ok(Math.abs(correlation(lag))<.32,`repeated contour at ${2*lag} px`);
});

test('isolated highlights, one-pixel stems and fine patterned interiors keep their original samples',()=>{
 const color=(x,y)=>x===40||x===18&&y===40?[228,217,202]:[34+(x+y)%2*18,61,65];
 const shade=fixture(color);
 for(let x=12;x<56;x++)for(let y=30;y<50;y++)assert.deepEqual(shade(x,y),color(x,y));
});

import {colorPixel} from './studio-screen-blend-reference.js';
import {writeScreenBlendParams,screenFinishActive} from '../src/asset-studio/screen-blend.js';

test('neighbor color mixes across a hue boundary while preserving luminance and a one-pixel black stroke',()=>{
 const w=40,h=20,src=new Uint8Array(w*h*4);
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const rgb=x===11?[0,0,0]:x<20?[225,60,60]:[35,114,88];
  src.set([...rgb,255],4*(y*w+x));
 }
 const settings={pigment:1,pigmentRadius:5,saturation:1,warmth:0};
 assert.ok(colorPixel(src,w,h,19,10,settings)[0]<215);
 const luma=rgb=>.2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
 for(const grade of [settings,{...settings,saturation:2,warmth:1},{saturation:0},{warmth:-1}])
  for(let x=0;x<w;x++){
   const i=4*(10*w+x),result=colorPixel(src,w,h,x,10,grade);
   assert.ok(Math.abs(luma(result)-luma(src.subarray(i,i+3)))<=.51);
   if(x===11)assert.deepEqual(result,[0,0,0]);
  }
});

test('an independent color-only grade activates and survives studio navigation and reset',()=>{
 const params=new URLSearchParams('seed=2187&blend=.7&compareBlend=1');
 assert.ok(screenFinishActive({saturation:0}));
 assert.ok(screenFinishActive({warmth:-.3}));
 assert.ok(screenFinishActive({pigment:.6}));
 assert.equal(screenFinishActive({strength:0,radius:16}),false);
 writeScreenBlendParams(params,{strength:0,saturation:0,warmth:-.3,pigment:.6,compare:true});
 assert.equal(params.toString(),'seed=2187&blend=0&compareBlend=1&pigment=0.6&saturation=0&warmth=-0.3');
 writeScreenBlendParams(params,{});
 assert.equal(params.toString(),'seed=2187');
});

test('maximum strength preserves the core of a narrow painted corner and its neighbouring face',()=>{
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const c=y<22||x<22?[198,208,213]:x<39?[232,74,30]:[25,58,215];
  data.set([...c,255],4*(y*size+x));
 }
 const at=(x,y)=>blendPixel(data,size,size,x,y,10,3.5,1,1,.2);
 for(let y=27;y<39;y++)for(let x=27;x<34;x++)assert.deepEqual(at(x,y),[232,74,30]);
 for(let y=22;y<31;y++)for(let x=35;x<43;x++){
  const [r,,b]=at(x,y);
  assert.ok(r<100||b<100,'the background punched through the junction');
 }
});
