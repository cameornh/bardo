import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland,REED_TILE,plantedCrowns} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {gopherApple,gopherRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {flowerPoint,plantScreen} from '../src/asset-studio/plant-sight.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {driveReptile} from '../src/asset-studio/ground-stride.js';
import {reptileFrame,reptileHead,mouthContact} from '../src/asset-studio/reptile-anatomy.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {stepAnoles} from '../src/asset-studio/green-anole.js';
import {stemSurface,perchSurface,stemFooting} from '../src/asset-studio/scrub-perch.js';
import {baskingTemperature,huntingWindow,scrubAccess,smallPrey} from '../src/asset-studio/scrub-foraging.js';
import {localStock,remainingLoss} from '../src/asset-studio/coastal-food.js';
import {insectMass,insectTransferError} from '../src/asset-studio/coastal-insect-audit.js';

const seed=2187,key='gulf:0',kind='sand-field-cricket',id=gopherApple.id;
const land=new Wetland(seed,undefined,null,1,initialRunup);
const library=exampleWorlds.find(w=>w.id==='wetland').create(null,seed,{live:true});
const assets=reedFamily(library,true);
const plots=new Map();
function crowns(x,z,bed=land){
 const key=x+'/'+z;
 if(!plots.has(key))plots.set(key,plantedCrowns(bed,x,z,assets,[]));
 return plots.get(key);
}
const json=x=>JSON.parse(JSON.stringify(x));
const close=(v,w=0,t=1e-10)=>assert.ok(Math.abs(v-w)<t,v+' vs '+w);
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const sd=v=>Math.sqrt(mean(v.map(x=>x*x))-mean(v)**2);
const eco=()=>{
 const e=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true});
 e.reset(seed,land.climate);return e;
};

test('gopher apple shares the dry ridge survey and seasons with the visible and worker plants',()=>{
 const asset=assets.find(a=>a.speciesId===id);
 const palette=new Map(library.materials.map(m=>[m.id,m]));
 assert.ok(instancedReed(asset));
 for(const p of asset.parts){
  const marks=seasonalMarks(id,p);
  assert.ok(marks.every(m=>supportedMark(p,m,palette)));
  assert.ok(marks.filter(m=>m.id.startsWith('leaf-')).length>=10);
  for(const fruit of marks.filter(m=>m.id.startsWith('fruit-'))){
   assert.ok(marks.some(m=>m.id.startsWith('bloom-')&&m.root.join()===fruit.root.join()));
  }
 }
 const ctx={land,plantAssets:assets,seaLevel:0};
 const area=land.transectViewpoints().scrub.target;
 const shot=land.crownView(assets,area,id);
 assert.ok(shot);
 const [tx,,tz]=shot.target.map(v=>Math.floor(v/REED_TILE));
 const sites=crowns(tx,tz),plant=sites.find(p=>p.speciesId===id);
 assert.ok(plant);
 assert.deepEqual(sites.filter(p=>p.speciesId!==id),plantedCrowns(land,tx,tz,assets.map(a=>a===asset?null:a),[]));
 const worker={...ctx,plantAssets:assets.map(a=>a===asset?{screen:structuredClone(plantScreen(asset))}:null)};
 const point=flowerPoint(ctx,plant,155);
 assert.ok(point&&point.y>plant.y);
 assert.deepEqual(point,flowerPoint(worker,plant,155));
 assert.equal(flowerPoint(ctx,plant,256),null);
 assert.equal(growthOnDay(plantWindow(id,'fruit-0'),256),1);
 assert.equal(growthOnDay(plantWindow(id,'fruit-0'),155),0);
});

test('rhizome ages and gap occupation agree with long-lived stands, and flood or salt excludes them',()=>{
 const soil={waterTable:.2,elevation:1.5,salinity:.07,saltSpray:.46,moisture:.18,slope:.03,
  organicMatter:.23,duneCover:.83,sandMobility:.12,burial:0,rosemaryInhibition:0};
 const rng=randomSequence(171);
 const bed={climate:{},shoreDistance:()=>66,environment:()=>soil};
 for(const moisture of [.18,.45]){
  soil.moisture=moisture;
  const {arrival,loss,fit}=gopherRates(soil,0),ages=[],control=[];
  let shoots=0;
  // Widely separated plots isolate the rate law from self-thinning.
  for(let k=0;k<300;k++){
   const out=[];
   recruitStolons(bed,k,0,200,out,0,rng,gopherApple);
   for(const p of out){
    if(!p.parent){ages.push(p.years);continue;}
    const q=out.find(r=>r.id===p.parent);
    assert.equal(p.origin,'rhizome');
    close((q.years-p.years)*(.42+.86*fit),Math.hypot(q.x-p.x,q.z-p.z),1e-8);
    shoots++;
   }
  }
  for(let i=0;i<6000;i++){
   let t=0;
   while((t-=Math.log1p(-rng())/arrival)<85){
    const end=t-Math.log1p(-rng())/loss;
    if(end>=85){control.push(85-t);break;}
    t=end;
   }
  }
  close(ages.length/6000,control.length/6000,.035);
  close(mean(ages)*loss,mean(control)*loss,.13);
  close(sd(ages)*loss,sd(control)*loss,.18);
  assert.ok(shoots>30);
 }
 for(const change of [{salinity:.5},{waterTable:1.47},{rosemaryInhibition:1},{burial:.2},{duneCover:0}]){
  assert.equal(gopherRates({...soil,...change},0).arrival,0);
 }
});

const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco(),habitatTravel:true,smallBedWildlife:true,
 marshAssets:assets,marshCrowns:crowns});
sim.spawnSector(0,land,'gulf');
const survey=()=>sim.sectorRecords.get(key).anoles;
const first=()=>structuredClone(survey().find(a=>a.present));

test('a broad stem supports feet, a severed one loses support, and the survey survives both render distances',()=>{
 const a=structuredClone(survey().find(p=>p.branch&&p.present&&p.stride.contacts));
 assert.ok(a);
 const ctx={land,ecology:sim.ecology,time:0,seaLevel:0,bioHours:0,plantAssets:assets};
 const p=a.branch,perch=perchSurface(ctx,p);
 const branch=stemSurface({x:0,y:1,z:0},{x:0,y:1.2,z:1},.02);
 close(branch.height(0,.5),1.1+.02*Math.sqrt(1.04));
 assert.equal(branch.height(.021,.5),-Infinity);
 assert.equal(branch.height(0,-.03),-Infinity);
 const lean=perchSurface({...ctx,plantAssets:assets.map(asset=>({screen:asset===assets[p.variant]?structuredClone(plantScreen(asset)):null}))},p);
 close(perch.height(a.x,a.z),lean.height(a.x,a.z));
 assert.ok(a.y-land.height(a.x,a.z)>.03);
 const camera=smallWildlifeView(sim,land,a.kind,new Vector3(a.x,a.y,a.z));
 assert.equal(camera.subject.id,a.id);
 const before=json(survey());
 const count=position=>{
  const subset={sectorRecords:new Map([[key,{anoles:[a]}]]),land,agents:[]};
  const rows=collectFaunaEllipsoids(subset,position,68,[],null,null,1,820);
  assert.ok(rows.every(r=>Number.isFinite(r.cx+r.cy+r.cz)&&r.materialId));
  return rows.length;
 };
 const near=count(new Vector3(...camera.position)),far=count(new Vector3(a.x,a.y+5,a.z));
 assert.ok(near>far&&far>=12);
 assert.deepEqual(json(survey()),before);
 const h=a.y;
 // Drop a different visitor with no knowledge of this branch, restoring
 // support through the same plant query the worker uses for sight.
 const stranger=first();
 Object.assign(stranger,{x:a.x,z:a.z,y:h+.065,yaw:a.yaw,branch:null,stride:null});
 const field={...ctx,plantSites:crowns};
 const floor=stemFooting(field,stranger);
 close(floor.height(a.x,a.z,h),perch.height(a.x,a.z));
 assert.ok(floor.height(a.x,a.z,h-.04)<h-.04);
 for(let i=1;i<=22;i++){
  field.time=i/60;
  driveReptile(stranger,1/60,{...field,footingSurface:stemFooting(field,stranger)});
 }
 assert.ok(stranger.y-land.height(a.x,a.z)>.03&&stranger.stride.contacts>0);
 ctx.physics={stand:{parked:new Map([[p.id,{saved:new Map([[p.part,{jointBroken:true}]])}]])}};
 assert.equal(perchSurface(ctx,p),undefined);
 for(let i=1;i<=24;i++){
  ctx.time=i/60;stepAnoles([a],1/60,ctx);
  if(i===1)assert.ok(a.y<h&&a.y>h-.008);
 }
 assert.ok(a.y<h-.015&&a.stride.contacts>0);
});


function huntingTrial(e,changes={},climate={}){
 const a=first();
 const prey={kind,adult:true,foodSector:key,present:true,id:'caller',x:.18,y:.007,z:.135,voice:1,...changes};
 Object.assign(a,{x:0,z:0,homeX:0,homeZ:0,y:reptileFrame(a).base,yaw:0,bed:0,bedY:0,stride:null,branch:null});
 const field={land:{height:()=>0,climate:{...land.climate,...climate}},ecology:e,
  time:0,seaLevel:-1,bioHours:0,windSpeed:1,sector:{callSites:[prey]}};
 driveReptile(a,0,field);
 return {a,prey,field};
}

test('warm, visible, reachable prey elicit a turn, physical strike and a single stage-specific debit',()=>{
 const e=eco();
 const {a,field,prey}=huntingTrial(e);
 const stock=stage=>localStock(e,kind+'.'+stage,key);
 const adults=stock('adults'),young=stock('nymphs');
 const run=frames=>{
  for(let i=0;i<frames;i++){
   field.time+=1/60;
   const yaw=a.yaw;
   stepAnoles([a],1/60,field);
   assert.ok(Math.abs(a.yaw-yaw)<.17);
  }
 };
 run(1);
 assert.equal(a.attention.id,prey.id);
 assert.ok(a.gazeYaw>0&&a.yaw>0&&a.yaw<.15);
 assert.equal(stock('adults'),adults);
 for(let i=0;prey.present&&i<80;i++)run(1);
 assert.ok(!prey.present&&a.intake>0&&mouthContact(a,prey,dimensions(prey).l));
 const strike=a.intake;
 run(20);
 close(a.intake,strike);
 close(young,stock('nymphs'));
 close(adults-stock('adults'),.012);
 assert.ok(a.speed<.03&&a.stride.contacts>0);
 const loss=stage=>remainingLoss(structuredClone(e),kind+'.'+stage,key,.25,.1,insectMass[stage],'anole');
 close(loss('adults'),.088);
 close(loss('nymphs'),.1);
 close(insectTransferError(e,kind));
 e.step(2,land.climate);
 for(const id of [kind,'seaside-grasshopper']){
  const {observed,background}=e.insectBudgets[id].audit.departures;
  assert.ok(background.nymphs>0);
  close(observed.adults,id===kind?strike:0);
  if(id!==kind)close(background.adults,0);
  close(insectTransferError(e,id));
 }
});

test('shelter, cold and darkness suppress hunts and another visible insect can draw the gaze',()=>{
 const e=eco();
 const large={kind:'seaside-grasshopper',adult:true,voice:1};
 assert.ok(!smallPrey(large,.15)&&smallPrey(large,.25)&&smallPrey({...large,adult:false},.15));
 for(const [preyOptions,climate] of [[{sheltered:true},{}],[{carried:true},{}],[{kind:'seaside-grasshopper'},{}],
  [{},{solarHour:1}],[{},{airTemperature:4}]]){
  const {a,field,prey}=huntingTrial(e,preyOptions,climate);
  for(let i=1;i<=70;i++){
   field.time=i/60;
   stepAnoles([a],1/60,field);
  }
  assert.ok(prey.present&&!a.intake&&a.state!=='stalking');
 }
 const {a,field,prey}=huntingTrial(e);
 stepAnoles([a],1/60,field);
 assert.ok(a.gazeYaw>0);
 prey.sheltered=true;
 field.sector.grasshoppers=[{...prey,kind:'seaside-grasshopper',adult:false,id:'nymph',x:.4,z:-.32,sheltered:false}];
 for(let i=1;i<=25;i++){
  field.time=i/60;
  stepAnoles([a],1/60,field);
 }
 assert.equal(a.attention.id,'nymph');
 assert.ok(a.gazeYaw<0&&a.yaw<0);
 assert.equal(scrubAccess({succession:{background:{scrub:0,foredune:0},patches:{}}},key),0);
 assert.equal(huntingWindow(27,.08),0);
 assert.ok(baskingTemperature(18,.9,2)>baskingTemperature(18,.9,12));
});

test('fresh visits match spread and speed after turnover in continuous play, and disappear without cover',()=>{
 const e=eco(),rng=randomSequence(904);
 const sites=Array.from({length:60},(_,i)=>({site:'plot/'+i,kind:'green-anole',seed:rng()*4294967296>>>0,
  homeX:0,homeZ:0,offset:rng(),interval:1.5+2.5*rng()}));
 const direct=structuredClone(sites);
 const field={land:{height:()=>0,climate:land.climate},ecology:e,seaLevel:-1,windSpeed:3};
 for(let i=0;i<=24*52;i++){
  field.time=i/24;field.bioHours=field.time*.08;
  stepAnoles(sites,i?1/24:0,field);
 }
 stepAnoles(direct,0,field);
 assert.deepEqual(direct.map(a=>a.id),sites.map(a=>a.id));
 const live=sites.filter(a=>a.present),fresh=direct.filter(a=>a.present);
 assert.ok(live.length>=45);
 assert.deepEqual(fresh.map(a=>a.len),live.map(a=>a.len));
 for(const measure of [a=>a.speed,a=>Math.hypot(a.x,a.z)]){
  const initial=fresh.map(measure),later=live.map(measure);
  assert.ok(sd(later)>.03);
  close(mean(initial),mean(later),.022);
  close(sd(initial),sd(later),.022);
 }
 const baseline=sites.filter(a=>a.state==='searching').length;
 assert.ok(baseline>0&&baseline<sites.length);
 assert.equal(direct.filter(a=>a.state==='searching').length,baseline);
 e.succession.background={scrub:0,foredune:0};
 field.bioHours+=5;
 stepAnoles(sites,0,field);
 assert.equal(sites.filter(a=>a.present).length,0);
});

test('travel, reload and a carried move preserve one independent lizard and its solved joints',()=>{
 const rec={hour:sim.bioHours,anoles:json(survey())};
 const before=json(rec.anoles);
 archiveSites(rec,land,0,sim.time);
 const bare=json(rec);
 function revisit(seconds){
  const time=sim.time+seconds;
  const sites=returnSites({...sim,time},land,key,rec,'anoles',0);
  stepAnoles(sites,0,{land,ecology:sim.ecology,time,bioHours:sim.bioHours,seaLevel:0,plantAssets:assets});
  return json(sites);
 }
 assert.deepEqual(revisit(0),before);
 const advanced=revisit(1);
 assert.deepEqual(advanced,revisit(1));
 assert.deepEqual(advanced.map(a=>a.id),before.map(a=>a.id));
 assert.deepEqual(json(rec),bare);
 sim.spawnSector(1,land,'gulf');
 const a=survey().find(p=>p.present);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 assert.equal(fauna.beginGrab(new Vector3(a.x,a.y,a.z),.001),1);
 const [x,z]=worldAtShore(land,87,72),height=land.height(x,z);
 fauna.moveGrab(new Vector3(x,height+.24,z));
 assert.ok(a.carried);
 fauna.endGrab();
 const destination=()=>sim.sectorRecords.get('gulf:1').anoles.find(p=>p.id===a.id);
 assert.equal(destination(),a);
 assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried&&a.y>height+.14);
 assert.ok(!survey().some(p=>p.id===a.id));
 const saved=json(a);
 sim.restorePopulation(json(sim.populationSnapshot()),land,sim.ecology);
 assert.deepEqual(json(destination()),saved);
 const q=destination();
 for(let i=1;i<=55;i++)stepAnoles([q],1/60,{land,ecology:sim.ecology,time:i/60,bioHours:0,seaLevel:0,plantAssets:assets});
 assert.ok(q.y<saved.y&&Math.hypot(q.x-x,q.z-z)>.018);
});

test('worker and local decisions keep identical contact, attention and visitor identities',()=>{
 const ecology=eco();
 const worldSim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true});
 worldSim.spawnSector(0,land,'gulf');
 const state=structuredClone(new WildlifeState().encode({sim:worldSim,eco:ecology}));
 const world=new DecisionWorld({seed,climate:land.climate,state,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,
  wind:{speed:land.climate.prevailingWindSpeed,heading:land.climate.prevailingWindHeading},
  climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<3;i++){
  ecology.advanceRealSeconds(input.dt,input.climate,input.wind);
  worldSim.stimuli.setPlayer(null,input.dt);
  worldSim.step(input.dt,land,input.wind,null,ecology,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(json(world.root.sim.sectorRecords.get(key).anoles),json(worldSim.sectorRecords.get(key).anoles));
 }
});
