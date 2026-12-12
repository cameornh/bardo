import test from 'node:test';
import assert from 'node:assert/strict';
import {MaterialAir,AIR_CAPACITY} from '../src/asset-studio/material-air.js';
import {cameraTemperature,thermalRadius} from '../src/asset-studio/thermal-patch-radius.js';
import {reduceGaussians} from '../src/asset-studio/gaussian-budget.js';
import {bindPainterly,livePainterlyDefaults} from '../src/asset-studio/painterly-finish.js';
import {bindPatchUnion} from '../src/asset-studio/patch-union.js';

test('live controls initialize their sliders and uniforms and honor explicit overrides',()=>{
 const fields=new Map(),$=key=>{
  if(!fields.has(key))fields.set(key,{get valueAsNumber(){return Number(this.value);}});
  return fields.get(key);
 };
 const bind=params=>bindPainterly($,new URLSearchParams(params),livePainterlyDefaults);
 assert.deepEqual(bind(''),{anisotropy:50,flowRadius:16,kuwahara:35,sectorRadius:2,brush:60,brushSize:5});
 assert.equal($('brush-value').textContent,'60%');
 assert.equal(bind('brush=61&kuwahara=0').brush,61);
 assert.equal($('kuwahara-value').textContent,'0%');
 assert.deepEqual(bindPatchUnion($,1,18),{radius:1,tolerance:18});
 assert.equal(bindPainterly($,new URLSearchParams()).brush,0);
 assert.deepEqual(bindPatchUnion($),{radius:0,tolerance:12});
});

test('the camera samples local heat continuously, without allocating air cells',()=>{
 const air=new MaterialAir(),eye={x:.5,y:.5,z:.5};
 const view={camera:{position:eye},activePhysics:{materialWorld:{air}}};
 air.cell(0,0,0,true).heat=12*AIR_CAPACITY;
 assert.equal(cameraTemperature(view),32);
 eye.x=1;
 assert.equal(cameraTemperature(view),26);
 eye.x=1.5;
 assert.equal(cameraTemperature(view),20);
 assert.equal(air.cells.size,1);
 assert.equal(thermalRadius(1,27),1);
 assert.equal(thermalRadius(1,39),2);
 assert.equal(thermalRadius(1,-30),.5);
 assert.equal(thermalRadius(1,500),4);
 assert.equal(thermalRadius(0,500),0);
 assert.equal(thermalRadius(80,500),88);
});

test('temperature follows coastal weather, warmed dunes and the seasonal water column',()=>{
 const eye={x:0,y:2,z:0},land={height:()=>2,climate:{airTemperature:27,seaLevelOffset:0}};
 const view={camera:{position:eye},sand:land,sea:{height:()=>0,seaLevel:0},
  garden:{land,airClimate:{climate:{airTemperature:30},season:{waterTempC:22}},heatSunlight:.5}};
 assert.equal(cameraTemperature(view),34);
 eye.y=200;
 assert.ok(Math.abs(cameraTemperature(view)-30)<1e-8);
 land.height=()=>-4;
 eye.y=-1;
 assert.equal(cameraTemperature(view),22);
});

test('intermediate cuts concentrate opaque strokes and retain the full-detail and far endpoints',()=>{
 const rows=Array.from({length:12},(_,i)=>({cx:i*.09,cy:(i%3)*.018,cz:0,
  ax:.12,ay:0,az:0,bx:0,by:.032,bz:0,nx:0,ny:0,nz:.008,r:.3,g:.5,b:.2,
  density:1,soft:0,rough:.45,season:3}));
 rows.nodes=new Map();
 const cut=(budget,compact,source=rows,animal=false)=>{
  const out=[];reduceGaussians(source,budget,out,animal,0,source.length,compact);return out;
 };
 const before=cut(4,false),after=cut(4,true);
 assert.equal(after.length,before.length);
 for(const [i,e] of after.entries()){
  const old=before[i];
  assert.equal(e.cx,old.cx);assert.equal(e.ax,old.ax);assert.equal(e.g,old.g);assert.equal(e.season,old.season);
  assert.ok(Math.hypot(e.bx,e.by,e.bz)<Math.hypot(old.bx,old.by,old.bz));
  assert.ok(e.density>old.density&&e.soft<old.soft);
 }
 for(const budget of [1,rows.length])assert.deepEqual(cut(budget,true),cut(budget,false));
 const split=cut(2.99999,true);
 assert.ok(Math.abs(split[0].density-cut(3,true)[0].density)<1e-5);
 const jelly=rows.map(e=>({...e,sx:e.bx,sy:e.by,sz:e.bz,thirdRatio:.25,soft:.7}));
 assert.deepEqual(cut(3.5,true,jelly,true),cut(3.5,false,jelly,true));
});
