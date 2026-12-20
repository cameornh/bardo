import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import R from '@dimforge/rapier3d-compat';
import {boxFaces,clip,hullShape} from '../src/asset-studio/fracture-cells.js';
import {beforeRigidEdges,rigidContacts,resolveRigidEdges} from '../src/asset-studio/island-shore/rigid-edge-work.js';
import {advancePhysicalGrip} from '../src/asset-studio/physical-hand.js';
import {surfaceState} from '../src/asset-studio/material-reactions.js';
import {seedLibrary,stamp,transform} from '../src/asset-studio/model.js';
import {cutSolid} from '../src/asset-studio/island-shore/solid-cut.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {RodRigidContacts} from '../src/asset-studio/rod-rigid-contact.js';
import {collide} from '../src/asset-studio/island-shore/rigid-swash.js';
import {RockContacts} from '../src/asset-studio/island-shore/rock-contact.js';
import {spend} from '../src/asset-studio/island-shore/cutting.js';
import {RodWorld} from '../src/xpbd-rod.js';
import {gripReaction} from '../src/asset-studio/island-shore/grip-reaction.js';
import {closeSweeps,settle} from '../src/asset-studio/island-shore/work-balance.js';
import {cutFlexible} from '../src/asset-studio/island-shore/edge-contact.js';
import {edgeFrame,inTargetFrame,sampleTargets,stoneEndpoint,elementSweeps} from '../src/asset-studio/island-shore/edge-motion.js';

const V=(...a)=>new Vector3(...a);
const close=(a,b,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
function wedge(x,y){
 let faces=boxFaces({center:[x-.03,y,0],half:[.03,.03,.02]});
 for(const sign of [1,-1]){
  const n=V(.18,sign,0);
  faces=clip(faces,n.clone().normalize(),n.dot(V(x,y,0))/n.length(),'slice');
 }
 return faces;
}

// The lever is a rigid body with a pinned centre and a tip at radius L.
// I=mL² gives the edge the same normal effective mass as a free cart.
// A force at 2L supplies half the linear impulse at twice the travel.
function strike(t,drive,dt,options={}){
 const world=new R.World(V());
 t.after(()=>world.free());
 world.timestep=dt;
 const logs=[],shore={onContactBalance:e=>logs.push(e)};
 const sim={world,shore,bodies:new Map(),materialWorld:{palette:new Map([['stock',{cutEnergy:10000}]])}};
 const bar=world.createRigidBody(R.RigidBodyDesc.fixed().setTranslation(.05,0,0));
 world.createCollider(R.ColliderDesc.cuboid(.05,.1,.05).setFriction(0),bar);
 const L=drive==='lever'?.5:0;
 const blade=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(0,-L,0));
 const faces=wedge(0,L);
 const vertices=faces.flatMap(f=>f.points.flatMap(p=>[p.x,p.y-L,p.z]));
 world.createCollider(R.ColliderDesc.convexHull(new Float32Array(vertices)).setTranslation(0,L,0).setDensity(0).setFriction(0),blade);
 const m=2,speed=options.speed??1;
 blade.setAdditionalMassProperties(m,V(),V(1,1,L?m*L*L:1),new Quaternion(),true);
 blade.recomputeMassPropertiesFromColliders();
 const add=(body,shape)=>{
  const r={body,field:{shapes:[shape]},scale:V(1,1,1),cutFactory:()=>assert.fail(),cutAnchor:V()};
  sim.bodies.set(body.handle,r);return r;
 };
 const target=add(bar,{type:'box',center:[0,0,0],half:[.05,.1,.05],materialId:'stock'});
 const tool=add(blade,hullShape(faces,'stock'));
 const material={initialTemperature:290,heatCapacity:1200,meltingPoint:1200,boilingPoint:2300,
  latentHeat:10000,waterContent:0,moisture:0};
 const skin=surfaceState(material,'bar',V(),.002,.01),initial=skin.h;
 skin.local=V();
 target.field.sites=[skin];target.field.scale=1;
 if(options.blunt){
  // Occlude the blade's working ridge with a flush, rigid shoe.
  tool.field.shapes.push({type:'box',center:[-.01,0,0],half:[.01,.04,.04]});
  world.createCollider(R.ColliderDesc.cuboid(.01,.04,.04).setTranslation(-.01,0,0).setDensity(0),blade);
 }
 if(L){
  blade.lockTranslations(true,true);
  blade.applyImpulseAtPoint(V(m*speed/2,0,0),V(0,L,0),true);
 }else if(drive==='hand'){
  const item={body:blade,record:tool,mass:m,local:V(),offset:V()};
  sim.sphereGrip={mass:m,items:[item],loads:[],soft:[],bounded:true,forceLimit:1650,
   target:V(speed*(1+23*dt+155*dt*dt)/(155*dt),0,0)};
  advancePhysicalGrip(sim,dt);
 }else blade.setLinvel(V(speed,0,0),true);
 const step=beforeRigidEdges(sim);
 world.step();
 const pairs=rigidContacts(sim,step);
 resolveRigidEdges(sim,pairs,dt);
 const edge=x=>[{a:V(x,0,-.02),b:V(x,0,.02),normal:V(1,0,0),sharp:1}];
 const sweep=edgeFrame({...shore,edgePoses:new WeakMap()},{id:tool,inverse:1/m},edge(-.002),edge(.002),dt);
 return {logs,warming:skin.mass*(skin.h-initial),kerf:target.notches?.[0]?.kerf??0,repeat:inTargetFrame(sweep,target)};
}

test('one measured impact pays once, independent of drive and substep',async t=>{
 await R.init();
 let baseline;
 for(const dt of [1/120,1/240])for(const drive of ['free','hand','lever']){
  const {logs,kerf,repeat}=strike(t,drive,dt);
  assert.equal(logs.length,1);
  const e=logs[0];
  close(e.impulseA,-2,.002);
  close(e.impulseB,-e.impulseA);
  close(e.kineticBefore,1);
  close(e.kerfChange,kerf);
  close(kerf+e.kineticAfter+e.heat,1);
  close(e.residual,0);
  close(kerf,baseline??=kerf,.0002);
  assert.ok(kerf>.999);
  assert.equal(repeat.length,0,'a later sweep cannot spend the solved impact again');
 }
 assert.equal(strike(t,'free',1/120,{speed:0}).kerf,0);
 assert.equal(strike(t,'free',1/120,{speed:-1}).kerf,0);
 const shoe=strike(t,'free',1/120,{blunt:true});
 assert.equal(shoe.kerf,0);
 const thermal=shoe.logs.reduce((sum,e)=>sum+e.heat,0);
 assert.ok(thermal>.95&&thermal<=1);
 close(shoe.warming+shoe.logs.reduce((sum,e)=>sum+e.bath,0),thermal);
 close(shoe.warming,.5*thermal);
});
function flex(type,dt,common=false){
 const events=[],sim={world:{gravity:{y:0}}};
 const shore=sim.shore={sim,props:{dynamicGroups:new Map()},onContactBalance:e=>events.push(e)};
 const rodWorld=new RodWorld();
 sim.paintedHinges={rodWorld};
 const rod=type==='rod'?rodWorld.add({points:[[-.1,0,0],[.1,0,0]],lineDensity:1,radius:.002}):null;
 const sheet=rod?null:StudioPhysics.prototype.addFabric.call(sim,{
  positions:[-.1,0,-.1,.1,0,-.1,.1,0,.1,-.1,0,.1],triangles:[0,1,2,0,2,3],
  material:{density:5,cutEnergy:100,thickness:.0006}});
 const body=rod??sheet;
 const velocity=i=>rod?rod.vel[i]:V().fromArray(sheet.velocities,3*i);
 const momentum=()=>Array.from(body.mass,(m,i)=>m*velocity(i).y).reduce((a,b)=>a+b);
 const kinetic=()=>Array.from(body.mass,(m,i)=>.5*m*velocity(i).lengthSq()).reduce((a,b)=>a+b);
 sampleTargets(shore);
 if(rod){
  for(const p of rod.p)p.y+=dt;
  for(const v of rod.vel)v.y=1;
 }else{
  for(let k=1;k<sheet.positions.length;k+=3){sheet.positions[k]+=dt;sheet.velocities[k]=1;}
 }
 assert.equal(sampleTargets(shore).moving.length,1);
 // Unequal endpoint weights also exercise the kinetic loss at the new tips.
 const x=rod?-.03:0;
 const edge=y=>[{a:V(x,y,-.12),b:V(x,y,.12),normal:V(0,-1,0),sharp:1}];
 const current=edge(dt*.5);
 const source={id:{},inverse:0,endpoint:()=>({speed:common?-1:0,inverse:0,push(){}})};
 const sweeps=edgeFrame(shore,source,common?edge(-dt*.5):current,current,dt);
 const start=kinetic(),initial=momentum();
 cutFlexible(sim,sweeps);closeSweeps(shore);
 const cut=rod?rod.edges.some(e=>e.cut):sheet.broken>0;
 if(common){
  assert.ok(!cut);close(kinetic(),start);assert.equal(events.length,0);
  return;
 }
 assert.ok(cut);
 assert.equal(events.length,1);
 const [e]=events;
 close(e.residual,0);
 close(momentum(),initial-e.impulseB);
 close(start-kinetic(),e.separation+e.heat,1e-8);
 assert.ok(e.remeshLoss>0);
 return e;
}

for(const type of ['rod','sheet'])test('a moving '+type+' pays with local momentum at a stationary edge',()=>{
 const a=flex(type,1/24),b=flex(type,1/48);
 close(a.separation,b.separation);close(a.impulseB,b.impulseB);
 flex(type,1/24,true);
});

test('two grip reactions store finite work, hold it without further input and return it on unloading',()=>{
 const left={grip:{mass:1,forceLimit:50,carrier:{position:V()},target:V()}};
 const right={grip:{mass:1,forceLimit:50,carrier:{position:V(.1,0,0)},target:V(.3,0,0)}};
 for(const dt of [1/24,1/48]){
  const span={a:left,b:right,length:.1},events=[],shore={onContactBalance:e=>events.push(e)};
  right.grip.target.x=.3;
  for(let i=0;i<100;i++)settle(shore,gripReaction(span,V(1,0,0),dt));
  const held=events.at(-1);
  close(held.impulseB/dt,50);close(held.elasticAfter,.5*50**2/2400);
  assert.ok(events[0].impulseB/dt<50);
  close(held.input,0);close(held.heat,0);
  right.grip.target.x=.1;
  for(let i=0;i<100;i++)settle(shore,gripReaction(span,V(1,0,0),dt));
  close(events.at(-1).elasticAfter,0);
  for(const e of events)close(e.residual,0);
 }
});

test('a finite groove pays for separation and both recoil velocities from one strike',async t=>{
 const lib=seedLibrary(),asset=lib.assets[0];
 asset.parts[0].stamps=[stamp('box','add',[0,0,0],[.15,.15,.15],'wood',0)];
 lib.world.instances=[{id:'bar',assetId:asset.id,transform:{...transform(),position:[0,1,0]}}];
 const sim=await StudioPhysics.create(lib,'world',asset.id);
 t.after(()=>{sim.shore=null;sim.dispose();});
 const events=[],shore=sim.shore={edgePoses:new WeakMap(),onContactBalance:e=>events.push(e)};
 const r=[...sim.bodies.values()][0],mass=r.body.mass();
 sim.materialWorld.palette.get('wood').cutEnergy=2000;
 const v=V(-4,0,0);
 const source={id:{},inverse:.5,endpoint:(p,n)=>({speed:v.dot(n),inverse:.5,push:j=>v.addScaledVector(n,.5*j)})};
 const edge=x=>[{a:V(x,1,-.032),b:V(x,1,.032),normal:V(-1,0,0),angle:.35,sharp:1}];
 const sweep=edgeFrame(shore,source,edge(.18),edge(.08),.025);
 cutSolid(sim,r,inTargetFrame(sweep,r));
 closeSweeps(shore);
 const [event]=events;
 const pieces=[...sim.bodies.values()],chip=pieces.find(r=>r.offcut);
 assert.ok(chip&&event.separation>0&&event.ejection>0);
 close(chip.mass,event.chipMass);
 close(mass,chip.mass+r.mass);
 close(event.residual,0);
 const momentum=v.clone().multiplyScalar(2);
 let kinetic=v.lengthSq();
 for(const {body:b} of pieces){
  const linear=V().copy(b.linvel()),spin=V().copy(b.angvel()),I=b.effectiveAngularInertia();
  momentum.addScaledVector(linear,b.mass());
  kinetic+=.5*(b.mass()*linear.lengthSq()+spin.dot(V(
   I.m11*spin.x+I.m12*spin.y+I.m13*spin.z,
   I.m12*spin.x+I.m22*spin.y+I.m23*spin.z,
   I.m13*spin.x+I.m23*spin.y+I.m33*spin.z)));
 }
 close(momentum.distanceTo(V(-8,0,0)),0);
 close(16-kinetic,event.kerfChange+event.separation+event.heat);
});

test('a held ridge cannot buy a cut with distance after its carrier has stopped',()=>{
 const velocity=V(),grip={mass:2,carrier:{velocity}};
 const stone={held:true,invMass:.5,carrier:{handles:new Set([{grip}])}};
 const edge=x=>[{a:V(x,0,-.02),b:V(x,0,.02),normal:V(1,0,0),sharp:1}];
 const source={id:stone,inverse:.5,endpoint:(p,n,speed)=>stoneEndpoint(stone,V(),p,n,speed)};
 const events=[],shore={onContactBalance:e=>events.push(e)};
 const stroke=()=>edgeFrame(shore,source,edge(-.08),edge(.08),1/24)[0];
 close(spend(stroke(),10,V()),0);
 velocity.x=1;
 close(spend(stroke(),10,V()),1);
 close(velocity.x,0);
 close(spend(stroke(),10,V()),0);
 closeSweeps(shore);
 assert.equal(events.length,1);
 close(events[0].residual,0);
});

test('only the loss in the rod contact is available to the following cut',async t=>{
 await R.init();
 const world=new R.World(V());
 t.after(()=>world.free());
 const body=world.createRigidBody(R.RigidBodyDesc.fixed());
 const collider=world.createCollider(R.ColliderDesc.cuboid(.03,.03,.03),body);
 const record={body},events=[];
 const sim={world,R,paintedHinges:{rodWorld:new RodWorld()}};
 const shore=sim.shore={sim,props:{dynamicGroups:new Map()},onContactBalance:e=>events.push(e),
  edgeBodies:new Map([[body.handle,{planar:true,r:record}]])};
 const rod=sim.paintedHinges.rodWorld.add({points:[[-.1,0,0],[.1,0,0]],lineDensity:1,radius:.002});
 const h=1/120;
 for(const p of rod.prev)p.y-=h;
 const solver=new RodRigidContacts(sim);
 const hit={distance:-h/2,normal1:V(0,-1,0),point1:V(),point2:V()};
 solver.resolve(hit,{body,collider,mass:null},rod,0,.5,h);
 const speed=(rod.p[0].y-rod.prev[0].y)/h;
 close(speed,.5);
 const available=.5*.2*(1-speed**2);
 const book=shore.rodImpacts.get(body).get(rod.edges[0]);
 close(book.remaining,available);
 sampleTargets(shore);
 const source={id:record,inverse:0,endpoint:()=>assert.fail('second impulse')};
 const edge=y=>[{a:V(0,y,-.02),b:V(0,y,.02),normal:V(0,-1,0),sharp:1}];
 const swing=edgeFrame(shore,source,edge(.02),edge(-.02),1/24);
 const contact=()=>elementSweeps(swing,rod,[0,1],rod.p,rod.edges[0])[0];
 close(spend(contact(),1,V()),available);
 close(spend(contact(),1,V()),0);
 closeSweeps(shore);
 close(events[0].separation,available);
 close(events[0].residual,0);
 assert.equal(shore.rodImpacts.size,0);
});
test('an oblique mineral impact that sheds no mass partitions actual loss between sparks and heat',()=>{
 const events=[];
 const rocks=new RockContacts({sim:{},sea:{height:()=>-1},onContactBalance:e=>events.push(e)});
 const body=(px,vx)=>({id:px,px,vx,py:0,pz:0,vy:0,vz:0,wx:0,wy:0,wz:0,lift:1,floor:0,
   thickness:.1,radius:.1,invMass:1,stone:'pebble-quartz'});
 const a=body(0,5),b=body(.199,0);
 const kinetic=()=>[a,b].reduce((s,b)=>s+.5*(b.vx**2+b.vz**2+.4*b.radius**2*b.wy**2),0);
 a.vz=1.5;
 const initial=kinetic();
 rocks.begin(1/24);collide(a,b,rocks);rocks.finish();
 const [e]=events;
 assert.equal(events.length,1);
 close(e.residual,0);
 assert.ok(e.emitted>0&&e.heat>0);
 close(e.emitted,rocks.sparks.emittedJ);
 close(e.heat+e.emitted,initial-kinetic());
 close(e.chipMass,0);
});
