import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {stockBench,finishSample,runLoadStudy} from '../src/experiments/construction/load-study.js';
import {drawCord} from '../src/asset-studio/island-shore/stock-contact.js';
import {measureRodStrains} from '../src/experiments/rod-strain-audit.js';
import {washStudy} from './studio-bond-wash.js';
import {gels} from './studio-coatings.js';

const close=(a,b,tolerance=1e-9)=>assert.ok(Math.abs(a-b)<tolerance,a+' vs '+b);

function cross({finish,offset=0,reverse=false,cut=false}={}){
 const bench=stockBench();
 const a=()=>bench.rope([new Vector3(-.1,.5,0),new Vector3(.1,.5,0)],.005);
 const b=()=>bench.rope([new Vector3(offset,.51,-.1),new Vector3(offset,.51,.1)],.005);
 const [bottom,top]=reverse?[b(),a()].reverse():[a(),b()];
 if(finish)finishSample(top,finish==='dry');
 if(cut)bottom.tile.ellipsoids[bottom.g.indices[0]].severed=true;
 bench.step(1/360);
 for(const v of top.line.rod.vel)v.set(.15,-.4,0);
 for(const v of bottom.line.rod.vel)v.set(0,0,0);
 bench.step(1/360);
 const mean=rod=>rod.vel[0].clone().lerp(rod.vel[1],.5);
 return {low:mean(bottom.line.rod),high:mean(top.line.rod),
  support:bottom.restingOn.includes(top)&&top.restingOn.includes(bottom),
  gap:top.line.rod.p[0].y-bottom.line.rod.p[0].y,contacts:top.line.contact.count+bottom.line.contact.count};
}

test('a restored coil uses the reach of its stretched ends before the first solver step',()=>{
 const bench=stockBench();
 const rope=bench.rope([new Vector3(0,.5,0),new Vector3(0,.5,.12),new Vector3(.12,.5,.12)],.005);
 rope.savedCord=[[-.12,.5,0],[0,.5,0],[.12,.5,0]];
 drawCord(rope);
 const center=new Vector3(rope.g.x+rope.dx,rope.g.baseH+rope.dy,rope.g.z+rope.dz);
 for(const p of rope.line.rod.p)assert.ok(center.distanceTo(p)+.005<=rope.g.r+1e-10);
});

test('two independent cords exchange momentum at a mid-span crossing even with disjoint endpoints',()=>{
 const {low,high,gap,contacts,support}=cross();
 assert.ok(support);
 assert.ok(contacts>0&&gap>.00999);
 const miss=cross({offset:.13});
 assert.ok(!miss.support);
 close(miss.low.x,0);
 assert.equal(miss.contacts,0);
 assert.equal(cross({cut:true}).contacts,0);
 close(low.x+high.x,miss.high.x);
 close(low.y+high.y,miss.low.y+miss.high.y);
 close(low.x,high.x,1e-5);
 const other=cross({reverse:true});
 close(other.low.x,low.x);
 close(other.high.y,high.y);
});

test('two separated lengths cannot exchange sides between samples in a fast crossing',()=>{
 const bench=stockBench();
 const lower=bench.rope([new Vector3(-.1,.5,0),new Vector3(.1,.5,0)],.005);
 const upper=bench.rope([new Vector3(0,.52,-.1),new Vector3(0,.52,.1)],.005);
 bench.step(1/360);
 for(const v of upper.line.rod.vel)v.y=-16;
 bench.step(1/360);
 assert.ok(lower.line.contact.sweeps>0);
 close(upper.line.rod.p[0].y-lower.line.rod.p[0].y,.01);
 assert.ok(lower.line.rod.vel[0].y<0);
});

test('hydrated lubricant lets two separate strands slide, a dried deposit recovers shear',()=>{
 const wet=cross({finish:'wet'}),dry=cross({finish:'dry'});
 assert.ok(wet.low.x<.2*dry.low.x);
 close(wet.low.x+wet.high.x,dry.low.x+dry.high.x);
 close(cross().low.x,dry.low.x);
 close(wet.gap,dry.gap,1e-6);
});

test('only the loaded hitch lifts both sticks, and a repeated drive can hide slip and release',async()=>{
 const hitch=runLoadStudy(),loose=runLoadStudy({crossed:false});
 const shock=runLoadStudy({shock:2.5}),slick=runLoadStudy({finish:'wet'});
 assert.ok(Math.max(...hitch.trace)>.15);
 assert.ok(Math.max(...loose.trace)<.005);
 assert.ok(Math.max(...slick.trace)<.005);
 assert.ok(hitch.tailDrift>0&&hitch.crossingPeak>.01);
 assert.deepEqual(shock.trace.slice(0,68),hitch.trace.slice(0,68));
 assert.ok(shock.trace.slice(68).some((y,i)=>Math.abs(y-hitch.trace[68+i])>.01));
 assert.ok(shock.tailDrift>.05&&shock.released>=.5);
 for(const record of [hitch,loose,shock,slick]){
  const check=await measureRodStrains(record.records,null);
  assert.ok(record.rejected>=4);
  assert.equal(record.skipped,0);
  close(record.peak,check.peak,1e-5);
  assert.ok(record.lowest>-.004);
 }
});

test('the refined solve still transfers load by contact and real motion precludes a shortcut',()=>{
 const extra=runLoadStudy({extraPasses:6});
 assert.ok(Math.max(...extra.trace)>.15&&extra.lowest>-.004);
 assert.ok(extra.crossingPeak>0&&extra.tailDrift>0);
 assert.equal(extra.rejected,5);
 assert.equal(extra.skipped,0);
});

test('repeated rinses weaken dry shear through binder loss, with both sides and water accounted for',()=>{
 const both=washStudy({}),single=washStudy({oneSide:true}),dry=washStudy({seconds:0});
 assert.equal(both.firstBelow,5);
 assert.equal(single.firstBelow,8);
 assert.equal(dry.firstBelow,null);
 const small=washStudy({area:.00005});
 for(const [i,row] of both.data.entries()){
  close(2*small.data[i].dryLimit,row.dryLimit);
  close(row.balance,0);
  close(single.data[i].balance,0);
  close(single.data[i].removed*2,row.removed);
  close(dry.data[i].remaining,both.data[0].remaining);
  if(i){
   assert.equal(row.wet,0);
   assert.ok(row.remaining<both.data[i-1].remaining);
  }
 }
 assert.ok(both.data.at(-1).dryLimit<.25*both.data[0].dryLimit);
 assert.ok(washStudy({profile:gels['slick-film']}).data[0].dryLimit<1);
});
