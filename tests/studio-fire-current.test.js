import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {seedLibrary} from '../src/asset-studio/model.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {MaterialAir,OXYGEN_ENERGY} from '../src/asset-studio/material-air.js';
import {FireCurrent} from '../src/asset-studio/fire-current.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {surfaceState,heat,react} from '../src/asset-studio/material-reactions.js';
const close=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);

function plume(wind,obstacle){
 const air=new MaterialAir(),patch=new FireCurrent(air);
 const world={collidersWithAabbIntersectingAabb(p,r,visit){
  if(obstacle)visit({parent:()=>({isFixed:()=>true,handle:3}),isSensor:()=>false,containsPoint:obstacle});
 }};
 const sim={world,wind:{speed:Math.abs(wind),heading:wind<0?180:0},matter:{groundHeight:()=>0}};
 const site={position:new Vector3(0,.04,0),area:.04};
 const feed=()=>{
  patch.plan(sim,[{site,plume:600}],.125);
  assert.ok(patch.deposit(site,600,1e-5));
 };
 for(let i=0;i<5;i++){
  feed();
  for(let j=0;j<5;j++)patch.step(.025,9.81);
 }
 return {air,patch,site,feed};
}
function balance({grid:g,heat,smoke,inJ,outJ,inKg,outKg,pendingJ,pendingKg,deliveredJ}){
 const sum=q=>g?g.cells.reduce((s,k)=>s+q[k],0):0;
 close(inJ,sum(heat)+pendingJ+outJ+deliveredJ);
 close(inKg,sum(smoke)+pendingKg+outKg,1e-15);
}

test('a shelf redirects actual hot products and keeps tracers on the near side',()=>{
 const compare=shelf=>{
  const {patch}=plume(0,shelf),g=patch.grid;
  balance(patch);
  let upper=0;
  for(const k of g.cells)if(patch.locations[k].y>.36)upper+=patch.heat[k];
  const p={x:0,y:.13,z:0,vx:.2,vy:8,vz:0};
  patch.move(p,.06);
  assert.ok(p.x>0);
  const wood=seedLibrary().materials.find(m=>m.id==='wood');
  const b=surfaceState(wood,'probe',new Vector3(0,.38,0),.003,.01);
  const before=b.h,received=patch.contact(b,.125);
  close(received,b.mass*(b.h-before));
  balance(patch);
  return {upper,y:p.y,received,shadow:patch.occluded(new Vector3(0,.04,0),b.position)};
 };
 const open=compare(),blocked=compare(p=>p.y>.22&&p.y<.34);
 assert.ok(open.upper>5&&blocked.upper===0);
 assert.ok(open.y>.36&&blocked.y<.28);
 assert.ok(open.received>0&&blocked.received===0);
 assert.ok(!open.shadow&&blocked.shadow);
});
test('a reversed through-flow reverses soot transport and remeshing hands off all pending heat',()=>{
 for(const sign of [-1,1]){
  const {patch,site,air,feed}=plume(1.7*sign);
  const sum=q=>patch.grid.cells.reduce((s,k)=>s+q(k),0);
  const x=sum(k=>patch.smoke[k]*patch.locations[k].x)/sum(k=>patch.smoke[k]);
  assert.ok(x*sign>.035);
  balance(patch);feed();patch.step(.025,9.81);balance(patch);
  site.position.x=6;feed();balance(patch);
  patch.retire();balance(patch);
  close([...air.cells.values()].reduce((s,c)=>s+c.heat,0),patch.inJ);
  close([...air.cells.values()].reduce((s,c)=>s+c.smoke,0),patch.inKg,1e-15);
 }
});

test('the local plume spends fuel once, keeps display samples independent and retires after extinction',()=>{
 function run(clear){
  const w=new MaterialWorld(seedLibrary().materials),f=w.fire=new FireDynamics(w);
  w.ground=()=>null;
  const patch=w.plume.patch=new FireCurrent(w.air);
  const sim={materialWorld:w,wind:{speed:1.25,heading:20},matter:{groundHeight:()=>0}};
  const s=surfaceState(w.palette.get('wood'),'wood',new Vector3(0,.07,0),.12,.15);
  s.radius=.16;heat(s,(800-s.t)*s.material.heatCapacity*s.mass);
  for(let i=0;i<16;i++){
   f.prepare(sim);
   react(s,w.air,w.air.at(s.position),.125,1.25,f);
   f.transfer(sim,[s],.125);
   w.air.advance(.125,sim.wind);
   w.plume.setSources([s]);w.plume.step(.125,sim.wind,sim);
   if(clear)w.plume.particles.length=0;
   balance(patch);
  }
  assert.ok(patch.inJ>0&&patch.inKg>0);
  close(patch.inJ,f.totals.airJ);
  close(f.totals.releasedJ,f.totals.oxygenKg*OXYGEN_ENERGY);
  close(f.totals.releasedJ,f.totals.escapedJ+f.totals.solidJ+f.totals.airJ+f.totals.transportJ);
  f.prepare(sim);f.transfer(sim,[],.125);balance(patch);assert.ok(!patch.grid);
  return f.totals;
 }
 assert.deepEqual(run(true),run(false));
});
