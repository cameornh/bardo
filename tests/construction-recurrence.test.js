import test from 'node:test';
import assert from 'node:assert/strict';
import {CycleObserver} from '../src/experiments/construction/recurrence.js';
import {Hz,runTransport} from '../src/experiments/construction/transport.js';
import {runSwing} from '../src/experiments/construction/swing.js';

function compare(config){
 const full=runTransport({...config,mode:'full'});
 const fast=runTransport(config);
 assert.deepEqual(fast.events,full.events);
 assert.deepEqual(fast.end,full.end);
 assert.deepEqual(fast.samples,full.samples);
 for(const {source,bin,payload,work,heat,potential,stored} of [...fast.samples,fast.end]){
  assert.equal(source+bin+payload.reduce((s,x)=>s+x,0),config.stock??30000000);
  assert.equal(work,heat+potential+stored);
  assert.ok(bin<=(config.capacity??20000000)&&source>=0);
 }
 return fast;
}

test('a repeated section must also repeat all intermediate contacts and fluxes twice',()=>{
 const o=new CycleObserver([[-1,100]]);
 const f={state:[0],accounts:[1],revision:1,event:true};
 o.sample(f);
 function turn(extra=0,exchange=1){
  f.accounts[0]+=exchange;
  o.sample({...f,event:false,state:[1,extra]});
  f.accounts[0]+=2-exchange;
  o.sample(f);
 }
 turn();turn();assert.equal(o.ready,false);
 turn(1e-13);assert.equal(o.ready,false);
 turn(1e-13);turn(1e-13,2);assert.equal(o.ready,false);
 turn(1e-13,2);turn(1e-13,2);assert.ok(o.ready);
 assert.equal(o.advance(f),0);
 assert.equal(o.advance(f,1),0);
 assert.equal(o.advance(f,9),8);
 assert.equal(f.accounts[0],23);
 f.revision++;
 assert.equal(o.advance(f,10),0);
 assert.ok(!o.ready);
});

test('a temporary excursion inside a turn limits travel even if the return looks safe',()=>{
 const o=new CycleObserver([[0,19],[-100,100]]);
 const f={state:[0],accounts:[1,10],event:true};
 o.sample(f);
 for(let n=0;n<3;n++){
  o.sample({state:[3,2,1],accounts:[f.accounts[0]+8,f.accounts[1]-1],event:false});
  f.accounts[0]+=2;
  f.accounts[1]-=2;
  o.sample(f);
 }
 assert.equal(o.advance(f,200),4); // peaks 15, 17, then 19 must run normally
 assert.deepEqual(f.accounts,[11,0]);
 assert.equal(o.advance(f,6),0);
 f.accounts[1]=Infinity;
 o.sample(f);
 assert.equal(o.ready,false);
});

test('an unscheduled perturbation or a non-finite measurement discards the certificate',()=>{
 for(const key of ['state','accounts']){
  const o=new CycleObserver([[-Infinity,Infinity]]);
  const f={state:[3],accounts:[3],event:true};
  for(let t=0;t<4;t++)o.sample(f);
  assert.ok(o.ready);
  f[key][0]++;
  assert.equal(o.advance(f,60),0);
  assert.equal(o.ready,false);
 }
 const o=new CycleObserver([[0,100]],2);
 for(const event of [true,false,false,true,true,true])o.sample({event,state:[0],accounts:[50]});
 assert.ok(!o.ready);
 o.sample({event:true,state:[NaN],accounts:[50]});
 assert.ok(!o.first);
});

test('integer mass and work balances survive a partial last load, then ordinary full-bin contact',()=>{
 const out=compare({capacity:20000000});
 assert.deepEqual(out.events,[{tick:64064,limit:'full receiver'}]);
 assert.equal(out.end.bin,20000000);
 assert.equal(out.end.potential,Math.round(20*9.81*.56*1e6));
 assert.equal(out.end.bearing,Math.round(.026*2*Math.PI/Hz*1e6)*640*Hz);
 assert.ok(out.skipped>63000);
 assert.ok(out.spans.at(-1)[1]<out.events[0].tick);
 const small=compare({stock:401300,capacity:401290,ticks:48*Hz});
 assert.deepEqual(small.events.map(e=>e.limit),['empty source','full receiver']);
 assert.equal(small.end.bin,401290);
 assert.equal(small.end.source,0);
 assert.ok(small.skipped);
});

test('changing the shaft speed, brake contact and load wakes at the original tick',()=>{
 const edits=[{tick:5501,normal:3},{tick:10390,normal:0,speed:.5},
  {tick:17035,speed:0},{tick:17910,speed:1.25,drag:.117}];
 const config={ticks:25551,edits,pockets:7,dose:12463,capacity:14571998};
 const fast=compare(config);
 assert.ok(fast.skipped>12000);
 assert.equal(fast.events.filter(e=>e.input).length,4);
 for(const {tick} of edits){
  assert.ok(fast.spans.every(([a,b])=>b<=tick||a>=tick+3*Hz/1.25));
 }
 const observe=runTransport({...config,mode:'observe'});
 assert.equal(observe.skipped,0);
 assert.deepEqual(observe.end,fast.end);
 // Different readout schedules and interrupted turns leave the same world.
 for(const stride of [53,893,2854]){
  const checkpoints=Array.from({length:Math.floor(config.ticks/stride)},(_,i)=>i*stride);
  const {events,end}=compare({...config,checkpoints});
  assert.deepEqual(end,fast.end);assert.deepEqual(events,fast.events);
 }
});

test('constant-speed lift costs gravitational work, inelastic capture, discharge and drag',()=>{
 const {samples:[a,b]}=compare({ticks:4*Hz,checkpoints:[2*Hz,3*Hz]});
 const kinetic=Math.round(.5*10000*(2*Math.PI*.28)**2);
 for(const name of ['capture','impact'])assert.equal(b[name]-a[name],4*kinetic);
 assert.equal(b.work-a.work,4*(Math.round(10000*9.81*.56)+2*kinetic)+b.bearing-a.bearing);
 const {end}=compare({speed:0,ticks:12*Hz});
 assert.equal(end.work,0);
 assert.equal(end.bin,0);
});

test('lossy swing, tumbling links and a non-recurrent sampled shaft remain fully resolved',()=>{
 const loss=runSwing(),tumble=runSwing({double:true});
 assert.ok(loss.end<.05*loss.start);
 assert.ok(tumble.drift/tumble.start<2e-6);
 for(const r of [loss,tumble]){
  assert.ok(r.rejected>=7);
  assert.equal(r.skipped,0);
 }
 assert.equal(compare({speed:Math.SQRT2,ticks:24*Hz}).skipped,0);
});
