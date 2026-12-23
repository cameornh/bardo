import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {naturalShelf} from '../src/asset-studio/coastal-props.js';
import {rockTop} from '../src/asset-studio/island-shore/rock-shape.js';
import {seedEncrusters,stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {cirri,shellFrame} from '../src/asset-studio/barnacle-form.js';
const key='gulf:1';
function reef(){
 const land=new Wetland(2187,undefined,null,1,initialRunup),eco=new CoastalEcologySim();
 eco.reset(land.seed,land.climate);
 const rec=seedEncrusters(land,1,worldAtShore);
 const ctx={land,ecology:eco,elapsedHours:.002,seaLevel:.4};
 const advance=(n,cuts)=>{for(let i=0;i<n;i++)stepEncrusters(rec,key,1/40,ctx,cuts);};
 const mass=()=>eco.resources.plankton+eco.resources.sedimentFood+(rec.biodeposits??0)+rec.encrusters.reduce((s,a)=>s+a.massStock,0);
 return {land,eco,ctx,rec,advance,mass};
}
test('individual settlements occupy exposed solid rock and survive detail changes',()=>{
 const {land,rec,advance}=reef();
 assert.ok(rec.bases.length>=4);
 assert.deepEqual(seedEncrusters(land,1,worldAtShore),rec);
 assert.ok(seedEncrusters(land,-4,worldAtShore).bases.length);
 const sim={land,sectorRecords:new Map([[key,rec]])};
 for(const b of rec.bases){
  const tile=naturalShelf(land,...b.tile.split(',').map(Number));
  const e=tile.ellipsoids.find(v=>v.joint===b.joint);
  assert.equal(rockTop(e).height(b.x,b.z),b.y);
  assert.ok(b.y>land.height(b.x,b.z));
 }
 advance(54);
 const {subject}=smallWildlifeView(sim,land,'ivory-barnacle',{x:0,z:0});
 assert.ok(subject.cement);
 const before=structuredClone(rec);
 const close=collectFaunaEllipsoids(sim,subject,5,[],null,null,1,600);
 const far=collectFaunaEllipsoids(sim,{...subject,y:3},5,[],null,null,1,600);
 assert.ok(close.length>far.length&&far.length>0);
 assert.ok(close.every(e=>Number.isFinite(e.cx+e.cy+e.cz+e.underwater)));
 assert.deepEqual(rec,before);
 const base=rec.bases[0],a=rec.encrusters[0];
 advance(1,{[base.tile]:{[base.joint]:[[0,0,1,-4]]}});
 assert.ok(base.broken&&!a.cement);
});
test('cirri remove finite food only in water and close on disturbance or burial',()=>{
 const {ctx,rec,advance,eco,mass}=reef(),initial=mass(),start=eco.resources.plankton;
 const a=rec.encrusters[0];
 ctx.seaLevel=-1;advance(40);
 assert.equal(eco.resources.plankton,start);
 ctx.seaLevel=.2;advance(50);
 const meal=eco.resources.plankton,pose=cirri(a,shellFrame(a));
 assert.ok(meal<start&&pose.length===6&&a.plume>.8);
 advance(8);
 assert.notDeepEqual(cirri(a,shellFrame(a)),pose);
 a.alarm=1;advance(8);
 assert.ok(a.plume<.05&&rec.encrusters[1].plume>.6);
 ctx.land={height:()=>.4};
 advance(35);
 const buried=eco.resources.plankton;
 advance(12);
 assert.equal(eco.resources.plankton,buried);
 assert.ok(Math.abs(initial-mass())<1e-12);
});
test('vacancies take larval stock and wetting before a smaller cohort settles',()=>{
 const {ctx,eco,rec,advance,mass}=reef();
 const [a]=rec.encrusters,b=rec.bases[0];
 a.cement=false;
 ctx.elapsedHours=2;
 eco.resources.plankton=.02;
 advance(4);
 assert.ok(b.empty&&!b.cohort);
 eco.resources.plankton=.43;
 const total=mass();
 advance(12);
 assert.equal(b.cohort,1);
 const spat=rec.encrusters.find(p=>p.cement&&p.baseId===b.id);
 assert.ok(spat&&spat.id!==a.id&&spat.len<a.len);
 assert.ok(Math.abs(mass()-total)<1e-12);
});

test('the worker and the local beach retain the same feeding strokes, bed contact and plankton budget',async()=>{
 const {CoastalFaunaSim}=await import('../src/asset-studio/coastal-fauna.js');
 const {DecisionWorld}=await import('../src/asset-studio/wildlife-decisions.js');
 const {WildlifeState}=await import('../src/asset-studio/wildlife-state.js');
 const {land}=reef(),eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(land.seed,land.climate);
 const sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,ecology:eco,spectralWildlife:true});
 sim.spawn(land,eco);
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const world=new DecisionWorld({seed:2187,climate:land.climate,coastVersion:1,barrierRunup:land.barrierRunup,state});
 const input={dt:1/15,wind:{speed:2,x:1,z:1},climate:land.climate,barrierRunup:land.barrierRunup,
  canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 const snake=s=>s.sectorRecords.get('gulf:-2').duneSites.find(a=>a.kind==='snakes');
 const colony=s=>s.sectorRecords.get(key).encrusters;
 assert.ok(snake(sim).present&&colony(sim).length);
 const original=snake(sim).x;
 for(let i=0;i<5;i++){
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(colony(world.root.sim),colony(sim));
  assert.deepEqual(snake(world.root.sim).spine.joints,snake(sim).spine.joints);
  assert.equal(world.root.eco.resources.plankton,eco.resources.plankton);
 }
 assert.notEqual(original,snake(sim).x);
 assert.ok(colony(sim).some(a=>a.plume>.1));
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const pose=structuredClone(snake(sim).spine);
 sim.restorePopulation(saved,land,eco);
 assert.deepEqual(snake(sim).spine.joints,pose.joints);
 assert.deepEqual(snake(sim).spine.elevations,pose.elevations);
});
