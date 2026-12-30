import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector,exchange} from '../src/asset-studio/coastal-population.js';
import {surveyFiddler,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {createCrabRig,stanceGrip} from '../src/asset-studio/coastal-kinematics.js';
import {cheliped} from '../src/asset-studio/crab-form.js';
import {marshShare} from '../src/asset-studio/marsh-fiddler.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {changeFood,localStock} from '../src/asset-studio/coastal-food.js';
import {stepTeal,tealSites,filterAtBill} from '../src/asset-studio/blue-winged-teal.js';
import {advanceSurfaceHunt,tealSeason,skimEmergence} from '../src/asset-studio/swale-emergence.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';

const key='gulf:0',bay='bay:0',seed=2187,id='gulf-marsh-fiddler';
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:78};
const near=(x,y=0,eps=1e-9)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const copy=o=>JSON.parse(JSON.stringify(o));
const present=a=>a.present;
function open(land){
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,climate);
 return {land,ecology,time:0,bioHours:0,seaLevel:0};
}
function coast(){
 const land=new Wetland(seed,climate,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const ctx=open(land);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:ctx.ecology,habitatTravel:true,
  smallBedWildlife:true,articulatedBirds:true});
 sim.spawnSector(0,land,'gulf');
 sim.spawnSector(0,land,'bay');
 return {...ctx,sim};
}
const crabs=sim=>sim.agents.filter(a=>a.guild==='fiddlerCrabs'&&a.sectorKey===bay);
const group=sim=>sim.sectorRecords.get(key).teal;
const census=sim=>crabs(sim).map(a=>[a.speciesId,a.slot,a.sex,a.width,a.crabStage,a.burrowY,a.displayPhase]).sort();
const field=()=>open({height:()=>-.08,climate:{...climate},environment:()=>({salinity:.12,slope:0})});
function sites(n=8){
 const rng=randomSequence(84);
 return Array.from({length:n},(_,i)=>tealSites([{x:10+i*2,z:3}],key,rng)).flat();
}

test('bank texture, salt and exposure partition one burrow inventory and save species-local slots',t=>{
 const soil={moisture:.92,salinity:.65,sandMobility:.02,organicMatter:.57,windExposure:.32};
 assert.ok(marshShare(soil)>.7);
 for(const control of [{salinity:0},{organicMatter:0},{moisture:.25},{windExposure:1},{sandMobility:.4}])
  near(marshShare({...soil,...control}));
 const {land,sim,ecology}=coast();
 const first=census(sim),a=crabs(sim).filter(q=>q.speciesId===id);
 assert.equal(first.length,10);
 assert.ok(a.length>0&&a.length<10&&a.some(p=>p.sex==='F'));
 assert.ok(a.some(p=>p.state==='waving')&&a.some(p=>p.state==='feeding'));
 for(const p of a){
  const count=[-1,1].filter(k=>cheliped(p,k)?.major).length;
  assert.equal(count,+(p.sex==='M'&&p.lifeStage==='adult'));
 }
 const chosen=smallWildlifeView(sim,land,id,{x:0,z:0});
 assert.ok(a.includes(chosen.subject));
 const pose=a.map(p=>[p.x,p.y,p.z,p.yaw,p.waveTimer,p.state,p.crabRig.legs[0].footX]);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(census(sim),first);
 assert.deepEqual(crabs(sim).filter(q=>q.speciesId===id).map(p=>[p.x,p.y,p.z,p.yaw,p.waveTimer,p.state,p.crabRig.legs[0].footX]),pose);
 archiveSector(sim,bay);
 sim.loadedSectors.delete(bay);sim.sectorRecords.delete(bay);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==bay);
 assert.equal(sim.fiddlerColonies.get(bay).residents.length,10);
 assert.equal(sim.archive.get(bay).rows.filter(r=>r[0]===id).length,0);
 sim.spawnSector(0,land,'bay');
 assert.deepEqual(census(sim),first);
 t.diagnostic(a.length+' Gulf marsh fiddlers and '+(10-a.length)+' sand fiddlers on one bank');
});

test('nearby species can neither fund a mixed brood nor donate their entire shared bank',()=>{
 const guild='fiddlerCrabs',sand='fiddler-crab',source='bay:1';
 const {ecology}=field();
 const crab=(speciesId,sex,slot,width)=>({guild,speciesId,slot,sex,band:'bay',sectorIdx:0,sectorKey:bay,age:200,
  homeAlong:slot,maxAge:1000,energy:.95,lifeStage:'adult',len:.015,width,height:.01,sizeScale:1});
 const mother=crab(id,'F',0,.016),male=crab(sand,'M',0,.02);
 const sim={agents:[mother,male],ecology,bioHours:2,day:195,smallBedWildlife:true};
 const sites=[mother,crab(id,'F',1,.02),crab(id,'F',2,.02)];
 const rec={habitat:new Map([[id,sites]]),band:'bay',sectorIdx:0,random:()=>0};
 exchange(sim,bay,rec,700);
 assert.equal(sim.agents.length,2);
 near(mother.energy,.95);
 // The donor bank has one individual of each species. Only a marsh
 // burrow is vacant, and the smaller animal carries one third of the mass.
 const migrant=crab(id,'M',0,.015),other=crab(sand,'M',0,.03);
 for(const c of [migrant,other])Object.assign(c,{sectorIdx:1,sectorKey:source});
 sim.agents=[migrant,other];
 const stock=k=>localStock(ecology,guild,k);
 const before=stock(source),total=before+stock(bay);
 exchange(sim,bay,rec,24);
 assert.equal(migrant.sectorKey,bay);
 assert.equal(other.sectorKey,source);
 near(before-stock(source),(before-.02)/3);
 near(total,stock(source)+stock(bay));
 assert.equal(sim.agents.length,2);
 // With compatible parents in occupied burrows and a vacancy the
 // same opportunity yields a juvenile, while charging both parents.
 migrant.slot=1;
 sim.agents=[mother,migrant];
 exchange(sim,bay,rec,700);
 assert.equal(sim.agents.length,3);
 const young=sim.agents[2];
 assert.equal(young.speciesId,id);
 assert.equal(young.slot,2);
 assert.equal(young.crabStage,0);
 assert.ok(mother.energy<.95&&migrant.energy<.95);
});

test('an exposed marsh crab loads its feet, turns continuously and retreats when the burrow floods',()=>{
 const ctx=coast(),a=crabs(ctx.sim).find(q=>q.speciesId===id&&q.state==='feeding'&&q.lifeStage==='adult');
 assert.ok(stanceGrip(a,ctx.land)>0);
 const dry=()=>-.1;
 Object.assign(ctx,{seaLevel:-.1,elapsedHours:.001,windSpd:0,windX:0,windZ:0,waterHeightAtFn:dry});
 const tick=()=>{
  const yaw=a.yaw;
  ctx.time+=1/60;
  a.phase+=6.5/60;
  updateAgentAI(a,1/60,ctx);
  const turn=a.yaw-yaw;
  assert.ok(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))<.16);
 };
 const {x,z}=a;
 for(let i=0;i<45;i++)tick();
 assert.ok(Math.hypot(a.x-x,a.z-z)>.01);
 for(const f of a.crabRig.legs)f.inSwing=true;
 near(stanceGrip(a,ctx.land));
 ctx.waterHeightAtFn=()=>a.burrowY+.2;
 for(let i=0;i<360&&a.alertStage!==3;i++)tick();
 assert.equal(a.state,'burrowed');
 near(a.x,a.burrowX);near(a.z,a.burrowZ);
 ctx.waterHeightAtFn=dry;
 for(let i=0;i<100;i++)tick();
 assert.equal(a.alertStage,0);
});

test('a feeding circuit opens with the spread and display pattern of a settled bank',t=>{
 const rng=randomSequence(552),land={height:()=>.18,shoreDistance:()=>221,climate};
 const ctx={land,seaLevel:0,elapsedHours:0,windSpd:0,windX:0,windZ:0,time:0};
 const list=Array.from({length:48},(_,i)=>{
  const width=.016+.014*rng(),phase=6.28*rng();
  return {id:i,speciesId:id,guild:'fiddlerCrabs',sex:'M',lifeStage:'adult',state:'feeding',
   width,height:width*.49,len:width*.66,sizeScale:1,age:220,maxAge:18720,alive:true,
   phase,displayPhase:phase,yaw:6.28*rng(),alertStage:0,fear:0,energy:.97,satiation:.93,hunger:.05,
   burrowX:0,burrowY:.18,burrowZ:0,x:0,y:.18+width*.45,z:0,vx:0,vz:0,bedY:.18};
 });
 function open(time){
  return list.map(src=>{
   const a={...src};
   createCrabRig(a,land);
   surveyFiddler(a,land,{tide:null},time,0);
   return a;
  });
 }
 function advance(group,time){
  ctx.time=time;
  for(const a of group){
   a.phase+=5/24;
   updateAgentAI(a,1/24,ctx);
  }
 }
 function measure(group){
  const mean=f=>group.reduce((s,a)=>s+f(a),0)/group.length;
  const r=a=>Math.hypot(a.x,a.z),w=a=>Number(a.state==='waving'),m=mean(r);
  assert.ok(group.every(a=>r(a)<24*a.width));
  return [m,Math.sqrt(mean(a=>r(a)**2)-m*m),mean(w),mean(a=>r(a)*w(a))-m*mean(w)];
 }
 const prior=open(-30);
 for(let i=1;i<=720;i++)advance(prior,(i-720)/24);
 const fresh=open(0);
 for(const time of [0,1/24]){
  if(time){advance(fresh,time);advance(prior,time);}
  const updated=measure(prior),initial=measure(fresh);
  t.diagnostic([initial,updated].map(row=>row.map(n=>n.toFixed(4)).join(' ')).join(' vs '));
  assert.ok(initial[1]>.02&&updated[1]>.02);
  for(const [i,tolerance] of [.043,.024,.24,.016].entries())near(initial[i],updated[i],tolerance);
 }
});

test('birds need an accessible food-bearing pond and seasonal passage',()=>{
 assert.ok(tealSeason(83)>tealSeason(20)&&tealSeason(265)>tealSeason(20));
 for(const change of [q=>q.land.climate.dayOfYear=170,q=>q.land.height=()=>-.9,
  q=>q.land.height=()=>0,q=>q.land.environment=()=>({salinity:.81,slope:0}),
  q=>changeFood(q.ecology,'swaleLarvae',key,-5)]){
  const ctx=field(),list=sites();
  change(ctx);
  stepTeal(list,0,ctx);
  assert.ok(!list.some(present));
 }
});
test('dabbling charges the reached patch once, leaves emergence independent, and debits no dry or deep bed',()=>{
 const ctx=field(),list=sites(2),eco=ctx.ecology;
 stepTeal(list,0,ctx);
 const a=list.find(present);
 assert.ok(a&&!eco.origins.dabbling);
 const balance=()=>eco.resources.swaleLarvae;
 const before=balance(),next=localStock(eco,'swaleLarvae','gulf:1');
 const control=field();
 for(let i=1;i<=100&&!a.intake;i++){
  ctx.time=i/48;
  stepTeal([a],1/48,ctx);
 }
 assert.ok(a.intake>0);
 const {tip,radius}=billLandmarks(a);
 assert.ok(Math.abs(tip.y-ctx.land.height(tip.x,tip.z))<2*radius);
 near(before-balance(),a.intake);
 near(localStock(eco,'swaleLarvae','gulf:1'),next);
 near(filterAtBill(copy(a),ctx));
 const surface=skimEmergence(eco,key);
 assert.ok(surface>0);
 const save=copy(eco.snapshot());
 eco.restore(save);
 advanceSurfaceHunt(eco,.1,78);advanceSurfaceHunt(control.ecology,.1,78);
 near(balance(),control.ecology.resources.swaleLarvae,1e-8);
 const {observed,background,recycled,exported}=eco.origins.dabbling;
 near(observed,a.intake);near(observed+background,recycled+exported);
 assert.ok(eco.energyFlow.replacedFeeding>.99*(a.intake+surface));
 near(filterAtBill(a,{...ctx,seaLevel:-1}));
 near(filterAtBill(a,{...ctx,land:{...ctx.land,height:()=>-2}}));
 near(filterAtBill({...a,carried:true},ctx));
 near(filterAtBill({...a,airborne:true},ctx));
});

test('fresh passage surveys and preceding visits converge at the same phase, before and after a live tick',t=>{
 const ctx=field(),running=sites(10);
 for(const p of running)p.interval=.8;
 const fresh=copy(running);
 ctx.time=-10;ctx.bioHours=-.8;
 stepTeal(running,0,ctx);
 for(let i=1;i<=240;i++){
  ctx.time=(i-240)/24;ctx.bioHours=ctx.time*ecologyHoursPerSecond;
  stepTeal(running,1/24,ctx);
 }
 const current=field();
 stepTeal(fresh,0,current);
 const sample=list=>list.filter(present).map(a=>[a.id,a.sex,a.len,a.state,a.x,a.y,a.z,a.yaw,a.bipedRig.motion.paddling,a.bipedRig.neckPitch]);
 const live=sample(fresh);
 assert.ok(live.length>=5&&new Set(live.map(p=>p[3])).size===2);
 assert.ok(new Set(live.map(p=>p[2])).size>4);
 function compare(){
  const old=sample(running),now=sample(fresh);
  assert.equal(old.length,now.length);
  for(const [i,row] of old.entries()){
   assert.deepEqual(row.slice(0,4),now[i].slice(0,4));
   for(let j=4;j<row.length;j++)near(row[j],now[i][j],.002);
  }
 }
 compare();
 for(const [env,list] of [[ctx,running],[current,fresh]]){
  env.time=1/24;env.bioHours=env.time*ecologyHoursPerSecond;
  stepTeal(list,1/24,env);
 }
 compare();
 t.diagnostic(live.length+' matched teal, '+live.filter(p=>p[3]==='dabbling').length+' dabbling');
});

test('floating feet exchange impulse with water, dry feet load the ground, and drawing never moves either',()=>{
 const ctx=field(),list=sites(2);
 stepTeal(list,0,ctx);
 const a=list.find(present),q=copy(a);
 const {x,z}=a;
 ctx.flow={x:.14,z:.1};
 ctx.exchange=new WaterExchange(ctx,1/60);
 ctx.land.height=()=>-.42;
 for(let i=1;i<=70;i++){
  ctx.time=i/60;
  stepTeal([a],1/60,ctx);
  stepTeal([q],1/60,{...ctx,exchange:null,seaLevel:-1,land:{...ctx.land,height:()=>-.08}});
 }
 ctx.exchange.finish();
 assert.ok(Math.hypot(a.x-x,a.z-z)>.01&&a.bipedRig.motion.paddling>0);
 assert.ok([...ctx.exchange.cells.values()].some(c=>Math.hypot(c.jx,c.jz)>0));
 assert.ok(q.bipedRig.motion.contacts>0&&!q.bipedRig.motion.paddling);
 const sim=new CoastalFaunaSim(seed);
 sim.sectorRecords.set(key,{teal:[a]});
 const before=copy(a);
 const draw=d=>collectFaunaEllipsoids(sim,{x:a.x+d,y:a.y,z:a.z},68,[],null,null,1,500);
 const detailed=draw(.82),distant=draw(35);
 assert.ok(detailed.length>distant.length&&distant.length>0);
 assert.deepEqual(detailed.filter(e=>e.featherMark).map(e=>e.featherMark.kind),[3,a.drake?1:2]);
 for(const row of detailed)assert.ok(Number.isFinite(row.cx+row.cy+row.cz));
 for(const m of ['bird-plumage','keratin','scaled-skin','fauna-eye-gloss'])
  assert.ok(detailed.some(row=>row.materialId===m),m);
 assert.deepEqual(copy(a),before);
});

test('a transferred teal stays unique through release, a save and a trip away',()=>{
 const {sim,land,ecology}=coast(),a=group(sim).find(present);
 const origin=group(sim),slot=origin.indexOf(a);
 const grab=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(grab.beginGrab(new Vector3(a.x,a.y,a.z),.004),1);
 assert.ok(a.carried);
 const [x,z]=worldAtShore(land,237,18);
 grab.moveGrab(new Vector3(x,1.5,z),new Vector3(.12,.25,.1));
 grab.endGrab();
 const flock=()=>sim.sectorRecords.get(bay).teal;
 assert.equal(flock()[0],a);
 assert.ok(a.releaseAlarm&&!origin[slot].present);
 const saved=copy(flock());
 sim.restorePopulation(copy(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(copy(flock()),copy(saved));
 const now=flock()[0];
 for(let i=1;i<=32;i++){
  const ctx={time:i/60,bioHours:i/750,land,ecology,seaLevel:0};
  stepTeal(flock(),1/60,ctx);
  stepTeal(saved,1/60,ctx);
 }
 assert.ok(now.airborne&&now.bipedRig.motion.lift>0);
 assert.deepEqual(copy(flock()),copy(saved));
 const record={hour:0,teal:copy(flock())};
 archiveSites(record,land,0,0);
 const frozen=copy(record);
 function visit(seconds){
  const back=returnSites({...sim,time:seconds},land,bay,record,'teal',0);
  stepTeal(back,0,{land,ecology,time:seconds,bioHours:0,seaLevel:0});
  return copy(back);
 }
 assert.deepEqual(visit(0),copy(saved));
 assert.deepEqual(visit(.25),visit(.25));
 assert.equal(visit(.25)[0].id,a.id);
 assert.deepEqual(copy(record),frozen);
});


test('a worker and the single-threaded coast advance the same bank residents and visitors',()=>{
 const {sim,land,ecology:eco}=coast();
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const world=new DecisionWorld({seed,climate:land.climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:land.climate.prevailingWindSpeed,
  heading:land.climate.prevailingWindHeading},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 const animals=s=>crabs(s).filter(a=>a.speciesId===id).concat(group(s).filter(present));
 assert.ok(animals(sim).some(a=>a.bipedRig)&&animals(sim).some(a=>a.crabRig));
 for(let i=0;i<5;i++){
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  const local=animals(sim),remote=animals(world.root.sim);
  assert.deepEqual(local.map(a=>a.id),remote.map(a=>a.id));
  for(const [j,a] of local.entries()){
   const b=remote[j];
   assert.equal(a.state,b.state);
   near(a.x,b.x);near(a.z,b.z);near(a.y,b.y);near(a.yaw,b.yaw);
   near(a.bipedRig?.neckPitch??a.waveTimer,b.bipedRig?.neckPitch??b.waveTimer);
  }
 }
});
