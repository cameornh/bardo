import test from 'node:test';
import assert from 'node:assert/strict';
import {shoreColumn,shoreTop} from '../src/asset-studio/shore-profile.js';
import {WindSea} from '../src/asset-studio/ocean.js';
import {FrondView} from '../src/asset-studio/frond-view.js';
import {visitRafts,drawRafts,frondStems} from '../src/asset-studio/shore-sources.js';
import {pushSegment,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';
import {driftField,buoyancy,immerse,displacedVolume} from '../src/asset-studio/pelagic-drift.js';
import {heaveTime,heave} from '../src/asset-studio/wave-support.js';

function float(r=.35,gas=.11){
 const p={r,h:r*.115,depth:0,...buoyancy(gas,.00235)};
 p.depth=immerse(p,0,0);
 return p;
}
const response=p=>heaveTime(p.r,p.weight*p.h/(.5+p.gas));
function patch(){
 const land={seed:2187,shoreDistance:(x,z)=>nx*x+nz*z,height:()=>-5};
 const field=driftField(2187,1),branch=field.parts[0];
 Object.assign(branch,float(),{u:0,v:-20});
 const eco={origins:{rafts:{field,inland:0,along:0,approach:.684,offshore:1.71}}};
 const [x,z]=worldAtShore(land,-20,0);
 const eye={x,y:1,z};
 const sea=new WindSea();
 function read(){
  let raft;
  visitRafts(land,sea,eco,eye,5,worldAtShore,p=>{raft=p;});
  return raft;
 }
 return {land,eco,sea,branch,eye,read};
}

test('the buoyancy curve sets both the slow draft and how much more water a crest can displace',()=>{
 const small=float(.19),large=float(.5);
 assert.ok(response(small)<response(large));
 for(const p of [small,large,float(.3,.079),float(.3,.139)]){
  assert.ok(Math.abs(displacedVolume(p,p.depth)-p.weight)<1e-12);
  assert.equal(displacedVolume(p,-2*p.h),0);
  const lift=level=>heave(1,response(p),()=>level,p);
  assert.equal(lift(0),0);
  assert.ok(lift(.0001)>.000099);
  assert.ok(lift(.5)>0&&lift(.5)<.06);
  assert.equal(lift(.5),lift(1));
  assert.equal(heave(1,response(p),()=>.5,{...p,depth:2*p.h}),0);
 }
 const pulse=p=>heave(.08,response(p),t=>t>0?.001:0,p);
 assert.ok(pulse(small)>pulse(large));
});

test('a rolled-over sheet contributes just its water column and an ordinary slope keeps its height',()=>{
 let gap=0;
 for(let i=-100;i<=150;i++){
  const x=i*.01;
  assert.ok(Math.abs(shoreColumn(x,0)-shoreTop(x,0))<1e-7);
  gap=Math.max(gap,shoreTop(x,1.3)-shoreColumn(x,1.3));
 }
 assert.ok(gap>.05);
});

test('a breaking lip can pass through the canopy without pitching or stretching the twig a crab holds',()=>{
 const {sea,eye,read}=patch();
 const initial=frondStems(read(),sea);
 const length=s=>Math.hypot(...s.a.map((v,i)=>v-s.b[i]));
 sea.breakCrest(eye.x-1.05,eye.z,2,1,0);
 const crest=sea.crests[0];
 let previous=read(),maxJump=0,tipJump=0,waveJump=0,peak=0;
 let stems=initial;
 for(let k=1;k<=180;k++){
  sea.sampleTime(k/120);
  const p=read(),next=frondStems(p,sea);
  peak=Math.max(peak,p.y+p.depth);
  waveJump=Math.max(waveJump,Math.abs(p.level-previous.level));
  maxJump=Math.max(maxJump,Math.abs(p.y-previous.y));
  for(let i=0;i<next.length;i++){
   assert.ok(Math.abs(length(next[i])-length(initial[i]))<1e-10);
   tipJump=Math.max(tipJump,Math.abs(next[i].b[1]-stems[i].b[1]));
  }
  previous=p;stems=next;
 }
 assert.ok(waveJump>.08&&maxJump<.003&&tipJump<.005&&peak>.001);
 const before=read();
 sea.advance(1/120);
 assert.equal(sea.crests.length,0);
 assert.ok(sea.pastCrests.includes(crest));
 assert.ok(Math.abs(read().y-before.y)<.001);
 sea.advance(1.6);
 assert.equal(sea.pastCrests.length,0);
 assert.deepEqual(frondStems(read(),sea),initial);
});

test('a coastal float follows the moving swell, including on a cold survey in mid-break',()=>{
 const sea=new WindSea(10,60);
 const land={shoreDistance:(x,z)=>nx*x+nz*z,height:(x,z)=>.08*(nx*x+nz*z),seed:2187,coastVersion:1};
 sea.coastal={land};sea.foamHistory=sea.shoreDeposits=null;
 const d=sea.shoreBreak.site(0).start,x=nx*d,z=nz*d,p=float();
 const height=()=>sea.supportHeight(x,z,response(p),p);
 sea.sampleTime(233/120);
 const cold=height();
 let prev=height(),top=sea.height(x,z),peak=0,jump=0,wave=0;
 for(let i=170;i<=320;i++){
  sea.sampleTime(i/120);
  const h=height(),w=sea.height(x,z);
  if(i===233)assert.ok(Math.abs(h-cold)<1e-10);
  if(i>170){jump=Math.max(jump,Math.abs(h-prev));wave=Math.max(wave,Math.abs(w-top));}
  peak=Math.max(peak,Math.abs(h));
  prev=h;top=w;
 }
 assert.ok(peak>.1&&jump<.05&&wave>10*jump);
});

test('fitted branches survive 17 m, fade gradually, respect the draw budget and leave contact geometry alone',()=>{
 const {land,sea,eco,eye,read}=patch();
 const display=new FrondView(),field=structuredClone(eco),stems=frondStems(read(),sea);
 function frame(distance,pixels=760,limit=16384,outside=null){
  const rows=[];
  drawRafts(land,sea,eco,{...eye,y:distance},worldAtShore,rows,pushSegment,a=>assert.ok(a.preReduced),
   display.begin(pixels,68,outside,null,limit));
  for(const r of rows){
   assert.ok(r.bedAligned&&Number.isFinite(r.cx+r.cy+r.cz+r.ax+r.ay+r.az+r.sx+r.sy+r.sz+r.thirdRatio+r.density));
   assert.ok(r.soft<.42,'fitting must keep the opaque depth pass through water');
  }
  return rows;
 }
 const near=frame(1),before=frame(16.99),after=frame(17.01),far=frame(38);
 assert.ok(near.length>before.length&&Math.abs(before.length-after.length)<=1);
 assert.ok(after.length>far.length&&far.length>0);
 assert.ok(frame(38,1520).length>far.length);
 assert.ok(frame(67)[0].density<frame(60)[0].density);
 assert.equal(frame(69).length,0);
 assert.equal(frame(3,760,9).length,9);
 assert.equal(frame(3,760,150,()=>true).length,0);
 assert.deepEqual(frame(1),near);
 assert.deepEqual(eco,field);
 assert.deepEqual(frondStems(read(),sea),stems);
});
