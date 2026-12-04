import assert from 'node:assert/strict';
import test from 'node:test';
import {waterImpactCases} from './studio-water-impact-fixture.js';
import {synthesize} from '../src/asset-studio/sound-synthesis.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';

test('a loose beach prop sounds once at the waterline before hitting the bed',()=>{
 const drop=(start,floor)=>{
  const g={x:2,z:3,baseH:floor,r:.15,mass:.8,itemIndices:[0]};
  const prop={g,key:'pebble',tile:{items:[{materialId:'stone'}]},dx:0,dy:start-floor,dz:0,
   vx:0,vy:0,vz:0,pitch:0,roll:0,vPitch:0,vRoll:0};
  const entries=[],scene={__proto__:CoastalPropsView.prototype,dynamicGroups:new Map([[prop.key,prop]]),settledEdits:new Map(),
   view:{sea:{height:()=>0}},_applyGroupTransform(){},onWaterEntry(...event){entries.push(event);}};
  for(let i=0;i<180;i++)CoastalPropsView.prototype.stepDynamic.call(scene,1/60,{height:()=>floor});
  return entries;
 };
 const entries=drop(1,-1);
 assert.equal(entries.length,1);
 assert.deepEqual(entries[0].slice(0,4),['stone',{x:2,y:0,z:3},.15,.8]);
 assert.ok(entries[0][4]>4&&entries[0][4]<5);
 assert.equal(drop(-.3,-1).length,0);
 assert.equal(drop(2,1).length,0);
});

test('entry uses the wet footprint and fires once; impulse strength and returning drops follow the physics',async()=>{
 const {flat,edge,gentle,strong}=await waterImpactCases();
 for(const rows of [flat,edge]){
  assert.equal(rows.filter(e=>e.splashType==='entry').length,1);
  assert.equal(rows[0].owners.length,1);
 }
 assert.ok(Math.abs(flat[0].speed-edge[0].speed)<.3);
 assert.ok(flat[0].size>1.7*edge[0].size);
 for(const [onset,...drops] of [gentle,strong]){
  assert.equal(onset.splashType,'impulse');
  assert.equal(drops.length,8);
  assert.ok(drops.every(e=>e.splashType==='return'&&e.parcel&&e.t>onset.t+.1&&e.level<onset.level));
 }
 assert.ok(strong[0].speed>1.8*gentle[0].speed&&strong[0].level>gentle[0].level);
 assert.ok(strong.at(-1).t-strong[0].t>1.5*(gentle.at(-1).t-gentle[0].t));
});

test('splash envelopes, bubble resonance and underwater bandwidth respond to the contact',()=>{
 const energy=a=>a.reduce((sum,v)=>sum+v*v,0);
 const brightness=a=>a.reduce((s,v,i)=>s+(i?(v-a[i-1])**2:0),0)/energy(a);
 for(const seed of [1,23,99]){
  const render=(kind,width,speed,viscosity=.001)=>synthesize('splash/'+kind,{phase:'liquid',viscosity},width,seed,24000,undefined,0,speed);
  const broad=render('entry',.84,5),edge=render('entry',.36,5);
  assert.ok(broad.length>1.3*edge.length);
  for(const type of ['entry','impulse','return']){
   const air=render(type,.24,4),below=render(type+'/below',.24,4);
   assert.equal(air.length,below.length);
   for(const wave of [air,below]){
    assert.ok(wave.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
    assert.ok(wave[0]===0&&wave.at(-1)===0);
   }
   assert.ok(brightness(below)<brightness(air)*.5);
   const thick=render(type+'/below',.24,4,40);
   assert.ok(energy(thick.subarray(2400))<energy(below.subarray(2400))*.5);
  }
 }
});
