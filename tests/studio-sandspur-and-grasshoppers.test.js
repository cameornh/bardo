import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {backshoreExtension} from '../src/asset-studio/coastal-morphology.js';
import {CoastalFaunaSim,worldAtShore,pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {advanceDunes,annualGrassShare,duneBalance,seedCacheErrors} from '../src/asset-studio/coastal-dunes.js';
import {recruitStolons,duneSandspur,sandspurRates} from '../src/asset-studio/drift-seed.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {growthOnDay,plantWindow} from '../src/asset-studio/coastal-phenology.js';
import {advanceInsects,insectBalance,birdHopper,seaside} from '../src/asset-studio/coastal-insects.js';
import {insectTransferError} from '../src/asset-studio/coastal-insect-audit.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {drawGrasshoppers,stepGrasshoppers,seedGrasshoppers} from '../src/asset-studio/seaside-grasshopper.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {regionalSample,establishEcology} from '../src/asset-studio/island-shore/ecology-history.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';

const seed=2187,id=duneSandspur.id,key='gulf:0';
const copy=a=>JSON.parse(JSON.stringify(a));
const near=(a,b=0,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const spread=a=>Math.sqrt(mean(a.map(x=>x*x))-mean(a)**2);
const world=(day=220)=>{
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed,{dayOfYear:day,airTemperature:26});
 return e;
};

test('sandspur grows in gaps, shares the wind solve and ripens burs on the original stalks',t=>{
 const beach=exampleWorlds.find(w=>w.id==='wetland');
 const lib=beach.create(null,seed,{live:true}),assets=reedFamily(lib,true);
 validateLibrary(copy(lib));
 assert.ok(!reedFamily(beach.create(null,seed),true).some(a=>a.speciesId===id));
 assert.ok(assets.reduce((n,a)=>n+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const plant=assets.find(a=>a.speciesId===id),materials=new Map(lib.materials.map(m=>[m.id,m]));
 assert.ok(instancedReed(plant));
 let burs=0;
 for(const p of plant.parts)for(const m of p.marks){
  assert.ok(supportedMark(p,m,materials));
  const window=plantWindow(id,m.id);
  near(growthOnDay(window,23));
  if(m.id.startsWith('leaf-'))assert.ok(growthOnDay(window,142)>.95);
  if(!m.id.startsWith('fruit-'))continue;
  const flower=p.marks.find(b=>b.id===m.id.replace('fruit-','spikelet-'));
  assert.deepEqual(m.root,flower.root);
  near(growthOnDay(window,200));
  near(growthOnDay(plantWindow(id,flower.id),280));
  assert.ok(growthOnDay(plantWindow(id,flower.id),200)>.95&&growthOnDay(window,280)>.95);
  if(m.kind==='dab')burs++;
 }
 assert.ok(burs>=30);
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const meta=assets.map(({id,speciesId,ecology})=>({id,speciesId,ecology:{palmRole:ecology.palmRole}}));
 const visited=new Set(),patches=[];
 for(let j=-25;j<=25;j++){
  const along=j*18,d=23+backshoreExtension(land.coastProfile,along);
  const [x,z]=worldAtShore(land,d,along).map(x=>Math.floor(x/REED_TILE));
  if(visited.has(x+','+z))continue;
  visited.add(x+','+z);
  const all=land.crowns(x,z,assets);
  assert.deepEqual(all,worker.crowns(x,z,meta));
  assert.deepEqual(all.filter(p=>p.speciesId!==id),land.crowns(x,z,assets.filter(a=>a!==plant)));
  for(const p of all.filter(p=>p.speciesId===id)){
   assert.ok(!p.parent&&p.years>0&&p.origin==='seed rain');
   assert.ok(sandspurRates(land.environment(p.x,p.z),land.climate.seaLevelOffset).arrival>0);
   patches.push(p);
  }
 }
 assert.ok(patches.length>5);
 assert.ok(land.crownView(assets,land.transectViewpoints().beach.target,id));
 t.diagnostic(JSON.stringify({burs,tiles:visited.size,patches:patches.length}));
});

test('sandspur patch age and occupancy match repeated arrivals and losses on open and shaded sand',t=>{
 const env={elevation:1,moisture:.17,salinity:.17,saltSpray:.42,sandMobility:.5,slope:.12,
  organicMatter:.08,burial:0,duneCover:.45,rosemaryInhibition:0,strand:.36};
 for(const limit of [{burial:.15},{moisture:.8},{duneCover:1},{duneCover:0},{salinity:.6},{saltSpray:1.4}]){
  near(sandspurRates({...env,...limit},0).arrival);
 }
 const rng=randomSequence(345),counts=[];
 for(const cover of [.45,.84]){
  const e={...env,duneCover:cover},land={climate:{},shoreDistance:()=>22,environment:()=>e};
  const {arrival,loss}=sandspurRates(e,0);
  const patches=[],control=[],tiles=1300;
  for(let i=0;i<tiles;i++){
   const tile=[];
   recruitStolons(land,i,0,1e5,tile,0,rng,duneSandspur);
   patches.push(...tile);
   for(let j=0;j<20;j++){
    let time=0,occupied=false;
    for(;;){
     const next=time-Math.log1p(-rng())/(occupied?loss:arrival);
     if(next>35)break;
     time=next;occupied=!occupied;
    }
    if(occupied)control.push(35-time);
   }
  }
  const age=patches.map(p=>p.years);
  near(age.length/(tiles*20),control.length/(tiles*20),.02);
  near(mean(age),mean(control),.06);
  near(spread(age),spread(control),.075);
  assert.ok(mean(patches.filter(p=>p.years>.8).map(p=>p.size))>1.7*mean(patches.filter(p=>p.years<.1).map(p=>p.size)));
  counts.push(age.length);
  t.diagnostic(JSON.stringify({cover,count:[age.length,control.length],age:[mean(age),mean(control)],sd:[spread(age),spread(control)]}));
 }
 assert.ok(counts[0]>2*counts[1]);
});

test('late summer burs draw from grass and reach loose seed, mouse meals and caches',t=>{
 const crop=day=>{
  const e=world(day);
  for(const k in e.seedLots)e.seedLots[k]=0;
  e.startShoreBudget();
  const f={season:{day},solarHour:0,windSpeed:3,marineLight:0,airTemperature:26,sandTempC:30,
   rainRecharge:1,evapDemand:1,overwashFlux:0,sandPotential:0};
  for(let i=0;i<24;i++)advanceDunes(e,6,f);
  near(duneBalance(e,'fruit'));near(duneBalance(e,'seeds'));
  for(const error of seedCacheErrors(e))near(error);
  return e;
 };
 near(annualGrassShare({pioneer:.25,foredune:.44,scrub:.31}));
 near(growthOnDay(plantWindow('sea-oats','spikelet-'),238));
 const e=crop(238),late=e.seedLots;
 assert.ok(late.fruitOats>0&&late.seedsCold>0&&late.buriedCold>0&&late.carriedCold>0);
 assert.ok(e.duneBudgets.seeds.catches.mice>0);
 near(crop(317).seedLots.fruitOats);
 assert.ok(crop(187).seedLots.fruitOats>late.fruitOats);
 t.diagnostic(JSON.stringify({fruit:late.fruitOats,loose:late.seedsCold,buried:late.buriedCold}));
});

const graze=(e,day=220)=>advanceInsects(e,2,day,{airTemperature:27,windSpeed:2});
test('low herbs support the generalist, no grazers eat scrub, flooded or depleted cells',()=>{
 const e=world(),bare=world(),cut=world(),flood=world(),cold=world();
 assert.ok(!new CoastalEcologySim().insects[birdHopper]);
 e.succession.background.foredune=0;
 Object.assign(bare.succession.background,{pioneer:0,foredune:0});
 changeFood(cut,'duneFloraVigor',key,-5);
 const opening=e.cycles.duneFloraVigor;
 for(const eco of [e,bare,cut])graze(eco);
 advanceInsects(flood,2,220,{airTemperature:27,windSpeed:2,tide:{effectiveDatumM:3}});
 advanceInsects(cold,2,220,{airTemperature:5,windSpeed:2});
 const budget=e.insectBudgets[birdHopper];
 assert.ok(budget.leaves>0&&budget.laid>0&&budget.molted>0);
 near(e.insectBudgets[seaside].leaves);
 near(opening-e.cycles.duneFloraVigor,budget.leaves+e.insectBudgets['sand-field-cricket'].leaves);
 near(cold.insectBudgets[birdHopper].laid);
 near(cut.insectBudgets[birdHopper].rations[key].fraction);
 for(const eco of [flood,bare])near(eco.insectBudgets[birdHopper].leaves);
 for(const stage of ['nymphs','adults'])assert.ok(e.recordPredation('racerunners',birdHopper,.0002,stage,key)>0);
 assert.ok(e.recordPredation('tigerBeetles',birdHopper,.0002,'nymphs',key)>0);
 graze(e);
 near(insectBalance(e,birdHopper));near(insectTransferError(e,birdHopper));
 const saved=copy(e.snapshot()),restored=world();restored.restore(saved);
 graze(restored);graze(e);
 assert.deepEqual(e.insects[birdHopper],restored.insects[birdHopper]);
 delete saved.insects[birdHopper];delete saved.insectBudgets[birdHopper];
 restored.restore(saved);
 assert.deepEqual(saved.insects[seaside],restored.insects[seaside]);
 assert.ok(restored.insects[birdHopper].adults>0);
 near(insectBalance(restored,birdHopper));
});
test('both warm laying windows recur on each coast and winter adults persist',t=>{
 const seen=new Set(),peaks=[];
 for(const region of [2187,9031,1,6]){
  const sample=day=>regionalSample(region,day+31).state;
  const series=[0,60,120,180,240,300].map(d=>sample(d).insects[birdHopper]);
  seen.add(sample(0).seed);
  const [winter,spring,early,gap,late,fall]=series;
  assert.ok(winter.adults>0&&fall.adults>spring.adults);
  assert.ok(early.eggs>spring.eggs&&early.eggs>gap.eggs&&late.eggs>gap.eggs&&late.eggs>fall.eggs);
  assert.ok(late.nymphs>winter.nymphs);
  peaks.push([winter.adults,early.eggs,late.eggs]);
 }
 assert.equal(seen.size,4);
 assert.ok(spread(peaks.map(p=>p[0]))>0);
 t.diagnostic(JSON.stringify(peaks));
});

test('live legacy saves use the nearest seasonal observation only for a missing cohort',()=>{
 const e=world(),sky=new CoastalWeatherSim(seed);
 const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:121,solarHour:0};
 sky.reset(seed,'steady',climate);
 establishEcology(e,seed,climate,null,sky);
 const state=copy(e.snapshot());
 delete state.insects[birdHopper];delete state.insectBudgets[birdHopper];
 for(const day of [121,336]){
  state.season.day=day;
  e.restore(state);
  const nearest=regionalSample(seed,day===336?1:151).state;
  assert.deepEqual(e.insects[birdHopper],nearest.insects[birdHopper]);
  assert.deepEqual(e.insects[seaside],state.insects[seaside]);
  near(insectBalance(e,birdHopper));
  const restored=copy(e.snapshot());
  restored.insects[birdHopper].adults=0;
  e.restore(restored);
  assert.equal(e.insects[birdHopper].adults,0);
 }
});

function encounter(adult=true){
 const e=world();graze(e);
 const land={height:()=>0};
 const template=seedGrasshoppers({x:0,z:0,height:()=>1,environment:()=>({moisture:.2,salinity:.1,sandMobility:1})},
  (land,x,z)=>[x,z],0,randomSequence(35),birdHopper).find(a=>a.adult===adult);
 const a={...template,id:'gulf:0/'+birdHopper+'/0',x:0,y:0,z:0,homeX:0,homeZ:0,bed:0,phase:0,yaw:0,rank:0,voice:1,rest:0};
 const ctx={land,ecology:e,foodSector:key,windSpeed:1,seaLevel:-1,time:0,bioHours:0,stimuli:{player:null}};
 stepGrasshoppers([a],0,ctx);
 return {a,ctx};
}
function walk({a,ctx},n){
 for(let i=0;i<n;i++){
  ctx.time+=1/60;
  stepGrasshoppers([a],1/60,ctx);
 }
}
test('the animal needs live foliage in reach, attends to new danger and leaves the food account alone',()=>{
 const trial=encounter(),{a,ctx}=trial;
 const stock=ctx.ecology.cycles.duneFloraVigor;
 ctx.plantAssets=[{speciesId:id,screen:{guild:'foredune',radius:.1,parts:[{id:'stem'}]}}];
 ctx.plantSites=()=>[{x:.024,z:.008,variant:0,size:1,id:'leaf'}];
 ctx.ecology.season.day=28;
 walk(trial,8);
 assert.ok(!a.tuft&&!a.feeding);
 ctx.ecology.season.day=220;
 walk(trial,20);
 assert.equal(a.feeding,'duneFloraVigor');
 assert.equal(a.attention.id,'leaf');assert.ok(a.gazeYaw>0);
 const earlier=a.yaw;
 ctx.stimuli.player={x:0,y:.17,z:.15};
 walk(trial,1);
 assert.equal(a.attention.kind,'player');
 assert.ok(!a.feeding&&Math.abs(a.yaw-earlier)<.3);
 walk(trial,40);
 assert.ok(a.z<-.01);
 ctx.stimuli.player=null;
 ctx.marshStand={parked:new Map([['leaf',{saved:new Map([['stem',{sawn:true}]])}]])};
 walk(trial,235);
 assert.ok(!a.hop&&!a.releaseAlarm&&a.stride.contacts&&!a.tuft&&!a.feeding);
 near(ctx.ecology.cycles.duneFloraVigor,stock);
});

test('a planted jump transfers to wingbeats only in adults, with air reaction, wind drift and continuous restore',t=>{
 const adult=encounter(),young=encounter(false),fall=encounter(false),wind=encounter();
 assert.ok(dimensions(young.a).l<dimensions(adult.a).l);
 wind.ctx.windZ=7;
 fall.ctx.land.height=()=>-.5;
 for(const trial of [adult,young,wind,fall]){
  trial.ctx.stimuli.player={x:-.14,y:.07,z:0};
  walk(trial,4);
  trial.ctx.stimuli.player=null;
 }
 assert.ok(fall.a.vy<0&&!fall.a.stride.contacts&&fall.a.x<.001);
 assert.ok(adult.a.vy>.3&&young.a.vy>.3);
 assert.ok(adult.a.stride.wings.amplitude>0&&!young.a.stride.wings);
 const {a,ctx}=adult,b=a.stride.wings;
 const before={x:a.vx,y:a.vy,airX:b.airX,airY:b.airY};
 walk(adult,1);walk(wind,1);
 assert.equal(a.stride.contacts,0);
 near(a.stride.mass*(a.vx-before.x)+b.airX-before.airX);
 near(a.stride.mass*(a.vy-before.y+9.81/60)+b.airY-before.airY);
 const restored={a:copy(a),ctx:{...ctx}};
 const beforeDraw=copy(a),sizes=[];
 for(const x of [.15,4,20]){
  const out=[];
  drawGrasshoppers([a],{x,y:0,z:0},15,out,pushSegment);
  sizes.push(out.length);
 }
 assert.ok(sizes[0]>sizes[1]&&sizes[1]>0&&sizes[2]===0);
 assert.deepEqual(copy(a),beforeDraw);
 assert.ok(envelope(a,dimensions(a),ctx.land).length>16);
 for(const q of [adult,restored,wind])walk(q,8);
 walk(young,9);
 assert.deepEqual(copy(a),copy(restored.a));
 assert.ok(wind.a.z>a.z&&a.x>young.a.x);
 t.diagnostic(JSON.stringify({adult:a.x,nymph:young.a.x,drift:wind.a.z-a.z,primitives:sizes}));
});

test('survey identities and camera selection distinguish grazers and preserve the old roster',()=>{
 const land=new Wetland(seed,undefined,null,1,initialRunup),eco=world();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true});
 for(let i=0;i<3;i++)sim.spawnSector(i,land,'gulf');
 const all=[...sim.sectorRecords.values()].flatMap(r=>r.grasshoppers);
 assert.equal(all.length,new Set(all.map(a=>a.id)).size);
 const sample=smallWildlifeView(sim,land,birdHopper,{x:0,z:0});
 assert.ok(sample?.subject.kind===birdHopper&&sample.position.every(Number.isFinite));
 const snapshot=copy(sim.populationSnapshot());
 sim.restorePopulation(snapshot,land,eco);
 for(const a of all.filter(a=>a.kind===birdHopper)){
  const restored=sim.sectorRecords.get(a.foodSector).grasshoppers.find(q=>q.id===a.id);
  assert.deepEqual(copy(a),copy(restored));
 }
});
