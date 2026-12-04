import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {seedLibrary} from '../src/asset-studio/model.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {liftGround,releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {grabBodies,dropBodies} from '../src/asset-studio/sphere-grip.js';
import {SettledEdits} from '../src/asset-studio/settled-edits.js';

test('displaced objects follow their destination across tile boundaries',()=>{
 const edits=new SettledEdits();
 for(let i=0;i<1000;i++)edits.set(i,{x:i*16,z:0});
 edits.set(10,{x:-.1,z:-.1});
 assert.ok(!new Map(edits.nearby(160,0,1)).has(10));
 assert.ok(new Map(edits.nearby(0,0,1)).has(10));
 edits.delete(10);
 assert.equal(edits.buckets.size,999);
 edits.clear();
 assert.equal(edits.buckets.size,0);
});

test('repeated Shell Island edits exceed the live grain budget and remain grabbable',async t=>{
 const lib=seedLibrary();
 lib.families=[];lib.world.wetlandSeed=2187;lib.world.instances=[];
 lib.world.groundMaterialId='sand';lib.world.wind={speed:5,heading:0};
 lib.materials.find(m=>m.id==='sand').moisture=0;
 const sim=await StudioPhysics.create(lib,'world','arch'),bed=sim.sandTerrain;
 t.after(()=>sim.dispose());
 for(let i=0;i<96;i++){
  const x=(i%12-6)*2,z=4+Math.floor(i/12)*2;
  assert.ok(liftGround(sim,new Vector3(x,bed.height(x,z),z),.45));
  const to=new Vector3(x,bed.height(x,z-1)+.55,z-1);
  if(sim.heldDeposit)for(const p of sim.heldDeposit.packets){
   p.position.copy(to).add(p.gripOffset);p.body.setTranslation(p.position,true);
  }else sim.heldChunk.body.setTranslation(to,true);
  releaseChunk(sim);
  if(i%6===5)for(let j=0;j<60;j++)sim.step();
 }
 for(let i=0;i<180;i++)sim.step();
 const parked=[...sim.matter.parts.values()].flatMap(g=>g.packets).filter(p=>p.resting&&!p.body);
 assert.ok(parked.length>768);
 assert.ok(sim.matter.activeCount<100);
 const p=parked[0],start=p.position.clone();
 assert.ok(grabBodies(sim,start.clone(),.35));
 sim.sphereGrip.target.y+=1;
 for(let i=0;i<20;i++)sim.step();
 assert.ok(p.position.y>start.y+.1);
 assert.ok(parked.at(-1).resting);
 dropBodies(sim);
});
