import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {frostweed,frostweedRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {flowerPoint,plantScreen} from '../src/asset-studio/plant-sight.js';
import {flowering,scrubFlowering,waspVisit,nectarMass} from '../src/asset-studio/coastal-dunes.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {localStock,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {establishEcology,regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {consumePrey,preyExposure} from '../src/asset-studio/coastal-ai.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,beginBird,finishBird} from '../src/asset-studio/shorebird-motion.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {waders,flatAccess,localShare,waderRation,feedWaders} from '../src/asset-studio/coastal-waders.js';
import {turnstone,huntShallows,inWadingRange} from '../src/asset-studio/snowy-egret.js';
import {advanceGaze} from '../src/asset-studio/animal-attention.js';
import {birdYield,guanoShare} from '../src/asset-studio/coastal-seabirds.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';

const seed=2187,guild=turnstone.guild,source='beachHoppers',id=frostweed.id;
const options={barrierWildlife:true,naturalOrigins:true};
const close=(x,y=0,epsilon=1e-10)=>assert.ok(Math.abs(x-y)<epsilon,x+' vs '+y);
const save=a=>JSON.parse(JSON.stringify(a));
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:49,solarHour:12};

function ecology(c=climate){
 const e=new CoastalEcologySim(options);
 e.reset(seed,c);
 return e;
}

const edge={elevation:.48,waterTable:.09,slope:.05,organicMatter:.38,rosemaryInhibition:0,
 burial:0,sandMobility:.1,saltSpray:.08,salinity:.08,duneCover:.9,moisture:.24};

test('frostweed occupancy, age and size respond to drying as in a long-running clearing',t=>{
 for(const change of [{moisture:.02},{waterTable:.47},{organicMatter:.8},{saltSpray:.6},
  {salinity:.6},{burial:.15},{duneCover:0},{rosemaryInhibition:1}])
  close(frostweedRates({...edge,...change},0).arrival);
 const n=10000,rng=randomSequence(274);
 const moments=a=>{
  const mean=a.reduce((sum,x)=>sum+x,0)/a.length;
  return [a.length/n,mean,Math.sqrt(a.reduce((sum,x)=>sum+(x-mean)**2,0)/a.length)];
 };
 for(const moisture of [.24,.08]){
  const soil={...edge,moisture},land={environment:()=>soil,shoreDistance:()=>105,climate:{}};
  const {arrival,loss}=frostweedRates(soil,0),roots=[],ages=[];
  // Isolate recruitment at widely separated sites. Compare with independent
  // trajectories that start empty and alternate colonisation and mortality.
  for(let i=0;i<n/20;i++)recruitStolons(land,i,0,1000,roots,0,rng,frostweed);
  for(let i=0;i<n;i++){
   let time=0;
   while((time-=Math.log1p(-rng())/arrival)<100){
    const birth=time;
    if((time-=Math.log1p(-rng())/loss)>100)ages.push(100-birth);
   }
  }
  const start=moments(roots.map(r=>r.years)),old=moments(ages);
  t.diagnostic(JSON.stringify({moisture,start,old}));
  start.forEach((x,i)=>close(x,old[i],[.025,.2,.25][i]));
  const sizes=roots.sort((a,b)=>a.years-b.years).map(r=>r.size);
  assert.ok(sizes[0]<sizes.at(-1)*.5&&sizes.every((s,i)=>!i||s>=sizes[i-1]));
 }
});

test('wild frostweed has seasonal, supported flowers at the same positions in the worker',()=>{
 const scene=exampleWorlds.find(w=>w.id==='wetland');
 const lib=scene.create(null,seed,{live:true}),assets=reedFamily(lib,true);
 validateLibrary(save(lib));
 assert.ok(!reedFamily(scene.create(null,seed),true).some(p=>p.speciesId===id));
 const plant=assets.find(p=>p.speciesId===id),palette=new Map(lib.materials.map(m=>[m.id,m]));
 assert.ok(instancedReed(plant)&&assets.reduce((n,a)=>n+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 for(const part of plant.parts){
  const marks=seasonalMarks(id,part);
  assert.ok(marks.every(m=>supportedMark(part,m,palette)));
  if(part.id==='root')continue;
  const fruit=marks.find(m=>m.id.startsWith('fruit-'));
  assert.deepEqual(fruit.root,part.marks[fruit.seasonHinge].root);
  for(const [name,expected] of [['leaf-0',[0,1,1,1]],['bloom-disc-0',[0,0,1,0]],[fruit.id,[0,0,0,1]]])
   assert.deepEqual([20,131,265,325].map(d=>growthOnDay(plantWindow(id,name),d)),expected);
 }
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const [x,,z]=land.crownView(assets,land.transectViewpoints().scrub.target,id).target;
 const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE),roots=land.crowns(i,j,assets);
 assert.deepEqual(roots.filter(p=>p.speciesId!==id),land.crowns(i,j,assets.map(a=>a===plant?null:a)));
 const herb=roots.find(p=>p.speciesId===id);
 assert.ok(frostweedRates(land.environment(herb.x,herb.z),0).fit>0);
 const ctx={land,plantAssets:assets,seaLevel:0},q=flowerPoint(ctx,herb,265);
 assert.ok(q.y>herb.y&&q.r>0&&!flowerPoint(ctx,herb,131));
 const screen=save(plantScreen(plant));
 assert.deepEqual(flowerPoint({...ctx,plantAssets:[{screen}]},{...herb,variant:0},265),q);
});

test('the late summer nectar supply needs a fresh, moist gap and pays for visits locally',()=>{
 const day=241,key='gulf:0',p={pioneer:0,foredune:0,scrub:.22,seedMoisture:.55,seedSalt:.06};
 const open=flowering(day,true);
 assert.ok(scrubFlowering(open,p)>0);
 for(const change of [{seedSalt:.5},{seedMoisture:.09},{scrub:0},{foredune:.8}])
  close(scrubFlowering(open,{...p,...change}));
 close(scrubFlowering(flowering(day,false),p));
 close(scrubFlowering(flowering(195,true),p));
 const e=ecology({...climate,dayOfYear:day});
 e.succession.patches[key]={...e.succession.background,...p};
 const stock=()=>localStock(e,'dune.nectar',key),before=stock();
 const predicted=waspVisit(e,key,day,1,true);
 close(stock(),before);
 assert.ok(predicted>0);
 close(waspVisit(e,key,day,1),predicted);
 close((before-stock())*nectarMass/PATCH_COUNT,predicted);
});

function hunt(){
 const land={climate,height:()=>0},eco=ecology();
 eco.tide.effectiveDatumM=-.04;
 const len=.225,height=turnstone.bodyHeight*len,key='gulf:0';
 const a={x:0,y:turnstone.legs*len+.38*height,z:0,yaw:0,len,height,width:turnstone.width*len,wingSpan:len*turnstone.span,
  color:turnstone.color,accent:turnstone.accent,bedY:0,sizeScale:1,guild,speciesId:turnstone.id,id:7,
  energy:.62,satiation:.16,phase:0,homeX:0,homeZ:0,bankX:0,bankZ:-1,foodSector:key};
 createBipedRig(a,land);
 initBird(a);
 const p={x:.33,y:.006,z:.079,visibility:1,emerged:true,alive:true,id:4,bedY:0,burrowDepth:0,
  speciesId:'beach-hopper',guild:source,width:.006,height:.008,len:.017,foodSector:key};
 const ctx={land,ecology:eco,seaLevel:eco.tide.effectiveDatumM,hoppers:[p],time:0};
 function step(){
  ctx.time+=1/60;
  beginBird(a);
  huntShallows(a,1/60,ctx,false,consumePrey,preyExposure);
  finishBird(a,1/60,ctx);
  advanceGaze(a,1/60,ctx.time);
 }
 return {a,p,ctx,step,eco,key};
}

test('a turnstone tracks a moving hopper and only feeds on contact at its drawn bill',()=>{
 const {a,p,ctx,step,eco,key}=hunt();
 const here=eco.foodAt(source,key),next=eco.foodAt(source,'gulf:1');
 assert.ok(inWadingRange(a,p,ctx));
 assert.ok(!inWadingRange({...a,airborne:true},p,ctx));
 for(const change of [{y:.08},{y:-.004},{burrowDepth:.003},{state:'burrowed'},{falling:true}])
  assert.ok(!inWadingRange(a,{...p,...change},ctx));
 assert.ok(!inWadingRange(a,p,{...ctx,waterHeightAtFn:(_,l,x)=>x>.3?.03:0}));
 assert.equal(consumePrey(a,p,.16,ctx),false);
 let hit=false;
 for(let i=0;i<180&&p.alive;i++){
  p.z+=.00009;
  const {tip,radius}=billLandmarks(a),yaw=a.yaw;
  const gap=Math.hypot(p.x-tip.x,p.y-tip.y,p.z-tip.z);
  step();
  assert.ok(Math.abs(a.yaw-yaw)<.15);
  if(!p.alive)hit=gap<=radius+.5*p.width;
  if(i!==30)continue;
  assert.ok(a.x>0&&p.alive&&a.attention?.id===p.id);
  assert.equal(a.bipedRig.motion.tail.nodes.length,4);
  const pose=billLandmarks(a);
  const scene={agents:[a],land:ctx.land,joinAnimals:true,shapedBeachBirds:true};
  const rows=collectFaunaEllipsoids(scene),eyes=rows.filter(r=>r.bird.name==='eye');
  const bill=rows.find(r=>r.bird.name==='bill');
  for(const k of ['x','y','z']){
   close((eyes[0]['c'+k]+eyes[1]['c'+k])/2,pose.eye[k]);
   close(bill['c'+k]+bill['a'+k],pose.tip[k]);
  }
  collectFaunaEllipsoids(scene,{x:17,y:3,z:-4});
  assert.deepEqual(billLandmarks(a),pose);
 }
 assert.ok(hit&&!p.alive);
 assert.ok(eco.foodAt(source,key)<here);
 close(eco.foodAt(source,'gulf:1'),next);
 close(eco.hopperBalance());close(eco.seabirdBalance(guild).adults);
 assert.equal(consumePrey(a,p,.16,ctx),false);
});

test('the tide, coast and the remaining hopper supply constrain both scales of feeding',()=>{
 const {a,p,step,eco,key}=hunt(),profile=waders[guild];
 assert.ok(localShare(guild,49)>localShare(guild,160));
 close(flatAccess(profile,{effectiveDatumM:1.12}));
 assert.ok(flatAccess(profile,{effectiveDatumM:.48})<flatAccess(profile,eco.tide));
 close(waderRation(eco,guild,source,'bay:0'));
 close(waderRation(eco,guild,'fiddlerCrabs',key));
 p.visibility=0;
 for(let i=0;i<125;i++)step();
 assert.ok(p.alive&&!a.attention?.id);
 const hourly=waderRation(eco,guild,source,key),initial=eco.guilds[source];
 for(let i=0;i<8;i++)assert.ok(eco.feedLocal(guild,source,key,.01,.125)>0);
 const taken=eco.seabirdBudgets[guild].observed[source];
 assert.ok(taken>0&&taken<=hourly+1e-12);
 close(initial-eco.guilds[source],taken);
 const loaded=new CoastalEcologySim(options);
 loaded.restore(save(eco.snapshot()));
 const here=loaded.foodAt(source,key);
 feedWaders(loaded,guild,.5,{tide:loaded.tide,daylight:1},birdYield,guanoShare(1));
 close(loaded.foodAt(source,key),here);
 assert.ok(loaded.guilds[source]<eco.guilds[source]);
 close(loaded.hopperBalance());close(loaded.seabirdBalance(guild).adults);
});

function coast(index){
 const land=new Wetland(seed,climate,null,1,initialRunup),eco=ecology();
 eco.tide.effectiveDatumM=0;
 const sim=Object.assign(new CoastalFaunaSim(seed),{articulatedBirds:true,shapedBeachBirds:true,habitatTravel:true,ecology:eco});
 function open(){sim.spawnSector(index,land,'gulf');sim.syncCalendar(land);}
 open();
 const visitors=()=>sim.agents.filter(a=>a.guild===guild&&a.emerged);
 const sea={seaLevel:0,height:()=>sea.seaLevel};
 const step=()=>sim.step(1/30,land,null,sea,eco);
 return {sim,land,eco,visitors,open,step,sea};
}

test('an independently surveyed winter visitor locates live wrack fauna on a generated beach',()=>{
 const {step,visitors,eco}=coast(10),[a]=visitors(),b=eco.seabirdBudgets[guild];
 let watched=0;
 for(let i=0;i<330&&!b.observed[source];i++){
  step();
  if(a.attention?.kind==='prey')watched++;
 }
 assert.ok(watched>10&&b.observed[source]>0);
 close(eco.hopperBalance());close(eco.seabirdBalance(guild).adults);
});

test('a handled turnstone loses support, flushes and keeps one identity through restore and travel',()=>{
 const {sim,land,eco,visitors,step,open}=coast(-7);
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
 const pose=billLandmarks(a),tail=save(a.bipedRig.motion.tail.nodes);
 const identity=q=>[q.speciesId,q.slot,q.sex,q.rank,q.age,q.energy,q.satiation];
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 assert.deepEqual(billLandmarks(visitors()[0]),pose);
 assert.deepEqual(save(visitors()[0].bipedRig.motion.tail.nodes),tail);
 const roster=visitors().map(identity);
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(q=>q.sectorKey!==key);
 assert.equal(visitors().length,0);
 open();
 assert.deepEqual(visitors().map(identity),roster);
});

test('an older island gains only the missing visitor from its own seasonal history',()=>{
 const sky=new CoastalWeatherSim(seed);
 const eco=new CoastalEcologySim({...options,briefSquid:true,sketchWildlife:true,shoreGels:true});
 sky.reset(seed,'steady',climate);
 establishEcology(eco,seed,climate,null,sky);
 const snap=save(eco.snapshot()),prior=eco.priorHistory(seed,eco.season.day);
 const winter=regionalSample(seed,61).state,summer=regionalSample(seed,211).state;
 assert.ok(winter.guilds[guild]>summer.guilds[guild]&&summer.guilds[guild]>.02);
 delete snap.guilds[guild];
 delete snap.seabirdBudgets[guild];
 delete snap.hopperBudget.audit.opening[guild];
 eco.restore(snap);
 close(eco.guilds[guild],prior.guilds[guild]);
 close(eco.seabirdBudgets[guild].away,prior.seabirdBudgets[guild].away);
 close(eco.guilds[source],snap.guilds[source]);
 close(eco.hopperBalance());close(eco.seabirdBalance(guild).adults);
 const current=eco.snapshot();
 eco.restore(save(current));
 assert.deepEqual(eco.guilds,current.guilds);
 assert.deepEqual(eco.seabirdBudgets[guild],current.seabirdBudgets[guild]);
});
