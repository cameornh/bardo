import test from 'node:test';
import assert from 'node:assert/strict';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {bindShelterSurvey,ShelterGeometry} from '../src/asset-studio/shelter-geometry.js';
import {createHabitat} from '../src/asset-studio/wildlife-habitat.js';

const dt=.05,land={height:()=>0};
const animal=(x=0,z=0)=>({x,y:1,z,vx:0,vy:0,vz:0,len:.1,width:.1,height:.1,emerged:true,alive:true});
const pebble=(x=0,z=0)=>({px:x-.5,pz:z,lift:.98,floor:0,radius:.02,thickness:.04,
 vx:20,vy:0,vz:0,invMass:10,awake:true,speed:20});

function fixture(agents,shared=true){
 const sim={agents,sectorRecords:new Map()},runner={root:{sim},graph:{},receivedTicks:0};
 const physics={islandClock:{decisions:shared?runner:null}};
 const props={land,view:{activePhysics:physics,garden:{fauna:{sim}}}};
 sim.beforeWorldEdit=()=>{runner.graph=null;sim.beforeWorldEdit=null;};
 const survey=(s,h=dt)=>{
  const world=animalContacts(props,null,h,null,[s]);
  world.index();
  return world;
 };
 return {survey,sim,runner,physics,props};
}

test('a published roster includes a target swept into range and preserves exact recoil and misses',()=>{
 function launch(shared,offset,scale,update){
  const a=animal(0,.25+offset);
  a.vz=-10;a.sizeScale=scale;
  const {survey,sim}=fixture([a],shared);
  const s=pebble(),px=s.vx/s.invMass,pz=animalMass(a)*a.vz;
  survey(s);
  const contacts=survey(s);
  assert.equal(!!contacts.reused,shared);
  let edits=0;
  const sync=sim.beforeWorldEdit;
  sim.beforeWorldEdit=()=>{edits++;sync();a.z+=update;};
  const remaining=contacts.sweep(s,dt);
  assert.ok(Math.abs(a.vz*animalMass(a)+s.vz/s.invMass-pz)<1e-11);
  assert.ok(Math.abs(a.vx*animalMass(a)+s.vx/s.invMass-px)<1e-11);
  return {a,s,edits,remaining};
 }
 for(const scale of [.5,1,2])for(const [offset,update] of [[0,0],[.3,0],[0,.5]]){
  const result=launch(true,offset,scale,update);
  assert.deepEqual(result,launch(false,offset,scale,update));
  assert.equal(result.edits,offset?0:1);
  assert.equal(!!result.a.recoil,!offset&&!update);
 }
});

test('coverage, interval, publication, recoil and worker replacement bound roster reuse',()=>{
 const near=animal(),far=animal(31,2);
 const {survey,runner,sim}=fixture([near,far]);
 const s=pebble(),distant=pebble(31,2);
 const first=survey(s);
 assert.equal(first.all.length,1);
 assert.equal(survey(s).reused,true);
 assert.equal(survey(s,dt*2).reused,false);
 const second=survey(distant);
 assert.equal(second.reused,false);
 assert.equal(second.find(distant,dt,0).body.a,far);
 // A rebound or newly awakened body exits the initial swept footprint.
 assert.equal(second.find(s,dt,0).body.a,near);
 assert.equal(second.all.length,2);
 assert.equal(survey(s).reused,true);
 near.z=10;far.x=far.z=0;runner.receivedTicks++;
 const fresh=survey(s);
 assert.equal(fresh.reused,false);
 assert.equal(fresh.find(s,dt,0).body.a,far);
 runner.graph={};runner.receivedTicks=0;
 assert.equal(survey(s).reused,false);
 survey(s).sweep(s,dt);
 assert.ok(far.recoil);
 assert.equal(runner.graph,null);
 assert.equal(survey(s).reused,false);
 sim.agents=[animal()];
 assert.equal(survey(pebble()).all[0].a,sim.agents[0]);
});

test('bed edits and site occupancy stay live between animal publications',()=>{
 const {survey,sim,physics,props}=fixture([]);
 const bee={...animal(),kind:'bees',present:false};
 sim.sectorRecords.set('field',{callSites:[bee]});
 const s=pebble();
 const site={x:0,z:0,baseH:1,reach:.2,r:.1,mass:2,fixed:true,parts:[]};
 physics.shore={bedBodies:new Map([['s',site]])};
 props.dynamicGroups=new Map();props.settledEdits=new Map();
 const cold=survey(s);
 assert.equal(cold.all.length,2);
 assert.equal(cold.find(s,dt,0).body,null);
 props.settledEdits.set('s',{spent:true});bee.present=true;
 const hot=survey(s);
 assert.ok(hot.reused);
 assert.equal(hot.all.length,1);
 assert.equal(hot.find(s,dt,0).body.a,bee);
});

test('a second throw can meet a recoiling target after it leaves its original cells',()=>{
 function run(shared){
  const a=animal(1.65),m=animalMass(a),{survey}=fixture([a],shared);
  const s={...pebble(1.65),vx:100,speed:100,invMass:.5};
  survey(s);
  const contacts=survey(s);
  contacts.sweep(s,dt);
  const v=a.vx;
  assert.ok(v>40);
  // The target now sweeps through the next cell. Hit it head-on with
  // a second body whose own path never enters the old centre cell.
  const b={...pebble(6.5),vx:-30};
  contacts.sweep(b,dt);
  assert.ok(a.vx<v&&b.vx>-30);
  assert.ok(Math.abs(m*a.vx+s.vx/s.invMass+b.vx/b.invMass-197)<1e-10);
  return {a,s,b};
 }
 assert.deepEqual(run(true),run(false));
});

const terrain=(seed=2187,runup=1.65,climate,material,planting)=>createHabitat(seed,climate,material,planting,1,runup).land;
function cover(land,survey,edits){
 if(survey)bindShelterSurvey(land,survey);
 const geo=new ShelterGeometry();
 geo.bind(land,0,edits);
 return geo;
}
const sample=rows=>rows.map(({key,x,y,z,r,kind,shape,house})=>
 [key,x,y,z,r,kind,shape?.height(x,z),shape?.height(x,z,true),house?.len]);

test('only generated support geometry survives a new decision world, with current edits and floor',()=>{
 const survey={},base=terrain(),a=cover(base,survey);
 const first=a.tile(0,-3),before=sample(first);
 const wood=first.find(p=>p.kind==='wood'),shell=first.find(p=>p.house);
 assert.ok(wood&&shell);
 const probe=first.find(p=>p.datum!=null);
 probe.shift=42;probe.sample={};
 shell.house.len=7;
 const second=terrain(),changes=new Map([[wood.key,[]]]);
 const b=cover(second,survey,changes),hot=b.tile(0,-3);
 assert.deepEqual(sample(hot),before);
 assert.equal(hot[first.indexOf(wood)].shape,wood.shape);
 assert.equal(hot[first.indexOf(probe)].shift,undefined);
 const query=()=>b.nearby(wood.x,wood.z,.01).some(p=>p.key===wood.key);
 assert.equal(query(),false);
 changes.clear();
 assert.ok(query());
 // Explicitly supplied geometry must win and cannot poison a later import.
 const supplied=new Map([['0,-3',{groups:[],ellipsoids:[]}]]);
 assert.deepEqual(cover(terrain(),survey).tile(0,-3,supplied),[]);
 assert.deepEqual(sample(cover(terrain(),survey).tile(0,-3)),before);
 second.setBarrierRunup(2.1);
 b.bind(second,0);
 assert.deepEqual(sample(b.tile(0,-3)),sample(cover(terrain(2187,2.1)).tile(0,-3)));
 assert.notEqual(b.tile(0,-3)[first.indexOf(wood)]?.shape,wood.shape);
});

test('a changed underlying world invalidates the bounded shelter survey',()=>{
 const survey={};
 let before;
 for(const land of [terrain(),terrain(2191),terrain(2191,2),terrain(2191,2,{seaLevelOffset:.42}),
  terrain(2191,2,{seaLevelOffset:.42},{porosity:.35}),terrain(2191,2,{seaLevelOffset:.42},{porosity:.35},{regionalPalms:true})]){
  const geo=cover(land,survey);
  assert.notEqual(survey.tiles,before);
  assert.equal(survey.tiles.size,0);
  const warm=geo.tile(0,-3);
  assert.equal(survey.tiles.size,1);
  assert.deepEqual(sample(warm),sample(cover(land).tile(0,-3)));
  before=survey.tiles;
 }
});
