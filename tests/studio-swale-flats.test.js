import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {swaleById,marshSuitability} from '../src/asset-studio/salt-marsh.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {birdYield,guanoShare} from '../src/asset-studio/coastal-seabirds.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {establishEcology} from '../src/asset-studio/island-shore/ecology-history.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {consumePrey,preyExposure} from '../src/asset-studio/coastal-ai.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,beginBird,finishBird} from '../src/asset-studio/shorebird-motion.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {waders,flatAccess,waderRation,feedWaders} from '../src/asset-studio/coastal-waders.js';
import {willet,huntShallows,inWadingRange} from '../src/asset-studio/snowy-egret.js';
import {advanceGaze} from '../src/asset-studio/animal-attention.js';

const close=(x,y=0)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y);
const save=a=>JSON.parse(JSON.stringify(a));
const coast=()=>new Wetland(2187,{dayOfYear:155,solarHour:12},null,1,initialRunup);
const spec=swaleById.get('pickerelweed');

test('freshwater depth follows the local water table and salt, burial or drying close the gap',()=>{
 const soil={waterTable:.73,elevation:.59,salinity:.025,moisture:.99,sandMobility:.03,slope:.08};
 const fit=change=>marshSuitability(spec,{...soil,...change},0);
 assert.ok(fit({})>.9);
 close(fit({}),fit({waterTable:.33,elevation:.19}));
 assert.ok(fit({salinity:.15})>0&&fit({salinity:.15})<fit({}));
 for(const change of [{waterTable:.43},{waterTable:.99},{salinity:.22},{moisture:.6},{duneCover:0},{sandMobility:1}])
  assert.equal(fit(change),0);
});

test('pickerelweed crowns spread on wet banks and survive streaming with their parent and seasonal spikes',()=>{
 const beach=exampleWorlds.find(t=>t.id==='wetland'),lib=beach.create(null,2187,{live:true});
 // Compare the original cohort. Later broad emergents can colonize
 // gaps made by removing an established pickerelweed crown.
 const assets=reedFamily(lib,true).filter(a=>!['duck-potato','southern-cattail'].includes(a.speciesId)),pick=assets.find(s=>s.speciesId===spec.id);
 assert.ok(instancedReed(pick));
 assert.ok(!reedFamily(beach.create(null,2187),true).some(a=>a.speciesId===spec.id));
 const palette=new Map(lib.materials.map(m=>[m.id,m]));
 for(const part of pick.parts)for(const m of part.marks)assert.ok(supportedMark(part,m,palette),m.id);
 const spikes=pick.parts.filter(p=>p.marks.some(m=>m.id.startsWith('bloom-')));
 assert.ok(spikes.length>0);
 for(const p of spikes){
  const organs=seasonalMarks(spec.id,p);
  const [flower,seed]=['bloom-','fruit-'].map(prefix=>plantWindow(spec.id,organs.find(m=>m.id.startsWith(prefix)).id));
  assert.ok(growthOnDay(flower,155)>0&&growthOnDay(flower,25)===0);
  assert.ok(growthOnDay(seed,291)>0);
 }
 const land=coast();
 land.regionalPalms=land.varyPlantTraits=true;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const old=assets.map(a=>a===pick?null:a),tiles=new Map(),shoots=[];
 const variants=assets.map(({id,speciesId,name,ecology})=>({id,speciesId,name,ecology:{palmRole:ecology.palmRole}}));
 for(let a=-76;a<76;a+=15)for(let d=42;d<=92;d+=15){
  const [tx,tz]=worldAtShore(land,d,a).map(x=>Math.floor(x/REED_TILE));
  const key=tx+','+tz;
  if(tiles.has(key))continue;
  const crowns=land.crowns(tx,tz,assets);
  tiles.set(key,{tx,tz,crowns});
  assert.deepEqual(crowns.filter(p=>p.speciesId!==spec.id),land.crowns(tx,tz,old));
  for(const p of crowns.filter(p=>p.speciesId===spec.id)){
   assert.ok(marshSuitability(spec,land.environment(p.x,p.z),0)>0);
   if(p.parent)assert.ok(crowns.some(q=>q.id===p.parent&&!q.parent&&q.speciesId===spec.id));
   shoots.push(p);
  }
 }
 assert.ok(shoots.some(p=>p.parent)&&shoots.some(p=>!p.parent&&p.y>0));
 assert.equal(new Set(shoots.map(p=>p.id)).size,shoots.length);
 for(const {tx,tz,crowns} of [...tiles.values()].reverse())assert.deepEqual(worker.crowns(tx,tz,variants),crowns);
});

const options={barrierWildlife:true,naturalOrigins:true};
const level={height:()=>0,climate:{...DEFAULT_COASTAL_CLIMATE,solarHour:12}};
function hunting(){
 const ecology=new CoastalEcologySim(options);
 ecology.reset(2187,level.climate);
 ecology.tide.effectiveDatumM=-.06;
 const a={x:0,y:.36*(.23+.28*.38),z:0,yaw:0,len:.36,height:.36*.28,width:.36*.292,wingSpan:.716,bedY:0,sizeScale:1,
  guild:willet.guild,speciesId:willet.id,id:7,energy:.62,satiation:.16,phase:0,homeX:0,homeZ:0,bankX:0,bankZ:-1,foodSector:'bay:0'};
 createBipedRig(a,level);initBird(a);
 const p={x:.427,y:.010,z:.123,visibility:1,emerged:true,alive:true,id:4,bedY:0,burrowDepth:0,
  speciesId:'fiddler-crab',guild:'fiddlerCrabs',width:.022,height:.011,len:.018,foodSector:'bay:0'};
 const ctx={land:level,ecology,seaLevel:ecology.tide.effectiveDatumM,fiddlers:[p],time:0};
 function step(){
  ctx.time+=1/60;
  beginBird(a);
  huntShallows(a,1/60,ctx,false,consumePrey,preyExposure);
  finishBird(a,1/60,ctx);
  advanceGaze(a,1/60,ctx.time);
 }
 return {a,p,ctx,step};
}

test('a willet must see an exposed crab and make contact with the same articulated bill it draws',()=>{
 const {a,p,ctx,step}=hunting(),e=ctx.ecology;
 const opening=e.foodAt(p.guild,p.foodSector),next=e.foodAt(p.guild,'bay:1');
 assert.ok(inWadingRange(a,p,ctx));
 assert.ok(!inWadingRange({...a,airborne:true},p,ctx));
 for(const change of [{y:.08},{y:-.004},{burrowDepth:.02},{state:'burrowed'},{falling:true}])
  assert.ok(!inWadingRange(a,{...p,...change},ctx));
 assert.ok(!inWadingRange(a,p,{...ctx,waterHeightAtFn:(_,l,x)=>x>.3?.04:0}));
 assert.equal(consumePrey(a,p,.16,ctx),false);
 let touching=false;
 for(let i=0;i<180&&p.alive;i++){
  const {tip,radius}=billLandmarks(a),yaw=a.yaw;
  const gap=Math.hypot(p.x-tip.x,p.y-tip.y,p.z-tip.z);
  step();
  assert.ok(Math.abs(a.yaw-yaw)<.15);
  if(!p.alive)touching=gap<=radius+.5*p.width;
  if(i!==30)continue;
  assert.ok(a.x>0&&p.alive&&a.attention?.id===p.id);
  const pose=billLandmarks(a);
  const scene={agents:[a],land:level,joinAnimals:true,shapedBeachBirds:true};
  const rows=collectFaunaEllipsoids(scene),eyes=rows.filter(r=>r.bird.name==='eye');
  const jaw=rows.find(r=>r.bird.name==='bill');
  for(const k of ['x','y','z']){
   close((eyes[0]['c'+k]+eyes[1]['c'+k])/2,pose.eye[k]);
   close(jaw['c'+k]+jaw['a'+k],pose.tip[k]);
  }
  collectFaunaEllipsoids(scene,{x:17,y:3,z:-4});
  assert.deepEqual(billLandmarks(a),pose);
  const copy={...a};
  restoreCheckpointPose({land:level},copy,save(checkpointPose(a)));
  assert.deepEqual(billLandmarks(copy),pose);
 }
 assert.ok(!p.alive&&touching);
 assert.ok(e.foodAt(p.guild,p.foodSector)<opening);
 close(e.foodAt(p.guild,'bay:1'),next);
 close(e.shoreCrabBalance(p.guild));close(e.seabirdBalance(a.guild).adults);
 assert.equal(consumePrey(a,p,.16,ctx),false);
});

test('exposure, prey availability and prior catches limit the tidal feeding budget',()=>{
 const {a,p,ctx}=hunting(),e=ctx.ecology,k=a.guild,source=p.guild,key=p.foodSector;
 for(const height of [-.55,.43])assert.equal(flatAccess(waders[k],{effectiveDatumM:height}),0);
 assert.ok(flatAccess(waders[k],e.tide)>0);
 assert.equal(waderRation(e,k,source,'gulf:0'),0);
 assert.equal(waderRation(e,k,'seagrassShrimp',key),0);
 const hourly=waderRation(e,k,source,key),opening=e.guilds[source];
 for(let i=0;i<8;i++)assert.ok(e.feedLocal(k,source,key,.01,.125)>0);
 const taken=e.seabirdBudgets[k].observed[source];
 assert.ok(taken>0&&taken<=hourly+1e-12);
 close(opening-e.guilds[source],taken);
 const loaded=new CoastalEcologySim(options);
 loaded.restore(save(e.snapshot()));
 const here=loaded.foodAt(source,key);
 feedWaders(loaded,k,.5,{tide:loaded.tide,daylight:1},birdYield,guanoShare(1));
 close(loaded.foodAt(source,key),here);
 assert.ok(loaded.guilds[source]<e.guilds[source]);
 close(loaded.shoreCrabBalance(source));close(loaded.seabirdBalance(k).adults);
 const empty=hunting();
 empty.ctx.fiddlers.length=0;
 for(let i=0;i<150;i++)empty.step();
 assert.ok(!empty.a.attention&&empty.p.alive);
 assert.deepEqual(empty.ctx.ecology.seabirdBudgets[k].observed,{});
});

function bay(seaLevel){
 const land=coast(),sky=new CoastalWeatherSim(2187);
 const eco=new CoastalEcologySim({...options,briefSquid:true,sketchWildlife:true,shoreGels:true});
 sky.reset(2187,'steady',land.climate);
 establishEcology(eco,2187,land.climate,null,sky);
 eco.tide.effectiveDatumM=seaLevel;
 const sim=Object.assign(new CoastalFaunaSim(2187),{articulatedBirds:true,shapedBeachBirds:true,habitatTravel:true,
  sketchWildlife:true,smallBedWildlife:true,spectralWildlife:true,ecology:eco});
 function open(){sim.spawnSector(6,land,'bay');sim.syncCalendar(land);}
 open();
 const water={seaLevel,height:()=>water.seaLevel};
 const tide=level=>{water.seaLevel=eco.tide.effectiveDatumM=level;};
 const step=()=>sim.step(1/30,land,null,water,eco);
 const visitors=()=>sim.agents.filter(a=>a.guild===willet.guild&&a.emerged);
 assert.equal(visitors().length,1);
 return {land,eco,sim,step,open,visitors,tide};
}

test('on the same generated shore a willet can catch a moving fiddler or wait above the flood',()=>{
 for(const tide of [.065,.46]){
  const {land,eco,sim,step,visitors}=bay(tide);
  const [a]=visitors(),bank=land.height(a.bankX,a.bankZ),ledger=eco.seabirdBudgets[a.guild];
  const crabs=sim.agents.filter(p=>p.guild==='fiddlerCrabs'&&p.emerged);
  assert.ok(crabs.length);
  if(tide>bank)assert.ok(land.height(a.x,a.z)>=tide);
  let watched=false;
  for(let i=0;i<130;i++){
   step();
   if(crabs.some(p=>p.id===a.attention?.id))watched=true;
   if(ledger.observed.fiddlerCrabs)break;
  }
  if(tide>bank){
   assert.ok(!watched&&!ledger.observed.fiddlerCrabs&&!a.airborne);
   assert.ok(crabs.some(p=>p.alertStage===3));
  }else{
   assert.ok(watched&&ledger.observed.fiddlerCrabs>0);
   assert.equal(crabs.filter(p=>p.alive===false).length,1);
  }
  close(eco.shoreCrabBalance('fiddlerCrabs'));close(eco.seabirdBalance(a.guild).adults);
 }
});

test('a falling tide opens the feeding flat and the next flood sends the same bird back to a dry bank',()=>{
 const {step,visitors,land,eco,tide}=bay(.46);
 const [a]=visitors(),ledger=eco.seabirdBudgets[a.guild];
 const wait=n=>{for(let i=0;i<n;i++)step();};
 wait(50);
 assert.ok(!a.airborne&&!ledger.observed.fiddlerCrabs);
 tide(.065);
 wait(100);
 assert.ok(a.airborne&&a.bipedRig.spread>0);
 wait(425);
 assert.ok(!a.airborne&&ledger.observed.fiddlerCrabs>0);
 const taken=ledger.observed.fiddlerCrabs;
 tide(.46);
 wait(325);
 assert.equal(visitors()[0],a);
 assert.ok(!a.airborne&&land.height(a.x,a.z)>.46);
 close(ledger.observed.fiddlerCrabs,taken);
 close(eco.shoreCrabBalance('fiddlerCrabs'));close(eco.seabirdBalance(a.guild).adults);
});

test('a handled willet can flush, retain its pose through restore and return once on a revisit',()=>{
 const {sim,land,eco,visitors,step,open}=bay(.065);
 const [a]=visitors(),key=a.sectorKey;
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=new Vector3().copy(a);
 assert.equal(view.beginGrab(p,.002),1);
 const grip={mass:view.hand[0].mass},release=struggle(grip,view.hand);
 p.y+=.28;
 for(let i=0;i<12;i++){
  grip.struggle(new Vector3(0,9.81,0),{position:p,velocity:new Vector3()},1/60);
  view.moveGrab(p);
 }
 assert.ok(a.carried&&a.bipedRig.supportCount===0);
 release();view.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm?.fly);
 for(let i=0;i<15;i++)step();
 assert.ok(a.airborne&&a.bipedRig.spread>0);
 const pose=billLandmarks(a),identity=q=>[q.speciesId,q.slot,q.sex,q.rank,q.age,q.energy,q.satiation];
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 assert.deepEqual(billLandmarks(visitors()[0]),pose);
 const roster=visitors().map(identity);
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(q=>q.sectorKey!==key);
 assert.equal(visitors().length,0);
 open();
 assert.deepEqual(visitors().map(identity),roster);
});
