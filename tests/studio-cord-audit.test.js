import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {stockBench} from '../src/experiments/construction/load-study.js';
import {drawCord} from '../src/asset-studio/island-shore/stock-contact.js';
import {auditCord} from '../src/experiments/construction/cord-audit.js';

test('a coarse interval advances a free cord by exactly the same time as individual ticks',()=>{
 function drop(n){
  const bench=stockBench();
  const line=bench.rope([new Vector3(0,1,0),new Vector3(.10,1,0)],.005);
  for(let i=0;i<n;i++)bench.step(.2/n);
  const {p,vel}=line.line.rod;
  return [p[0].y,vel[0].y];
 }
 const [height,speed]=drop(48),coarse=drop(1);
 assert.ok(height<.9&&speed<-1);
 assert.ok(Math.abs(height-coarse[0])<1e-10&&Math.abs(speed-coarse[1])<1e-10);
});

test('smaller steps follow the local closing motion and preserve elapsed time',()=>{
 function trial(speed,drift=0,gap=0,turn=false){
  const intervals=[];
  const bench=stockBench(undefined,{sample:(_,h)=>intervals.push(h)});
  const wood=bench.stick(0,.535+gap,.03,.35,.28);
  const cord=bench.rope([-.08,0,.08].map(x=>new Vector3(x,.5,0)),.005);
  drawCord(cord);
  wood.vy=speed+drift;
  if(turn)wood.stockSpin=new Vector3(12,0,0);
  for(const v of cord.line.rod.vel)v.y=drift;
  bench.step(1/360);
  assert.ok(Math.abs(intervals.reduce((s,h)=>s+h,0)-1/360)<1e-12);
  return intervals.length;
 }
 assert.ok(trial(-3.5)>1);
 assert.equal(trial(3.5),1);
 assert.equal(trial(0,-3.5),1);
 assert.equal(trial(-3.5,0,.1),1);
 // The tips of this spinning stick are fast. Its midpoint isn't.
 assert.equal(trial(0,0,0,true),1);
});

test('peak extension includes short contacts missed by the 24 Hz readout',async()=>{
 const fixed=await auditCord({fixed:true,shock:2.5,cycles:1},null);
 const live=await auditCord({shock:2.5,cycles:1},null);
 const before=r=>r.history.filter(s=>s.time<.5-1e-8);
 assert.deepEqual(before(live),before(fixed));
 assert.ok(live.steps>fixed.steps);
 assert.equal(fixed.steps,25*15);
 for(const r of [live,fixed]){
  assert.equal(r.check.backend,'CPU reference');
  assert.equal(r.steps,r.history.length);
  assert.ok(Math.abs(r.history.at(-1).time-25/24)<1e-10);
  assert.equal(r.peak.strain,Math.max(...r.history.map(s=>s.max)));
  assert.ok(Math.abs(Math.max(r.peak.strain,r.compression)-r.check.peak)<1e-5);
  assert.ok(r.crossing&&r.crossing.strain<=r.peak.strain);
  assert.ok(r.check.samples>r.steps);
  assert.equal(r.finger,null);
 }
 assert.ok(live.peak.strain<fixed.peak.strain);
 assert.ok(live.peak.strain>live.sampled);
});

test('a tail pull records the pinched span, actual crossing pairs and a bounded reaction',async()=>{
 const result=await auditCord({pull:.12,cycles:1},null);
 assert.ok(result.force>0&&result.force<=46+1e-9);
 assert.ok(result.finger.strain>0);
 assert.ok(result.crossing.strain>0);
 assert.notEqual(result.crossing.edge,result.crossing.other);
 assert.ok(result.history.every(s=>s.atGrip.edge===result.finger.edge));
 assert.equal(result.finger.strain,Math.max(...result.history.map(s=>s.atGrip.strain)));
});

test('heavier free stock and lateral motion change the lift without a load-bearing attachment',async()=>{
 const side=await auditCord({side:.11,cycles:1},null);
 const heavy=await auditCord({mass:.56,cycles:1},null);
 const open=await auditCord({side:.11,crossed:false,cycles:1},null);
 assert.ok(side.lift>.15&&heavy.lift<side.lift);
 assert.ok(open.lift<.005);
 assert.equal(side.force,0);
});
