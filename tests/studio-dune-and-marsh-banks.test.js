import test from 'node:test';
import assert from 'node:assert/strict';
import {pickAnimal} from '../src/asset-studio/island-shore/animal-contact.js';
import {Ray,Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {sandCordgrass as grass} from '../src/asset-studio/salt-marsh.js';
import {recruitStolons} from '../src/asset-studio/drift-seed.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {advanceDunes,bankGrassShare,duneBalance,seedCacheErrors} from '../src/asset-studio/coastal-dunes.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {seedMarshBed} from '../src/asset-studio/ribbed-mussel.js';
import {waterFood} from '../src/asset-studio/eastern-oyster.js';
import {stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {marshMudCrab as crab,reefColonists} from '../src/asset-studio/reef-traits.js';
import {recruitRim,reefDemand} from '../src/asset-studio/reef-settlement.js';
import {moveResident} from '../src/asset-studio/reef-motion.js';
import {reefParts} from '../src/asset-studio/reef-form.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {coastalDatum,gulfTideState} from '../src/asset-studio/coastal-climate.js';

const copy=x=>JSON.parse(JSON.stringify(x)),seed=2187,key='bay:0';
const close=(a,b=0,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
const sd=xs=>Math.sqrt(mean(xs.map(v=>v*v))-mean(xs)**2);
const land=new Wetland(seed,undefined,null,1,initialRunup);
const level=coastalDatum(gulfTideState(land.climate));
const scene=exampleWorlds.find(w=>w.id==='wetland');
const library=scene.create(null,seed,{live:true}),assets=reedFamily(library,true);
const ecology=()=>{
 const e=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true});
 e.reset(seed,land.climate);
 return e;
};

test('sand cordgrass occupies moist sand at the dune pond edge and keeps stem and seed attachments',()=>{
 assert.ok(!reedFamily(scene.create(null,seed),true).some(a=>a.speciesId===grass.id));
 validateLibrary(copy(library));
 const index=assets.findIndex(a=>a.speciesId===grass.id),asset=assets[index];
 assert.equal(asset.speciesId,grass.id);
 assert.equal(assets[index-1].speciesId,'dune-sandspur');
 assert.ok(instancedReed(asset)&&assets.reduce((sum,a)=>sum+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const materials=new Map(library.materials.map(m=>[m.id,m]));
 let heads=0;
 for(const stem of asset.parts){
  const organs=seasonalMarks(grass.id,stem);
  for(const m of organs){
   assert.ok(supportedMark(stem,m,materials),m.id);
   if(!m.id.startsWith('fruit-'))continue;
   const flower=organs.find(f=>f.id===m.id.replace('fruit-','spikelet-'));
   assert.deepEqual(flower.root,m.root);
   const open=plantWindow(grass.id,flower.id),fill=plantWindow(grass.id,m.id);
   assert.ok(growthOnDay(open,101)>.95&&growthOnDay(fill,162)>.95);
   close(growthOnDay(fill,101));close(growthOnDay(open,162));close(growthOnDay(fill,250));
   heads++;
  }
 }
 assert.ok(heads>0);
 const v=land.crownView(assets,land.transectViewpoints().swale.target,grass.id);
 const tx=Math.floor(v.target[0]/REED_TILE),tz=Math.floor(v.target[2]/REED_TILE);
 const crowns=()=>land.crowns(tx,tz,assets).filter(p=>p.speciesId===grass.id);
 const patch=crowns();
 assert.ok(patch.length&&patch.every(p=>p.years>0&&grass.rates(land.environment(p.x,p.z)).fit>0));
 land.crowns(tx+8,tz-3,assets);
 assert.deepEqual(crowns(),patch);
});

test('root age and recruitment agree with long runs under two salt exposures',t=>{
 const site={waterTable:.1,elevation:.24,moisture:.85,salinity:.08,slope:.11,sandMobility:.08};
 for(const change of [{moisture:.35},{waterTable:.45},{waterTable:-.2},{salinity:.66},{burial:.22},{sandMobility:1}]){
  close(grass.rates({...site,...change}).arrival);
 }
 const rng=randomSequence(11735),n=6000;
 const counts=[];
 for(const salinity of [.08,.362]){
  const e={...site,salinity},bed={climate:{},shoreDistance:()=>72,environment:()=>e};
  const {arrival,loss,fit}=grass.rates(e);
  const recruits=[],ages=[];
  let daughters=0;
  for(let i=0;i<n/20;i++){
   const out=[];
   recruitStolons(bed,i,0,1e4,out,0,rng,grass);
   for(const p of out){
    if(!p.parent){recruits.push(p);continue;}
    const parent=out.find(a=>a.id===p.parent);
    close((parent.years-p.years)*(.42+.86*fit),Math.hypot(p.x-parent.x,p.z-parent.z),1e-8);
    assert.equal(p.origin,'rhizome');
    daughters++;
   }
  }
  // Independent alternating exposed/occupied periods on a sparse bank.
  for(let i=0;i<n;i++){
   let d=0;
   while((d-=Math.log1p(-rng())/arrival)<80){
    const start=d;
    if((d-=Math.log1p(-rng())/loss)>80)ages.push(80-start);
   }
  }
  const sampled=recruits.map(p=>p.years);
  counts.push(sampled.length);
  assert.ok(daughters>0&&mean(recruits.filter(p=>p.years>1).map(p=>p.size))>
   1.6*mean(recruits.filter(p=>p.years<.16).map(p=>p.size)));
  close(sampled.length/n,ages.length/n,.035);
  close(mean(sampled),mean(ages),.24);
  close(sd(sampled),sd(ages),.29);
  t.diagnostic(JSON.stringify({salinity,count:[sampled.length,ages.length],ages:[mean(sampled),mean(ages)],sd:[sd(sampled),sd(ages)]}));
 }
 assert.ok(counts[0]>2*counts[1]);
});

test('the early grain crop draws from the existing grass canopy and disappears in dry or salty sand',()=>{
 const moist={seedMoisture:.87,seedSalt:.1,burial:.01};
 assert.ok(bankGrassShare(moist)>0);
 for(const change of [{seedMoisture:.2},{seedSalt:.7},{burial:.2}])close(bankGrassShare({...moist,...change}));
 function crop(day,rainRecharge){
  const e=ecology();
  for(const k in e.seedLots)e.seedLots[k]=0;
  e.startShoreBudget();
  for(let i=0;i<24;i++)advanceDunes(e,6,{season:{day},solarHour:0,windSpeed:3,marineLight:0,airTemperature:26,
   sandTempC:28,rainRecharge,evapDemand:1,overwashFlux:0,sandPotential:0});
  for(const k of ['fruit','seeds'])close(duneBalance(e,k));
  for(const err of seedCacheErrors(e))close(err);
  return e.seedLots;
 }
 close(growthOnDay(plantWindow('sea-oats','spikelet-'),105));
 close(crop(40,1).fruitOats);
 close(crop(105,0).fruitOats);
 const warm=crop(105,1);
 assert.ok(warm.fruitOats>0&&warm.seedsCold>0&&warm.carriedCold>0);
});

const crabs=rec=>rec.encrusters.filter(a=>a.speciesId===crab.id);
const bivalves=rec=>rec.encrusters.filter(a=>a.byssus);
function visit(){
 const e=ecology(),sim=Object.assign(new CoastalFaunaSim(seed),{ecology:e,land,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'bay');
 return {sim,e,rec:sim.sectorRecords.get(key)};
}
const sample=visit().rec;

test('a flooded stem bed recruits walkers into free space without importing the rock reef community',()=>{
 const shell=bivalves(sample).find(a=>a.len>.04);
 const b=sample.bases.find(s=>s.id===shell.baseId);
 assert.deepEqual(reefColonists(true,b),[crab]);
 assert.ok(!reefColonists(true,{oyster:true}).includes(crab));
 const food=waterFood(ecology(),key);
 function arrive(patch={},changes={},water={},height=b.y+.4,peers=[]){
  const site={...b,rim:{[crab.id]:{count:0,left:0}},...patch};
  return recruitRim(site,{...shell,...changes},crab,1,height,land,null,{...food,...water},undefined,peers);
 }
 const a=arrive();
 assert.ok(a&&a.y>=land.height(a.x,a.z)&&!a.cement);
 for(const blocked of [arrive({broken:true}),arrive({salt:0}),arrive({},{alive:false}),
  arrive({},{cement:false}),arrive({},{len:.003}),arrive({},{},{larvae:0}),
  arrive({},{},{oxygen:0}),arrive({},{},{},b.y),arrive({},{},{},undefined,[a])])assert.ok(!blocked);
 assert.ok(crabs(sample).length&&sample.encrusters.every(a=>a.byssus||a.speciesId===crab.id));
 // A saved bank can receive new arrivals through the live tide alone.
 const e=ecology(),rec={bases:[copy(b)],encrusters:[copy(shell)],marshBed:true};
 rec.bases[0].rim={[crab.id]:{count:0,left:0}};
 const step=seaLevel=>stepEncrusters(rec,key,.025,{land,seaLevel,habitatTravel:true,ecology:e,elapsedHours:.02});
 const total=()=>e.resources.meiofauna+e.resources.plankton+e.resources.phytoplankton+
  e.resources.sedimentFood+(rec.biodeposits??0)+rec.encrusters.reduce((s,a)=>s+a.massStock,0);
 const before=total(),balance=e.marineBalance(),larvae=e.foodAt('plankton',key);
 step(b.y-.25);
 assert.equal(crabs(rec).length,0);
 step(b.y+.25);
 const [newcomer]=crabs(rec);
 assert.ok(newcomer?.alive&&e.foodAt('plankton',key)<larvae);
 const meals=e.marineBudget.meals,prey=e.foodAt(crab.food,key);
 for(let i=0;i<20;i++)step(b.y+.25);
 assert.ok(e.marineBudget.meals>meals&&e.foodAt(crab.food,key)<prey);
 for(const [stock,contact,h] of [[food,false,1],[{...food,[crab.food]:0},true,1],[food,true,-1]]){
  close(reefDemand(newcomer,1,h,12,stock,contact));
 }
 newcomer.life=newcomer.age+.001;
 step(b.y+.25);
 assert.ok(!newcomer.alive&&!rec.encrusters.includes(newcomer));
 close(total(),before);close(e.marineBalance(),balance);
});

test('marsh residents inherit a range of ages and flooded shelter from the same local tide',t=>{
 const e=ecology(),start=e.marineBudget.filterFeeding;
 function sampleBanks(years){
  const ages=[],lengths=[],counts=[],hosts=[],cover=[];
  let shift=0;
  for(let i=-6;i<9;i++){
   const rec={};
   seedMarshBed(rec,land,i,worldAtShore,{ecology:e},randomSequence(781+i),years,true);
   const group=crabs(rec),shells=bivalves(rec);
   counts.push(group.length);
   hosts.push(shells.reduce((s,b)=>s+b.len,0));
   for(const a of group){
    assert.ok(a.age>0&&a.age<a.life&&a.stride.feet.length===8);
    ages.push(a.age);lengths.push(a.len);cover.push(+!!a.refuge);
    const x=a.x,z=a.z;
    moveResident(a,1/60,{land,time:1/60},level,shells);
    shift=Math.max(shift,Math.hypot(a.x-x,a.z-z)/a.len);
   }
  }
  const corr=mean(counts.map((n,i)=>(n-mean(counts))*(hosts[i]-mean(hosts))))/(sd(counts)*sd(hosts));
  return {n:ages.length,age:mean(ages),spread:sd(ages),length:mean(lengths),patch:sd(counts),corr,cover:mean(cover),shift};
 }
 const now=sampleBanks(5),long=sampleBanks(12);
 t.diagnostic(JSON.stringify({now,long}));
 for(const a of [now,long]){
  assert.ok(a.n>20&&a.patch>1&&a.spread>100&&a.cover>0&&a.cover<1&&a.corr>0);
  assert.ok(a.shift<.15);
 }
 close(now.age,long.age,115);close(now.spread,long.spread,80);
 close(now.length,long.length,.002);close(now.n/15,long.n/15,2);
 close(e.marineBudget.filterFeeding,start);
});

test('crabs need traction to retreat, turn their eyes first and lose shelter when a valve lifts',()=>{
 const a=copy(crabs(sample).find(a=>a.refuge)),shell=copy(bivalves(sample).find(s=>s.id===a.refuge.key));
 assert.ok(smallWildlifeView({sectorRecords:new Map([[key,sample]])},land,crab.id,a));
 const before=copy(a);
 for(const detail of [true,false]){
  const parts=reefParts(a,detail);
  assert.equal(parts.filter(q=>q.materialId==='fauna-eye-gloss').length,2);
  assert.equal(parts.filter(q=>q.palm).length,4);
  assert.ok(parts.every(q=>q.materialId&&q.l*q.h*q.w>0));
 }
 assert.deepEqual(copy(a),before);
 shell.carried=true;
 moveResident(a,.02,{land},level,[shell]);
 assert.equal(a.refuge,null);
 const flat={height:()=>0},player={x:0,y:.08,z:.03,vx:0,vz:0};
 delete a.stride;
 Object.assign(a,{x:0,y:.52*a.height,z:0,yaw:0,vx:0,vy:0,vz:0,alarm:0,attention:null,gazeYaw:0,gazeWeight:0});
 for(let i=0;i<20;i++)moveResident(a,1/60,{land:flat,time:i/60},.2,[]);
 for(let i=0;i<215;i++){
  const time=1+i/60,yaw=a.yaw;
  moveResident(a,1/60,{land:flat,time,stimuli:{land:flat,time,player:i<25?player:null}},.2,[]);
  assert.ok(Math.abs(yaw-a.yaw)<.22);
  if(!i)assert.ok(a.attention.kind==='player'&&a.gazeYaw>Math.abs(a.yaw));
  if(i===24)assert.ok(a.z<-.25*a.len&&a.yaw>.8&&a.stride.contacts>0);
 }
 assert.ok(!a.attention&&a.alarm<.01&&Math.hypot(a.vx,a.vz)<.0001);
 const y=a.y;
 assert.equal(moveResident(a,.04,{land:{height:()=>-.12}},.2,[]),false);
 assert.ok(a.y<y&&a.y>-.12&&a.falling&&!a.stride.contacts);
});

test('the camera, picking and all eight legs agree on soft sediment without moving the physical body',()=>{
 const {sim,rec}=visit();
 const a=crabs(rec).find(a=>!a.tile&&!a.refuge&&!a.falling);
 sim.sectorRecords.set(key,{encrusters:[a]});
 const before=copy(a);
 const ray=new Ray(new Vector3(a.x,a.y+.15,a.z),new Vector3(0,-1,0));
 function project(dy){
  const bed={land,height:(x,z)=>land.height(x,z)+dy};
  const points=[];
  const out=[];
  collectFaunaEllipsoids(sim,ray.origin,1,out,bed,(b,i,n)=>{
   if(a===b)for(;i<n;i++)points.push(out[i].cy);
  });
  const hit=pickAnimal(sim,ray,null,.2,null,null,bed);
  assert.equal(hit?.animal?.id,a.id);
  const shot=smallWildlifeView(sim,land,crab.id,a,bed);
  assert.ok(shot.grounded&&points.length>20);
  return [...points,hit.point.y,shot.target[1]];
 }
 const ref=project(0);
 for(const dy of [-.04,.04]){
  const next=project(dy);
  assert.equal(next.length,ref.length);
  next.forEach((y,i)=>close(y,ref[i]+dy,1e-6));
 }
 assert.deepEqual(copy(a),before);
 a.tile='1,1';
 assert.deepEqual(project(.04),ref);
});

test('a held crab follows the hand across sectors and keeps its solved stride and identity through save and travel',()=>{
 const {sim,e,rec}=visit();
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 sim.spawnSector(2,land,'bay');
 const dest=()=>sim.sectorRecords.get('bay:2');
 const a=crabs(rec).find(a=>!a.refuge&&!a.falling);
 const [x,z]=worldAtShore(land,236,108),bed=land.height(x,z);
 const ctx={land,seaLevel:bed+.25,ecology:e,habitatTravel:true,elapsedHours:.002};
 assert.equal(view.beginGrab(new Vector3().copy(a),.0004,a),1);
 view.moveGrab(new Vector3(x,bed+.35,z));
 stepEncrusters(rec,key,.05,ctx);
 assert.ok(a.carried&&a.stride.held&&!a.stride.contacts&&a.alarm===1&&!a.feeding);
 close(a.x,x);close(a.y,bed+.35);close(a.z,z);
 view.endGrab();
 assert.ok(!a.carried&&!rec.encrusters.includes(a)&&dest().encrusters.includes(a));
 const step=()=>stepEncrusters(dest(),'bay:2',.025,ctx);
 step();
 assert.ok(a.falling&&a.y>bed+.25&&a.y<bed+.35&&a.alarm>.5);
 const find=()=>{
  const group=crabs(dest()).filter(b=>b.id===a.id);
  assert.equal(group.length,1);
  return group[0];
 };
 const falling=copy(a);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,e);
 assert.deepEqual(copy(find()),falling);
 const subject=find();
 for(let i=0;i<450&&subject.falling;i++)step();
 for(let i=0;i<140;i++)step();
 assert.ok(subject.alive&&!subject.falling&&subject.stride.contacts>=3&&subject.alarm<.01);
 const pose=copy(subject);
 sim.ensureSectorsAround(...worldAtShore(land,152,1500),land);
 assert.ok(!dest());
 sim.spawnSector(2,land,'bay');
 assert.deepEqual(copy(find()),pose);
});
