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
  view:{islandShore:true,spectralOptics:true,sketchWildlife:true,activePhysics:sim,sea:{seaLevel:0,height:()=>0,time:0}}});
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
   assert.ok(!rows.some(e=>e.twine));
   if(lamp){
    const {arms,cord}=g.coral.colony;
    assert.equal(new Set(arms).size,7);
    assert.ok(arms.every(i=>tile.items[tile.groups[i].itemIndices[0]].materialId==='crown-coral'));
    assert.ok(tile.groups[cord].indices.every(i=>tile.ellipsoids[i].twine));
   }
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
 assert.equal(s.stock.index,g.sections[hit.propSection].index);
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
 const {g,tile}=locate(true);
 const e=tile.ellipsoids[g.sections[2].lobes.at(-1)];
 const s=w.target(sim,{propGroup:g,point:new Vector3(e.cx,e.cy,e.cz)});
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

test('flat palms end in three independently phased mouths with eight articulated tentacles each',()=>{
 const {g,tile}=coast().locate(false);
 const rows=g.indices.map(i=>tile.ellipsoids[i]);
 const palm=rows.filter(e=>e.section===2&&!e.polyp);
 assert.ok(palm.some(e=>Math.hypot(e.bx,e.by,e.bz)>3*Math.hypot(e.nx,e.ny,e.nz)));
 const mouths=new Map();
 for(const e of rows)if(e.polyp&&e.benthic){
  const phase=e.benthic[3];
  assert.ok(phase>=7&&phase<8);
  mouths.set(phase,(mouths.get(phase)??0)+1);
 }
 assert.deepEqual([...mouths.values()],[16,16,16]);
});

test('a grip on just the winding lifts loose shafts by friction, then the winding falls and reloads',async()=>{
 const {strandGrip}=await import('../src/asset-studio/island-shore/strand-pull.js');
 const {sim,props,land,locate}=coast(),{g,tile,key}=locate(true);
 props.view.sea=null;
 const {arms,cord}=g.coral.colony,c=tile.groups[cord];
 const p=new Vector3(...c.cord.points[21]),grip=sim.sphereGrip={
  bounded:true,forceLimit:450,target:p.clone(),mass:c.mass,carrier:{position:p.clone(),velocity:new Vector3()}};
 const st=props._activateGroup(key,tile,c);
 st.held=true;
 props.hand=[{st,offset:new Vector3(c.x,c.baseH,c.z).sub(p),size:1}];
 strandGrip(props,sim,p,.025,()=>1);
 for(let i=0;i<32;i++){
  grip.carrier.position.y+=.006;
  props.moveGrab(grip.carrier.position);
  props.stepDynamic(1/24,land);
 }
 assert.equal(props.hand.length,1);
 assert.ok(arms.every(j=>!tile.groups[j].manual.held&&tile.groups[j].manual.dy>.12));
 props.endGrab();
 for(let i=0;i<45;i++)props.stepDynamic(1/24,land);
 assert.ok(st.dy<.14);
 const points=st.line.rod.p.map(p=>p.toArray());
 props.tiles.clear();props.dynamicGroups.clear();
 const restored=props._loadTile(key,land).groups[cord];
 assert.deepEqual(restored.manual.line.rod.p.map(p=>p.toArray()),points);
});

test('one shaft slips through the wraps and can land on its side without righting',()=>{
 const {sim,props,land,locate}=coast(),{g,tile}=locate(true);
 props.view.sea=null;
 const p=new Vector3(g.x,g.baseH+.16*g.r,g.z);
 const carrier={position:p.clone(),velocity:new Vector3()};
 sim.sphereGrip={bounded:true,forceLimit:450,target:p.clone(),mass:g.mass,carrier};
 assert.equal(props.beginGrab(p,.017,g),1);
 for(let i=0;i<48;i++){
  carrier.position.y+=.008;props.moveGrab(carrier.position);props.stepDynamic(1/24,land);
 }
 assert.ok(g.manual.dy>.36);
 const others=g.coral.colony.arms.filter(j=>j!==g.id).map(j=>tile.groups[j].manual);
 assert.ok(others.every(st=>st.dy<.12));
 props.endGrab();
 for(let i=0;i<75;i++)props.stepDynamic(1/24,land);
 assert.ok(others.some(st=>Math.cos(st.pitch)*Math.cos(st.roll)<.5));
});

test('heat travels from the selected fork, erodes local volume and mass and persists across streaming',async()=>{
 const {withdrawn}=await import('../src/asset-studio/island-shore/crown-coral.js');
 const {nearestFuel}=await import('../src/asset-studio/island-shore/stock-heat.js');
 const {sim,w,props,land,locate}=coast(),{g,tile,key}=locate(true);
 props.view.sea=null;
 // Isolate spread through the solid and nearby hot gas from flying brands.
 w.fire.brands.shed=()=>{};
 sim.bodies=new Map();sim.chunks=new Map();sim.matter.parts=new Map();sim.matter.beds=new Map();
 sim.sand={landscape:land};sim.stand={assets:[],planted:new Map(),eligible:()=>false};
 const k=g.sections[2],index=k.lobes.at(-1),e=tile.ellipsoids[index],p=new Vector3(e.cx,e.cy,e.cz);
 const width=e=>Math.hypot(e.bx,e.by,e.bz),start=width(e),mass=g.mass;
 const s=w.target(sim,{propGroup:g,point:p});
 assert.equal(s.stock.index,k.index);
 w.apply(s,'bulkHeat',1.2);
 const advance=n=>{for(let i=0;i<n;i++){sim.time+=.125;w.step(sim,.125);}};
 const hot=()=>[...w.lightning.sites.values()].filter(a=>a.flameW>0);
 advance(1);assert.deepEqual(hot().map(t=>t.key),[s.key]);
 advance(799);
 assert.ok(hot().some(t=>t!==s&&t.stock?.group===g.id));
 assert.ok(s.fuel>.45&&s.fuel<.95&&g.mass<mass);
 assert.ok(Math.abs(width(e)**2/start**2-s.fuel)<.011);
 assert.ok(Math.abs(g.mass-g.sections.reduce((a,t)=>a+t.mass*(t.fuel??1),0))<1e-7);
 props.tiles.clear();props.dynamicGroups.clear();
 const reloaded=props._loadTile(key,land),arm=reloaded.groups[g.id];
 assert.ok(Math.abs(arm.mass-g.mass)<1e-7);
 assert.ok(Math.abs(width(reloaded.ellipsoids[index])-width(e))<.01*start);
 advance(2300);
 assert.ok(s.fuel<.0001&&withdrawn(reloaded.ellipsoids[index]));
 assert.notEqual(nearestFuel(reloaded,arm,p),k.index);
 const tip=g.sections[3].index,loose=reloaded.items[tip].anchor;
 assert.notEqual(loose,arm);
 assert.ok(loose.manual&&!loose.fixed);
 props.tiles.clear();props.dynamicGroups.clear();
 const saved=props._loadTile(key,land);
 assert.equal(saved.items[tip].anchor.id,loose.id);
 assert.ok(withdrawn(saved.ellipsoids[index]));
});

test('a full grip tilts all the shafts and a burned turn opens the physical winding',async()=>{
 const {Quaternion}=await import('three');
 const {wear}=await import('../src/asset-studio/island-shore/stock-heat.js');
 const {sim,props,land,locate}=coast(),{g,tile}=locate(true);
 props.view.sea=null;
 const {arms,cord}=g.coral.colony,c=tile.groups[cord];
 const p=new Vector3(g.x,g.baseH+.16*g.r,g.z),axis=new Vector3(0,0,1);
 const carrier={position:p.clone(),velocity:new Vector3()};
 const grip=sim.sphereGrip={bounded:true,forceLimit:450,target:p.clone(),mass:g.mass,carrier,rotation:new Quaternion()};
 assert.equal(props.beginGrab(p,.14,g),8);
 for(let i=1;i<=48;i++){
  carrier.position.y+=.008;
  grip.rotation.setFromAxisAngle(axis,i*Math.PI/96);
  grip.strandForce(new Vector3(),carrier,1/24);
  props.moveGrab(carrier.position);props.stepDynamic(1/24,land);
 }
 for(const j of arms){
  const arm=tile.groups[j],stem=tile.ellipsoids[arm.indices[0]];
  assert.ok(stem.ax<0&&Math.abs(stem.ay)<.0001);
 }
 props.endGrab();
 const winding=c.manual.line.rod;
 assert.equal(winding.ties.length,winding.edges.length+1);
 const turn=c.sections[1];
 wear(tile,c,turn,0,0);
 props.stepDynamic(1/24,land);
 assert.equal(winding.ties.length,winding.edges.length+1-turn.lobes.length);
 assert.ok(turn.lobes.every(i=>tile.ellipsoids[i].spent));
 assert.ok(winding.p.every(p=>Number.isFinite(p.length())));
});
