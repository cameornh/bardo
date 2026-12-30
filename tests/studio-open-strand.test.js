import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {beachCroton,crotonRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {barrierResidents,snowyPlover,stepBarrierResident} from '../src/asset-studio/barrier-residents.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {localShare} from '../src/asset-studio/coastal-waders.js';
import {registerNursery,broodStage,syncNurseries} from '../src/asset-studio/coastal-nurseries.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {beginBird,finishBird,initBird} from '../src/asset-studio/shorebird-motion.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {hopperAccessible} from '../src/asset-studio/coastal-hoppers.js';

const seed=2187,key='gulf:0',croton=beachCroton.id;
const site={elevation:.85,moisture:.19,salinity:.13,saltSpray:.42,slope:.085,sandMobility:.45,
 organicMatter:.05,strand:.62,burial:.01,rosemaryInhibition:0,pioneerCover:.44,duneCover:.12};
function beach(){
 const land=new Wetland(seed,{dayOfYear:155,solarHour:12},null,1,initialRunup);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,land.climate);
 return {land,ecology};
}

test('croton preserves older crown slots, streams from seed and bears seasonal flowers and capsules',()=>{
 const world=exampleWorlds.find(a=>a.id==='wetland');
 assert.ok(!reedFamily(world.create(null,seed),true).some(a=>a.speciesId===croton));
 const lib=world.create(null,seed,{live:true}),all=reedFamily(lib,true);
 const assets=all.slice(0,1+all.findIndex(p=>p.speciesId===croton)),a=assets.at(-1);
 assert.equal(a.speciesId,croton);
 assert.ok(instancedReed(a));
 for(const p of a.parts.slice(1)){
  const marks=seasonalMarks(croton,p);
  assert.ok(marks.some(m=>m.materialId==='woolly-leaf'));
  const bloom=plantWindow(croton,marks.find(m=>m.id.startsWith('bloom-')).id);
  const fruit=plantWindow(croton,marks.find(m=>m.id.startsWith('fruit-')).id);
  assert.deepEqual([growthOnDay(bloom,156),growthOnDay(fruit,156),growthOnDay(bloom,280),growthOnDay(fruit,280)],[1,0,0,1]);
 }
 const {land}=beach();
 land.regionalPalms=land.varyPlantTraits=true;
 const remote=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const meta=assets.map(({id,speciesId,ecology})=>({id,speciesId,ecology:{palmRole:ecology.palmRole}}));
 const ids=new Set();
 for(let along=-300;along<300;along+=17){
  const [i,j]=worldAtShore(land,46,along).map(x=>Math.floor(x/REED_TILE));
  const plants=land.crowns(i,j,assets);
  assert.deepEqual(remote.crowns(i,j,meta),plants);
  assert.deepEqual(land.crowns(i,j,assets.slice(0,-1)),plants.filter(p=>p.speciesId!==croton));
  for(const p of plants.filter(p=>p.speciesId===croton)){
   assert.ok(p.years>0&&!p.parent&&p.origin==='seed rain');
   assert.ok(crotonRates(land.environment(p.x,p.z),0).arrival>0);
   ids.add(p.id);
  }
 }
 assert.ok(ids.size>5,ids.size+' plants in the survey');
});

test('croton occupancy and age match repeated recruitment and loss in open sand',()=>{
 const rate=overrides=>crotonRates({...site,...overrides},0);
 assert.ok(rate({strand:0}).arrival<rate().arrival);
 assert.ok(rate({saltSpray:1}).arrival<rate().arrival);
 for(const change of [{burial:.19},{elevation:0},{duneCover:1},{salinity:1},{sandMobility:2},{moisture:1}])
  assert.equal(rate(change).arrival,0);
 for(const e of [site,{...site,burial:.075,strand:.1}]){
  const land={shoreDistance:()=>42,environment:()=>e,climate:{}};
  const draw=randomSequence(584),clock=randomSequence(1784),years=[],survey=[];
  const {arrival,loss}=crotonRates(e,0);
  for(let tile=0;tile<500;tile++){
   // Spread independent gaps out so neighbours do not censor the check.
   recruitStolons(land,tile,0,500,survey,0,draw,beachCroton);
   for(let i=0;i<20;i++){
    let occupied=false,t=0;
    while(true){
     const next=t-Math.log1p(-clock())/(occupied?loss:arrival);
     if(next>60)break;
     t=next;occupied=!occupied;
    }
    if(occupied)years.push(60-t);
   }
  }
  const ages=survey.map(p=>p.years);
  const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
  const sd=xs=>Math.sqrt(mean(xs.map(x=>x*x))-mean(xs)**2);
  assert.ok(Math.abs(ages.length-years.length)<220);
  assert.ok(Math.abs(mean(ages)-mean(years))*loss<.12);
  assert.ok(Math.abs(sd(ages)-sd(years))*loss<.15);
 }
});

test('the Gulf flat, the bank and a nest scrape have distinct habitat requirements',()=>{
 function territory(changes={},height=x=>x*.04){
  const land={height,environment:()=>({...site,pioneerCover:.02,...changes}),climate:{seaLevelOffset:0}};
  const rec={speciesCare:true};
  let bird;
  barrierResidents(land,(_,x,z)=>[x,z],'gulf',0,()=>.24,a=>bird={...a,phase:.7},[snowyPlover]);
  if(bird)registerNursery(rec,bird,land);
  return bird;
 }
 assert.equal(territory({},()=>-.5),undefined);
 assert.equal(territory({},()=>.88),undefined);
 for(const change of [{pioneerCover:.6},{slope:.38},{burial:.1}]){
  const visitor=territory(change);
  assert.ok(hasDryRefuge(visitor)&&!visitor.hasNest&&!visitor.brood);
 }
 const bird=territory(),s=bird.brood;
 assert.ok(hasDryRefuge(bird)&&bird.hasNest&&s.plan.count===3&&s.clutch.length>0);
 assert.equal(broodStage(s,15).phase,'inactive');
 assert.equal(broodStage(s,s.start+25).phase,'eggs');
 assert.equal(broodStage(s,s.start+27).phase,'young');
 assert.equal(broodStage(s,s.start+58).phase,'fledged');
 assert.ok(localShare(bird.guild,12)>localShare(bird.guild,165));
 assert.equal(localShare('wilsonsPlovers',12),0);
 const day=s.start+1,land={height:()=>s.y,barrierRunup:true,climate:{dayOfYear:day}};
 const sim={sectorRecords:new Map([[key,{broodDay:day,nurseries:[s]}]]),swaleLevel:s.y-.02,ecology:{energyFlow:{}}};
 s.phase='eggs';s.remaining=3;
 syncNurseries(sim,land);
 assert.equal(s.remaining,3);
 sim.swaleLevel+=.05;
 syncNurseries(sim,land);
 assert.equal(s.remaining,0);
 syncNurseries(sim,land);
 assert.equal(sim.ecology.energyFlow.abandonedEggs,3);
 function hasDryRefuge(a){return a&&a.nestX>a.homeX;}
});

test('plovers approach on foot and only debit a reachable beach hopper at bill contact',()=>{
 const {ecology}=beach();
 ecology.tide.effectiveDatumM=0;
 for(const [speciesId,guild,L] of [['snowy-plover','snowyPlovers',.16],['wilsons-plover','wilsonsPlovers',.18]]){
  const land={height:()=>0,climate:{solarHour:12}};
  const a={x:0,y:.36*L,z:0,yaw:0,speciesId,len:L,height:.31*L,width:L*.34,wingSpan:2.15*L,
   bedY:0,guild,energy:.4,satiation:.32,sectorKey:key,id:2,homeX:0,homeZ:0};
  const p={id:12,x:.33,y:.004,z:.09,height:.008,width:.007,len:.014,bedY:0,alive:true,
   guild:'beachHoppers',speciesId:'beach-hopper',emerged:true,sectorKey:key};
  const ctx={land,seaLevel:0,time:1,hoppers:[p],ecology};
  createBipedRig(a,land);initBird(a);
  assert.ok(hopperAccessible(a,p,.028)&&!hopperAccessible({...a,sizeScale:.5},p,.028));
  assert.ok(!hopperAccessible(a,p,.1)&&!hopperAccessible(a,{...p,airY:.08},0));
  assert.ok(!hopperAccessible(a,{...p,burrowDepth:.025},0));
  assert.equal(hopperAccessible(a,{...p,burrowDepth:.016},0),L>.16);
  const before=ecology.guilds.beachHoppers,budget=ecology.seabirdBudgets[guild];
  const paid=budget.observed.beachHoppers??0;
  for(let j=0;p.alive&&j<180;j++){
   ctx.time+=.025;beginBird(a);
   const {tip,radius}=billLandmarks(a);
   stepBarrierResident(a,.025,ctx,false,consumePrey);
   if(p.alive)assert.equal(ecology.guilds.beachHoppers,before);
   else assert.ok(Math.hypot(tip.x-p.x,tip.y-p.y,tip.z-p.z)<=radius+p.width*.5);
   finishBird(a,.025,ctx);
  }
  assert.ok(!p.alive&&a.x>.2&&a.z>.01&&a.satiation>.32,speciesId);
  const removed=before-ecology.guilds.beachHoppers;
  assert.ok(removed>0&&Math.abs(removed-(budget.observed.beachHoppers-paid))<1e-10);
 }
});

test('an individual snowy plover survives a checkpoint, can be carried and flies from the hand',()=>{
 const {land,ecology}=beach();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,articulatedBirds:true,habitatTravel:true,
  shapedBeachBirds:true,speciesCare:true,nestCare:true});
 sim.spawnSector(0,land,'gulf');sim.syncCalendar(land);
 const find=()=>sim.agents.find(a=>a.speciesId===snowyPlover.id&&a.lifeStage==='adult');
 const first=find();
 assert.ok(first.brood.mate&&first.brood.mate!==first.brood.parent&&first.emerged);
 assert.equal(first.brood.parent.rank,first.brood.mate.rank);
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,ecology);
 const a=find();
 assert.deepEqual([a.slot,a.x,a.y,a.z],[first.slot,first.x,first.y,first.z]);
 assert.ok(a.brood.mate&&a.brood.parent.brood===a.brood.mate.brood);
 const f=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const at=new Vector3().copy(a);
 assert.equal(f.beginGrab(at,.006),1);
 const y=a.y;
 for(let i=0;i<10;i++){at.y+=.025;f.moveGrab(at);}
 assert.ok(a.carried&&a.y>y+.18);
 f.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm&&a.handMemory);
 const start=new Vector3().copy(a);
 for(let i=0;i<12;i++)sim.step(.05,land,{speed:2,x:1,z:1},null,ecology);
 assert.ok(a.fear>0&&start.distanceTo(a)>.04);
});

test('earlier saves survey this species once and a recorded vacancy survives the next visit',()=>{
 const {land,ecology}=beach();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,nestCare:true,speciesCare:true});
 // Start with an older survey that has no slots or recorded absence for this bird.
 sim.spawnSector(0,land,'gulf');sim.syncCalendar(land);
 const snapshot=()=>JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const birds=()=>sim.agents.filter(a=>a.speciesId===snowyPlover.id);
 const plots=()=>sim.sectorRecords.get(key).nurseries.filter(n=>n.parent.speciesId===snowyPlover.id);
 const old=snapshot();
 assert.equal(birds().length,0);
 sim.articulatedBirds=true;
 sim.restorePopulation(old,land,ecology);
 assert.equal(birds().length,2);
 assert.equal(plots().length,1);
 assert.ok(birds().every(a=>a.brood===plots()[0]));
 const identity=()=>birds().map(a=>[a.sex,a.slot,a.rank]).sort();
 const pair=identity();
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);
 sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
 sim.time+=25;
 sim.spawnSector(0,land,'gulf');sim.syncCalendar(land);
 assert.deepEqual(identity(),pair);
 assert.equal(plots().length,1);
 assert.ok(birds().every(a=>a.brood===plots()[0]));
 const saved=snapshot(),entry=saved.active.find(([k])=>k===key)[1];
 assert.ok(entry.snowyPloverSurvey);
 entry.rows=entry.rows.filter(([id])=>id!==snowyPlover.id);
 entry.sites=entry.sites.filter(([id])=>id!==snowyPlover.id);
 sim.restorePopulation(saved,land,ecology);
 assert.equal(birds().length,0);
 assert.equal(plots().length,0);
});

test('winter residents and breeding visitors inherit prey and flyway state together',()=>{
 const stocks=[];
 for(const island of [2187,9031,1,6]){
  const at=d=>regionalSample(island,d).state;
  const winter=at(31),summer=at(181);
  assert.ok(winter.guilds.snowyPlovers>.02&&winter.guilds.wilsonsPlovers===.02);
  assert.ok(summer.seabirdBudgets.snowyPlovers.away>winter.seabirdBudgets.snowyPlovers.away);
  for(let day=1;day<=361;day+=15){
   const {guilds:g}=at(day);
   stocks.push([g.snowyPlovers,g.beachHoppers]);
  }
 }
 const mean=xs=>xs.reduce((a,b)=>a+b,0)/xs.length;
 const bird=mean(stocks.map(([a])=>a)),food=mean(stocks.map(([,b])=>b));
 const covariance=mean(stocks.map(([a,b])=>(a-bird)*(b-food)));
 assert.ok(covariance>0);
});
