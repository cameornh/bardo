import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3} from 'three';
import {PoseVisibility} from '../src/asset-studio/fauna-visibility.js';
import {WildlifePacing} from '../src/asset-studio/playback-pacing.js';
import {reduceActors,reduceProps} from '../src/asset-studio/gaussian-budget.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {openings} from '../src/asset-studio/refuge-interiors.js';
import {Wetland} from '../src/asset-studio/wetland.js';

test('only early worker replies release the 30 Hz limit and queue pressure always wins',()=>{
 const clock=new WildlifePacing(),dt=1/15;
 for(let i=0;i<60;i++){
  clock.seconds(2*dt,1);
  clock.record(2,80,dt);
  clock.response(62,dt);
 }
 assert.equal(clock.presentationHz,30);
 for(let i=0;i<24;i++)clock.response(34,dt);
 assert.equal(clock.presentationHz,60);
 clock.seconds(.01,3);
 assert.equal(clock.presentationHz,15);
 for(let i=0;i<24;i++){
  clock.seconds(2*dt,1);
  clock.response(80,dt);
 }
 assert.equal(clock.presentationHz,30);
 assert.equal(clock.rate,1);
});

test('pose rejection keeps the frame margin, carried wildlife and low sun shadows',()=>{
 const camera=new PerspectiveCamera(60,1,.015,140);
 const filter=new PoseVisibility(),sun=new Vector3(1,.05,0).normalize();
 const a={x:0,y:0,z:-10,len:.16};
 const outside=filter.update(camera,sun);
 assert.equal(outside(a),false);
 a.z=8;
 assert.equal(outside(a),true);
 assert.equal(outside({...a,carried:true}),false);
 assert.equal(outside({...a,airborne:true}),false);
 a.z=-10;a.x=6.5;
 assert.equal(outside(a),false);
 a.x=10;
 assert.equal(outside(a),false);
 sun.set(0,1,0);
 assert.equal(outside(a),true);
 camera.lookAt(a.x,0,a.z);
 assert.equal(filter.update(camera,sun)(a),false);
});

test('the final LOD joins compatible parts per owner even after a custom body',()=>{
 const part={cx:0,cy:0,cz:0,ax:.14,ay:0,az:0,sx:0,sy:0,sz:.08,thirdRatio:1,
  density:1,rough:.3,soft:.1,r:.22,g:.18,b:.13};
 for(const tag of ['fish','bird','coquina','mouse','terrapin','skin']){
  const a={len:1},b={size:1},eye={x:0,y:0,z:1};
  const rows=[{...part,[tag]:true,nx:tag==='skin'?1:undefined},
   {...part,cx:.25},{...part,cx:.5},{...part,cx:.75},{...part,cx:1}];
  const result=reduceActors(rows,[a,a,a,b,b],eye,600,[],null,true,true);
  assert.equal(result.length,5);
  assert.equal(result[0].mate,undefined);
  assert.equal(result[1].mate,result[2]);
  assert.equal(result[2].mate,result[1]);
  assert.equal(result[3].mate,result[4]);
 }
});

test('one drawn colony retains all of its physical canals through reduction',()=>{
 const land=new Wetland(2187),seen=new Set();
 for(const [x,z] of [[-5,-4],[-6,-7]]){
  const tile=coastalPropsForTile(land,x,z,null,true,true,true);
  for(const it of tile.items){
   if(!['sea-sponge','pore-sponge'].includes(it.materialId)||!it.anchor.openings)continue;
   seen.add(it.materialId);
   const g=it.anchor,doors=openings(tile,g),parts=g.indices.map(i=>tile.ellipsoids[i]);
   const visible=parts.filter(e=>!e.wallOnly);
   const [base]=visible.filter(e=>e.sponge);
   assert.equal(base.sponge,doors.length);
   assert.equal(parts.filter(e=>e.wallOnly).length,25*doors.length-1);
   const radius=Math.hypot(base.ax,base.ay,base.az)/.51;
   const H=Math.hypot(base.nx,base.ny,base.nz)/.104;
   for(const [i,o] of doors.entries()){
    const offset=i?.92/.59:0,k=i?.64/.93:1;
    assert.ok(Math.abs(base.cx+offset*base.ax/.51-o.x)<1e-7);
    assert.ok(Math.abs(base.cz+offset*base.az/.51-o.z)<1e-7);
    assert.ok(Math.abs(base.cy+H*(.93*k-.115)-o.y)<1e-7);
    assert.ok(Math.abs(radius*.148*(i?.39/.59:1)-o.radius)<1e-7);
   }
   assert.ok(reduceProps(visible,{x:0,y:0,z:0},1,false,null,true).includes(base));
  }
 }
 assert.equal(seen.size,2);
});
