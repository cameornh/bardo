import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {exchange} from '../src/asset-studio/coastal-population.js';
import {bedAnimals,bedById} from '../src/asset-studio/coastal-bed-stocks.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {inventory} from '../tools/asset-studio/field-inventory.mjs';

const wind={speed:2,x:1,z:1};
function beach(){
 const land=new Wetland(2187),sim=new CoastalFaunaSim(2187);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 sim.smallBedWildlife=true;sim.ecology=eco;
 sim.spawnSector(0,land,'gulf');
 const tick=()=>{
  eco.advanceRealSeconds(.05,land.climate,wind);
  sim.step(.05,land,wind,null,eco);
 };
 return {sim,land,eco,tick};
}
const residents=sim=>sim.agents.filter(a=>a.bedAnimal&&a.alive!==false);
const pose=sim=>residents(sim).map(a=>[a.speciesId,a.sectorKey,a.x,a.y,a.z,a.yaw,a.gait,a.satiation]);
const point=a=>new Vector3(a.x,a.y,a.z);
const ids=bedAnimals.map(s=>s.id).sort();

test('seabed transects resolve mobile residents, independent of camera, detail and worker execution',()=>{
 const {sim,land,eco,tick}=beach();
 assert.deepEqual(residents(sim).map(a=>a.speciesId).sort(),ids);
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 const before=pose(sim);
 for(const a of residents(sim)){
  const id=a.speciesId;
  assert.equal(inventory.find(r=>r.id===id).status,'Beach');
  const vp=smallWildlifeView(sim,land,id,a);
  assert.ok(vp?.sample&&vp.target[0]===a.x&&vp.target[2]===a.z,id);
  const draw=pixels=>{
   let count=0;
   collectFaunaEllipsoids(sim,new Vector3(...vp.position),3,[],null,(owner,i,j)=>{
    if(owner===a)count=j-i;
   },1,pixels);
   return count;
  };
  assert.ok(draw(1800)>draw(9),id);
 }
 assert.deepEqual(pose(sim),before);
 for(let i=0;i<10;i++){tick();worker.step({...input,dt:.05,tick:i+1});}
 assert.deepEqual(pose(sim),pose(worker.root.sim));
 for(const [id,,x,,z] of before){
  const a=residents(sim).find(a=>a.speciesId===id);
  assert.ok(a&&Math.hypot(a.x-x,a.z-z)>1e-6,id);
 }
 assert.ok(Math.abs(eco.marineBalance())<1e-9);
});

test('each seabed animal travels with the live hand, resists, drops and escapes on the edited floor',()=>{
 const {sim,land,tick}=beach();
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const animals=residents(sim);
 sim.agents=animals;
 for(const a of animals){
  const id=a.speciesId,p=point(a),goal=p.clone().add(new Vector3(.15,.19,0));
  assert.equal(fauna.beginGrab(p,.006),1,id);
  assert.equal(fauna.hand[0].animal,a);
  const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
  const f=new Vector3(30,0,0);
  grip.struggle(f,{velocity:new Vector3()},1/60);
  fauna.moveGrab(goal);
  assert.ok(a.carried&&a.fear===1&&f.x<30,id);
  let span;
  const rows=collectFaunaEllipsoids(sim,goal,1,[],null,(owner,i,j)=>{if(owner===a)span=[i,j];});
  assert.ok(span&&span[1]>span[0]);
  for(const e of rows.slice(...span))assert.ok(Math.hypot(e.cx-a.x,e.cy-a.y,e.cz-a.z)<a.len,id);
  release();fauna.endGrab();
  assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried,id);
 }
 tick();
 for(const a of animals)assert.ok(a.falling&&a.vy<0,a.speciesId);
 const height=land.height.bind(land);
 land.height=(x,z)=>height(x,z)+.11;
 for(let i=0;i<21;i++)tick();
 for(const a of animals){
  assert.ok(!a.falling&&a.state==='escaping',a.speciesId);
  assert.ok(Math.abs(a.y-land.height(a.x,a.z)-.5*a.height*a.sizeScale)<1e-7);
 }
});

test('a crossing changes home sector and survives save, travel and return without a duplicate',()=>{
 const {sim,land,eco,tick}=beach();
 sim.spawnSector(1,land,'gulf');
 const a=residents(sim).find(a=>a.speciesId==='ghost-shrimp');
 const [x,z]=worldAtShore(land,-12,48-.0001);
 Object.assign(a,{x,z,y:land.height(x,z),yaw:Math.atan2(ALONG_DIR_Z,ALONG_DIR_X),stateTimer:2,feedTimer:0});
 for(let i=0;i<4;i++)tick();
 assert.equal(a.sectorKey,'gulf:1');
 assert.equal(a.foodSector,'gulf:1');
 const before=pose(sim).sort();
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(saved,land,eco);
 assert.deepEqual(pose(sim).sort(),before);
 const [farX,farZ]=worldAtShore(land,-12,864);
 sim.ensureSectorsAround(farX,farZ,land);
 assert.ok(residents(sim).some(b=>b.sectorIdx===18));
 sim.ensureSectorsAround(x,z,land);
 assert.deepEqual(pose(sim).filter(row=>['gulf:0','gulf:1'].includes(row[1])).sort(),before);
});

test('hunters take real prey once, leave held animals alone and respect local tissue budgets',()=>{
 const {sim,eco,tick}=beach();
 const [prey,hunter]=['sand-amphipod','ribbon-worm'].map(id=>residents(sim).find(a=>a.speciesId===id));
 sim.agents=[prey,hunter];
 Object.assign(hunter,{x:prey.x,y:prey.y,z:prey.z,satiation:.1});
 prey.carried=true;tick();
 assert.ok(prey.alive);
 prey.carried=false;
 hunter.feedTimer=0;hunter.satiation=.1;
 const stock=eco.resources.sandAmphipods;
 sim.step(.05,sim.land,wind,null,eco);
 assert.equal(prey.alive,false);
 assert.equal(prey.deathCause,'predation');
 assert.ok(eco.resources.sandAmphipods<stock);
 assert.ok(Math.abs(eco.marineBalance())<1e-9);
 const after=eco.resources.sandAmphipods;
 sim.step(.05,sim.land,wind,null,eco);
 assert.equal(eco.resources.sandAmphipods,after);
});

test('old saves gain the residents once, depleted and bare habitat do not create settlers',()=>{
 const {sim,land,eco}=beach();
 sim.smallBedWildlife=false;
 sim.spawn(land);
 assert.equal(residents(sim).length,0);
 const saved=sim.populationSnapshot();
 sim.smallBedWildlife=true;
 sim.restorePopulation(saved,land,eco);
 assert.deepEqual(residents(sim).filter(a=>a.sectorIdx===0).map(a=>a.speciesId).sort(),ids);
 eco.resources.clamWorms=.02;
 eco.cycles.seagrassHealth=.15;
 sim.spawnSector(12,land,'gulf');
 const far=()=>residents(sim).filter(a=>a.sectorIdx===12);
 assert.ok(far().length&&!far().some(a=>bedById.get(a.speciesId).meadow||a.guild==='clamWorms'));
 const key='gulf:12',rec=sim.sectorRecords.get(key);
 // Exercise just the vacant sites, with enough time to guarantee settlement.
 const habitat=new Map([...rec.habitat].filter(([id])=>bedById.has(id)));
 const recruit=()=>exchange(sim,key,{...rec,habitat},720,true);
 recruit();
 assert.ok(!far().some(a=>a.guild==='clamWorms'));
 eco.resources.clamWorms=.06;
 eco.cycles.seagrassHealth=.8;
 recruit();recruit();
 assert.deepEqual(far().map(a=>a.speciesId).sort(),ids);
});
