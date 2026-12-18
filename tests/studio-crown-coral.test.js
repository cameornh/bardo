import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Ray} from 'three';
import {CoastalPropsView,coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {SettledEdits} from '../src/asset-studio/settled-edits.js';
import {bedById} from '../src/asset-studio/coastal-bed-stocks.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {react} from '../src/asset-studio/material-reactions.js';

function coast(seed=2187){
 const land=new Wetland(seed),lib=seedLibrary();
 installCoastalMaterials(lib,true);
 const w=new MaterialWorld(lib.materials);
 w.fire=new FireDynamics(w);w.liquids=new LiquidHeat();
 w.lightning=new LightningHeat({fuelWetness:0,rainRateMmHr:0});
 const sim={time:0,wind:{speed:1,heading:0},world:{gravity:new Vector3(0,-9.81,0)},
  matter:{groundHeight:(_,x,z)=>land.height(x,z)},materialWorld:w,pondSea:{height:()=>0}};
 const props=Object.assign(Object.create(CoastalPropsView.prototype),{
  tiles:new Map(),cuts:new Map(),land,visibleItems:[],dynamicGroups:new Map(),settledEdits:new SettledEdits(),
  view:{islandShore:true,spectralOptics:true,sketchWildlife:true,activePhysics:sim,sea:{seaLevel:0}}});
 sim.shore={props,land};
 function locate(lamp){
  const origin=land.transectViewpoints()[lamp?'beach':'nearshore'].target;
  const vp=props.coralView(land,origin,lamp);
  assert.ok(vp);
  for(const [key,tile] of props.tiles)for(const g of tile.groups)if(g.coral?.lamp===lamp)
   return {vp,key,tile,g};
 }
 function tick(s,n){
  for(let i=0;i<n;i++){
   sim.time+=.125;
   w.lightning.update(sim,[],.125);
   const rate=react(s,w.air,w.air.at(s.position),.125,1,w.fire);
   w.liquids.finish(sim,s,rate,.125);
   w.air.advance(.125,sim.wind);
  }
 }
 return {land,sim,w,props,locate,tick};
}

test('offshore colonies and stranded bundles have stable, distinct origins in the live beach only',()=>{
 for(const seed of [2187,31,44]){
  const {land,locate}=coast(seed);
  for(const lamp of [true,false]){
   const {tile,g,key}=locate(lamp);
   const [i,j]=key.split(',').map(Number);
   assert.ok(lamp?g.baseH>.24:g.baseH< -1.4&&land.shoreDistance(g.x,g.z)<-23);
   const rows=g.indices.map(i=>tile.ellipsoids[i]);
   assert.equal(rows.some(e=>e.twine),lamp);
   assert.equal(rows.some(e=>e.polyp),!lamp);
   assert.ok(lamp||g.coral.colony.arms.length>=6);
   if(!lamp)assert.ok(bedById.get(g.coral.colony.speciesId).sessile);
   const fresh=coastalPropsForTile(land,i,j,null,true,true,true);
   assert.deepEqual(fresh.groups[g.id].coral,g.coral);
   assert.ok(!coastalPropsForTile(land,i,j,null,true,true,false).groups.some(g=>g.coral));
  }
 }
});

test('a pinch holds at the root until the bending load breaks one arm, then carries and releases it',()=>{
 const {sim,props,w,land,locate,tick}=coast();
 const {tile,g,key}=locate(false);
 const e=tile.ellipsoids[g.indices.at(-1)],p=new Vector3(e.cx,e.cy,e.cz);
 const ray=new Ray(p.clone().add(new Vector3(0,0,.035)),new Vector3(0,0,-1));
 const hit=props.pick(ray,null,true);
 assert.equal(hit?.propGroup,g);
 const grip=sim.sphereGrip={bounded:true,forceLimit:450,target:p.clone(),mass:g.mass};
 const carrier=grip.carrier={position:p.clone(),velocity:new Vector3()};
 assert.equal(props.beginGrab(p,.008,g),1);
 const step=()=>grip.strandForce(new Vector3(),carrier,1/120);
 step();assert.ok(g.coral.attached&&g.coral.retract>0);
 props.endGrab();props.stepDynamic(3.1,land);
 assert.ok(g.coral.attached&&g.coral.retract<=0);
 props.beginGrab(p,.008,g);
 grip.target.y+=1.2;step();
 assert.ok(!g.coral.attached);
 assert.equal(g.coral.colony.arms.filter(i=>tile.groups[i].coral.attached).length,g.coral.colony.arms.length-1);
 const s=w.target(sim,hit);
 tick(s,3);assert.ok(s.submerged&&!g.coral.shed&&s.flameW===0);
 carrier.position.add(new Vector3(34,8,0));
 props.moveGrab(carrier.position);
 props.endGrab();
 assert.ok(!g.manual.held);
 tick(s,1);
 assert.ok(!s.submerged&&s.position.distanceTo(p)>30);
 w.apply(s,'bulkHeat',3);tick(s,32);
 assert.ok(g.coral.shed&&s.flameW>0);
 const xyz=s.position.clone();
 props.tiles.clear();props.dynamicGroups.clear();
 const copy=props._loadTile(key,land).groups[g.id];
 assert.ok(copy.coral.shed&&!copy.coral.attached);
 tick(s,1);
 assert.ok(s.position.distanceTo(xyz)<.001);
});

test('a lamp starts cold, burns blue on a finite fuel budget and goes out under water',()=>{
 const {sim,w,tick,locate}=coast();
 const {g}=locate(true);
 const s=w.target(sim,{propGroup:g});
 tick(s,10);
 assert.equal(s.fuel,1);assert.equal(s.flameW,0);
 assert.ok(w.apply(s,'bulkHeat',1.2));
 tick(s,240);
 assert.ok(s.flameW>1000&&s.fuel>.5&&s.fuel<1);
 const [r,green,b]=s.spectrum.hot;
 assert.ok(b>r&&b>green);
 sim.pondSea.height=()=>5;
 tick(s,2);
 assert.equal(s.flameW,0);
});
