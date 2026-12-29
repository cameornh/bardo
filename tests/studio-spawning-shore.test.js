import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_COASTAL_CLIMATE,gulfTideState,coastalDatum} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {recentTide,surveyFlats,visitTide} from '../src/asset-studio/spawning-shore.js';
import {spawningIntent,adultTraits,incubate} from '../src/asset-studio/horseshoe-life.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {createWalker,walkBottom} from '../src/asset-studio/benthic-walker.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {bedById} from '../src/asset-studio/coastal-bed-stocks.js';

const key='gulf:0',climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:96,solarHour:9.8};
const species=bedById.get('horseshoe-crab');
const shore=(_,d,along)=>[d,along];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const balance=e=>assert.ok(Math.abs(e.marineBalance())<1e-10);
function flat(){
 const land={climate,barrierRunup:initialRunup,height:x=>.078*x};
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 ecology.reset(2187,climate);
 ecology.liveCalendar=true;
 ecology.waterTempC=23;
 ecology.tide=gulfTideState(climate);
 return {land,ecology,bioHours:0,time:0};
}
function resident(body,id,energy=.9,yaw=0){
 const a={...body,sectorKey:key,speciesId:species.id,id,lifeStage:'adult',energy,alive:true,yaw,
  sizeScale:1,vx:0,vz:0,vy:0,phase:0,gait:0,fear:0,satiation:.87,stateTimer:0,feedTimer:0};
 a.walk=createWalker(a);
 return a;
}

test('bottom area, oxygen, prey and local stock limit a patchy survey with no paired slots',()=>{
 const {land,ecology}=flat(),{at,low}=recentTide(land,ecology);
 const level=coastalDatum(at(low));
 const survey=(ground,e,seed)=>surveyFlats(ground,e,key,level,shore,randomSequence(seed));
 const counts=[];
 for(let seed=1;seed<=96;seed++){
  const sites=survey(land,ecology,seed);
  assert.deepEqual(sites,survey(land,ecology,seed));
  for(const a of sites){
   assert.ok(a.bedY+a.height<=level);
   assert.ok(sites.every(b=>b===a||distance(a,b)>=.5*(a.width+b.width)));
  }
  counts.push(sites.length);
 }
 assert.ok(counts.includes(0)&&counts.some(n=>n>3));
 const seed=1+counts.findIndex(n=>n>3);
 assert.deepEqual(survey({...land,height:()=>level+.2},ecology,seed),[]);
 for(const blocked of [['marineOxygen'],[species.pool],Object.keys(species.prey)]){
  const depleted={foodAt:(pool,k)=>blocked.includes(pool)?.02:ecology.foodAt(pool,k)};
  assert.deepEqual(survey(land,depleted,seed),[]);
 }
 balance(ecology);
});

function encounter(){
 const sim=flat(),{land,ecology}=sim;
 const create=(sex,x,z,id)=>resident(adultTraits(land,()=>.5,sex,x,z),id);
 const female=create('F',0,0,1),male=create('M',-.22,0,2),extra=create('M',-.65,.26,3);
 const group=[female,male,extra];
 ecology.tide={...ecology.tide,effectiveDatumM:.07,tideRateMPerHr:.01,springNeap:.9,waveRunupM:.09};
 const ctx={land,ecology,seaLevel:.07,time:0,bioHours:0,nearList:kind=>kind==='spawners'?group:[]};
 function tick(){
  ctx.time+=.05;ctx.bioHours+=.004;
  for(const a of group)stepBedAnimal(a,.05,ctx);
 }
 return {sim,female,male,extra,group,ctx,tick};
}
test('a second male leaves room for a pair, loses sight behind a wall and can approach when alone',()=>{
 const {female,male,extra,ctx,tick}=encounter();
 const intent=()=>spawningIntent(extra,.05,ctx,ctx.land.height(extra.x),ctx.seaLevel);
 assert.equal(intent().state,'attending pair');
 assert.equal(extra.attention.id,female.id);
 male.carried=true;
 assert.equal(intent().state,'following mate');
 male.carried=false;
 setBarriers(ctx.land,{version:1,parts:[{x:-.33,y:.02,z:.13,hx:.14,hy:.14,hz:.14,g:{radius:.14}}]});
 assert.notEqual(intent()?.state,'attending pair');
 assert.notEqual(intent()?.state,'following mate');
 setBarriers(ctx.land,null);
 const start=distance(extra,female);
 for(let i=0;i<34;i++)tick();
 assert.ok(distance(extra,female)<start-.12);
 assert.ok(distance(extra,male)>.5*(extra.width+male.width));
 assert.ok(extra.walk.contacts>0);
});

test('only one clutch is paid, only on a supported sheltered high tide, and the adults can leave',()=>{
 const {female,ctx,tick}=encounter(),life=ctx.ecology.benthicBrood;
 // A turn through half a circle takes time before the three-second pause.
 let elapsed=0;
 for(let i=0;i<140;i++){
  const before=life.clutches.length;
  tick();
  if(life.clutches.length>before)assert.ok(Math.abs(elapsed+.05-3)<1e-9);
  elapsed=female.pairing?.seconds??0;
 }
 assert.equal(life.clutches.length,1);
 assert.ok(female.spawnAfter>ctx.bioHours);
 assert.equal(life.clutches[0].mass,life.embryos);
 const before=female.x;
 ctx.ecology.tide.tideRateMPerHr=-.06;
 for(let i=0;i<90;i++)tick();
 assert.ok(female.x<before-.08);
 assert.equal(life.clutches.length,1);
 balance(ctx.ecology);
 for(const change of [
  c=>{c.group.splice(1);},
  c=>{c.ctx.ecology.tide.waveRunupM=.65;},
  c=>{c.ctx.ecology.tide.effectiveDatumM=-.18;},
  c=>{c.ctx.ecology.waterTempC=7;},
  c=>{c.ctx.ecology.tide.tideRateMPerHr=-.08;}
 ]){
  const c=encounter();
  change(c);
  for(let i=0;i<140;i++)c.tick();
  assert.equal(c.ctx.ecology.benthicBrood.clutches.length,0);
  balance(c.ctx.ecology);
 }
});

test('wind setup shifts the nesting window and a sheltered shore can admit a pair in rough weather',()=>{
 const onshore=gulfTideState(climate,0,{speed:12,heading:65});
 const offshore=gulfTideState(climate,0,{speed:12,heading:245});
 assert.equal(onshore.astroTideM,offshore.astroTideM);
 function dig(tide,exposure){
  const {female,male,ctx}=encounter();
  ctx.ecology.tide=tide;
  ctx.seaLevel=tide.effectiveDatumM;
  ctx.land.windExposure=()=>exposure;
  // Same shallow depth on both contours. Only one reaches high beach.
  const floor=ctx.seaLevel-.06;
  ctx.land.height=()=>floor;
  for(const a of [female,male]){
   a.y=floor+.5*a.height;
   a.walk.contacts=8;
  }
  female.yaw=Math.PI;
  spawningIntent(male,.05,ctx,floor,ctx.seaLevel);
  spawningIntent(female,.05,ctx,floor,ctx.seaLevel);
  return female.pairing?.seconds??0;
 }
 assert.ok(dig(onshore,1)>0);
 assert.equal(dig(offshore,1),0);
 const rough={...onshore,waveRunupM:.54};
 assert.equal(dig(rough,1),0);
 assert.ok(dig(rough,.35)>0);
});

// Independently integrate from low water at a finer 50 ms decision interval.
// Hold the food and wind fields fixed, with no predation or background flow.
function control(sim,group,at,hours){
 const {ecology,land}=sim,ctx={ecology,land,nearList:()=>group};
 for(let t=hours/.08;t>1e-8;){
  const dt=Math.min(.05,t);
  t-=dt;
  ctx.time=-t;ctx.bioHours=-.08*t;
  ctx.tide=at(-ctx.bioHours);ctx.seaLevel=coastalDatum(ctx.tide);
  incubate(sim,ctx,dt*.08);
  for(const a of group){
   const floor=land.height(a.x,a.z),goal=spawningIntent(a,dt,ctx,floor,ctx.seaLevel);
   walkBottom(a,dt,land,ctx.seaLevel,floor,goal?.heading??a.yaw,species.speed*(goal?.pace??0),undefined,undefined,false);
  }
 }
}

test('first visit and continued floods agree in spread, proximity and emergence of multiple nests',t=>{
 const sim=flat(),{at,low}=recentTide(sim.land,sim.ecology);
 assert.ok(low>10&&low<14);
 assert.ok(Math.abs(at(low).tideRateMPerHr)<.001);
 const obs=[[],[]];
 for(const seed of [1,6,7,11,13,15,18,21,22]){
  const random=randomSequence(seed);
  const sample=surveyFlats(sim.land,sim.ecology,key,coastalDatum(at(low)),shore,random)
   .map((p,i)=>resident(p,i+1,.55+.32*random(),2*Math.PI*random()));
  for(const [index,advance] of [visitTide,control].entries()){
   const beach=flat(),group=structuredClone(sample);
   advance(beach,group,at,low);
   balance(beach.ecology);
   const depths=group.map(a=>coastalDatum(at(0))-sim.land.height(a.x,a.z));
   const nests=beach.ecology.benthicBrood.clutches;
   obs[index].push([depths.filter(d=>d<.15).length,nests.length,
    group.filter(a=>group.some(b=>a.sex!==b.sex&&distance(a,b)<.6)).length]);
   if(index===0){
    for(const n of nests)assert.ok(n.laid<0&&n.patches.every(p=>p.age>0));
    for(const a of group){
     const before={x:a.x,z:a.z};
     stepBedAnimal(a,.05,{...beach,seaLevel:coastalDatum(at(0)),nearList:k=>k==='spawners'?group:[]});
     assert.ok(distance(before,a)<.015&&Number.isFinite(a.yaw));
    }
   }
  }
 }
 t.diagnostic('Shallow adults, nests and adjacent adults at 125 ms and 50 ms '+JSON.stringify(obs));
 for(const rows of obs){
  assert.ok(rows.some(r=>r[0]===0)&&rows.some(r=>r[0]>=3));
  assert.ok(rows.some(r=>r[1]>=2)&&rows.some(r=>r[2]>=3));
 }
 for(const i of [0,1,2]){
  const error=obs[0].reduce((s,r,k)=>s+Math.abs(r[i]-obs[1][k][i]),0);
  assert.ok(error<=obs[0].length,'mean absolute discrepancy exceeds one animal or nest');
 }
});

test('a real reach keeps its survivors and paid nests through saves, travel and eviction',()=>{
 const land=new Wetland(2187,climate,null,1,initialRunup);
 const {ecology}=flat(),sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{ecology,smallBedWildlife:true,habitatTravel:true});
 const reach='gulf:-4',load=()=>sim.spawnSector(-4,land,'gulf');
 const adults=()=>sim.agents.filter(a=>a.walk&&a.sectorKey===reach&&a.lifeStage==='adult');
 const identity=()=>adults().map(a=>[a.sex,a.len,a.spawnAfter??null]);
 const positions=()=>adults().map(a=>[a.x,a.y,a.z,a.yaw,a.walk.contacts,a.walk.sweep]);
 const save=()=>JSON.parse(JSON.stringify(sim.populationSnapshot()));
 function leave(){
  archiveSector(sim,reach);
  sim.loadedSectors.delete(reach);sim.sectorRecords.delete(reach);
  sim.agents=sim.agents.filter(a=>a.sectorKey!==reach);
 }
 load();
 const who=identity(),where=positions(),eggs=structuredClone(ecology.benthicBrood.clutches);
 assert.ok(who.length>2&&eggs.length>0);
 assert.equal(load(),false);
 sim.restorePopulation(save(),land,ecology);
 assert.deepEqual(identity(),who);
 assert.deepEqual(positions(),where);
 assert.deepEqual(ecology.benthicBrood.clutches,eggs);
 leave();
 const records=sim.archive.get(reach).rows.filter(row=>row[0]===species.id&&row[4]==='adult');
 for(const row of records)assert.deepEqual(Object.keys(row[24]),['pocket']);
 load();
 assert.deepEqual(identity(),who);
 assert.deepEqual(ecology.benthicBrood.clutches,eggs);
 adults()[0].alive=false;
 // Simulate pressure from 64 other occupied enclosures without rendering
 // or advancing those sectors. The oldest full record must be evicted.
 sim.archive.set(reach,{confined:true,rows:[]});
 for(let i=0;i<64;i++)sim.archive.set('other:'+i,{confined:true,rows:[]});
 leave();
 assert.ok(!sim.archive.has(reach)&&sim.tidalFlats.has(reach));
 sim.archive.clear();
 sim.restorePopulation(save(),land,ecology);
 load();
 assert.deepEqual(identity(),who.slice(1));
 assert.deepEqual(ecology.benthicBrood.clutches,eggs);
 assert.equal(sim.tidalFlats.size,0);
 balance(ecology);
});
