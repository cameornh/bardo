import test from 'node:test';
import assert from 'node:assert/strict';
import {PhysicsPreparation} from '../src/asset-studio/physics-preparation.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';

test('the first interaction takes the prepared beach with its wind shapes and no elapsed steps',async()=>{
 const library=exampleWorlds.find(t=>t.id==='wetland').create(null,2187);
 let builds=0;
 const prep=new PhysicsPreparation(async()=>{
  builds++;
  return StudioPhysics.create(library,'world',null);
 });
 const load=prep.prepare();
 assert.equal(prep.building,true);
 assert.equal(prep.prepare(),load);
 const prepared=await load;
 assert.equal(prep.building,false);
 assert.equal(prep.ready,true);
 assert.equal(prep.prepare(),load);
 const sim=prep.take();
 try{
  assert.equal(sim,prepared);
  assert.equal(builds,1);
  assert.equal(prep.take(),null);
  prep.reset();
  assert.equal(sim.steps,0);
  assert.equal(sim.stand.windWorld.steps,0);
  assert.ok(sim.stand.windWorld.colliderCount>0);
  sim.advance(1/60);
  assert.equal(sim.steps,2);
 }finally{sim.dispose();}
});

test('a reset discards both idle and late worlds without replacing the latest build',async()=>{
 const jobs=[],disposed=[];
 const prep=new PhysicsPreparation(current=>new Promise(resolve=>{
  const id=jobs.length;
  jobs.push({current,finish:()=>resolve({dispose:()=>disposed.push(id)})});
 }));
 const old=prep.prepare();
 prep.reset();
 assert.equal(jobs[0].current(),false);
 const latest=prep.prepare();
 jobs[1].finish();
 await latest;
 jobs[0].finish();
 assert.equal(await old,null);
 assert.deepEqual(disposed,[0]);
 assert.equal(prep.ready,true);
 prep.reset();
 prep.reset();
 assert.deepEqual(disposed,[0,1]);
 assert.equal(prep.ready,false);
});

test('a failed preload can be retried and a stale failure cannot cancel that retry',async()=>{
 let fail;
 const prep=new PhysicsPreparation(()=>new Promise((resolve,reject)=>{fail=reject;}));
 const old=prep.prepare(),rejectOld=fail;
 prep.reset();
 const active=prep.prepare();
 rejectOld(Error('superseded'));
 assert.equal(await old,null);
 assert.equal(prep.building,true);
 fail(Error('shape'));
 await assert.rejects(active,/shape/);
 assert.equal(prep.building,false);
 const retry=prep.prepare();
 assert.notEqual(retry,active);
 prep.reset();
 fail(Error('closed'));
 assert.equal(await retry,null);
});
