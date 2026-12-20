import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3,Quaternion} from 'three';
import {cutCell,axes,piece} from '../src/asset-studio/island-shore/rock-shape.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary,stamp,transform} from '../src/asset-studio/model.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {cutRigid,cutFlexible} from '../src/asset-studio/island-shore/edge-contact.js';
import {sweepEdges,mineralEdges} from '../src/asset-studio/island-shore/cutting.js';
import {planeSurface} from '../src/asset-studio/section-view.js';

const V=(...v)=>new Vector3(...v);
const close=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`);
function pass(center,slope=.25,mass=1.7){
 const edge=x=>[{a:center.clone().add(V(x,slope*x,-.032)),b:center.clone().add(V(x,slope*x,.032)),normal:V(-1,0,0),sharp:.78}];
 return sweepEdges(edge(.26),edge(-.02),mass,1/24);
}

test('oblique trunk cut keeps the rooted stump and crown on opposite sides of the actual stroke',async()=>{
 const sim=await StudioPhysics.create(exampleWorlds.find(t=>t.id==='wetland').create(null,2187),'world');
 try{
  sim.shore={};
  const stand=sim.stand,pine=stand.activate({...stand.planted.values().next().value,variant:12,x:12,id:'test-pine'});
  const trunk=pine.records[0],kg=trunk.mass,center=V(0,1,0).applyMatrix4(trunk.matrix);
  assert.equal(cutRigid(sim,pass(center),center,.35),false);
  assert.ok(trunk.kerf>0&&trunk.mass<kg&&!trunk.jointBroken);
  const chip=[...trunk.sawn.bodies].find(r=>r.offcut);
  assert.ok(chip.body.isDynamic()&&chip.body.linvel().x>0);
  assert.ok(trunk.field.shapes.length>1&&planeSurface(chip).materials.length);
  const before=trunk.mass+chip.mass;
  close(kg,before,.001);
  for(let i=0;i<150;i++)if(cutRigid(sim,pass(center),center,.35))break;
  const stump=pine.links[0].child;
  assert.ok(trunk.jointBroken&&stump!==trunk);
  close(kg,[...trunk.sawn.bodies].reduce((sum,b)=>sum+b.mass,0),.001);
  assert.ok(trunk.body.collider(0).collisionGroups()&4);
  assert.notEqual(sim.reedContacts.owners.get(trunk.body.handle),sim.reedContacts.owners.get(stump.body.handle));
  for(const r of [trunk,stump]){
   const cap=r.field.shapes.flatMap(s=>s.faces).find(f=>f.neighbor==='slice'&&
    f.points.every(x=>Math.abs(x.clone().applyMatrix4(r.matrix).sub(center).dot(V(-.25,1,0)))<1e-5));
   for(const p of cap.points){
    const d=p.clone().applyMatrix4(r.matrix).sub(center);
    close(d.y,.25*d.x);
   }
   const skin=planeSurface(r);
   assert.ok(skin.materials.length>20&&skin.positions.every(Number.isFinite));
  }
  sim.shore=null;
  for(let i=0;i<10;i++)sim.step();
  assert.ok(stump.body.isValid()&&trunk.body.isValid());
 }finally{sim.shore=null;sim.dispose();}
});

test('an unjointed solid can be sliced again, conserving mass and translational momentum and transferring the grip',async()=>{
 const lib=seedLibrary(),asset=lib.assets[0];
 asset.parts[0].stamps=[stamp('box','add',[0,0,0],[.15,.15,.15],'wood',0)];
 lib.world.instances=[{id:'probe',assetId:asset.id,transform:{...transform(),position:[0,1,0]}}];
 const sim=await StudioPhysics.create(lib,'world',asset.id);
 try{
  sim.shore={};
  const r=[...sim.bodies.values()][0],kg=r.mass;
  r.body.setLinvel(V(.35,0,0),true);
  const item={body:r.body,record:r,local:V(0,.12,0),mass:kg};
  sim.sphereGrip={items:[item],mass:kg};
  assert.equal(cutRigid(sim,pass(V(0,1,.19),0,100),V(0,1,0),.4),false);
  for(const y of [1.035,.94]){
   const p=V(0,y,0);
   assert.ok(cutRigid(sim,pass(p,.14,100),p,.35));
  }
  const pieces=[...sim.bodies.values()];
  assert.equal(pieces.length,3);
  close(pieces.reduce((sum,b)=>sum+b.body.mass(),0),kg);
  close(pieces.reduce((sum,b)=>sum+b.body.mass()*b.body.linvel().x,0),kg*.35);
  assert.ok(item.body.isValid()&&item.body===item.record.body&&item.mass<kg);
  sim.sphereGrip=sim.shore=null;
  for(let i=0;i<6;i++)sim.step();
 }finally{sim.shore=null;sim.dispose();}
});

function sheet(x,lo,hi){
 const sim={shore:{},world:{gravity:{y:-9.81}}};
 const body=StudioPhysics.prototype.addFabric.call(sim,{positions:[0,0,0,1,0,0,1,0,1,0,0,1],
  triangles:[0,1,2,0,2,3],material:{density:1,yieldAngle:.05},pins:[0]});
 body.velocities.fill(.55);
 const edge=y=>[{a:V(x,y,lo),b:V(x,y,hi),normal:V(0,-1,0),sharp:.8}];
 cutFlexible(sim,sweepEdges(edge(.045),edge(-.045),1,1/24));
 close(body.mass.reduce((a,b)=>a+b),1);
 assert.ok(body.velocities.every(v=>Math.abs(v-.55)<1e-5));
 assert.equal(body.pinned[0],1);
 assert.equal(sim.fabrics.contacts.surfaces.get(body).faces.length,body.cutMesh.triangles.length/3);
 body.begin(1/120,{gravity:0});body.solve(1/120);
 assert.ok(body.positions.every(Number.isFinite));
 return body;
}
test('a full stroke through folded-sheet topology opens two independent lips between old nodes',()=>{
 const b=sheet(.39,-.2,1.2);
 assert.equal(b.count,10);
 for(const {a,b:j} of b.links){
  assert.ok((b.rest[3*a]-.39)*(b.rest[3*j]-.39)>-1e-6);
 }
});
test('a finite stroke inside one face has shared tips and leaves the outer edges connected',()=>{
 const b=sheet(.72,.15,.32);
 assert.equal(b.count,8);
 const cut=[...b.rest].filter((_,i)=>i>=12&&i%3===2);
 close(Math.min(...cut),.15);close(Math.max(...cut),.32);
 assert.ok(b.links.some(l=>l.a===0&&l.b===1));
});

test('a working ridge retains progress despite other facets and small variations between strokes',async()=>{
 const sim=await StudioPhysics.create(exampleWorlds.find(t=>t.id==='wetland').create(null,2187),'world');
 try{
  sim.shore={};
  const {stand}=sim;
  const pine=stand.activate({...stand.planted.values().next().value,variant:12,x:12,id:'test-pine'});
  const trunk=pine.records[0];
  const center=V(0,1,0).applyMatrix4(trunk.matrix);

  const cobble={cx:0,cy:0,cz:0,ax:.1,ay:0,az:0,bx:0,by:0,bz:.07,nx:0,ny:.05,nz:0};
  const {b}=cutCell(cobble,V(1,0,0),null,Infinity,V(0,0,1));
  const rock=piece(cobble,b,axes(cobble),V()),rot=new Quaternion();
  const edge=mineralEdges(rock,rot,V(),'pebble-quartz').sort((a,b)=>b.sharp-a.sharp)[0];
  rot.setFromUnitVectors(edge.normal,V(-1,0,0));
  const align=new Quaternion().setFromUnitVectors(edge.b.clone().sub(edge.a).normalize().applyQuaternion(rot),V(0,0,1));
  rot.premultiply(align);
  const offset=edge.a.clone().lerp(edge.b,.5).applyQuaternion(rot);
  const at=(x,y)=>mineralEdges(rock,rot,center.clone().sub(offset).add(V(x,y,0)),'pebble-quartz');
  let i=0;
  for(;i<120&&!trunk.jointBroken;i++){
   const y=.008*Math.sin(i);
   for(let j=0;j<8&&!trunk.jointBroken;j++){
    const x=.22-.025*j;
    cutRigid(sim,sweepEdges(at(x,y),at(x-.025,y),1.5,1/120),center,.37);
   }
  }
  assert.ok(trunk.jointBroken&&trunk.sawn.bodies.size>2&&i>1&&i<=45);
 }finally{sim.shore=null;sim.dispose();}
});

test('opposing loads break a previously sliced hull while translation alone leaves it whole',async()=>{
 const {recordLoad,beforeFractureStep,advanceFractures}=await import('../src/asset-studio/fracture.js');
 const lib=seedLibrary(),asset=lib.assets[0];
 asset.parts[0].stamps=[stamp('box','add',[0,0,0],[.075,.18,.075],'wood',0)];
 lib.world.instances=[{id:'load',assetId:asset.id,transform:{...transform(),position:[0,1,0]}}];
 const sim=await StudioPhysics.create(lib,'world',asset.id);
 try{
  sim.shore={};
  const r=[...sim.bodies.values()][0],kg=r.mass,p=V(0,1.05,0);
  assert.ok(cutRigid(sim,pass(p,0,100),p,.35));
  const part=[...r.sawn.bodies].sort((a,b)=>b.mass-a.mass)[0];
  const mid=V().copy(part.body.worldCom()),rise=V(0,.085,0);
  part.body.setLinvel(V(0,20,0),true);
  for(const [f,sign,count] of [[0,1,2],[-1e6,-1,2],[5,-1,2],[1e6,-1,3]]){
   beforeFractureStep(sim);
   recordLoad(part,V(0,f,0),mid.clone().add(rise));
   recordLoad(part,V(0,f*sign,0),mid.clone().sub(rise));
   advanceFractures(sim,1/120);
   assert.equal(r.sawn.bodies.size,count);
  }
  close(kg,[...r.sawn.bodies].reduce((sum,rec)=>sum+rec.mass,0),1e-4);
 }finally{sim.shore=null;sim.dispose();}
});

test('cuts respect custom face masks and children retain their original face identity',()=>{
 const sim={shore:{},world:{gravity:{y:-9.81}}};
 let enabled=true;
 const b=StudioPhysics.prototype.addFabric.call(sim,{positions:[0,0,0,1,0,0,1,0,1,0,0,1],
  triangles:[0,1,2,0,2,3],material:{density:1}},undefined,{faceEnabled:i=>!i&&enabled});
 const edge=y=>[{a:V(.42,y,-.2),b:V(.42,y,1.2),normal:V(0,-1,0),sharp:.9}];
 cutFlexible(sim,sweepEdges(edge(.05),edge(-.05),1,1/24));
 assert.deepEqual(b.cutMesh.parents,[0,0,0,1]);
 const surface=sim.fabrics.contacts.surfaces.get(b);
 assert.deepEqual(surface.faces.map((_,i)=>surface.faceEnabled(i)),[true,true,true,false]);
 enabled=false;
 assert.ok(surface.faces.every((_,i)=>!surface.faceEnabled(i)));
 close(b.mass.reduce((a,b)=>a+b),1);
});

test('two narrow cuts on the same plane spend work at separate positions',async()=>{
 const lib=seedLibrary(),asset=lib.assets[0];
 asset.parts[0].stamps=[stamp('box','add',[0,0,0],[.15,.15,.15],'wood',0)];
 lib.world.instances=[{id:'slots',assetId:asset.id,transform:{...transform(),position:[0,1,0]}}];
 const sim=await StudioPhysics.create(lib,'world',asset.id);
 try{
  sim.shore={};
  const r=[...sim.bodies.values()][0],mass=r.mass;
  for(const z of [-.08,.08]){
   const p=V(0,1,z);
   assert.equal(cutRigid(sim,pass(p,0,.0035),p,.35),false);
  }
  const chips=[...r.sawn.bodies].filter(b=>b.offcut);
  assert.equal(chips.length,2);
  const [left,right]=chips.map(c=>c.body.worldCom().z);
  assert.ok(left<-.04&&right>.04);
  close(mass,r.mass+chips[0].mass+chips[1].mass,1e-4);
 }finally{sim.shore=null;sim.dispose();}
});
