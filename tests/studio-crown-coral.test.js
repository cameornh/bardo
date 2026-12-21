import test from 'node:test';
import assert from 'node:assert/strict';
import {Matrix3,Vector3,Ray} from 'three';
import {BeachHands} from '../src/asset-studio/island-shore/hands.js';
import {CoastalPropsView,coastalPropsForTile,standingStock} from '../src/asset-studio/coastal-props.js';
import {SettledEdits} from '../src/asset-studio/settled-edits.js';
import {bedById} from '../src/asset-studio/coastal-bed-stocks.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {installCoastalMaterials} from '../src/asset-studio/coastal-flora.js';
import {MaterialWorld} from '../src/asset-studio/material-world.js';
import {LiquidHeat} from '../src/asset-studio/liquid-heat.js';
import {FireDynamics} from '../src/asset-studio/fire-dynamics.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {react} from '../src/asset-studio/material-reactions.js';

import {WindSand} from '../src/asset-studio/wind-sand.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {coralRandom,coralSite,withdrawn} from '../src/asset-studio/island-shore/crown-coral.js';
import {propRadiusSquared,timberSupportSquared} from '../src/asset-studio/island-shore/timber-surface.js';
import {prepareAeolianBed} from '../src/asset-studio/island-shore/aeolian.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';

function coast(seed=2187,regional=false){
 const lib=seedLibrary(),sand=lib.materials.find(m=>m.id==='sand');
 const land=regional?new Wetland(seed,undefined,sand,1,1.65):new Wetland(seed);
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
 if(regional){
  const bed=new WindSand(land);bed.prepareCoast(sand);
  prepareAeolianBed(bed,land,{assets:[],stock:standingStock});
  sim.sandTerrain=new SandTerrain(bed,sand);
 }
 function locate(lamp,bank=false){
  const origin=bank?land.regionalView('inlet').target:land.transectViewpoints()[lamp?'beach':'nearshore'].target;
  const vp=props.coralView(land,origin,lamp,bank);
  assert.ok(vp);
  for(const [key,tile] of props.tiles)for(const g of tile.groups)if(g.coral?.lamp===lamp&&(!bank||g.coral.colony.bank))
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
 const shapes=new Set();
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
   if(!lamp){
    assert.equal(g.sections.filter(k=>k.parent===-1).length,1);
    assert.ok(g.sections.every(k=>k.parent<k.id));
    assert.equal(g.sections.filter(k=>k.mouth).length,g.coral.colony.mouths);
    assert.ok(g.coral.colony.mouths>=12);
    shapes.add(g.sections.map(k=>k.parent).join(','));
    const breadth=e=>Math.hypot(e.bx,e.by,e.bz);
    assert.ok(breadth(rows[0])>5*breadth(rows.filter(e=>!e.polyp).at(-1)));
    assert.equal(tile.groups.filter(o=>o.coral?.colony===g.coral.colony).length,1);
   }
   if(!lamp)assert.ok(bedById.get(g.coral.colony.speciesId).sessile);
   const fresh=coastalPropsForTile(land,i,j,null,true,true,true);
   assert.deepEqual(fresh.groups[g.id].coral,g.coral);
   assert.ok(!coastalPropsForTile(land,i,j,null,true,true,false).groups.some(g=>g.coral));
  }
 }
 assert.equal(shapes.size,3);
});

test('a grip beside the flat trunk misses its thin side and leaves the mouths open',()=>{
 const {sim,props,locate}=coast(),{g,tile}=locate(false);
 const e=tile.ellipsoids[g.indices[0]],normal=new Vector3(e.nx,e.ny,e.nz);
 const p=new Vector3(e.cx,e.cy,e.cz).addScaledVector(normal,1+.04/normal.length());
 // Inside the broad sphere, beyond the actual surface by more than a pinch.
 assert.ok(normal.length()+.04<Math.hypot(e.bx,e.by,e.bz));
 sim.sphereGrip={bounded:true,forceLimit:450,target:p.clone(),carrier:{position:p.clone(),velocity:new Vector3()}};
 props.beginGrab(p,.027,null);
 assert.ok(!g.manual?.held&&!g.coral.retract);
 props.endGrab();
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
 assert.equal(props.beginGrab(p,.027,g),1);
 const step=()=>grip.strandForce(new Vector3(),carrier,1/120);
 step();assert.ok(g.coral.attached&&g.coral.retract>0);
 const tissue=g.indices.map(i=>tile.ellipsoids[i]).filter(e=>e.polyp);
 assert.ok(tissue.length&&tissue.every(e=>!withdrawn(e)));
 props.endGrab();props.stepDynamic(3.1,land);
 assert.ok(g.coral.attached&&g.coral.retract<=0);
 props.beginGrab(p,.027,g);
 grip.target.y+=1.2;step();
 const part=props.hand[0].st.g;
 assert.ok(part!==g&&g.coral.attached&&!part.coral.attached);
 assert.equal(g.sections.filter(k=>k.mouth).length,g.coral.colony.mouths-1);
 const s=w.target(sim,{...hit,propGroup:part});
 assert.equal(s.stock.index,part.sections.at(-1).index);
 tick(s,3);assert.ok(s.submerged&&!part.coral.shed&&s.flameW===0);
 carrier.position.add(new Vector3(34,8,0));
 props.moveGrab(carrier.position);
 props.endGrab();
 assert.ok(!part.manual.held);
 tick(s,1);
 assert.ok(!s.submerged&&s.position.distanceTo(p)>30);
 for(let i=0;i<6&&!s.flameW;i++){w.apply(s,'bulkHeat',3);tick(s,4);}tick(s,32);
 assert.ok(part.coral.shed&&s.flameW>0);
 const xyz=s.position.clone();
 props.tiles.clear();props.dynamicGroups.clear();
 const copy=props._loadTile(key,land).groups[part.id];
 assert.ok(copy.coral.shed&&!copy.coral.attached);
 tick(s,1);
 assert.ok(s.position.distanceTo(xyz)<.001);
});

for(const regional of [false,true])test((regional?'large lamp':'lamp')+' starts cold, burns blue on a finite fuel budget and goes out under water',()=>{
 const {sim,w,tick,locate}=coast(2187,regional);
 const {g,tile}=locate(true);
 const e=tile.ellipsoids[g.sections[2].lobes.at(-1)];
 const s=w.target(sim,{propGroup:g,point:new Vector3(e.cx,e.cy,e.cz)});
 tick(s,10);
 assert.equal(s.fuel,1);assert.equal(s.flameW,0);
 assert.ok(w.apply(s,'bulkHeat',1.2));
 tick(s,240);
 assert.ok(s.flameW>500&&s.fuel>.5&&s.fuel<1);
 const [r,green,b]=s.spectrum.hot;
 assert.ok(b>r&&b>green);
 sim.pondSea.height=()=>5;
 tick(s,2);
 assert.equal(s.flameW,0);
});

test('flat palms end in independently phased mouths with eight articulated tentacles each',()=>{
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
 assert.equal(mouths.size,g.coral.colony.mouths);
 assert.ok([...mouths.values()].every(n=>n===16));
});

// Evaluate the actual joined field at each knot node and segment midpoint.
function checkWrap(tile,site){
 const frames=site.arms.map(id=>tile.groups[id].indices.map(index=>{
  const e=tile.ellipsoids[index];
  return {center:new Vector3(e.cx,e.cy,e.cz),
   inverse:new Matrix3().set(e.ax,e.bx,e.nx,e.ay,e.by,e.ny,e.az,e.bz,e.nz).invert()};
 }));
 const path=tile.groups[site.cord].cord.points.map(p=>new Vector3(...p));
 const q=new Vector3(),limit=(timberSupportSquared-propRadiusSquared)**2;
 function outside(p){
  for(const sections of frames){
   let density=0;
   for(const {center,inverse} of sections){
    const d2=q.subVectors(p,center).applyMatrix3(inverse).lengthSq();
    density+=Math.max(0,timberSupportSquared-d2)**2;
   }
   assert.ok(density<limit,'rope centreline crosses a solid cutting');
  }
 }
 path.forEach((p,i)=>{
  outside(p);
  if(i)outside(p.clone().lerp(path[i-1],.5));
 });
}

test('large stranded bundles are scarce and spaced out across both shore types',()=>{
 const {land}=coast(2187,true),bed=land.depositionHabitat;
 const sites=[];
 // Same 4.608 km square used for the old stock census (66 stands).
 for(let i=-128;i<128;i++)for(let j=-128;j<128;j++){
  if(!coralSite(bed,i*REED_TILE,j*REED_TILE,REED_TILE,coralRandom(bed,i,j,true),true))continue;
  const stems=standingStock(bed,i,j);
  if(!stems.length)continue;
  assert.equal(stems.length,7);
  const site=stems[0].coral.colony;
  checkWrap(coastalPropsForTile(bed,i,j,null,true,true,true),site);
  assert.ok(site.h>.9&&site.h<1.34);
  assert.ok(sites.every(s=>Math.hypot(s.x-site.x,s.z-site.z)>=80));
  sites.push(site);
 }
 assert.ok(sites.some(s=>s.bank)&&sites.some(s=>!s.bank));
 assert.ok(sites.length<=8);
});

test('a stand redistributes sand and lifting a cutting leaves its wind deposit behind',()=>{
 const {land,sim,props,locate}=coast(2187,true),{g:middle,key,tile}=locate(true);
 const {arms,cord,h}=middle.coral.colony,bed=sim.sandTerrain,wind=bed.base.aeolian;
 const [i,j]=key.split(',').map(Number),stems=arms.map(id=>tile.groups[id]);
 const cable=tile.groups[cord].cord.points;
 const length=cable.slice(1).reduce((sum,p,k)=>sum+new Vector3(...p).distanceTo(new Vector3(...cable[k])),0);
 assert.ok(length>3.5);
 for(const stem of stems){
  const gap=stem.indices.map(k=>-2-tile.ellipsoids[k].deposit[3]);
  assert.ok(Math.min(...gap)<stem.footprint.r&&Math.max(...gap)>.7*h);
 }
 const clear=new Map(stems.map(g=>[g.x+','+g.z,{remaining:0}]));
 const bare=wind.solve(i,j,wind.wx,wind.wz,wind.strength,clear);
 const delta=wind.solve(i,j).relief.map((v,k)=>v-bare.relief[k]);
 assert.ok(Math.max(...delta)>.02&&Math.min(...delta)<-.01);
 assert.ok(Math.abs(delta.reduce((sum,v)=>sum+v,0))<2e-6);
 const g=stems[2],p=new Vector3(g.x,g.baseH+.125*h,g.z);
 p.x+=.26*(g.x-middle.x);p.z+=.26*(g.z-middle.z);
 const carrier={position:p.clone(),velocity:new Vector3()};
 sim.sphereGrip={bounded:true,forceLimit:825,target:p.clone(),mass:g.mass,carrier};
 const before=wind.sample(g.x,g.z);
 assert.ok(before>.01);
 assert.equal(props.beginGrab(p,.026,g),1);
 for(let k=0;k<64;k++){
  carrier.position.y+=.02;
  props.moveGrab(carrier.position);props.stepDynamic(1/24,land,bed);
 }
 assert.ok(g.manual.dy>h);
 assert.deepEqual(wind.history.state.losses.map(r=>[r.x,r.z,r.remaining]),[[g.x,g.z,0]]);
 assert.equal(wind.sample(g.x,g.z),before);
 props.endGrab();
 wind.advance(60,wind.wx,wind.wz,12);
 assert.ok(Math.abs(wind.sample(g.x,g.z)-before)>.001);
});

for(const bank of [false,true])test('excavating beside a lamp leaves both turns supporting all seven cuttings on the '+(bank?'inlet bank':'open beach'),()=>{
 const {props,sim,land,locate}=coast(2187,true),{g,key}=locate(true,bank);
 const {x,y,z,arms,cord}=g.coral.colony,bed=sim.sandTerrain;
 assert.equal(g.coral.colony.bank,bank);
 assert.ok(Math.abs(bed.height(x,z)-y)<1e-6);
 if(bank){
  assert.ok(land.shoreDistance(x,z)>26);
  assert.ok([-11,11].some(d=>land.height(x+ALONG_DIR_X*d,z+ALONG_DIR_Z*d)<0));
 }
 const point=new Vector3(x+.36,bed.height(x+.36,z),z);
 for(let repeat=0;repeat<3;repeat++){
  bed.extract(point.x,point.z,.012,(x,z)=>bed.height(x,z));
  props.disturb({kind:'excavate',reach:.18,point},land,bed);
  const groups=props.tiles.get(key).groups,st=arms.map(j=>groups[j].manual);
  assert.ok(st.every(s=>s&&!s.sleeping&&!s.held));
  for(let i=0;i<72;i++)props.stepDynamic(1/24,land,bed);
  for(const s of st){
   assert.ok(Math.cos(s.pitch)*Math.cos(s.roll)>.97);
   assert.ok(Math.hypot(s.dx,s.dz)<.015);
  }
  const line=groups[cord].manual.line.rod;
  let angle=0;
  for(let i=1;i<line.p.length;i++){
   const a=line.p[i-1],b=line.p[i];
   angle+=Math.atan2((a.x-x)*(b.z-z)-(a.z-z)*(b.x-x),(a.x-x)*(b.x-x)+(a.z-z)*(b.z-z));
  }
  assert.ok(angle>3.6*Math.PI&&angle<4.5*Math.PI);
  assert.ok(line.p.filter(p=>p.y>y+.03).length>line.p.length/2);
  assert.equal(line.ties.length,line.edges.length);
  if(!repeat){props.tiles.clear();props.dynamicGroups.clear();props._loadTile(key,land,bed);}
 }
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
 assert.ok(arms.every(j=>!tile.groups[j].manual.held));
 assert.ok(arms.filter(j=>tile.groups[j].manual.dy>.04).length>=2);
 props.endGrab();
 for(let i=0;i<45;i++)props.stepDynamic(1/24,land);
 assert.ok(st.dy<.14);
 const points=st.line.rod.p.map(p=>p.toArray());
 props.tiles.clear();props.dynamicGroups.clear();
 const restored=props._loadTile(key,land).groups[cord];
 assert.deepEqual(restored.manual.line.rod.p.map(p=>p.toArray()),points);
});

test('one shaft slips through the wraps and can land on its side without righting',async()=>{
 const {Quaternion}=await import('three');
 const {sim,props,land,locate}=coast(),{g:middle,tile}=locate(true);
 props.view.sea=null;
 const g=tile.groups[middle.coral.colony.arms[2]];
 const p=new Vector3(g.x,g.baseH+.18,g.z);
 p.x+=.65*(g.x-middle.x);p.z+=.65*(g.z-middle.z);
 const carrier={position:p.clone(),velocity:new Vector3()};
 sim.sphereGrip={bounded:true,forceLimit:450,target:p.clone(),mass:g.mass,carrier};
 assert.equal(props.beginGrab(p,.027,g),1);
 for(let i=0;i<48;i++){
  carrier.position.y+=.008;props.moveGrab(carrier.position);props.stepDynamic(1/24,land);
 }
 assert.ok(g.manual.dy>.36);
 const others=g.coral.colony.arms.filter(j=>j!==g.id).map(j=>tile.groups[j].manual);
 assert.ok(others.every(st=>st.dy<.12));
 // Drop the extracted piece on its side away from the remaining winding.
 for(let i=1;i<=48;i++){
  carrier.position.x+=.012;
  sim.sphereGrip.rotation=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),i*Math.PI/96);
  props.moveGrab(carrier.position);props.stepDynamic(1/24,land);
 }
 props.endGrab();
 for(let i=0;i<75;i++)props.stepDynamic(1/24,land);
 assert.ok(Math.abs(Math.cos(g.manual.pitch)*Math.cos(g.manual.roll))<.5);
});

test('heat travels from the selected fork, erodes local volume and mass and persists across streaming',async()=>{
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
 advance(999);
 assert.ok(hot().some(t=>t!==s&&t.stock?.group===g.id));
 assert.ok(s.fuel>.45&&s.fuel<.95&&g.mass<mass);
 assert.ok(Math.abs(width(e)**2/start**2-s.fuel)<.011);
 assert.ok(Math.abs(g.mass-g.sections.reduce((a,t)=>a+t.mass*(t.fuel??1),0))<1e-7);
 props.tiles.clear();props.dynamicGroups.clear();
 const reloaded=props._loadTile(key,land),arm=reloaded.groups[g.id];
 assert.ok(Math.abs(arm.mass-g.mass)<1e-7);
 assert.ok(Math.abs(width(reloaded.ellipsoids[index])-width(e))<.01*start);
 advance(2500);
 assert.ok(s.fuel<.0001&&withdrawn(reloaded.ellipsoids[index]));
 assert.notEqual(nearestFuel(reloaded,arm,p),k.index);
 const tip=g.sections[3].index,loose=reloaded.items[tip].anchor;
 assert.ok(loose!==arm);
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
  assert.ok(stem.ax<0&&Math.abs(stem.ay)<-.18*stem.ax);
 }
 props.endGrab();
 const winding=c.manual.line.rod;
 assert.equal(winding.ties.length,winding.edges.length);
 const turn=c.sections[1];
 wear(tile,c,turn,0,0);
 props.stepDynamic(1/24,land);
 assert.equal(winding.ties.length,winding.edges.length-turn.lobes.length);
 assert.ok(turn.lobes.every(i=>tile.ellipsoids[i].spent));
 assert.ok(winding.p.every(p=>Number.isFinite(p.length())));
});

for(const large of [false,true])for(const wind of [true,false])test(
 (large?'regional':'short')+' lamp, untie by hand, reuse cord on loose logs, lift just one log, crossings = '+wind,async t=>{
 const {sim,props,land,locate}=coast(2187,large),{g,tile}=locate(true),{cord,viewAngle}=g.coral.colony;
 const {Quaternion}=await import('three');
 const hands=new BeachHands(sim,{props});
 props.view.sea=null;
 const c=tile.groups[cord],P=new Vector3(g.x,g.baseH,g.z),N=new Vector3(Math.cos(viewAngle),0,Math.sin(viewAngle)),T=new Vector3(-N.z,0,N.x);
 function grab(slot,g,p,r){
  hands.select(slot);
  const carrier={position:p.clone(),velocity:new Vector3()};
  const grip=sim.sphereGrip={bounded:true,forceLimit:450,target:p.clone(),mass:g.mass,carrier};
  assert.equal(props.beginGrab(p,r,g),r>.1?7:1);
  assert.ok(props.hand.some(h=>h.st.g===g));
  return {carrier,move(p){
   hands.select(slot);
   grip.target.copy(p);carrier.position.copy(p);props.moveGrab(p);
  },drop(){hands.select(slot);props.endGrab();sim.sphereGrip=null;}};
 }
 const top=P.clone().add(new Vector3(0,large?.77*g.coral.colony.h:.28,0)),hold=grab(0,g,top,large?.342:.146);
 const points=c.cord.points;
 const a=new Vector3(...points.at(-1)),pull=grab(1,c,a,.027);
 const {rod}=c.manual.line; const length=rod.arc.at(-1),scale=large?length/1.39:1;
 if(large)assert.ok(length>4);
 function step(h,p,n){
  const s=h.carrier.position.clone();
  for(let i=1;i<=n;i++){
   h.move(s.clone().lerp(p,i/n));props.stepDynamic(1/24,land);
  }
 }
 assert.equal(rod.ties.length,rod.edges.length);
 // Draw out the slipped leg. Lift the cuttings out and pull both ends straight.
 step(pull,a.clone().addScaledVector(T,-.28*scale).addScaledVector(N,.1*scale).add(new Vector3(0,.075*scale,0)),large?54:22);
 step(hold,top.clone().add(new Vector3(0,.45*scale,0)),large?116:50);
 step(hold,top.clone().addScaledVector(N,-.6*scale).add(new Vector3(0,.45*scale,0)),large?103:40);
 hold.drop();
 const other=grab(0,c,rod.p[0].clone(),.027);
 step(other,P.clone().addScaledVector(T,.84*scale).addScaledVector(N,.15*scale).add(new Vector3(0,.08*scale,0)),large?176:65);
 const freeSpan=rod.p.at(-1).distanceTo(rod.p[0]);
 assert.ok(rod.p.at(-1).distanceTo(rod.p[0])>.9*rod.arc.at(-1));
 // A trapped loop could also produce a long end span under tension.
 for(let i=0;i<rod.p.length;i++)for(let j=0;j<i-3;j++){
  assert.ok(rod.p[i].distanceTo(rod.p[j])>2*c.cord.radius);
 }
 assert.ok(rod.maxStrain()<.08);
 // Lay the same rope in a groove. Compare simple cylinders to two
 // intact, curved pieces from the adjacent beach. Only translate and
 // rotate the stock into the jig. Neither piece has any attachment.
 const center=P.clone().addScaledVector(N,1.55*scale);
 center.z=Math.round(center.z/.08)*.08;
 const base=center.y+.25,S=Math.sign(T.x);
 const pos=(x,y,z)=>new Vector3(center.x+S*x*scale,base+y*scale,center.z+z*scale);
 const flat=Object.create(land);
 const groove=large?.157:.145,depth=large?.080:.065;
 flat.height=(x,z)=>Math.hypot(x-center.x,z-center.z)<1.1*scale?base-(Math.abs(z-center.z)<groove?depth:0):land.height(x,z);
 function track(x,y,z,d,e,f,n){
  if(large)n*=2;
  const l=pull.carrier.position.clone(),r=other.carrier.position.clone();
  for(let i=1;i<=n;i++){
   pull.move(l.clone().lerp(pos(x,y,z),i/n));other.move(r.clone().lerp(pos(d,e,f),i/n));
   props.stepDynamic(1/24,flat);
  }
 }
 const logs=[];
 track(-.68,.3,0,.68,.3,0,95);
 const level=large?-.019:-.048;
 track(-.68,level,0,.68,level,0,34);
 if(large){
  const source=coastalPropsForTile(land,10,-10,null,true,true,true);
  const bows=source.groups.filter(group=>group.timber&&group.indices.length===3);
  assert.equal(bows.length,2);
  for(const [j,log] of bows.entries()){
   const rows=log.indices.map(k=>source.ellipsoids[k]);
   const mid=rows[1],dir=new Vector3(rows[2].cx-rows[0].cx,rows[2].cy-rows[0].cy,rows[2].cz-rows[0].cz);
   const q=new Quaternion().setFromUnitVectors(dir.normalize(),new Vector3(0,0,1));
   const position=pos((j?1:-1)*.019,.055,0);
   const group={...log,id:tile.groups.length,x:position.x,z:position.z,baseH:base,itemIndices:[tile.items.length],indices:[]};
   tile.groups.push(group);
   tile.items.push({...source.items[log.itemIndices[0]],x:position.x,y:position.y,z:position.z,anchor:group});
   for(const row of rows){
    const e={...row,anchor:group};
    const center=new Vector3(e.cx-mid.cx,e.cy-mid.cy,e.cz-mid.cz).applyQuaternion(q).add(position);
    e.cx=center.x;e.cy=center.y;e.cz=center.z;
    for(const axis of ['a','b','n']){
     const v=new Vector3(e[axis+'x'],e[axis+'y'],e[axis+'z']).applyQuaternion(q);
     e[axis+'x']=v.x;e[axis+'y']=v.y;e[axis+'z']=v.z;
    }
    group.indices.push(tile.ellipsoids.length);tile.ellipsoids.push(e);
   }
   logs.push(group);
  }
 }else for(const d of [-.038,.038]){
  const {x,y,z}=pos(d,.032,0),r=.032,l=.38;
  const g={id:tile.groups.length,x,z,baseH:base,r:l,mass:.28,indices:[tile.ellipsoids.length],itemIndices:[tile.items.length],timber:true};
  tile.groups.push(g);
  tile.items.push({x,y,z,r:l,anchor:g,materialId:'driftwood'});
  tile.ellipsoids.push({cx:x,cy:y,cz:z,ax:0,ay:0,az:l,bx:r,by:0,bz:0,nx:0,ny:r,nz:0,anchor:g,boundR:l+2*r,maxRange:40});
  logs.push(g);
 }
 track(-.29,.49,-.03,.29,.49,.03,38);
 track(-.075,.587,0,.075,.587,0,28);
 // Cross the ends five times, draw them tight and drop both.
 for(let i=1;i<=60;i++){
  const a=wind?i*Math.PI/12:0;
  track(-.074*Math.cos(a),.587-.001*i,.074*Math.sin(a),.074*Math.cos(a),.587-.001*i,-.074*Math.sin(a),2);
 }
 const side=wind?1:-1;
 track(side*.45,.26,.01,-side*.45,.26,-.01,37);
 track(side*.49,.12,0,-side*.49,.12,0,30);
 pull.drop();other.drop();
 for(let i=0;i<25;i++)props.stepDynamic(1/24,flat);
 const log=logs[0],e=tile.ellipsoids[log.indices[0]],pin=new Vector3(e.cx,e.cy,e.cz+(large?0:.125)),lift=grab(0,log,pin,.027);
 assert.ok(!logs[1].manual.held);
 let lowest=Infinity;
 const rise=large?120:80;
 for(let i=0;i<rise+100;i++){
  lift.move(pin.clone().add(new Vector3(0,(large?.012:.006)*Math.min(i,rise),0)));
  props.stepDynamic(1/24,flat);
  // Check both ends of the second piece. Its centre can rise just
  // by pivoting on an end buried in the sand.
  const clearance=Math.min(...logs[1].indices.map(k=>{
   const wood=tile.ellipsoids[k];
   return wood.cy-Math.abs(wood.ay)-Math.hypot(wood.nx,wood.ny,wood.nz)-base;
  }));
  assert.ok(clearance>-(large?depth:0)-.003,'end penetrated bed by '+(-clearance));
  if(i>=rise+4)lowest=Math.min(lowest,clearance);
 }
 assert.ok(c.manual.line.rod===rod);
 assert.equal(rod.ties.length,rod.edges.length);
 assert.ok(log.manual.dy>.46);
 assert.ok(Number.isFinite(lowest));
 t.diagnostic('rest '+length.toFixed(3)+' m, opened '+freeSpan.toFixed(3)+' m, second log minimum '+lowest.toFixed(3)+' m');
 assert.ok(wind?lowest>(large?.5:.30):lowest<.02,'second lift '+lowest);
});

test('polyp feeding removes live local prey, respects retraction and survives a cut and reload',async()=>{
 const {CoastalEcologySim}=await import('../src/asset-studio/coastal-ecology.js');
 const {ALONG_DIR_X:ax,ALONG_DIR_Z:az}=await import('../src/asset-studio/coastal-climate.js');
 const {FAUNA_SECTOR_M:span,trackHabitat}=await import('../src/asset-studio/coastal-food.js');
 const {bindReef,feedingMouths,filterCoral}=await import('../src/asset-studio/island-shore/reef-feeding.js');
 const {land,props,sim,locate}=coast(),{tile,g}=locate(false);
 const eco=props.ecology=new CoastalEcologySim({sketchWildlife:true,naturalOrigins:true});
 eco.reset(land.seed,land.climate);
 bindReef(eco,land);
 const sector='gulf:'+Math.floor((ax*g.x+az*g.z)/span);
 trackHabitat(eco,'plankton',sector);
 const n=feedingMouths(eco,sector);
 assert.ok(n>=g.coral.colony.mouths);
 assert.equal(feedingMouths(eco,'bay:0'),0);
 const row=[1,1,1,1,1],before=structuredClone(eco.marineBudget);
 assert.equal(filterCoral(eco,sector,row,.25,1,0,1),0);
 const eaten=filterCoral(eco,sector,row,.25,1,.98,1);
 assert.ok(eaten>0&&Math.abs(row[2]+eaten-1)<1e-10);
 assert.ok(Math.abs(3-row[0]-row[2]-row[4]-.43*eaten)<1e-10);
 eco.marineBudget=before;
 const balance=eco.marineBalance();
 eco.step(.25,land.climate);
 assert.ok(eco.marineBudget.coralFeeding>0);
 assert.ok(Math.abs(balance-eco.marineBalance())<1e-8);
 const e=tile.ellipsoids[g.indices.at(-1)],p=new Vector3(e.cx,e.cy,e.cz);
 const grip=sim.sphereGrip={bounded:true,forceLimit:450,target:p.clone(),mass:g.mass,carrier:{position:p.clone(),velocity:new Vector3()}};
 props.beginGrab(p,.027,g);
 assert.equal(feedingMouths(eco,sector),n-g.coral.colony.mouths);
 grip.target.y+=1.1;
 grip.strandForce(new Vector3(),grip.carrier,1/120);
 props.endGrab();
 eco.step(.5,land.climate);
 assert.equal(feedingMouths(eco,sector),n-1);
 eco.restore(eco.snapshot());
 assert.equal(feedingMouths(eco,sector),n-1);
});

test('bending a fan or pinching a tip gives different cuts with no duplicated mass',()=>{
 const sizes=[];
 for(const radius of [.027,.146,.342]){
  const {sim,props,locate}=coast(),{tile,g}=locate(false);
  const count=g.indices.length,mass=g.mass;
  const e=tile.ellipsoids[g.indices.at(-1)],p=new Vector3(e.cx,e.cy,e.cz);
  const grip=sim.sphereGrip={bounded:true,forceLimit:1300,target:p.clone(),mass,carrier:{position:p.clone(),velocity:new Vector3()}};
  props.beginGrab(p,radius,g);
  grip.target.y+=1.2;
  grip.strandForce(new Vector3(),grip.carrier,1/120);
  const part=props.hand[0].st.g;
  assert.ok(part!==g&&g.fixed&&!part.fixed);
  assert.equal(new Set([...g.indices,...part.indices]).size,count);
  assert.equal(g.indices.length+part.indices.length,count);
  assert.ok(Math.abs(mass-g.mass-part.mass)<1e-8);
  sizes.push(part.mass);
 }
 assert.ok(sizes[2]>sizes[1]&&sizes[1]>sizes[0]);
});

test('two opposed grips split a loose fork in either grip order and each retains its own section',()=>{
 for(const reverse of [true,false]){
  const {sim,props,locate}=coast(),{tile,g}=locate(true);
  const hands=new BeachHands(sim,{props});
  const grips=[];
  for(const slot of [0,1]){
   hands.select(slot);
   const k=g.sections.at(!!slot===reverse?0:-1);
   const e=tile.ellipsoids[k.lobes[0]],p=new Vector3(e.cx,e.cy,e.cz);
   const grip=sim.sphereGrip={bounded:true,forceLimit:450,target:p.clone(),mass:g.mass,carrier:{position:p.clone(),velocity:new Vector3()}};
   props.beginGrab(p,.027,g);
   const item=props.hand.find(item=>item.st.g===g);
   grips.push({item,grip});
  }
  const {grip}=grips[1];
  grip.target.y+=1.25;
  grip.strandForce(new Vector3(),grip.carrier,1/120);
  assert.ok(grips[0].item.st!==grips[1].item.st);
  for(const {item} of grips){
   assert.ok(item.st.handles.has(item));
   assert.ok(item.st.g.sections.some(k=>k.index===item.section));
  }
 }
});

test('a swept edge severs the actual lamp winding and the gap survives reload',async()=>{
 const {strikeProp}=await import('../src/asset-studio/island-shore/edge-contact.js');
 const {sweepEdges}=await import('../src/asset-studio/island-shore/cutting.js');
 const {sim,props,land,locate}=coast(),{g,tile,key}=locate(true);
 props.view.sea=null;
 const cord=tile.groups[g.coral.colony.cord],row=tile.ellipsoids[cord.indices[21]];
 const edge=y=>[{a:new Vector3(row.cx-.01,row.cy+y,row.cz),b:new Vector3(row.cx+.01,row.cy+y,row.cz),
  normal:new Vector3(0,-1,0),sharp:.85}];
 assert.ok(strikeProp({sim,props,land},sweepEdges(edge(.05),edge(-.01),1,1/24),key,tile,cord));
 const [i]=cord.cord.cuts;
 assert.ok(tile.ellipsoids[cord.indices[i]].severed);
 props.stepDynamic(1/24,land);
 const rod=cord.manual.line.rod;
 assert.equal(rod.ties.length,rod.edges.length-1);
 props.tiles.clear();props.dynamicGroups.clear();
 const restored=props._loadTile(key,land);
 assert.ok(restored.ellipsoids[restored.groups[cord.id].indices[i]].severed);
});

test('a cut inside a branch partitions the original hot material and replays both intervals',async()=>{
 const {splitStock}=await import('../src/asset-studio/island-shore/stock-heat.js');
 const {sim,w,props,land,locate}=coast(),{g,tile,key}=locate(true);
 const k=g.sections[2],slot=k.lobes[0],e=tile.ellipsoids[slot],kg=k.mass;
 const rowLength=r=>Math.hypot(r.ax,r.ay,r.az);
 const before=rowLength(e),total=g.mass;
 props._activateGroup(key,tile,g);
 const site=w.target(sim,{propGroup:g,point:new Vector3(e.cx,e.cy,e.cz)});
 const water=site.water,original=site.mass;
 const child=splitStock(tile,{group:g.id,joint:k.id,fraction:.28,cut:true},props,key);
 const tail=child.sections[0],other=w.lightning.sites.get('stock/'+key+'/'+tail.index);
 assert.ok(Math.abs(k.mass-.28*kg)<1e-9&&Math.abs(child.mass+g.mass-total)<1e-8);
 assert.ok(Math.abs(other.mass+site.mass-original)<1e-8&&Math.abs(other.water+site.water-water)<1e-8);
 assert.ok(Math.abs(rowLength(tile.ellipsoids[slot])-.28*before)<1e-9);
 assert.ok(Math.abs(rowLength(tile.ellipsoids[tail.lobes[0]])-.72*before)<1e-9);
 props.tiles.clear();props.dynamicGroups.clear();
 const replay=props._loadTile(key,land);
 assert.ok(Math.abs(replay.groups[child.id].mass-child.mass)<1e-9);
 assert.ok(Math.abs(rowLength(replay.ellipsoids[slot])-.28*before)<1e-9);
});
