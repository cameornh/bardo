import test from 'node:test';
import assert from 'node:assert/strict';
import * as R from '@dimforge/rapier3d-compat';
import {seedLibrary} from '../src/asset-studio/model.js';
import {WindSand,SAND_SIDE as N,SAND_METRES as L} from '../src/asset-studio/wind-sand.js';
import {SandTerrain} from '../src/asset-studio/sand-terrain.js';
import {DuneContacts,LooseMatter} from '../src/asset-studio/loose-matter.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {barrierCell,stormRecord,initialRunup} from '../src/asset-studio/barrier-geology.js';
import {backshoreExtension} from '../src/asset-studio/coastal-morphology.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az} from '../src/asset-studio/coastal-climate.js';
import {worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {ShoreCoupling} from '../src/asset-studio/island-shore/coupling.js';
import {WindSea} from '../src/asset-studio/ocean.js';

test('overwash changes both eroded and buried supports without an edit or a wind step',async t=>{
 await R.init();
 const world=new R.World({x:0,y:-9.81,z:0});
 t.after(()=>world.free());
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const sand=new WindSand(land),groundMaterial=seedLibrary().materials.find(m=>m.id==='sand');
 const terrain=new SandTerrain(sand,groundMaterial),dunes=new DuneContacts();
 const origin=ax*land.x+az*land.z,{fan}=barrierCell(origin,land.coastProfile[3]);
 const crest=32+backshoreExtension(land.coastProfile,fan);
 const packets=[crest,crest+25].map(d=>{
  const [x,z]=worldAtShore(land,d,fan-origin);
  const position={x:Math.round(x*N/L)*L/N,z:Math.round(z*N/L)*L/N};
  position.y=terrain.height(position.x,position.z)+.05;
  const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(position.x,position.y,position.z));
  body.sleep();
  return {position,radius:.05,resting:true,body};
 });
 const sim={world,R,sand,groundMaterial,time:0,sandTerrain:terrain,ground:world.createRigidBody(R.RigidBodyDesc.fixed()),
  matter:{parts:new Map([[0,{capillary:true,packets}]]),beds:new Map()},bodies:new Map()};
 const update=()=>{sim.time+=.2;dunes.update(sim);};
 function measure(){
  return packets.map(({position:{x,z}})=>{
   const tile=dunes.tiles.get([Math.floor(x/L),Math.floor(z/L)].join(','));
   const ray=new R.Ray({x,y:8,z},{x:0,y:-1,z:0});
   const y=8-tile.castRay(ray,16,true);
   assert.ok(Math.abs(y-terrain.height(x,z))<1e-4,'collision surface follows the surveyed bed');
   return y;
  });
 }
 update();
 const before=measure();
 land.setBarrierRunup(stormRecord(initialRunup,1.8,.9));
 update();
 const after=measure();
 assert.ok(after[0]<before[0]-.02);
 assert.ok(after[1]>before[1]+.08);
 // Repeating a storm record must not replace the colliders.
 const samples=Array.from(dunes.tiles.values(),c=>c.bedSamples);
 land.setBarrierRunup(land.barrierRunup);
 update();
 let index=0;
 for(const tile of dunes.tiles.values())assert.equal(tile.bedSamples,samples[index++]);
 // An incoming or removed finer surface need not increment the wind grid.
 sand.aeolian={version:1,sample:()=>.125};
 update();
 assert.ok(Math.abs(measure()[0]-after[0]-.125)<1e-5);
 // Ordinary ripple updates are deferred on sleeping tiles until wake.
 for(const packet of packets)packet.body.wakeUp();
 sand.aeolian.version++;
 sand.aeolian.sample=()=>.0625;
 update();
 assert.ok(Math.abs(measure()[0]-after[0]-.0625)<1e-5);
 sand.aeolian=null;
 update();
 assert.deepEqual(measure(),after);
});

test('active pool columns track the same support through a storm and a fine bed restore',()=>{
 const land={barrierRevision:0,height(){return -.4-.08*this.barrierRevision;}};
 const sand=new WindSand(land),groundMaterial=seedLibrary().materials.find(m=>m.id==='sand');
 const sandTerrain=new SandTerrain(sand,groundMaterial),pondSea=new WindSea();
 const shore=new ShoreCoupling({sandTerrain,pondSea,groundMaterial,matter:new LooseMatter()});
 const {pools}=shore;
 pools.activate(0,0,.5);
 function check(){
  shore.step(1/24);
  const column=pools.get(0,0);
  assert.equal(column.bed,sandTerrain.height(0,0));
  assert.equal(pools.ground(0,0),column.bed);
  assert.ok(Math.abs(pools.volume()+pools.infiltration+pools.transit-pools.exchange-pools.initial)<1e-9);
 }
 check();
 land.barrierRevision++;
 check();
 sand.aeolian={version:1,sample:()=>.12,shelter(){}};
 check();
 sand.aeolian.version++;
 sand.aeolian.sample=()=>.05;
 check();
 sand.aeolian={version:2,sample:()=>.09,shelter(){}};
 check();
 sand.aeolian=null;
 check();
});
