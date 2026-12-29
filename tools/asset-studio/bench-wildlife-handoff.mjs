// CPU control for the worker handoff. Supply a second checkout with
// dependencies to alternate builds and compare every replayed decision.
// The transport deliberately withholds replies, like an interrupted batch.
// --all measures the unbounded search used when a rebound escapes the
// original footprint. --seed=N changes the generated beach.
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';

const args=process.argv.slice(2),all=args.includes('--all');
const seed=Number(args.find(s=>s.startsWith('--seed='))?.slice(7)??2187);
assert.ok(Number.isInteger(seed));

async function beach(root){
 const base=pathToFileURL(resolve(root,'src/asset-studio')+'/');
 const load=name=>import(new URL(name+'.js',base));
 const {Wetland}=await load('wetland');
 const {CoastalFaunaSim}=await load('coastal-fauna');
 const {CoastalEcologySim}=await load('coastal-ecology');
 const {DecisionRunner}=await load('wildlife-decision-runner');
 const {animalContacts}=await load('island-shore/loose-impact');
 const land=new Wetland(seed,undefined,null,1,1.65);
 const eco=new CoastalEcologySim({sketchWildlife:true,barrierWildlife:true});
 const sim=new CoastalFaunaSim(seed);
 eco.reset(seed,land.climate);
 sim.smallBedWildlife=sim.speciesCare=sim.sketchWildlife=sim.spectralWildlife=sim.habitatTravel=true;
 sim.spawn(land,eco);sim.ecology=eco;
 const runner=new DecisionRunner({postMessage(){},terminate(){}});
 const physics={stand:{},islandClock:{decisions:runner}};
 const view={garden:{land,ecology:eco,fauna:{sim},calendarHours:null},camera:{position:{x:0,z:0}},activePhysics:physics};
 const props={view,land},wind={speed:2,x:1,z:1},times=[],indices=[];
 let reuse=0,targets=0;
 return {root,times,indices,step(k){
  const ticks=1+k%2;
  for(let i=0;i<ticks;i++)runner.enqueue(view,physics,wind,1/8,()=>assert.fail('Unexpected fallback'));
  const hits=[];
  for(let i=0;i<3*ticks;i++){
   // Survey a moving swath and a grazing trajectory through it. No
   // impulses here. Measure the fence separately, even for empty sweeps.
   const s={awake:true,speed:8,radius:.018,thickness:.036,px:.04*i,pz:-43,
    vx:8,vy:0,vz:0,lift:.01,floor:land.height(.04*i,-43)};
   const bounds=all?undefined:[s,{...s,px:6,pz:-36},{...s,px:-6,pz:-48}];
   const world=animalContacts(props,null,1/24,null,bounds);
   const start=performance.now();
   world.index();
   const ms=performance.now()-start;
   if(k)indices.push(ms);
   targets+=world.all.length;
   if(world.reused)reuse++;
   const hit=world.find(s,1/24,0);
   hits.push([world.all.length,hit.body?.a.id,hit.time]);
  }
  const start=performance.now();
  runner.sync('controlled handoff');
  const ms=performance.now()-start;
  if(k)times.push(ms);
  assert.equal(runner.pending.length,0);
  return [hits,sim.time,sim.agents.map(a=>[a.id,a.x,a.y,a.z,a.vx,a.vy,a.vz,a.energy,a.state,a.refuge?.key]),
   eco.resources,eco.foodPatches];
 },finish(){
  assert.ok(targets>0);
  console.log(root,seed,all?'unbounded':'local',sim.agents.length,'residents,',runner.stats.localTicks,'replayed ticks,',targets,'targets,',reuse,'surveys reused');
  runner.discard();
 }};
}
const runs=[];
for(const root of [process.cwd(),...args.filter(a=>!a.startsWith('--'))])runs.push(await beach(root));
for(let k=0;k<11;k++){
 const first=runs[0].step(k);
 for(const other of runs.slice(1))assert.deepEqual(other.step(k),first,'mismatch at handoff '+k);
 runs.reverse();
}
for(const run of runs){
 run.finish();
 for(const [name,rows] of [['replay',run.times],['index',run.indices]]){
  rows.sort((a,b)=>a-b);
  console.log(name,rows.length,'samples, mean / median / p95 ms',
   ...[rows.reduce((a,b)=>a+b,0)/rows.length,rows[Math.floor(rows.length/2)],rows[Math.floor(rows.length*.95)]].map(v=>v.toFixed(3)));
 }
}
