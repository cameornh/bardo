import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {FireSignal} from '../src/asset-studio/fire-signal.js';
import {fireMix} from '../src/asset-studio/fire-sound.js';
import {reactionSounds} from '../src/asset-studio/sound-work.js';

const activity={flame:.53,coal:.5,solid:1,steam:0};
function signal(rate=24000){
 const s=new FireSignal(rate);
 s.target=activity;
 return s;
}
const rms=a=>Math.sqrt(a.reduce((x,v)=>x+v*v,0)/a.length);
test('fire audio streams across blocks without an eight-beat pulse or three-sample cycle',()=>{
 const s=signal(),x=new Float32Array(24000*16);
 s.fill(x);
 assert.ok(rms(x)>.004&&rms(x)<.022&&x.every(v=>Math.abs(v)<.6));
 assert.ok(s.onsets>15&&s.onsets<75);
 const y=new Float32Array(x.length),b=signal();
 for(let i=0;i<y.length;i+=128)b.fill(y.subarray(i,i+128));
 assert.deepEqual(y,x);
 // Correlate the amplitude envelope at one and three thermal ticks.
 const e=Array.from({length:x.length/120},(_,i)=>rms(x.subarray(i*120,i*120+120)));
 const mean=e.reduce((a,b)=>a+b)/e.length;
 const centered=e.map(a=>a-mean),power=centered.reduce((q,v)=>q+v*v,0);
 for(const lag of [25,75]){
  const corr=centered.slice(lag).reduce((q,v,i)=>q+v*centered[i],0)/power;
  assert.ok(Math.abs(corr)<.15,'envelope correlation '+corr);
 }
});
test('a split fire stays one spatial voice, leaves electricity alone and fades when doused',()=>{
 const s={material:{phase:'solid',porosity:.4,fuelEnergy:15e6},area:.15,watts:5,burning:.001,
  flameW:12600,glowW:1900,steam:0,position:new Vector3(1,2,3)};
 const ear=new Vector3(),one=fireMix({sound:[s]},ear);
 const half={...s,flameW:s.flameW/2,glowW:s.glowW/2};
 assert.deepEqual(one,fireMix({sound:[half,half]},ear));
 const events=[];
 reactionSounds(s,.1,.125,e=>events.push(e.kind),true);
 assert.deepEqual(events,['electric']);
 const fire=signal(48000),block=new Float32Array(48000);
 fire.target=one.signal;fire.fill(block);assert.ok(rms(block)>.003);
 fire.target={...activity,solid:0,flame:0,coal:0,steam:1};fire.fill(block.subarray(0,6000));
 assert.ok(rms(block.subarray(3000,6000))>.012);
 fire.target={...fire.target,steam:0};fire.fill(block);
 assert.ok(rms(block.subarray(42000))<.0004);
 assert.equal(fireMix({sound:[]},ear),undefined);
});
test('a liquid flame makes air noise without solid-fuel snaps',()=>{
 const fire=signal(),out=new Float32Array(24000*4);
 fire.target={...activity,solid:0,coal:0};
 fire.fill(out);assert.equal(fire.onsets,0);assert.ok(rms(out)>.004);
});
