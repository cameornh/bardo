import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {seasonalMarks,plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {swaleById,spikerushRates} from '../src/asset-studio/salt-marsh.js';
import {recruitStolons} from '../src/asset-studio/drift-seed.js';
import {surfaceSites,stepStriders} from '../src/asset-studio/water-strider.js';
import {localStock} from '../src/asset-studio/coastal-food.js';
import {surfaceSupply,skimEmergence,advanceSurfaceHunt} from '../src/asset-studio/swale-emergence.js';
import {filmSupport,surfaceStride,striderPose} from '../src/asset-studio/surface-stride.js';
import {animalMass,dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';

const plant=swaleById.get('gulf-coast-spikerush');
const json=a=>JSON.parse(JSON.stringify(a));
const close=(x,y=0,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const spread=v=>Math.sqrt(mean(v.map(x=>x*x))-mean(v)**2);
const seed=2187,key='gulf:0';
const soil={salinity:.09,waterTable:.21,elevation:.085,moisture:.98,slope:.07,sandMobility:.02,duneCover:1};
const pond={height:()=>-.29,environment:()=>soil,shoreDistance:()=>87,climate:{seaLevelOffset:0}};
function ecology(){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed);
 return e;
}
const sample=(n=20)=>Array.from({length:n},(_,i)=>({x:2*i+1,z:3}));
function opening(ctx={},n=20){
 const env={land:pond,seaLevel:0,bioHours:0,time:0,ecology:ecology(),...ctx};
 const sites=surfaceSites(sample(n),randomSequence(33),key);
 stepStriders(sites,0,env);
 const live=sites.filter(a=>a.present);
 return {env,sites,live,a:live[0]};
}

test('spikerush needs saturated soil, tolerates a little salt and grows from older roots',t=>{
 const fit=overrides=>spikerushRates({...soil,...overrides}).fit;
 close(fit({}),fit({waterTable:1.21,elevation:1.085}));
 assert.ok(fit({salinity:.27})>.6&&fit({salinity:.33})<fit({}));
 for(const boundary of [{moisture:.35},{salinity:.53},{waterTable:.7},{burial:.3},{sandMobility:1},{duneCover:0}])
  close(fit(boundary));
 const rng=randomSequence(720);
 for(const salinity of [.09,.33]){
  const e={...soil,salinity},land={...pond,environment:()=>e};
  const {arrival,loss,fit}=spikerushRates(e),roots=[],old=[];
  const total=6000;
  let shoots=0;
  for(let i=0;i<total/20;i++){
   const sites=[];
   recruitStolons(land,i,0,1000,sites,0,rng,plant);
   for(const p of sites){
    if(!p.parent){roots.push(p.years);continue;}
    const q=sites.find(v=>v.id===p.parent);
    assert.equal(p.origin,'rhizome');
    close((q.years-p.years)*(.42+.86*fit),Math.hypot(q.x-p.x,q.z-p.z),1e-8);
    shoots++;
   }
  }
  // Independent event histories of occupation and loss in isolated gaps.
  for(let i=0;i<total;i++){
   let time=0;
   while((time-=Math.log1p(-rng())/arrival)<50){
    const start=time;
    if((time-=Math.log1p(-rng())/loss)>50)old.push(50-start);
   }
  }
  assert.ok(shoots>0);
  close(roots.length/total,old.length/total,.03);
  close(mean(roots),mean(old),.14);
  close(spread(roots),spread(old),.17);
  t.diagnostic(JSON.stringify({salinity,shoots,coverage:[roots.length,old.length],years:[mean(roots),mean(old)],sd:[spread(roots),spread(old)]}));
 }
});

test('seed 2187 has live swale crowns with supported spikelets, ripening in place',()=>{
 const beach=exampleWorlds.find(t=>t.id==='wetland'),lib=beach.create(null,seed,{live:true});
 // Compare the original cohort before taller cattails could use vacated gaps.
 const assets=reedFamily(lib,true).filter(a=>a.speciesId!=='southern-cattail'),rush=assets.find(a=>a.speciesId===plant.id);
 assert.ok(instancedReed(rush));
 assert.ok(!reedFamily(beach.create(null,seed),true).some(a=>a.speciesId===plant.id));
 const palette=new Map(lib.materials.map(m=>[m.id,m]));
 let count=0;
 for(const section of rush.parts){
  for(const m of section.marks)assert.ok(supportedMark(section,m,palette));
  const marks=seasonalMarks(plant.id,section);
  const spikes=marks.filter(m=>m.id.startsWith('spikelet-'));
  if(!spikes.length)continue;
  count++;
  assert.equal(spikes.length,1);
  const ripe=marks.find(m=>m.id.startsWith('fruit-'));
  assert.deepEqual(ripe.root,spikes[0].root);
  assert.ok(growthOnDay(plantWindow(plant.id,spikes[0].id),152)>0);
  assert.ok(growthOnDay(plantWindow(plant.id,ripe.id),295)>0);
 }
 assert.ok(count>0&&count<rush.parts.length);
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const view=land.crownView(assets,land.transectViewpoints().swale.target,plant.id);
 assert.ok(view);
 const [x,,z]=view.target,tx=Math.floor(x/REED_TILE),tz=Math.floor(z/REED_TILE);
 const stands=land.crowns(tx,tz,assets);
 assert.ok(stands.some(p=>p.speciesId===plant.id&&p.years>0));
 assert.deepEqual(stands.filter(p=>p.speciesId!==plant.id),land.crowns(tx,tz,assets.map(p=>p===rush?null:p)));
});

test('surface hunting draws once from the emerging fraction, even away from the camera',()=>{
 const eco=ecology(),unseen=ecology(),initial=eco.resources.swaleLarvae,nutrients=eco.cycles.swaleNutrients;
 const neighbor=localStock(eco,'swaleLarvae','gulf:1');
 const paid=skimEmergence(eco,key);
 close(localStock(eco,'swaleLarvae','gulf:1'),neighbor);
 assert.ok(paid>0);
 close(initial-eco.resources.swaleLarvae,paid);
 close(eco.cycles.swaleNutrients-nutrients,.28*paid);
 close(skimEmergence(eco,key));
 advanceSurfaceHunt(eco,.1);
 advanceSurfaceHunt(unseen,.1);
 const {background,observed,recycled,exported}=eco.origins.surfaceHunt;
 close(observed,paid);
 close(observed+background,recycled+exported);
 close(initial-eco.resources.swaleLarvae,recycled+exported);
 close(eco.cycles.swaleNutrients-nutrients,recycled);
 assert.ok(eco.energyFlow.replacedFeeding>.99*paid);
 close(eco.resources.swaleLarvae,unseen.resources.swaleLarvae,1e-8);
 assert.ok(!eco.foodPatches.swaleLarvae.cells['gulf:1']?.surfaceHunt);
 for(const change of [{freshwaterLens:.2},{swaleDO:.1},{swaleSalinity:.5},{swaleLarvae:.02}]){
  const e=ecology();
  Object.assign(change.swaleLarvae?e.resources:e.cycles,change);
  close(surfaceSupply(e,key));
  close(skimEmergence(e,key));
  advanceSurfaceHunt(e,.25);
  assert.ok(!e.origins.surfaceHunt);
  assert.equal(opening({ecology:e}).live.length,0);
 }
});

test('staggered visits start in motion and retain a mixed distribution through turnover',t=>{
 const {env,sites,live}=opening({},96);
 assert.ok(live.length>45&&live.length<86);
 const ids=sites.map(a=>a.id);
 assert.equal(new Set(ids).size,sites.length);
 assert.equal(opening({land:{...pond,height:()=>.05}}).live.length,0);
 assert.equal(opening({land:{...pond,environment:()=>({...soil,salinity:.51})}}).live.length,0);
 assert.ok(!env.ecology.origins.surfaceHunt);
 function stats(list){
  const metrics=[a=>a.y/a.size,a=>a.speed,a=>Math.hypot(a.x-a.homeX,a.z-a.homeZ)];
  return metrics.flatMap(fn=>[mean(list.map(fn)),spread(list.map(fn))]);
 }
 const start=stats(live),fresh=json(sites);
 stepStriders(sites,0,env);
 assert.deepEqual(json(sites),fresh);
 assert.ok(start[3]>.008&&start[5]>.01&&start[1]>.003);
 for(let i=1;i<=360;i++){
  env.time=i/30;
  stepStriders(sites,1/30,env);
 }
 assert.ok(env.ecology.origins.surfaceHunt.observed>0);
 const running=stats(live);
 for(const [i,tolerance] of [.013,.009,.012,.012,.03,.03].entries())close(start[i],running[i],tolerance);
 env.bioHours=72;
 const charges=json(env.ecology.origins.surfaceHunt);
 stepStriders(sites,0,env);
 const next=sites.filter(a=>a.present);
 assert.ok(next.length>45&&next.length<86);
 assert.ok(sites.every((a,i)=>a.id!==ids[i]));
 assert.deepEqual(env.ecology.origins.surfaceHunt,charges);
 assert.deepEqual(sites,opening({bioHours:72,time:12,ecology:env.ecology},96).sites);
 t.diagnostic(JSON.stringify({start,running,counts:[live.length,next.length]}));
});

test('feet transmit impulses and lose support when the film breaks or the load grows',()=>{
 const {a,env}=opening();
 const L=.011;
 function start(size=L){
  const b=structuredClone(a);
  Object.assign(b,{size,y:.0021,yaw:0,vx:0,vy:0,vz:0,skate:{phase:.02,drive:0,spin:0,turn:0,planted:[]}});
  return b;
 }
 close(filmSupport(-.001,0,L));
 close(filmSupport(.01,0,L));
 close(filmSupport(.001,0,L,0));
 close(filmSupport(.001,0,L,undefined,0));
 close(filmSupport(.001,0,L),2*filmSupport(.001,0,L/2));
 const b=start(),m=animalMass(b),dt=1/60;
 b.skate.phase=.17; // Mid power stroke
 const exchange=new WaterExchange(env,dt);
 const prior=[b.vx,b.vy,b.vz];
 surfaceStride(b,dt,{...env,exchange},.86,.3);
 const cell=[...exchange.cells.values()][0];
 assert.ok(cell.jy<0&&cell.jx<0&&b.skate.contacts>0);
 close(m*(b.vx-prior[0])+cell.jx,0,1e-16);
 close(m*(b.vy-prior[1]+9.81*dt)+cell.jy,0,1e-16);
 close(m*(b.vz-prior[2])+cell.jz,0,1e-16);
 function run(actor,ctx={},drive=0,turn=0){
  for(let i=0;i<120;i++)surfaceStride(actor,dt,{...env,...ctx},drive,turn);
  return actor;
 }
 const still=run(start()),flow=run(start(),{flow:{x:.08,y:0,z:-.023}}),lost=run(start(),{surfaceTension:0});
 close(still.x,a.x);
 close(still.z,a.z);
 assert.ok(still.y>0&&still.skate.contacts===6);
 close(flow.vx,.08,.001);close(flow.vz,-.023,.001);
 assert.ok(lost.y<0&&!lost.skate.contacts);
 const giant=run(start(.066));
 assert.ok(giant.y<0&&!giant.skate.contacts);
 for(const size of [.009,.014]){
  const drop=run({...start(size),y:.08});
  assert.ok(drop.y>0&&drop.y<.23*size&&drop.skate.contacts>=4);
 }
 const bank=run(start(),{land:{...pond,height:()=>0},seaLevel:-.01});
 assert.ok(bank.skate.walking&&bank.skate.planted.every(p=>p[1]===0)&&!bank.skate.grasp);
 const straight=run(start(),{},.8),left=run(start(),{},.8,-1),right=run(start(),{},.8,1);
 assert.ok(straight.x>a.x+.065&&Math.abs(straight.yaw)<.05);
 assert.ok(left.yaw<-1&&right.yaw>1&&Math.abs(left.yaw+right.yaw)<.12);
 run(straight);
 assert.ok(straight.speed<.0001);
});

test('a foot can be grabbed, carried and released without propelling the body in air',()=>{
 const {a,env}=opening();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land:pond,ecology:env.ecology,
  sectorRecords:new Map([[key,{striders:[a]}]])});
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const parts=envelope(a,dimensions(a),pond);
 assert.equal(parts.length,20);
 const tip=new Vector3(...striderPose(a).legs[1].tip);
 assert.ok(tip.distanceTo(new Vector3(a.x,a.y,a.z))>a.size);
 const seat=smallWildlifeView(sim,pond,a.kind,a);
 assert.equal(seat.subject,a);
 const before=json(a);
 const near=collectFaunaEllipsoids(sim,new Vector3(...seat.position),68,[],null,null,1,820);
 const far=collectFaunaEllipsoids(sim,new Vector3(a.x,4,a.z),68,[],null,null,1,820);
 assert.ok(near.length>far.length&&far.length>0);
 assert.deepEqual(json(a),before);
 assert.equal(fauna.beginGrab(tip,.0004),1);
 assert.equal(smallWildlifeView(sim,pond,a.kind,a),null);
 const grip={mass:animalMass(a)},release=struggle(grip,fauna.hand);
 const {x,y,z}=a,goal=tip.clone().add(new Vector3(.082,.067,0));
 const dt=1/60;
 for(let i=0;i<16;i++){
  grip.struggle(new Vector3(60,9.81,0),{velocity:new Vector3()},dt);
  fauna.moveGrab(goal,new Vector3(.027,0,0));
  stepStriders([a],dt,env);
 }
 assert.ok(a.carried&&a.skate.contacts===0&&a.skate.phase!==before.skate.phase);
 close(a.x,x+.082,.23*a.size);close(a.y,y+.067,.23*a.size);
 const yaw=a.yaw;
 release();fauna.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm&&a.handMemory);
 close(a.yaw,yaw);
 const {vx,vz,skate:{phase}}=a;
 close(vx,.027);
 const tick=i=>stepStriders([a],dt,{...env,time:i*dt});
 tick(1);
 assert.equal(a.skate.contacts,0);
 close(a.vx,vx);close(a.vz,vz);
 assert.ok(a.state==='evading'&&a.y<y+.067&&a.skate.phase!==phase);
 assert.ok(!env.ecology.origins.surfaceHunt);
 for(let i=2;i<=160;i++)tick(i);
 assert.ok(a.skate.contacts>0&&a.y>a.surface&&Math.hypot(a.x-goal.x,a.z-z)>.01);
 const yaw0=a.yaw,gaze=a.gazeYaw;
 const player={x:a.x+.06*Math.sin(a.yaw),y:a.y+.03,z:a.z-.06*Math.cos(a.yaw)};
 for(let i=161;i<=167;i++)stepStriders([a],dt,{...env,stimuli:{player,time:i*dt,land:pond},time:i*dt});
 assert.ok(a.releaseAlarm&&a.attention.kind==='player');
 assert.ok(Math.abs(a.yaw-yaw0)<.8&&Math.abs(a.gazeYaw-gaze)>.005);
});

test('seed 2187 keeps the same swale residents, foot phase and balances through save and travel',()=>{
 const land=new Wetland(seed,undefined,null,1,initialRunup),e=ecology();
 e.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:e,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'gulf');
 const survey=()=>sim.sectorRecords.get(key).striders;
 assert.ok(survey().some(a=>a.present&&a.skate.grasp&&a.y>a.surface&&a.bed<a.surface));
 const before=json(survey());
 sim.restorePopulation(json(sim.populationSnapshot()),land,e);
 assert.deepEqual(json(survey()),before);
 const rec={hour:sim.bioHours,striders:json(survey())},charges=e.resources.swaleLarvae;
 archiveSites(rec,land,0,sim.time);
 const saved=json(rec);
 const revisit=seconds=>{
  const time=sim.time+seconds;
  const sites=returnSites({...sim,time},land,key,rec,'striders',0);
  stepStriders(sites,0,{land,ecology:e,time,bioHours:sim.bioHours,seaLevel:0});
  return json(sites);
 };
 assert.deepEqual(revisit(0),before);
 const moved=revisit(5);
 assert.deepEqual(moved.map(a=>a.id),before.map(a=>a.id));
 assert.ok(moved.some((a,i)=>a.present&&Math.hypot(a.x-before[i].x,a.z-before[i].z)>.001));
 assert.deepEqual(moved,revisit(5));
 assert.deepEqual(json(rec),saved);
 close(e.resources.swaleLarvae,charges);
 sim.step(1/30,land,{speed:0,x:0,z:0},null,e);
 assert.ok(survey().every(a=>Number.isFinite(a.x+a.y+a.z)));
});

test('a carried strider changes shore once and leaves no permanent source at the release site',()=>{
 const land=new Wetland(seed,undefined,null,1,initialRunup),e=ecology();
 e.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:e,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'gulf');
 sim.spawnSector(1,land,'bay');
 const src=()=>sim.sectorRecords.get(key).striders,dest=()=>sim.sectorRecords.get('bay:1').striders;
 const a=src().find(a=>a.present),i=src().indexOf(a);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(fauna.beginGrab(new Vector3(a.x,a.y,a.z),.0006),1);
 const [x,z]=worldAtShore(land,246,72);
 fauna.moveGrab(new Vector3(x,Math.max(.2,land.height(x,z)+.1),z));
 fauna.endGrab();
 assert.equal(dest()[0],a);
 assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried);
 assert.ok(!src()[i].present&&src()[i].site===a.site&&!src().some(b=>b.id===a.id));
 const before=json(a);
 sim.restorePopulation(json(sim.populationSnapshot()),land,e);
 assert.deepEqual(json(dest()),[before]);
 assert.ok(!src()[i].present);
 const ctx={land,ecology:e,seaLevel:.22,time:0,bioHours:sim.bioHours};
 for(let j=1;j<=120;j++)stepStriders(dest(),1/60,{...ctx,time:j/60});
 assert.ok(!dest()[0].releaseAlarm);
 const later={...ctx,bioHours:ctx.bioHours+72,time:200};
 stepStriders(dest(),0,later);
 stepStriders(src(),0,later);
 assert.equal(dest().length,0);
 assert.ok(src()[i].cycle>a.cycle&&src()[i].site===a.site&&src()[i].id!==a.id);
});

test('local salinity and a stopped ecological clock prevent a strike from charging the pond',()=>{
 for(const salt of [.09,.52])for(const hours of [0,.006]){
  const {a,env}=opening(),{ecology:e}=env;
  const land={...pond,environment:()=>({...soil,salinity:salt})};
  a.hazard=0;
  stepStriders([a],1/60,{...env,land,elapsedHours:hours,time:1/60});
  assert.ok(a.skate.grasp>0&&a.y>a.surface);
  if(salt>.4||!hours)assert.ok(!e.origins.surfaceHunt);
  else{
   assert.ok(e.origins.surfaceHunt.observed>0);
   const saved=json(e.snapshot());
   e.restore(saved);
   assert.deepEqual(e.origins.surfaceHunt,saved.origins.surfaceHunt);
   close(skimEmergence(e,a.foodSector));
  }
 }
});

test('the decision worker and main simulation agree on contact, prey stock and live visits',()=>{
 const land=new Wetland(seed,undefined,null,1,initialRunup),eco=ecology();
 eco.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'gulf');
 const survey=s=>s.sectorRecords.get(key).striders;
 const first=survey(sim).find(a=>a.present&&a.skate.grasp);
 first.hazard=0;
 const phase=first.skate.phase,initialLevel=first.surface;
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const world=new DecisionWorld({seed,climate:land.climate,state,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:land.climate.prevailingWindSpeed,heading:land.climate.prevailingWindHeading},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<4;i++){
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(json(survey(world.root.sim)),json(survey(sim)));
  assert.deepEqual(world.root.eco.origins.surfaceHunt,eco.origins.surfaceHunt);
  close(world.root.eco.resources.swaleLarvae,eco.resources.swaleLarvae);
 }
 close(first.surface,initialLevel,.002);
 assert.notEqual(first.skate.phase,phase);
 assert.ok(eco.origins.surfaceHunt.observed>0);
});

test('a delayed wave field resolves opening freeboard once and a subsequent trough breaks contact',()=>{
 const {a,env}=opening();
 const height=.033,sea={seaLevel:0,height:()=>height},offset=a.y-a.surface;
 const wave={...env,sea,time:1/120};
 stepStriders([a],1/120,wave);
 close(a.y-height,offset,.0003);
 assert.ok(a.skate.contacts>0&&a.initialY==null);
 const saved=json(a);
 sea.height=()=>-height;
 stepStriders([saved],1/120,{...wave,time:2/120});
 assert.ok(!saved.skate.contacts&&saved.vy<0);
 assert.ok(saved.y>height-.001);
});
