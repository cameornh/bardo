import test from 'node:test';
import assert from 'node:assert/strict';
import {Quaternion,Ray,Vector3} from 'three';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary,stamp,transform} from '../src/asset-studio/model.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {ShoreCoupling} from '../src/asset-studio/island-shore/coupling.js';
import {clipSolid,solidFaces} from '../src/asset-studio/island-shore/hull-section.js';
import {fronts,openFront,remnants} from '../src/asset-studio/island-shore/crack-topology.js';
import {cutSolid} from '../src/asset-studio/island-shore/solid-cut.js';
import {sectionFailure} from '../src/asset-studio/island-shore/hull-stress.js';
import {separatePlane} from '../src/asset-studio/fracture.js';
import {hullShape} from '../src/asset-studio/fracture-cells.js';
import {fixtureDepth,physicalGrip} from '../src/asset-studio/physical-hand.js';
import {WetlandReeds} from '../src/asset-studio/wetland-reeds.js';
import {MAX_ACTIVE_CROWNS} from '../src/asset-studio/reed-stand.js';
import {burnStem} from '../src/asset-studio/island-shore/fibre-heat.js';
import {LightningHeat} from '../src/asset-studio/lightning-heat.js';
import {hideBlade} from '../src/asset-studio/island-shore/blade-cut.js';

const V=(...p)=>new Vector3(...p),up=V(0,1,0),unit=V(1,1,1);
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,`${a} != ${b}`);
const box=(y,z,dy,dz,x=0,dx=.04)=>hullShape(solidFaces({type:'box',center:[x,y,z],half:[dx,dy,dz]}),'wood');
const frame=()=>[box(.19,0,.11,.08),box(-.19,0,.11,.08),box(0,.06,.08,.02),box(0,-.06,.08,.02)];
const kg=records=>[...records].reduce((a,r)=>a+r.body.mass(),0);
function strike(r,y,z,work=1000,width=.014){
 const point=(x,z)=>V(x,y,z).applyMatrix4(r.matrix);
 const edge=x=>({a:point(x,z-width),b:point(x,z+width)});
 const old=edge(.24),e=edge(-.24);
 return {old,e,stroke:e.a.clone().sub(old.a),work};
}

test('a front crosses a shared rim and stops at voids, point contact and already open interfaces',()=>{
 const r={scale:V(.5,2,1.5),cutAnchor:V(0,-.2,0)};
 const a=box(0,0,.1,.1),b=box(0,.15,.1,.05),c=box(0,.25,.1,.05,.08);
 const part=clipSolid([a,b,c],up,0,r.scale);
 assert.deepEqual(fronts(part).map(f=>f.length),[2,1]);
 close(part.area,.08*.4*.75);
 assert.equal(remnants([a,b,c]).length,2);
 // A cell meeting only part of an internal face must still transmit force.
 const pair=[box(-.05,0,.05,.1),box(.05,.06,.05,.02)];
 const seam=clipSolid(pair,up,0,r.scale);
 close(seam.area,.08*.04*.75);
 const cut=openFront(r,seam,seam.patches);
 assert.equal(cut.geometry.length,2);
 assert.equal(clipSolid(cut.geometry.flat(),up,0,r.scale),undefined);
 const across=clipSolid(cut.geometry.flat(),V(1,0,0),0,r.scale);
 assert.equal(fronts(across).length,2);
});

async function solid(t,shapes){
 const lib=seedLibrary(),asset=lib.assets[0];
 asset.parts[0].stamps=[stamp('box','add',[0,0,0],[.15,.15,.15],'wood',0)];
 lib.world.instances=[{id:'part',assetId:asset.id,transform:{...transform(),position:[0,1,0]}}];
 const sim=await StudioPhysics.create(lib,'world',asset.id);
 t.after(()=>{sim.shore=sim.sphereGrip=null;sim.dispose();});
 sim.shore={};
 const base=[...sim.bodies.values()][0];
 const r=base.cutFactory(shapes,'frame',false,base.part.stamps,1,V(1,1,0),new Quaternion());
 r.matrix.compose(V(1,1,0),new Quaternion(),r.scale);
 r.cutAnchor=V(0,-.22,0);
 return {sim,r};
}

test('a strike on one web of a bored beam leaves the other web and a detached plate intact',async t=>{
 const {sim,r}=await solid(t,[...frame(),box(0,.27,.2,.04)]);
 const mass=r.mass,item={body:r.body,record:r,local:V(0,.12,.27),mass};
 sim.sphereGrip={items:[item],mass};
 const first=strike(r,.021,-.06);
 assert.ok(cutSolid(sim,r,[first]));
 assert.equal(r.sawn.bodies.size,2);
 const plate=item.record;
 assert.notEqual(plate,r);
 assert.equal(plate.regions.length,1);
 assert.equal(plate.regions[0].faces.length,6);
 close(clipSolid(r.regions,up,.021,unit).area,.08*.04);
 const miss=strike(r,.021,-.06);
 assert.equal(cutSolid(sim,r,[miss]),false);
 close(miss.work,1000);
 // Changing the world pose must not heal the seam or move it to another web.
 const q=new Quaternion().setFromAxisAngle(V(1,0,1).normalize(),.54);
 r.body.setRotation(q,true);r.matrix.makeRotationFromQuaternion(q).setPosition(r.body.translation().x,1,0);
 assert.ok(cutSolid(sim,r,[strike(r,.021,.06)]));
 assert.equal(r.sawn.bodies.size,3);
 close(kg(r.sawn.bodies),mass,1e-4);
 assert.equal(item.record,plate);
 for(const b of r.sawn.bodies)assert.equal(remnants(b.regions).length,1);
});

test('separate parallel grooves keep independent work and survive a transverse separation',async t=>{
 const {sim,r}=await solid(t,[box(0,0,.15,.15,0,.15)]);
 const mass=r.mass;
 for(const y of [-.015,.015])assert.equal(cutSolid(sim,r,[strike(r,y,0,.08,.022)]),false);
 assert.equal(r.notches.length,2);
 const stored=r.notches[1].kerf;
 assert.ok(stored>0);
 cutSolid(sim,r,[strike(r,.015,0,.03,.022)]);
 close(r.notches[1].kerf,stored);
 assert.ok(cutSolid(sim,r,[strike(r,0,0)]));
 assert.equal([...r.sawn.bodies].filter(b=>b.notches?.length===1).length,2);
 close(kg(r.sawn.bodies),mass,1e-4);
});

async function wetland(t){
 const sim=await StudioPhysics.create(exampleWorlds.find(t=>t.id==='wetland').create(null,2187),'world');
 t.after(()=>{sim.shore=sim.sphereGrip=null;sim.dispose();});
 sim.shore={};
 return sim;
}
function pine(stand,id,x=18){
 const site={...stand.planted.values().next().value,id,variant:12,x,z:2};
 return stand.activate(site);
}
function sleep(state){for(const r of state.records)r.body.sleep();}

test('cold remnants retain their own joints, damage, mass and cut geometry through eviction and pickup',async t=>{
 const sim=await wetland(t),{stand}=sim;
 const state=pine(stand,'carrier'),trunk=state.records[0];
 const h=sim.paintedHinges.parts.get(state.records[1].key)[0];
 hideBlade(h);
 assert.ok(cutSolid(sim,trunk,[strike(trunk,1,0)]));
 const stump=state.links[0].child;
 assert.notEqual(stump,trunk);
 const hot=stump.field.sites[0];
 hot.fuel=.43;hot.charFuel=.16;
 burnStem(stump);
 const total=kg(state.records),n=sim.colliderCount,joints=state.links.length;
 const moved=V(50,2,30);
 trunk.body.setTranslation(moved,true);
 assert.equal(stand.release(state),false);
 sleep(state);
 const initial=hot.t;
 hot.t=initial+50;
 assert.equal(stand.release(state),false);
 hot.t=initial;
 sim.beachHands={parked:{sphereGrip:{items:[{record:stump}]}}};
 assert.equal(stand.release(state),false);
 sim.beachHands=null;
 assert.equal(stand.release(state),true);
 assert.equal(sim.sawnParts.size,0);
 assert.ok(!sim.bodies.has(stump.key)&&!stand.records.has(stump.key));
 assert.equal(sim.reedContacts.owners.has(stump.body.handle),false);
 stand.tiles.clear();
 const center=stand.parked.get('carrier').records.get(trunk.key).center;
 const ray=new Ray(center.clone().add(V(0,0,1)),V(0,0,-1));
 assert.ok(fixtureDepth(sim,ray,2)<1);
 assert.equal(stand.active.has('carrier'),false);
 assert.ok(physicalGrip(sim,center,.02)>0);
 const restored=stand.active.get('carrier'),root=stand.records.get(stump.key),top=stand.records.get(trunk.key);
 assert.equal(restored.links.length,joints);
 assert.ok(restored.links.some(l=>!l.parent&&l.child===root));
 assert.ok(restored.links.some(l=>l.parent===top));
 assert.equal(sim.paintedHinges.parts.get(state.records[1].key)[0].severed,true);
 assert.ok(!stand.records.get(state.records[1].key).field.sites.some(s=>s.mark===h.mark.id));
 assert.equal(root.field.sites[0].fuel,.43);
 assert.equal(root.field.sites[0].charFuel,.16);
 assert.equal(root.field.sites[0].record,root);
 assert.ok(sim.sphereGrip.items.some(i=>i.record===top));
 assert.ok(!sim.sphereGrip.items.some(i=>i.record===root));
 close(kg(restored.records),total,.0001);
 assert.equal(sim.colliderCount,n);
 assert.ok(cutSolid(sim,top,[strike(top,1.4,0)]));
 assert.equal(top.sawn.bodies.size,3);
 assert.equal(new Set([...top.sawn.bodies].map(b=>b.key)).size,3);
 const after=kg(top.sawn.bodies);
 assert.ok(cutSolid(sim,root,[strike(root,.5,0)]));
 for(const r of top.sawn.bodies)burnStem(r);
 close(kg(top.sawn.bodies),after,.0001);
});

test('after one web opens, the last ligament carries the load until heat weakens it',async t=>{
 const {sim,r}=await solid(t,frame());
 const mass=r.mass;
 assert.ok(cutSolid(sim,r,[strike(r,.021,-.06)]));
 assert.equal(r.sawn.bodies.size,1);
 const price0=1e-5,credit={remaining:price0};
 r.priorSpin=V();
 const apply=f=>{r.forceSamples=[1,-1].map(sign=>({
  force:V(0,f*sign,0),point:V(1,1+sign*.22,.06)
 }));};
 let highest=0,area=0;
 sim.onSectionLoad=(_,face,f,t,c)=>{
  highest=Math.max(highest,c.ratio);
  if(Math.abs(face.origin.y-.021)<1e-6)area=face.area;
 };
 apply(1);
 sectionFailure(sim,r,1/120);
 close(area,.08*.04);
 apply(.6/highest);
 assert.equal(sectionFailure(sim,r,1/120),undefined);
 // Two reservoirs per connected piece. Heat them in place after the
 // stress quadrature was cached.
 for(const s of r.field.sites){
  s.t=s.material.ignitionTemperature+100;
  if(s.core)s.core.t=s.t;
 }
 assert.equal(sectionFailure(sim,r,1/120,[credit]),undefined);
 close(credit.remaining,price0);
 const failure=sectionFailure(sim,r,1/120);
 assert.ok(failure);
 separatePlane(sim,r,failure.geometry,failure.side);
 assert.equal(r.sawn.bodies.size,2);
 close(kg(r.sawn.bodies),mass,1e-4);
});

test('240 resting felled trees leave a bounded live set and can be revisited out of order',async t=>{
 const sim=await wetland(t),{stand}=sim;
 const start=performance.now(),baseline=sim.bodies.size;
 let max=0;
 const sites=[],masses=[];
 for(let j=0;j<240;j++){
  const state=pine(stand,'row-'+j,30+10*j),r=state.records[0];
  sites.push(state.site);masses.push(kg(state.records));
  assert.ok(cutSolid(sim,r,[strike(r,.6+.001*j,0)]));
  sleep(state);
  max=Math.max(max,sim.bodies.size-baseline);
 }
 assert.equal(stand.parked.size,240-MAX_ACTIVE_CROWNS);
 assert.ok(max<=6*MAX_ACTIVE_CROWNS);
 assert.equal(stand.records.size,max);
 assert.equal(sim.sawnParts.size,MAX_ACTIVE_CROWNS);
 const counts=()=>[sim.world.bodies.len(),sim.colliderCount,sim.joints.length,
  sim.parcelObstacles.length,sim.paintedHinges.count,sim.reedContacts.owners.size];
 const before=counts();
 for(const j of [55,0,199,6,32,11]){
  stand.tiles.clear();
  const state=stand.activate(sites[j]);
  assert.equal(state.records.length,6);
  const trunk=state.records[0],stump=state.links[0].child;
  assert.notEqual(trunk,stump);
  assert.equal(trunk.sawn.bodies.size,2);
  close(kg(state.records),masses[j],.0001);
  const end=stump.regions[0].faces.find(f=>f.seams);
  close(end.points[0].y,.6+.001*j,1e-5);
  sleep(state);
  assert.deepEqual(counts(),before);
 }
 t.diagnostic(`240 trees, max ${max} live bodies, ${stand.parked.size} parked assemblies, ${(performance.now()-start).toFixed(0)} ms including six revisits`);
});

test('a tree falls under gravity, comes to rest and pages out without a sleep command',async t=>{
 const lib=exampleWorlds.find(w=>w.id==='wetland').create(null,2187);
 lib.world.instances=[];
 const sim=await StudioPhysics.create(lib,'world','arch');
 t.after(()=>sim.dispose());
 sim.shore=new ShoreCoupling(sim);
 sim.wind={speed:0,heading:0,turbulence:0};
 const x=-15,z=2;
 // A level platform removes continuing transport downhill or by waves.
 sim.world.createCollider(sim.R.ColliderDesc.cuboid(12,.2,12).setTranslation(x,5.8,z),sim.ground);
 const site={x,y:6,z,variant:12,id:'tree',size:.8,yaw:0};
 const {stand}=sim,state=stand.activate(site),r=state.records[0];
 assert.ok(cutSolid(sim,r,[strike(r,1,0,1000,.07)]));
 r.body.applyImpulse(V(6,0,0),true);
 for(let i=0;i<1440&&!stand.parked.has(site.id);i++)sim.step();
 const parked=stand.parked.get(site.id);
 assert.ok(parked&&sim.bodies.size===0);
 const top=parked.records.get(r.key);
 assert.ok(Math.abs(up.clone().applyQuaternion(top.q).y)<.1&&top.center.y<6.3);
 t.diagnostic(`Fell and parked after ${sim.time.toFixed(2)} simulated seconds`);
});

test('each blade and its fuel follow the fragment at its root in active and unloaded poses',async t=>{
 const sim=await wetland(t),{stand}=sim;
 const reeds=new WetlandReeds({beachDetail:{compactMidrange:true,distance:200},oceanView:{uniforms:{}},uniforms:{clipHeights:{value:{y:1}}}},'');
 t.after(()=>reeds.dispose());
 reeds.configure(stand.assets,stand.library.materials,[]);
 const state=pine(stand,'limbs'),r=state.records[1],p=state.site;
 assert.ok(cutSolid(sim,r,[strike(r,1.5,0)]));
 const [first,...others]=sim.paintedHinges.parts.get(r.key),lower=first.owner;
 assert.notEqual(lower,r);
 assert.equal(others.at(-1).owner,r);
 assert.ok(lower.field.sites.some(s=>s.mark===first.mark.id));
 assert.ok(!r.field.sites.some(s=>s.mark===first.mark.id));
 const q=V().copy(lower.body.translation()).add(V(1,0,0));
 lower.body.setTranslation(q,true);
 lower.matrix.setPosition(q);
 const check=()=>{
  const row=reeds.uploadPoses(sim,V()).get(p.id)+1;
  const table=reeds.poses.image.data[16*row+7]-1;
  const base=table*reeds.angles.image.width,rows=reeds.angles.image.data;
  assert.ok(table>row);
  assert.equal(rows[base+others.length],row);
  const moved=rows[base];
  assert.notEqual(moved,row);
  const reduced=reeds.sectionSources.get(p.id).reduced;
  const rowsAfter=reduced.layers.flat(),relative=moved-row+1;
  assert.ok(rowsAfter.some(e=>e.part===relative&&e.hinge===0));
  assert.ok(!rowsAfter.some(e=>e.part===1&&(e.hinge<0||e.hinge===0)));
  assert.ok(reduced.layers.every(layer=>layer.every(e=>e.part===layer[0].part)));
  close(reeds.poses.image.data[16*moved+12]-reeds.poses.image.data[16*row+12],1,1e-5);
 };
 check();sleep(state);
 assert.ok(stand.release(state));
 check();stand.activate(p);check();
 assert.equal(sim.paintedHinges.parts.get(r.key)[0].owner,stand.records.get(lower.key));
});

test('a partially excavated groove keeps its tip, work and free chip across unloading',async t=>{
 const sim=await wetland(t),{stand}=sim;
 const state=pine(stand,'groove'),trunk=state.records[0],mass=trunk.mass;
 assert.equal(cutSolid(sim,trunk,[strike(trunk,.9,0,12,.032)]),false);
 const {depth,kerf}=trunk.notches[0];
 assert.ok(depth>0&&kerf>0&&trunk.mass<mass);
 sleep(state);
 assert.ok(stand.release(state));
 const {direct}=new LightningHeat().survey(sim,state.site.x,state.site.z);
 const reload=stand.active.get(state.site.id),host=reload.records[0];
 assert.ok(direct&&reload.records.includes(direct.record));
 const chip=[...host.sawn.bodies].find(r=>r.offcut);
 assert.ok(chip.body.isValid());
 close(host.notches[0].depth,depth);close(host.notches[0].kerf,kerf);
 assert.ok(cutSolid(sim,host,[strike(host,.9,0)]));
 close(kg(host.sawn.bodies),mass,.001);
 assert.ok(host.jointBroken&&reload.links[0].child!==host);
});
