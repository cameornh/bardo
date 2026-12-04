import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {advanceInsects,canSing,chorus,stepInsects} from '../src/asset-studio/coastal-insects.js';
import {advanceDrifters} from '../src/asset-studio/gulf-recruitment.js';
import {StudioSound} from '../src/asset-studio/studio-sound.js';
import {synthesize} from '../src/asset-studio/sound-synthesis.js';

const cricket='sand-field-cricket',cone='marsh-conehead';
const night={dayOfYear:220,solarHour:23,airTemperature:26};
function habitat(){
 const eco=new CoastalEcologySim();
 eco.reset(2187,night);
 return eco;
}

test('warm night song closes down in daylight, winter cold, storms and saline swales',()=>{
 const eco=habitat(),both=chorus(eco,night,3,0);
 assert.ok(both[cricket]>.6&&both[cone]>.6);
 for(const quiet of [chorus(eco,{...night,solarHour:12},2,0),chorus(eco,night,15,0),
  chorus(eco,night,3,.5),chorus(eco,{...night,airTemperature:8},2,0)])
  assert.deepEqual(Object.values(quiet),[0,0]);
 assert.equal(chorus(eco,{...night,dayOfYear:10},2,0)[cone],0);
 eco.cycles.swaleSalinity=.7;
 assert.equal(chorus(eco,night,2,0)[cone],0);
 eco.insects[cricket].adults=0;
 assert.equal(chorus(eco,night,2,0)[cricket],0);
});

test('actual island sites give distinct local voices with a rest between phrases',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 land.climate={...land.climate,...night};
 sim.spawn(land);sim.step(.04,land,null,null,habitat());
 const sites=[...sim.sectorRecords.values()].flatMap(s=>s.callSites);
 for(const kind of [cone,cricket]){
  const site=sites.find(s=>s.kind===kind&&s.rank<.4);
  assert.ok(site);
  const out=[],sound={view:{garden:{}},random:()=>0,callTimes:new WeakMap(),play:(...args)=>out.push(args)};
  const ear=new Vector3(site.x,site.y+1,site.z);
  const listen=t=>StudioSound.prototype.updateInsects.call(sound,sim,ear,t,2);
  listen(1);
  assert.equal(out[0][0],kind);
  assert.equal(out[0][1],site);
  assert.ok(out[0][3]<.08);
  listen(6);
  assert.ok(out.length<2||out[1][1]!==site);
  ear.y+=30;out.length=0;listen(25);
  assert.equal(out.length,0);
 }
});

test('synthesized cricket chirps accelerate with warmth and conehead energy sits higher',()=>{
 const render=(id,v)=>synthesize(id,{},.04,91,24000,undefined,0,1,undefined,v);
 const a=render(cricket,0),b=render(cricket,12),c=render(cone,6);
 assert.ok(a.length>b.length);
 for(const [samples,lo,hi] of [[b,3400,3900],[c,8800,10800]]){
  let sum=0,lag=0;
  for(let i=1;i<samples.length;i++){
   sum+=samples[i]**2;lag+=samples[i]*samples[i-1];
  }
  const hz=Math.acos(lag/sum)*24000/(2*Math.PI);
  assert.ok(hz>lo&&hz<hi,String(hz));
  assert.ok(sum/samples.length>.0001&&sum/samples.length<.01);
 }
});

test('feeding consumes plant and prey stocks, predators benefit and snapshot restores all stages',()=>{
 const eco=habitat(),save=eco.snapshot(),f=eco.forcing(night);
 advanceInsects(eco,1,220,f);
 advanceDrifters(eco,1,f);
 assert.ok(eco.cycles.duneFloraVigor<save.cycles.duneFloraVigor);
 assert.ok(eco.cycles.swaleFloraVigor<save.cycles.swaleFloraVigor);
 assert.ok(eco.guilds.racerunners>save.guilds.racerunners && eco.guilds.tigerBeetles>save.guilds.tigerBeetles);
 assert.ok(eco.resources.plankton<save.resources.plankton&&eco.guilds.baitfish<save.guilds.baitfish);
 eco.restore(save);
 assert.deepEqual(eco.snapshot(),save);
});

test('two annual cycles retain a winter egg bank, summer singers and alternating jelly peaks',()=>{
 const eco=habitat();
 for(let year=0;year<2;year++)for(let day=1;day<=365;day++){
  const airTemperature=21-8*Math.cos((day-16)*Math.PI/182.5);
  for(const solarHour of [6,18])eco.step(12,{dayOfYear:day,solarHour,airTemperature});
  for(const stages of Object.values({...eco.insects,...eco.drifters}))
   for(const n of Object.values(stages))assert.ok(n>=0&&n<=1);
  const p=eco.insects[cone],moon=eco.drifters['moon-jelly'],nettle=eco.drifters['sea-nettle'];
  if(day===75)assert.ok(p.eggs>.05&&p.adults<.001);
  if(day===210)assert.ok(p.adults>.04&&nettle.adult>moon.adult);
  if(day===320)assert.ok(moon.adult>nettle.adult);
 }
});

test('individual singers render, hush, retreat and recover independently of camera position',()=>{
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187),ecology=habitat();
 land.climate={...land.climate,...night};
 sim.spawn(land);sim.step(.04,land,null,null,ecology);
 const sites=[...sim.sectorRecords.values()].flatMap(s=>s.callSites);
 for(const kind of [cricket,cone]){
  const a=sites.find(s=>s.kind===kind&&canSing(s)),before={...a};
  const fixture={sectorRecords:new Map([[0,{callSites:[a]}]]),land,agents:[]};
  const rows=collectFaunaEllipsoids(fixture,new Vector3(a.x,a.y+.2,a.z));
  assert.ok(rows.length>=25&&rows.every(row=>Object.values(row).every(Number.isFinite)));
  assert.deepEqual(a,before);
  const ctx={land,ecology,seaLevel:0,stimuli:sim.stimuli,time:0};
  const advance=n=>{for(let i=0;i<n;i++){ctx.time+=.04;stepInsects([a],.04,ctx);}};
  sim.stimuli.setPlayer({x:a.x+.12,y:a.y+1.5,z:a.z},.04);
  advance(4);
  assert.equal(canSing(a),false);
  if(kind===cricket)assert.ok(a.y>before.y+.06&&a.x<before.x);
  else assert.ok(a.y<before.y-.08&&a.x===before.x);
  sim.stimuli.setPlayer(null,.04);
  advance(260);
  assert.ok(canSing(a));
  if(kind===cone)assert.ok(Math.abs(a.y-before.y)<.001);
  else assert.ok(Math.abs(a.y-land.height(a.x,a.z)-.007)<.001);
  a.adult=false;
  assert.equal(canSing(a),false);
 }
});

test('recorded cricket pulse spacing widens and the conehead buzz has rapid wing strokes',()=>{
 const render=id=>synthesize(id,{},.04,72442,24000,undefined,0,1,undefined,7);
 const chirp=render(cricket),starts=[];
 for(let i=0;i<10000;i++)if(Math.abs(chirp[i])>.035&&(!starts.length||i-starts.at(-1)>1100))starts.push(i);
 assert.equal(starts.length,4);
 const intervals=starts.slice(1).map((s,i)=>(s-starts[i])/24);
 assert.ok(intervals[0]>55&&intervals[2]<84&&intervals[0]<intervals[1]&&intervals[1]<intervals[2]);
 const buzz=render(cone);
 function modulation(hz){
  let re=0,im=0;
  for(let i=24000;i<48000;i++){
   const angle=2*Math.PI*hz*i/24000;
   re+=Math.cos(angle)*buzz[i]**2;im+=Math.sin(angle)*buzz[i]**2;
  }
  return Math.hypot(re,im);
 }
 const peak=Math.max(...Array.from({length:15},(_,i)=>modulation(272+i)));
 assert.ok(peak>4*Math.max(modulation(230),modulation(320)));
});
