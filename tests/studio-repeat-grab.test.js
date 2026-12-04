import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalPropsView} from '../src/asset-studio/coastal-props.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {liftGround,moveChunk,releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {grabBodies,dropBodies} from '../src/asset-studio/sphere-grip.js';
import {MatterView} from '../src/asset-studio/matter-view.js';

test('seabed picks move complete colonies and hardbottom and survive tile reload',()=>{
 const land=new Wetland(2187);
 const props=new CoastalPropsView({scene:new T.Scene(),uniforms:{}},'');
 props.land=land;
 for(const id of ['sea-sponge','limestone-ledge','sea-whip','pore-sponge']){
  const key=id==='pore-sponge'?'-6,-7':'-5,-4';
  const tile=props._loadTile(key,land,null);
  const item=tile.items.find(it=>it.materialId===id);
  assert.ok(item?.anchor,id);
  const group=item.anchor,parts=group.indices.map(i=>tile.ellipsoids[i]);
  assert.ok(parts.length);
  const hit=parts.map(e=>props.pick(new T.Ray(new T.Vector3(e.cx,e.cy+2,e.cz),new T.Vector3(0,-1,0)),null,true))
   .find(h=>h?.propGroup===group);
  assert.ok(hit,id);
  const point=hit.point;
  const old=parts.map(p=>p.cx);
  assert.ok(props.beginGrab(point,.01,hit.propGroup));
  if(group.substrate)assert.ok(!group.substrate.manual?.held);
  for(const child of tile.groups.filter(g=>g.substrate===group))assert.ok(child.manual?.held);
  props.moveGrab(point.clone().add(new T.Vector3(2,1,0)));
  for(const [i,p] of parts.entries())assert.ok(Math.abs(p.cx-old[i]-2)<1e-6);
  props.endGrab();
  for(let i=0;i<180;i++)props.stepDynamic(1/60,land);
  assert.ok(group.manual.sleeping);
  const x=parts[0].cx;
  props.tiles.clear();props.dynamicGroups.clear();
  const restored=props._loadTile(key,land,null);
  assert.ok(Math.abs(restored.ellipsoids[group.indices[0]].cx-x)<1e-6);
  props.tiles.clear();props.dynamicGroups.clear();props.settledEdits.clear();
 }
 props.dispose();
});

test('sleeping wet piles reuse surfaces and free the active parcel budget until grabbed again',async t=>{
 const lib=seedLibrary();lib.world.instances=[];lib.world.groundMaterialId='sand';lib.world.wind={speed:0,heading:0};
 lib.materials.find(m=>m.id==='sand').moisture=1;
 const sim=await StudioPhysics.create(lib,'world','arch'),bed=sim.sandTerrain;
 const view=new MatterView({scene:new T.Scene()},'');
 view.material=()=>new T.ShaderMaterial({uniforms:{parcelClouded:{},color:{value:new T.Color()},properties:{value:new T.Vector4()}}});
 t.after(()=>{view.reset();sim.dispose();});
 const step=n=>{for(let i=0;i<n;i++)sim.step();};
 for(const x of [0,3]){
  assert.ok(liftGround(sim,new T.Vector3(x,bed.height(x,2),2),.45));
  moveChunk(sim,new T.Vector3(x,1,0));step(40);releaseChunk(sim);step(110);
 }
 const piles=sim.matter.capillary.islands;
 assert.equal(piles.length,2);
 assert.ok(piles.every(i=>i.cached));
 assert.equal(sim.matter.activeCount,0);
 view.update(sim);
 const mesh=[...view.meshes.values()][0],version=mesh.geometry.attributes.position.version;
 step(10);view.update(sim);
 assert.equal(mesh.geometry.attributes.position.version,version);
 const p=piles[0].packets[0];
 assert.ok(grabBodies(sim,p.position.clone(),.26));
 sim.sphereGrip.target.y+=1;step(10);
 assert.ok(!p.island.cached);
 assert.ok(sim.matter.capillary.islands.includes(piles[1]));
 assert.ok(sim.matter.activeCount>0);
 dropBodies(sim);step(160);
 assert.equal(sim.matter.activeCount,0);
 const stable=sim.matter.capillary.islands[0];
 sim.matter.capillary.step(sim.matter.parts.values(),1/60,()=>-10);
 assert.ok(!stable.cached);
 assert.ok(!stable.packets[0].body.isSleeping());
});

test('calm water lets a supported scoop sleep and a strong current wakes it',async t=>{
 const lib=seedLibrary();
 lib.families=[];lib.world.wetlandSeed=2187;lib.world.instances=[];
 lib.world.groundMaterialId='sand';lib.world.wind={speed:0,heading:0};
 lib.materials.find(m=>m.id==='sand').moisture=1;
 const sim=await StudioPhysics.create(lib,'world','arch'),bed=sim.sandTerrain;
 t.after(()=>sim.dispose());
 const x=16;
 assert.ok(liftGround(sim,new T.Vector3(x,bed.height(x,2),2),.45));
 moveChunk(sim,new T.Vector3(x,bed.height(x,0)+1,0));
 for(let i=0;i<40;i++)sim.step();
 releaseChunk(sim);
 for(let i=0;i<220;i++)sim.step();
 const island=sim.matter.capillary.islands[0];
 assert.ok(island.cached);
 assert.ok(island.support.position.y<0);
 sim.pondSea.flow=()=>({x:6,y:0,z:0});
 sim.step();
 assert.ok(island.wash);
 assert.ok(island.packets.some(p=>!p.body.isSleeping()));
});
