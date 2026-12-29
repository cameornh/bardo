import test from 'node:test';
import assert from 'node:assert/strict';
import {RollingStones} from '../src/asset-studio/island-shore/stones.js';
import {INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';
import {bindBedload,bedloadPose} from '../src/asset-studio/shore-bedload.js';
import {posedLobe} from '../src/asset-studio/island-shore/prop-contact.js';

const near=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b);
const n=Math.hypot(nx,nz),ux=nx/n,uz=nz/n;
const land={height:(x,z)=>.06*(ux*x+uz*z)};
function setup(thickness=.035,length=1.5*thickness){
 const sea={rate:0,seaLevel:.3,height:()=>.3,flow:()=>({x:ux*sea.rate,y:0,z:uz*sea.rate})};
 const stones=sea.stones=new RollingStones(sea,land.height,0,0);
 const g={x:0,z:0,baseH:0,indices:[0],itemIndices:[],
  grain:{length,thickness,relativeDensity:2.6,slopeX:.06*ux,slopeZ:.06*uz,ux,uz,stone:'pebble-quartz'}};
 const e={cx:0,cy:thickness/2,cz:0,ax:length/2,ay:0,az:0,bx:0,by:thickness/2,bz:0,nx:0,ny:0,nz:length/3};
 const load=bindBedload({ellipsoids:[e]},g);
 function pose(source=stones){
  bedloadPose(load,{stones:source},land);
  const p=posedLobe(e,0,{});
  return [p.cx,p.cy,p.cz,p.ax,p.ay,p.az,p.bx,p.by,p.bz,p.nx,p.ny,p.nz];
 }
 return {g,sea,stones,pose};
}

test('on a matching grade a late activation inherits position, velocity, orientation and spin through a reversal',()=>{
 for(const hz of [24,48]){
  const {g,sea,stones,pose}=setup();
  const early=new RollingStones(sea,land.height,0,0);
  const a=early.track(g,'0,0');
  let b;
  for(let i=0;i<3*hz;i++){
   sea.rate=i<hz/2?1.45:i<hz?-1.65:0;
   stones.advance(1/hz);early.advance(1/hz);
   if(i===Math.round(.67*hz)){
    const before=pose();
    b=stones.track(g,'0,0');
    assert.ok(b.travel>0&&b.vx<0&&b.wz>1);
    near(b.speed,Math.hypot(b.vx,b.vz));
    pose().forEach((v,j)=>near(v,before[j]));
   }
   if(b){
    near(a.travel,b.travel,1e-6);
    near(a.vx,b.vx,1e-6);near(a.vz,b.vz,1e-6);
    near(a.wx,b.wx,.0001);near(a.wz,b.wz,.0001);
    assert.ok(a.rotation.angleTo(b.rotation)<.0001);
    assert.equal(stones.track(g,'0,0'),b);
   }
  }
 }
});

test('flat stones preserve all three ellipsoid axes, including after the worker reads the shared history',()=>{
 for(const rate of [-1.3,0,1.3]){
  const {g,sea,stones,pose}=setup(.029,.14);
  sea.rate=rate;
  for(let i=0;i<14;i++)stones.advance(1/24);
  const before=pose();
  const data=structuredClone(stones.snapshot());
  pose(RollingStones.fromSnapshot(data)).forEach((v,j)=>near(v,before[j]));
  const s=stones.track(g,'0,0');
  pose().forEach((v,j)=>near(v,before[j]));
  if(rate){
   assert.ok(Math.sign(s.wx)===Math.sign(rate));
   assert.ok(Math.abs(s.angle)<Math.abs(s.travel/s.rollRadius)*.5);
  }else{
   near(s.angle,0);near(s.travel,0);near(s.wx,0);near(s.wz,0);
  }
 }
});

test('zero travel can retain a turn, while old snapshots with travel alone still have a valid pose',()=>{
 const {g,stones,pose}=setup();
 const original=pose();
 for(const p of stones.profiles)p.rolled=.025;
 const turned=pose();
 assert.ok(Math.abs(turned[4]-original[4])>.01);
 const data=structuredClone(stones.snapshot());
 for(const p of data.profiles)delete p.rolled;
 pose(RollingStones.fromSnapshot(data)).forEach((v,j)=>near(v,original[j]));
 stones.track(g,'0,0');
 pose().forEach((v,j)=>near(v,turned[j]));
});
