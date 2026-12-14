import test from 'node:test';
import assert from 'node:assert/strict';
import {Deformable} from '../src/deformable.js';
import {createFabricBody} from '../src/fabric-mesh.js';
import {FabricTest,FabricPatch} from '../src/fabric.js';
import {FabricContacts} from '../src/fabric-contact.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {runTrial,setupTrial} from './nedo-benchmark.js';

const face=[0,1,2],base=[[-1,0,-1],[1,0,-1],[0,0,1]];
const tag=[[0,0,-.1],[.05,0,-.1],[0,0,.1]];
function mesh(points,{height=0,pin=false,mass=1}={}) {
  const body=new Deformable(points.length);
  points.forEach(([x,y,z],i)=>body.node(i,[x,height+y,z],mass,pin));
  body.previous.set(body.positions);
  return body;
}

test('swept layers catch fast approach on either side of a rotated, reversed triangle',()=>{
  for(const sign of [-1,1]) for(const order of [face,[2,1,0]]) {
    const floor=mesh(base,{pin:true}), moving=mesh(tag,{height:.1*sign});
    for(let i=1;i<moving.positions.length;i+=3) moving.positions[i]-=.2*sign;
    const rotate=p=>{for(let i=0;i<p.length;i+=3){const x=p[i];p[i]=-p[i+1];p[i+1]=x;}};
    for(const b of [floor,moving]) {rotate(b.positions);rotate(b.previous);}
    const contacts=new FabricContacts();contacts.add(floor,order);contacts.add(moving,face);
    contacts.solve();
    for(let i=0;i<moving.positions.length;i+=3) assert.ok(-moving.positions[i]*sign>=.00199);
    assert.deepEqual(floor.positions,floor.previous);
  }
});

test('edge contacts arrest a crossing with all six vertices outside the opposing face',()=>{
  const fixed=mesh([[-1,0,0],[1,0,0],[-1,0,.04]],{pin:true});
  const strip=mesh([[0,0,-1],[0,0,1],[.04,0,-1]],{height:.04});
  const contacts=new FabricContacts();contacts.add(fixed,face);contacts.add(strip,face);
  for(let i=1;i<strip.positions.length;i+=3) strip.positions[i]=-.04;
  for(let i=0;i<6;i++) contacts.solve();
  // Both edges that straddle z=0 must remain on their original side there.
  assert.ok((strip.positions[1]+strip.positions[4])/2>=.0019);
  assert.ok((strip.positions[7]+strip.positions[4])/2>=.0019);
});

test('contact transfers equal and opposite corrections between unequal masses and releases on separation',()=>{
  const lower=mesh(base,{mass:3}),upper=mesh(tag,{mass:1,height:.001});
  const sum=()=>[lower,upper].reduce((s,b)=>s+b.positions.reduce((q,v,i)=>q+(i%3===1?v*b.mass[(i-1)/3]:0),0),0);
  const before=sum(),contacts=new FabricContacts();contacts.add(lower,face);contacts.add(upper,face);contacts.solve();
  assert.ok(lower.positions[1]<0 && upper.positions[1]>.001);
  assert.ok(Math.abs(sum()-before)<1e-7);
  for(let i=1;i<upper.positions.length;i+=3) upper.positions[i]+=.1;
  const detached=upper.positions.slice();
  contacts.solve();assert.deepEqual(upper.positions,detached);
});

test('self-contact covers disconnected triangles of a single mesh, and a torn face leaves an opening',()=>{
  const body=mesh([...base,...tag.map(([x,y,z])=>[x,.001,z])]);
  body.inverseMass.fill(0,0,3);
  const contact=new FabricContacts();let intact=true;
  contact.add(body,[0,1,2,3,4,5],i=>i!==0 || intact);
  contact.solve();assert.ok(body.positions[10]>=.00199);
  intact=false;body.positions.set(body.rest);body.previous.set(body.positions);
  contact.solve();assert.deepEqual(body.positions,body.rest);
  assert.throws(()=>contact.add(body,[0,1,28]),/triangle/);
  contact.remove(body);assert.equal(contact.surfaces.size,0);
});

test('an object moving around the edge does not collide with the infinite plane outside it',()=>{
  const lower=mesh(base,{pin:true}),upper=mesh(tag,{height:.1});
  for(let i=0;i<upper.count;i++){upper.previous[3*i]+=4;upper.positions[3*i+1]=-.1;}
  const end=upper.positions.slice(),world=new FabricContacts();world.add(lower,face);world.add(upper,face);
  world.solve();assert.deepEqual(upper.positions,end);
});

test('dense hash grid includes large swept features and suppresses duplicate pairs',()=>{
  const world=new FabricContacts(),lower=mesh(base,{pin:true}),upper=mesh(tag,{height:.1});
  world.add(lower,face);world.add(upper,face);
  for(let i=0;i<80;i++) {
    const distant=mesh(tag.map(([x,y,z])=>[x+i+10,y,z]),{pin:true}); world.add(distant,face);
  }
  for(let i=1;i<upper.positions.length;i+=3) upper.positions[i]=-.1;
  world.solve();
  assert.ok(world.grid);assert.ok(upper.positions[1]>=.00199);
});

test('both matched sheet budgets keep pins fixed and avoid sampled layer crossings',async()=>{
  for(const budget of ['reference','reduced']) {
    const r=await runTrial('Layered fabric','xpbd-layer',{budget});
    assert.equal(r.intersections,0);assert.equal(r.pinError,0);
    assert.ok(r.penetration<.001);assert.ok(r.maxStretch<.2);
  }
  for(const name of ['String','Hair guides']) {
    const original=await runTrial(name,'xpbd',{budget:'reduced'}),layers=await runTrial(name,'xpbd-layer',{budget:'reduced'});
    assert.deepEqual(layers.last,original.last);
  }
});

test('live physics advances the same registered fabric without drawing, and detaching stops it',async()=>{
  const library=seedLibrary();library.world.instances=[];
  const physics=await StudioPhysics.create(library,'world');
  const trial=await setupTrial('Layered fabric','xpbd-layer',null,'reduced');
  const reference=await setupTrial('Layered fabric','xpbd-layer',null,'reduced');
  try {
    const descriptor={positions:Float32Array.of(0,2,0, .1,2,0, 0,2,.1),triangles:face,material:{density:.4}};
    const authored=physics.addFabric(descriptor);physics.advance(1/60);
    assert.ok(authored.positions[1]<2);physics.removeFabric(authored);
    const live=trial.attachToBeach(physics);
    physics.step();assert.equal(live.completed(),0);
    physics.step();reference.step(0);assert.equal(live.completed(),1);
    for(let i=1;i<36;i++){physics.advance(1/60);reference.step(i);}
    assert.deepEqual(trial.read(),reference.read());
    const pose=trial.read();live.detach();
    physics.advance(1/60);assert.deepEqual(trial.read(),pose);assert.equal(physics.fabrics,null);
  } finally {physics.dispose();}
});

test('a newly formed sheet preserves total mass, its deformed pose, velocity and anchors',()=>{
  const positions=Float32Array.of(0,0,0, 1,0,0, 1,0,1, 0,0,1);
  const source={positions,triangles:[0,1,2,0,2,3],pins:[1],material:{density:.7},
    initialPositions:positions.map((v,i)=>v+.1*i),initialVelocities:positions.map((_,i)=>i/10)};
  const body=createFabricBody(source);
  assert.ok(Math.abs(body.mass.reduce((a,b)=>a+b)-.7)<1e-6);
  assert.equal(body.inverseMass[1],0);
  assert.deepEqual(body.rest,positions);assert.deepEqual(body.previous,source.initialPositions);
  assert.deepEqual(body.positions,source.initialPositions);assert.deepEqual(body.velocities,source.initialVelocities);
  assert.throws(()=>createFabricBody({...source,triangles:[0,0,2]}),/area/);
});

test('existing fabric swatches register their live faces, including holes left by tears',()=>{
  const scene=new FabricTest();
  const patch=new FabricPatch(0,undefined,{cols:2,rows:2});
  scene.patches=[patch];scene.enabled=scene.layerContact=true;
  scene.step(1/60,null);
  const surface=scene.layerWorld.contacts.surfaces.get(patch);
  assert.equal(surface.faces.length,8);assert.ok(surface.faceEnabled(0));
  patch.breakLink(patch.links[patch.cells[0].edges[0]]);
  assert.equal(surface.faceEnabled(0),false);assert.equal(surface.faceEnabled(1),false);
  scene.resetPatch(0);assert.equal(scene.layerWorld,null);
});

test('slowly approaching sheets enter the buffered candidate list before touching',()=>{
  const floor=mesh(base,{pin:true}), drop=mesh(tag,{height:.33});
  const world=new FabricContacts();world.add(floor,face);world.add(drop,face);
  for(let i=0;i<100;i++) {
    drop.previous.set(drop.positions);
    for(let j=1;j<drop.positions.length;j+=3) drop.positions[j]-=.005;
    world.solve();
    for(let j=1;j<drop.positions.length;j+=3) assert.ok(drop.positions[j]>=.00199);
  }
  assert.ok(drop.positions[1]<.00201);
  world.remove(floor);world.remove(drop);
  assert.equal(world.active.length+world.candidates.length+world.pairs.length,0);
});
