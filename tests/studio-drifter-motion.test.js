import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {stepVisitors} from '../src/asset-studio/gulf-visitors.js';
import {Wetland} from '../src/asset-studio/wetland.js';

test('Gulf schools have independent routes that survive streaming at the same world time',()=>{
 const land=new Wetland(2187);
 function populate(order,time){
  const sim=new CoastalFaunaSim(2187);
  sim.time=time;
  for(const i of order)sim.spawnSector(i,land,'gulf');
  return sim;
 }
 const sectors=[-2,-1,0,1,2];
 const sim=populate(sectors,100);
 const offshore=[...sim.baitPodsMap.values()].filter(p=>!p.inSurf);
 assert.equal(new Set(offshore.map(p=>p.centerD)).size,sectors.length);
 assert.equal(new Set(offshore.map(p=>p.centerAlong-p.aStart)).size,sectors.length);
 const initial=offshore.map(p=>p.centerD);
 sim.step(.08,land,{speed:2},{seaLevel:0,height:()=>0});
 const reloaded=populate([...sectors].reverse(),sim.time);
 for(const [key,p] of sim.baitPodsMap){
  const other=reloaded.baitPodsMap.get(key);
  assert.equal(p.centerAlong,other.centerAlong);
  assert.equal(p.driftSign,other.driftSign);
  assert.ok(p.centerAlong>=p.aStart+2 && p.centerAlong<=p.aEnd-2);
  if(!p.inSurf){
   assert.equal(p.centerD,other.centerD);
   assert.ok(Math.abs(initial[offshore.indexOf(p)]-p.centerD)<.04);
  }
 }
});

function passFish(together,len=.06){
 const v={speciesId:'moon-jelly',x:0,z:0,homeX:0,homeZ:0,size:.12,phase:0,visibility:1,
  rank:0,presence:1,hand:1,dry:0,state:'drifting',surface:0,bed:-2,vx:0,vz:0,yaw:0};
 const fish=[];
 const ctx={ecology:{recordDrifterCapture:()=>true},land:{height:()=>-2},seaLevel:0,time:1,
  nearList:kind=>kind==='forageFish'?fish:[]};
 stepVisitors([v],.01,ctx);
 // Each endpoint clears the entire arm. Only the stationary fish is swept.
 const y=v.y+.08;
 ctx.seaLevel=.4;
 const f={speciesId:'baitfish',emerged:true,alive:true,visibility:1,len,x:.15*v.size,z:0,
  swimFromY:y,y:y+(together?.64*ctx.seaLevel:0)};
 fish.push(f);
 stepVisitors([v],.08,ctx);
 return f;
}

test('a wave can sweep an arm across a fish between samples',()=>{
 assert.ok(passFish(false).stingUntil>1);
 assert.equal(passFish(false,.005).alive,false);
});

test('fish rising with a bell maintain clearance and avoid a phantom sting',()=>{
 const f=passFish(true);
 assert.equal(f.stingUntil,undefined);
 assert.ok(f.alive);
});
