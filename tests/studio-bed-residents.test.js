import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore,resolveEffectiveLand} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {openBottom,samplePocket} from '../src/asset-studio/coastal-bed-travel.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {archiveSector,exchange} from '../src/asset-studio/coastal-population.js';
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
 sim.smallBedWildlife=true;sim.habitatTravel=true;sim.ecology=eco;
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
 assert.deepEqual(residents(sim).find(a=>a.walk).walk,residents(worker.root.sim).find(a=>a.walk).walk);
 for(const [id,,x,,z] of before){
  const a=residents(sim).find(a=>a.speciesId===id);
  assert.ok(a&&Math.hypot(a.x-x,a.z-z)>1e-6,id);
 }
 assert.ok(Math.abs(eco.marineBalance())<1e-9);
 // Both solvers must reconstruct the same animals from the compact census.
 for(const [i,along] of [864,12].entries()){
  const [x,z]=worldAtShore(land,-12,along);
  eco.advanceRealSeconds(.05,land.climate,wind);
  sim.ensureSectorsAround(x,z,land);
  sim.step(.05,land,wind,null,eco);
  worker.step({...input,stream:{x,z},dt:.05,tick:11+i});
  assert.deepEqual(pose(sim),pose(worker.root.sim));
  const all=s=>s.agents.map(a=>[a.speciesId,a.x,a.y,a.z,a.confined]);
  assert.deepEqual(all(sim),all(worker.root.sim));
 }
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
 const away=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const archived=away.archive.flatMap(([,v])=>v.rows.filter(r=>bedById.has(r[0])));
 assert.equal(archived.length,before.length);
 assert.ok(archived.every(row=>row.length===17));
 const home=()=>{
  sim.ensureSectorsAround(x,z,land);
  return pose(sim).filter(row=>['gulf:0','gulf:1'].includes(row[1])).sort();
 };
 const roster=rows=>rows.map(([id,key,,,,,,food])=>[id,key,food]).sort();
 const after=home();
 assert.notDeepEqual(after,before);
 assert.deepEqual(roster(after),roster(before));
 for(const [,key,u,y,v] of after){
  assert.equal('gulf:'+Math.floor((u*ALONG_DIR_X+v*ALONG_DIR_Z)/48),key);
  assert.ok(y<0&&y>land.height(u,v));
 }
 sim.restorePopulation(away,land,eco);
 assert.deepEqual(home(),after);
 sim.restorePopulation(away,land,eco);
 sim.time+=180;
 const later=home();
 assert.notDeepEqual(later,after);
 assert.deepEqual(roster(later),roster(after));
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

test('a sand rim keeps one resident local across streaming, save and replay, including legacy saves',()=>{
 const {sim,land,eco}=beach();
 const a=residents(sim).find(a=>a.speciesId==='ghost-shrimp'),{x,z}=a;
 a.handMemory={until:35,retry:2,close:false};
 const old=sim.populationSnapshot().active[0][1];
 const [u,v]=worldAtShore(land,-12,864);
 const dist=(i,j)=>Math.hypot(i-x,j-z);
 const st={version:1,offset(i,j){
  const d=dist(i,j);
  return d>.30&&d<.46?3:0;
 }};
 const edited=resolveEffectiveLand(land,{sandTerrain:st});
 sim.ensureSectorsAround(u,v,edited);
 const away=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const record=away.archive.find(([k])=>k==='gulf:0');
 const held=record[1].rows.find(row=>row[0]===a.speciesId);
 assert.deepEqual(held[24],{pocket:[x,z]});
 assert.deepEqual(held[23],a.handMemory);
 const back=(seconds,hours=0)=>{
  sim.restorePopulation(away,edited,eco);
  sim.time+=seconds;sim.bioHours+=hours;
  sim.ensureSectorsAround(x,z,edited);
  const [b,...extra]=residents(sim).filter(b=>b.sectorIdx===0&&b.speciesId===a.speciesId);
  assert.equal(extra.length,0);
  assert.ok(Math.abs(b.y-edited.height(b.x,b.z)-.5*b.height*b.sizeScale)<1e-7);
  return b;
 };
 const immediate=back(0);assert.equal(dist(immediate.x,immediate.z),0);
 const soon=back(1);
 assert.ok(dist(soon.x,soon.z)>0&&dist(soon.x,soon.z)<=bedById.get(a.speciesId).speed);
 assert.deepEqual(soon.handMemory,a.handMemory);
 const jumped=back(0,.08);
 assert.equal(dist(jumped.x,jumped.z),dist(soon.x,soon.z));
 const later=back(7200);
 assert.ok(dist(later.x,later.z)>.023&&dist(later.x,later.z)<=.3);
 assert.ok(!later.handMemory);
 record[1]=old;
 const legacy=back(7200);
 assert.ok(dist(legacy.x,legacy.z)<=.3);
 assert.equal(old.bedAwaySince,undefined);
 assert.equal(old.rows.find(r=>r[0]===a.speciesId)[24].x,x);
});

test('pocket travel samples connected paths within the speed budget, including after a gate opens',()=>{
 let gate=false,seed=28;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 // Two chambers with a low opening at the far end of the divider.
 const basin={height(x,z){
  if(Math.abs(z)>.57||x<-.33||x>.65)return .5;
  return x>.11&&x<.29&&(!gate||z<.36)?.2:-.4;
 }};
 assert.ok(!openBottom(basin,0,0,0));
 const sample=(time,speed=.02)=>samplePocket(basin,[0,0],-.005,speed,time,random);
 assert.deepEqual(sample(0),[0,0]);
 for(let i=0;i<100;i++)assert.ok(sample(1000)[0]<.11);
 gate=true;
 let crossed=0;
 for(let i=0;i<200;i++){
  const [x,z]=sample(24);
  assert.ok(x<.29&&Math.hypot(x,z)<=.48+1e-8);
  assert.ok(sample(120,.0018)[0]<.11);
  const [u,v]=sample(120);
  assert.ok(basin.height(u,v)<0);
  if(u>.29&&v<.3)crossed++;
 }
 assert.ok(crossed>0&&crossed<200);
 // Two wet squares touching only at a corner are disconnected.
 const diagonal={height:(x,z)=>x*z>0?-.4:1};
 for(let i=0;i<20;i++){
  const [x,z]=samplePocket(diagonal,[-.04,-.04],0,.02,200,random);
  assert.ok(x<0&&z<0);
 }
});

test('a loaded resident turns at a steep rim and enclosed records survive ordinary archive pressure',()=>{
 const {sim,land}=beach();
 const a=residents(sim).find(a=>a.speciesId==='ghost-shrimp'),{x,z}=a;
 const flat={height:(u,v)=>Math.hypot(u-x,v-z)<.06?-.4:.1};
 Object.assign(a,{y:-.4+.5*a.height*a.sizeScale,yaw:0,bearing:0,stateTimer:10,satiation:1});
 let edge=0;
 for(let i=1;i<=160;i++){
  stepBedAnimal(a,.05,{land:flat,seaLevel:0,time:i*.05});
  const d=Math.hypot(a.x-x,a.z-z);
  assert.ok(d<.06);
  edge=Math.max(edge,d);
 }
 assert.ok(edge>.05);
 const trapped={rows:[[a.speciesId]]};
 trapped.rows[0][24]={pocket:[x,z]};
 sim.archive.set('gulf:-10',trapped);
 for(let i=1;i<=63;i++)sim.archive.set('gulf:'+i,{rows:[]});
 sim.land=land;
 archiveSector(sim,'gulf:0');
 assert.equal(sim.archive.size,64);
 assert.equal(sim.archive.get('gulf:-10'),trapped);
 assert.ok(!sim.archive.has('gulf:1'));
});

test('a seven-species save adds just the new cohorts and never resurrects recorded deaths',()=>{
 const {sim,land,eco}=beach();
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 for(const [,record] of saved.active){
  record.bedResidents=true;
  record.rows=record.rows.filter(([id])=>(bedById.get(id)?.cohort??1)<=1&&id!=='clam-worm');
 }
 sim.restorePopulation(saved,land,eco);
 const expected=ids.filter(id=>id!=='clam-worm');
 assert.deepEqual(residents(sim).map(a=>a.speciesId).sort(),expected);
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 assert.deepEqual(residents(sim).map(a=>a.speciesId).sort(),expected);
});

test('the nine-species census admits horseshoe crabs once and respects later losses',()=>{
 const {sim,land,eco}=beach(),snapshot=()=>JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const count=()=>residents(sim).filter(a=>a.speciesId==='horseshoe-crab').length;
 const prior=snapshot();
 for(const [,r] of prior.active){
  r.bedResidents=2;
  r.rows=r.rows.filter(([id])=>id!=='horseshoe-crab');
 }
 sim.restorePopulation(prior,land,eco);
 assert.equal(count(),1);
 const partial=snapshot();
 for(const [,r] of partial.active)r.bedResidents=2;
 sim.restorePopulation(partial,land,eco);
 assert.equal(count(),1);
 const saved=snapshot();
 for(const [,r] of saved.active)r.rows=r.rows.filter(([id])=>id!=='horseshoe-crab');
 sim.restorePopulation(saved,land,eco);
 assert.equal(count(),0);
});

test('each new grazer debits its actual food patch and returns waste to the bed',()=>{
 for(const id of ['florida-sea-cucumber','variegated-urchin']){
  const {sim,land,eco}=beach(),s=bedById.get(id),a=residents(sim).find(a=>a.speciesId===id);
  Object.assign(a,{feedTimer:0,satiation:.2,foodSector:a.sectorKey});
  const source=s.meadow?eco.cycles:eco.resources;
  const food=source[s.food],stock=eco.resources[s.pool],flux=eco.marineBudget[s.flux];
  stepBedAnimal(a,.05,{land,time:0,seaLevel:0,ecology:eco,alongWorldFn:()=>a.homeAlong});
  assert.ok(eco.marineBudget[s.flux]>flux&&source[s.food]<food&&eco.resources[s.pool]>stock,id);
  assert.ok(Math.abs(eco.marineBalance())<1e-9);
 }
});

test('a horseshoe crab takes a reachable clam worm through the live prey index in preference to an equally close amphipod',()=>{
 const {sim,land,eco}=beach();
 const [crab,worm,other]=['horseshoe-crab','clam-worm','sand-amphipod'].map(id=>residents(sim).find(a=>a.speciesId===id));
 sim.agents=[crab,worm,other];
 const stock=eco.resources.clamWorms;
 for(const prey of [worm,other]){
  prey.x=crab.x+.074*crab.len*Math.cos(crab.yaw);
  prey.z=crab.z+.074*crab.len*Math.sin(crab.yaw);
  prey.bedY=land.height(prey.x,prey.z);prey.y=prey.bedY+.5*prey.height;
 }
 crab.satiation=.1;crab.feedTimer=0;
 sim.step(.05,land,wind,null,eco);
 assert.equal(worm.deathCause,'predation');
 assert.ok(other.alive&&eco.resources.clamWorms<stock);
 assert.ok(Math.abs(eco.marineBalance())<1e-9);
});
