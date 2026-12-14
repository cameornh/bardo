import test from 'node:test';
import assert from 'node:assert/strict';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {barrierCell,barrierFacies,inletOffset,stormRecord,initialRunup} from '../src/asset-studio/barrier-geology.js';
import {backshoreExtension} from '../src/asset-studio/coastal-morphology.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {horizonStandsForCell,HORIZON_TILE} from '../src/asset-studio/coastal-lod.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {barrierSpecies,stepBarrierResident} from '../src/asset-studio/barrier-residents.js';
import {createHabitat} from '../src/asset-studio/wildlife-habitat.js';
const ax=.906308,az=-.422618,ix=.422618,iz=.906308;
function station(land,a,d){return worldAtShore(land,d,a-ax*land.x-az*land.z);}
function latest(seed){return new Wetland(seed,undefined,null,1,initialRunup);}

test('a storm erodes the throat and lays a persistent sand sheet on the landward side',()=>{
 for(const seed of [3,2187,8143]){
  const land=latest(seed),{fan,sill}=barrierCell(ax*land.x+az*land.z,land.coastProfile[3]);
  const crest=32+backshoreExtension(land.coastProfile,fan);
  const throat=station(land,fan,crest),fanBed=station(land,fan+1,crest+25);
  land.setBarrierRunup(.6);
  for(let d=8;d<=crest+14;d+=1)assert.ok(land.height(...station(land,fan,d))<=sill+.012,'pre-storm saddle is passable at overtopping');
  land.setBarrierRunup(initialRunup);
  const before=[land.height(...throat),land.faunaHeight(...fanBed)];
  const peak=stormRecord(initialRunup,1.8,.9);
  assert.equal(stormRecord(peak,.12,.15),peak);
  land.setBarrierRunup(peak);
  assert.ok(land.height(...throat)<before[0]-.02);
  assert.ok(land.faunaHeight(...fanBed)>before[1]+.08);
  assert.equal(land.coreAt(...fanBed)[0].name,'Overwash sand');
  const core=land.coreAt(...station(land,fan,215)).map(l=>l.name);
  assert.deepEqual(core,['Barrier sand','Buried marsh peat','Lagoon mud','Older coastal sand']);
  const near=barrierFacies(fan+13,crest+5,crest-32,land.coastProfile[3],peak);
  const far=barrierFacies(fan+13,crest+29,crest-32,land.coastProfile[3],peak);
  assert.ok(far.sheet>near.sheet);
 }
});

test('the inlet stays submerged across the barrier, has salty water and reverses its current',()=>{
 const land=latest(2187),{inlet}=barrierCell(ax*land.x+az*land.z,land.coastProfile[3]);
 const worker=createHabitat(land.seed,land.climate,null,null,1);
 worker.land.setBarrierRunup(land.barrierRunup);
 for(let d=-24;d<=273;d+=4){
  const p=station(land,inlet+inletOffset(d),d);
  assert.ok(land.height(...p)<-1.3);
  assert.equal(land.height(...p),worker.land.height(...p));
  if(d>10&&d<235)assert.ok(land.environment(...p).salinity>.5);
  const flood={x:0,z:0},ebb={x:0,z:0};
  land.addTidalCurrent(flood,...p,.08);land.addTidalCurrent(ebb,...p,-.08);
  assert.ok(flood.x*ix+flood.z*iz>.35);
  assert.equal(flood.x,-ebb.x);assert.equal(flood.z,-ebb.z);
 }
});

test('streamed crowns and horizon stands reproduce the widened survey across the beach and inlet',()=>{
 let crowns=0,stands=0;
 for(const seed of [2187,691]){
  const land=latest(seed);
  const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
  const origin=ax*land.x+az*land.z,{inlet}=barrierCell(origin,land.coastProfile[3]);
  for(const a of [origin-85,origin+29,inlet])for(const d of [16,32,54,83,133]){
   const [x,z]=station(land,a,d);
   assert.deepEqual(worker.environment(x,z),land.environment(x,z));
   const tile=[Math.floor(x/REED_TILE),Math.floor(z/REED_TILE)];
   const rows=land.crowns(...tile);crowns+=rows.length;
   assert.deepEqual(worker.crowns(...tile),rows);
   for(const stride of [1,4]){
    const cell=[Math.floor(x/(stride*HORIZON_TILE)),Math.floor(z/(stride*HORIZON_TILE)),true,stride];
    const horizon=horizonStandsForCell(land,...cell);stands+=horizon.length;
    assert.deepEqual(horizonStandsForCell(worker,...cell),horizon);
   }
  }
 }
 assert.ok(crowns>0&&stands>0);
});

test('all three residents spawn, render, feed from local prey and register seasonal nurseries',()=>{
 const land=latest(2187),sim=new CoastalFaunaSim(),eco=new CoastalEcologySim({barrierWildlife:true});
 sim.ecology=eco;sim.spawn(land);
 for(let i=-4;i<=4;i++)sim.spawnSector(i,land,'bay');
 for(const sp of barrierSpecies){
  const a=sim.agents.find(a=>a.speciesId===sp.id&&a.brood);assert.ok(a,sp.commonName);
  assert.ok(land.height(a.nestX,a.nestZ)>.35);
  assert.equal(a.brood.plan.type,sp.guild==='terrapins'?'buried':'nest');
  assert.ok(collectFaunaEllipsoids({...sim,agents:[a],sectorRecords:new Map(),carcasses:[]},null,100).length>7);
  const sea=sp.guild==='terrapins'?land.height(a.homeX,a.homeZ)+.28:land.height(a.homeX,a.homeZ);
  a.x=a.homeX;a.z=a.homeZ;a.feedTimer=0;a.satiation=.12;a.brood.phase='inactive';land.climate.solarHour=8;
  const prior=eco.energyFlow.withdrawn;
  stepBarrierResident(a,.04,{land,seaLevel:sea,time:2,ecology:eco},false);
  assert.ok(eco.energyFlow.withdrawn>prior && a.lastMeal,sp.id);
  const paid=eco.energyFlow.withdrawn;
  a.feedTimer=0;stepBarrierResident(a,.04,{land,seaLevel:sea,time:3,ecology:eco},true);
  assert.equal(eco.energyFlow.withdrawn,paid);
  if(sp.guild!=='terrapins'){
   const flood=land.height(a.x,a.z)+.45;
   stepBarrierResident(a,.04,{land,seaLevel:flood,time:3,ecology:eco},false);
   assert.ok(a.airborne && a.y>flood);
  }
 }
});

test('contact transfers a living crab only once, and a rising tide can flood an existing clutch the same day',async()=>{
 const {consumePrey}=await import('../src/asset-studio/coastal-ai.js');
 const {syncNurseries}=await import('../src/asset-studio/coastal-nurseries.js');
 const land=latest(2187),eco=new CoastalEcologySim({barrierWildlife:true});
 const [x,z]=worldAtShore(land,241,100),bed=land.height(x,z),sector='bay:2';
 const a={speciesId:'diamondback-terrapin',guild:'terrapins',len:.19,height:.06,homeX:x,homeZ:z,nestX:x,nestZ:z,
  x,z,y:bed+.1,phase:1,yaw:0,band:'bay',foodSector:sector,energy:.6,satiation:.15};
 const prey={speciesId:'fiddler-crab',guild:'fiddlerCrabs',emerged:true,alive:true,x,z,y:bed+.09,len:.025,foodSector:sector};
 land.climate.solarHour=8;
 const ctx={land,ecology:eco,fiddlers:[prey],seaLevel:bed+.19,time:3};
 stepBarrierResident(a,0,ctx,false,consumePrey);assert.equal(prey.alive,true);
 const before=eco.foodAt(prey.guild,sector);
 stepBarrierResident(a,.01,ctx,false,consumePrey);
 assert.equal(prey.alive,false);assert.equal(a.lastMeal,prey.guild);
 const after=eco.foodAt(prey.guild,sector);assert.ok(after<before);
 stepBarrierResident(a,.02,ctx,false,consumePrey);assert.equal(eco.foodAt(prey.guild,sector),after);
 const site={x,z,parent:{guild:'wilsonsPlovers',hasNest:true},phase:'eggs',remaining:3};
 const rec={broodDay:land.climate.dayOfYear,nurseries:[site]};
 const sim={land,swaleLevel:bed-.20,sectorRecords:new Map([[sector,rec]])};
 syncNurseries(sim,land);assert.equal(site.remaining,3);
 sim.swaleLevel=bed+.06;syncNurseries(sim,land);assert.equal(site.remaining,0);
 sim.swaleLevel=bed-.08;syncNurseries(sim,land);assert.equal(site.remaining,0);
});
