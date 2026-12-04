import test from 'node:test';
import assert from 'node:assert/strict';
import {StudioClock} from '../src/asset-studio/studio-clock.js';
import {StudioSound} from '../src/asset-studio/studio-sound.js';

test('full pause keeps camera frames running while stopping both world timers',()=>{
 const clock=new StudioClock(1000);
 assert.equal(clock.frame(1020),.02);
 assert.equal(clock.island(1030),.03);
 const visual=clock.visualSeconds;
 assert.equal(clock.toggle(1040),true);
 for(let i=1;i<=100;i++){
  assert.equal(clock.frame(1040+i*20),.02);
  assert.equal(clock.island(1040+i*20),0);
 }
 assert.equal(clock.visualSeconds,visual);
 assert.equal(clock.toggle(3603040),false);
 assert.equal(clock.frame(3603039),0);
 assert.equal(clock.frame(3603050),.01);
 assert.equal(clock.island(3603060),.02);
 assert.equal(clock.visualSeconds,visual+.01);
});

test('returning to a paused studio keeps audio suspended',()=>{
 const sound=Object.create(StudioSound.prototype);
 let suspends=0;
 sound.ctx={state:'running',suspend:async()=>{suspends++;}};
 sound.paused=true;
 sound.pending=[];
 sound.visibility();
 assert.equal(sound.active,false);
 assert.equal(suspends,1);
});
