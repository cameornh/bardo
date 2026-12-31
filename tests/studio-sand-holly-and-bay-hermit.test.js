import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {recruitHolly,sandHolly,yaupon,hollyRates,windfallSource,exposeFruit,berrySeason} from '../src/asset-studio/woodland-edge.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {bayHermit,baySettlement,settlementAge,seedBayHermits,vacantShells,settleHermit,restBout} from '../src/asset-studio/coastal-hermits.js';
import {stanceGrip} from '../src/asset-studio/coastal-kinematics.js';
import {exposure,housePose,whorls} from '../src/asset-studio/hermit-house.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {foodSupply} from '../src/asset-studio/coastal-diets.js';
import {meadowSite} from '../src/asset-studio/submerged-cover.js';
import {updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {notice} from '../src/asset-studio/animal-attention.js';
import {advance} from '../tools/coastal-recovery.mjs';

const seed=2187,key='bay:0',id=bayHermit.id;
const shore=()=>new Wetland(seed,undefined,null,1,initialRunup);
const options={naturalOrigins:true,barrierWildlife:true};
const close=(a,b=0,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const soil={depthToWater:1.1,elevation:1.6,salinity:.04,saltSpray:.11,moisture:.19,
 slope:.03,organicMatter:.48,shoreDistance:90,duneCover:.87,sandMobility:.09,rosemaryInhibition:0,
 slopeX:0,slopeZ:0,windExposure:.4,windDirX:1,windDirZ:0};
function shrubs(e,side,n=1){
 const bed={seed,shoreDistance:()=>90,environment:()=>e},out=[];
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)recruitHolly(bed,i,j,side/n,out,[0,1,2],sandHolly);
 return out.sort((a,b)=>a.x-b.x);
}
test('dry scrub establishment and root ages match 200 years of local turnover',t=>{
 const random=randomSequence(720);
 for(const spray of [.11,.32]){
  const e={...soil,saltSpray:spray},p=hollyRates(e,sandHolly);
  const ages=shrubs(e,620).map(s=>s.age),reference=[];
  for(let i=0;i<10000;i++){
   let year=0;
   while((year-=Math.log1p(-random())/p.arrival)<200){
    const end=year-Math.log1p(-random())/p.loss;
    if(end>=200){reference.push(200-year);break;}
    year=end;
   }
  }
  function stats(xs){
   const mean=xs.reduce((s,a)=>s+a,0)/xs.length;
   return [xs.length/10000,mean,Math.sqrt(xs.reduce((s,a)=>s+(a-mean)**2,0)/xs.length)];
  }
  const a=stats(ages),b=stats(reference);
  t.diagnostic(JSON.stringify({spray,a,b}));
  close(a[0],b[0],.019);
  for(const i of [1,2])close(a[i]*p.loss,b[i]*p.loss,.1);
 }
 for(const change of [{depthToWater:.25},{moisture:.64},{salinity:.34},{saltSpray:.68},{rosemaryInhibition:1}]){
  assert.equal(shrubs({...soil,...change},124).length,0);
 }
 assert.ok(hollyRates({...soil,depthToWater:.25},yaupon).arrival>0);
});

test('deciduous crowns, pollen and finite berries agree across a tile boundary and season',()=>{
 const land=shore(),scene=exampleWorlds.find(w=>w.id==='wetland');
 const lib=scene.create(null,seed,{live:true}),assets=reedFamily(lib,true);
 const variants=assets.filter(a=>a.speciesId===sandHolly.id);
 assert.equal(variants.length,3);
 assert.ok(!reedFamily(scene.create(null,seed),true).some(a=>a.speciesId===sandHolly.id));
 assert.ok(assets.reduce((s,a)=>s+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const materials=new Map(lib.materials.map(m=>[m.id,m]));
 for(const a of variants){
  assert.ok(instancedReed(a));
  const marks=a.parts.flatMap(p=>{
   const group=seasonalMarks(a.speciesId,p);
   for(const m of group)assert.ok(supportedMark(p,m,materials),m.id);
   return group;
  });
  const has=prefix=>marks.some(m=>m.id.startsWith(prefix));
  assert.equal(has('bloom-'),!a.id.endsWith('-young'));
  assert.equal(has('fruit-ripe-'),a.id==='example-sand-holly');
  const on=plantWindow(a.speciesId,marks.find(m=>m.id.startsWith('leaf-')).id);
  assert.deepEqual([12,130,264,352].map(day=>growthOnDay(on,day)),[0,1,1,0]);
 }
 const shot=land.crownView(assets,land.transectViewpoints().scrub.target,sandHolly.id);
 const [x,,z]=shot.target;
 assert.ok(land.crowns(Math.floor(x/REED_TILE),Math.floor(z/REED_TILE),assets).some(p=>p.speciesId===sandHolly.id));
 const plants=shrubs(soil,186);
 assert.deepEqual(plants,shrubs(soil,186,6));
 assert.ok(plants.some(p=>p.sex==='F'&&p.adult&&p.pollen===0));
 for(const p of plants)if(p.sex==='M'||!p.adult)assert.equal(windfallSource(p,9),undefined);
 const plant=plants.reduce((a,b)=>a.pollen>b.pollen?a:b);
 assert.equal(plant.variant,0);
 const plot=windfallSource(plant,82);
 const ctx={land:{height:()=>1,climate:{dayOfYear:265}},seaLevel:0,bioHours:(1.001-plot.offset)*plot.interval};
 const fruit=exposeFruit(plot,ctx);
 assert.ok(fruit?.exposed);
 fruit.eaten=true;
 assert.equal(exposeFruit(JSON.parse(JSON.stringify(plot)),ctx),undefined);
 close(berrySeason(265));
 ctx.land.climate.dayOfYear=15;
 ctx.bioHours+=plot.interval;
 assert.equal(exposeFruit(plot,ctx),undefined);
});

function flat(){
 const land=shore(),eco=new CoastalEcologySim(options);
 eco.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'bay');
 const census=()=>sim.agents.filter(a=>a.speciesId===id);
 const a=census().find(b=>b.lifeStage==='adult'&&!b.retracted);
 const ctx={land,ecology:eco,seaLevel:0,time:0,windSpd:0,windX:0,windZ:0,worldAtShoreFn:worldAtShore,smallBedWildlife:true};
 const step=()=>{ctx.time+=1/60;updateAgentAI(a,1/60,ctx)};
 return {land,sim,eco,census,a,ctx,step};
}

test('opening ages preserve both runs of recruits and their spread under a seasonal shift',t=>{
 const rng=randomSequence(167);
 const days=490;
 assert.ok(baySettlement(166)>baySettlement(77)&&baySettlement(345)>baySettlement(260));
 // Daily arrivals on a fixed bed with a constant supply of breeding pairs.
 // Carry the last 490 days of survivors out of five complete prior years.
 for(const day of [179,257,8]){
  let total=0,first=0,second=0,young=0;
  for(let i=0;i<5*365;i++){
   const age=i+.5;
   const births=baySettlement(day-age);
   if(age>days)continue;
   total+=births;first+=age*births;second+=age*age*births;
   if(age<40)young+=births;
  }
  const n=10000;
  const sample=Array.from({length:n},()=>settlementAge(day,days*24,rng())/24);
  const mean=sample.reduce((s,a)=>s+a,0)/n,spread=Math.sqrt(sample.reduce((s,a)=>s+(a-mean)**2,0)/n);
  const age=first/total,sd=Math.sqrt(second/total-age*age);
  const recent=sample.filter(a=>a<40).length/n;
  close(mean,age,5);close(spread,sd,4);close(recent,young/total,.012);
  t.diagnostic(JSON.stringify({day,recent,control:young/total,mean,age,spread,sd}));
 }
});

test('only grass with a shell supply can support the first survey and a recruit needs an empty house',()=>{
 const sites=Array.from({length:16},(_,i)=>({x:i,z:0,bed:-.6,d:245,a:i,patch:.73}));
 function sample(grass,source,stock=1){
  const out=[];
  const eco={canopyAt:()=>grass,foodAt:k=>k==='grassCeriths'?source:k==='hermitCrabs'?stock:.6};
  seedBayHermits(sites,eco,key,randomSequence(782),p=>out.push(p));
  return out;
 }
 const full=sample(1,.18),empty=sample(1,.18,0);
 assert.ok(full.some(p=>!p.vacant));
 assert.deepEqual(full.map(p=>p.x),empty.map(p=>p.x));
 assert.ok(empty.every(p=>p.vacant));
 const pool=vacantShells(empty),n=pool.length;
 assert.equal(n,full.filter(p=>!p.vacant).length+vacantShells(full).length);
 assert.ok(settleHermit(empty,new Set(),pool));
 assert.equal(pool.length,n-1);
 assert.equal(settleHermit(empty,new Set(),[]),undefined);
 for(const control of [sample(.15,.18),sample(1,.02)]){
  assert.ok(control.every(p=>p.vacant));
  assert.equal(vacantShells(control).length,0);
 }
 for(const p of sites)p.patch=0;
 assert.equal(sample(1,.18).length,0);
});

test('a breeding pair can settle one juvenile in a suitable shell and leaves an undersized shell alone',()=>{
 for(const fit of [.001,.0053]){
  const {sim,eco,census}=flat(),rec=sim.sectorRecords.get(key);
  const pair=['F','M'].map(sex=>census().find(a=>a.sex===sex&&a.lifeStage==='adult'));
  for(const a of pair)Object.assign(a,{age:128*24,energy:1});
  sim.agents=pair.slice();
  sim.day=166;
  rec.vacantShells=[fit];
  rec.nurseries=[];
  for(let i=0;i<180;i++){
   sim.bioHours+=3;
   sim.exchangeHermits(3);
  }
  const young=census().filter(a=>!pair.includes(a));
  assert.equal(young.length,fit===.001?0:1);
  assert.equal(eco.energyFlow.births,young.length);
  assert.deepEqual(rec.vacantShells,young.length?[]:[fit]);
  for(const a of young){
   assert.equal(a.lifeStage,'juvenile');
   assert.equal(a.hermit.stage,0);
   close(a.shellFit,fit);
   assert.ok(a.crabRig.legs.length===4);
  }
 }
});

test('food, support and threats affect the same animal that is drawn, grabbed and released',()=>{
 const {sim,land,eco,census,a,ctx,step}=flat();
 sim.spawnSector(1,land,'bay');
 assert.ok(census().some(b=>b.lifeStage==='juvenile'));
 assert.ok(census().every(b=>b.hermit.home.spiral&&b.crabRig.legs.length===4&&meadowSite(land,b.x,b.z).cover>=.36));
 assert.equal(new Set(census().map(b=>b.id)).size,census().length);
 Object.assign(a,{foodSector:key,energy:.58,satiation:.32});
 a.hermit.budget=90;
 const start={x:a.x,z:a.z},coat=()=>eco.foodAt('epiphytes',key);
 const initial=coat();
 a.bedCanopy=.15;
 for(let i=0;i<10;i++)step();
 close(coat(),initial);
 close(foodSupply(eco,a.guild,id,key,.15));
 assert.ok(foodSupply(eco,a.guild,id,key,1)>0);
 a.bedCanopy=eco.canopyAt(key);
 ctx.seaLevel=-1;
 for(let i=0;i<10;i++)step();
 close(coat(),initial);
 ctx.seaLevel=0;
 for(let i=0;i<120;i++){
  const yaw=a.yaw;
  step();
  assert.ok(Math.abs(Math.atan2(Math.sin(a.yaw-yaw),Math.cos(a.yaw-yaw)))<.2);
 }
 assert.ok(coat()<initial&&eco.shoreCrabBudgets.hermitCrabs.observed.epiphytes>0);
 assert.ok(Math.hypot(a.x-start.x,a.z-start.z)>.001);
 close(eco.shoreCrabBalance(a.guild));
 close(eco.marineBalance());
 const copy=new CoastalEcologySim(options);
 copy.restore(JSON.parse(JSON.stringify(eco.snapshot())));
 advance(copy,155,11,1);
 close(copy.shoreCrabBalance(a.guild));close(copy.marineBalance());
 assert.ok(stanceGrip(a,land)>0);
 assert.equal(stanceGrip(a,{height:()=>a.bedY-.24}),0);
 assert.ok(a.gazeWeight>0);
 const turn=a.gazeYaw;
 notice(a,91,'player',a.x-Math.sin(a.yaw)*.03,a.y,a.z+Math.cos(a.yaw)*.03,1,ctx.time,2);
 for(let i=0;i<20;i++)step();
 assert.ok(Math.abs(a.gazeYaw-turn)>.01);
 const home=a.hermit.home,pose=structuredClone(a.hermit);
 assert.ok(housePose(a)[0]+whorls(home.len)[0][1]*home.len<.25*a.len*a.sizeScale);
 const view=smallWildlifeView(sim,land,id,a);
 assert.ok(view?.position.every(Number.isFinite));
 assert.equal(view.subject,a);
 for(const detail of [.1,2])assert.ok(collectFaunaEllipsoids({agents:[a]},null,68,[],null,null,detail).length>10);
 assert.deepEqual(a.hermit,pose);
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const other=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,smallBedWildlife:true});
 other.restorePopulation(saved,land,eco);
 const b=other.agents.find(r=>r.speciesId===id&&r.slot===a.slot);
 assert.deepEqual(b.hermit,pose);
 for(const k of ['x','y','z','yaw','gazeYaw'])close(b[k],a[k]);
 close(b.crabRig.legs[0].footX,a.crabRig.legs[0].footX);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=new Vector3(a.x,a.y,a.z);
 assert.equal(fauna.beginGrab(p,.004),1);
 fauna.moveGrab(p.add(new Vector3(.03,.09,0)));
 assert.ok(a.carried&&a.y>a.bedY+.05);
 fauna.endGrab();
 assert.ok(a.releaseAlarm&&!a.carried);
 const stop=coat();
 for(let i=0;i<40;i++)step();
 assert.ok(a.fear>0&&a.retracted);
 close(a.speed);close(exposure(a));close(coat(),stop);
 assert.equal(a.hermit.home,home);
});

test('a previously unseen survey samples the local activity cycle and retains home inventory through travel',t=>{
 const {land,sim,eco,census}=flat();
 const opening=census().map(b=>[b.slot,b.hermit.home.mass,b.hermit.stage]);
 const pool=structuredClone(sim.sectorRecords.get(key).vacantShells);
 archiveSector(sim,key);
 sim.agents=[];sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);
 land.climate.seaLevelOffset=.35;
 sim.spawnSector(0,land,'bay');
 assert.deepEqual(census().map(b=>[b.slot,b.hermit.home.mass,b.hermit.stage]),opening);
 assert.deepEqual(sim.sectorRecords.get(key).vacantShells,pool);
 const crab=census()[0];
 const counts=[0,0],n=2500;
 for(let i=0;i<n;i++){
  const a={...crab,slot:i,hermit:{}};
  if(restBout(a,0,land))counts[0]++;
  if(restBout(a,240,land))counts[1]++;
 }
 t.diagnostic('resting on entry and after four minutes '+counts.join(', ')+' of '+n);
 close(counts[0]/n,counts[1]/n,.04);
 sim.agents=sim.agents.filter(a=>a.speciesId!==id);
 sim.restorePopulation(sim.populationSnapshot(),land,eco);
 assert.equal(census().length,0);
});
