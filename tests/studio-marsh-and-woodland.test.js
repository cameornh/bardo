import test from 'node:test';
import assert from 'node:assert/strict';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {ReedStand,instancedReed} from '../src/asset-studio/reed-stand.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {woodlandAccess,nightSearch,searchBrood} from '../src/asset-studio/woodland-foraging.js';
import {raidFoodError} from '../src/asset-studio/coastal-raid-food.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {PATCH_COUNT,mealChannel} from '../src/asset-studio/coastal-food.js';
import {marshSuitability,marshById} from '../src/asset-studio/salt-marsh.js';
import {defendNest} from '../src/asset-studio/coastal-nest-care.js';
import {sampleStride} from '../src/asset-studio/ground-stride.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {raidResiduals} from '../src/asset-studio/coastal-nest-audit.js';
import {seedRaccoons,stepRaccoons} from '../src/asset-studio/woodland-visitor.js';
import {raccoonHead,raccoonParts} from '../src/asset-studio/raccoon-form.js';
import {broodPoint,raidBrood,broodTarget} from '../src/asset-studio/coastal-reproduction.js';
const seed=2187,key='gulf:0';
function beach(dayOfYear=153,solarHour=1){
 const land=new Wetland(seed,{dayOfYear,solarHour});
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(seed,land.climate);
 const sim=new CoastalFaunaSim(seed);
 Object.assign(sim,{nestCare:true,habitatTravel:true,ecology:eco,smallBedWildlife:true,articulatedBirds:true});
 sim.spawnSector(0,land,'gulf');
 sim.syncCalendar(land);
 const sector=sim.sectorRecords.get(key);
 return {land,sim,eco,sector,a:sector.raccoons[0]};
}
function place({a,land,sector,eco},guild='royalTerns'){
 const site=sector.nurseries.find(s=>s.parent.guild===guild);
 const p=broodPoint(site,land);
 for(const adult of [site.parent,site.mate])if(adult)adult.x+=8;
 Object.assign(a,{x:p.x-1.12,z:p.z-.25,y:land.height(p.x-1.12,p.z-.25)+a.perch,vx:0,vy:0,vz:0,stride:null,yaw:-.8});
 const ctx={time:0,nestCare:true,nests:[site],land,ecology:eco,seaLevel:0,raccoons:[a]};
 stepRaccoons([a],0,ctx);
 return {site,ctx,p};
}
function walk(a,ctx,ticks){
 for(let i=0;i<ticks;i++){
  ctx.time+=1/60;
  stepRaccoons([a],1/60,ctx);
 }
}

test('brackish stems occupy a narrower salt window than glasswort at the same tidal height',()=>{
 const fit=(id,salinity,elevation=.12,slope=.1,datum=0)=>marshSuitability(marshById.get(id),
  {elevation,salinity,slope,moisture:.89,duneCover:1,sandMobility:.02},datum);
 const id='saltmarsh-bulrush',optimum=fit(id,.36);
 assert.ok(optimum>.9&&fit(id,.7)>0&&fit(id,.7)<.4*optimum);
 assert.ok(fit('perennial-glasswort',.95)>.8);
 for(const value of [fit(id,.01),fit(id,.95),fit(id,.36,-.08),fit(id,.36,.32),fit(id,.36,.12,.54)])assert.equal(value,0);
 assert.equal(fit(id,.36,.32,.1,.2),optimum);
});

test('a new marsh species leaves a moving wind reference for every older plant',async()=>{
 const library=exampleWorlds.find(t=>t.id==='wetland').create(null,seed,{live:true});
 const stand=new ReedStand({sand:{landscape:{regionalPalms:true}}},library);
 await stand.prepareWind(world=>StudioPhysics.create({...library,world},'world',null,9.81,null,null,true));
 try{
  const w=stand.windWorld;
  w.wind={speed:6,heading:65,turbulence:.55};
  for(let i=0;i<45;i++)w.step(1/120);
  for(const [i,asset] of stand.assets.entries()){
   if(!instancedReed(asset))continue;
   const sample=stand.exposures[i][0];
   assert.ok(sample,asset.name);
   for(const part of asset.parts){
    const r=w.get(sample.site.id,part.id);
    assert.ok(r,asset.name+' '+part.id);
    if(['saltmarsh-bulrush','myrtle-oak'].includes(asset.speciesId)){
     const v=r.body.angvel();
     assert.ok(!r.jointBroken&&Math.hypot(v.x,v.y,v.z)>1e-6);
    }
   }
  }
 }finally{stand.dispose();}
});

test('woodland access, travel time and reserves follow the same solar cycle on a first visit and a continuous walk',()=>{
 const land={height:()=>.56,climate:{solarHour:12,dayOfYear:153},shoreDistance:(x,z)=>x*.422618+z*.906308};
 const initial=k=>seedRaccoons(land,worldAtShore,24,k,seed);
 assert.equal(woodlandAccess(seed,key),1);
 assert.equal(initial('gulf:1').length,0);
 assert.equal(initial('bay:0').length,0);
 assert.equal(seedRaccoons({...land,height:()=>-.09},worldAtShore,24,key,seed).length,0);
 const [a]=initial(key);
 assert.equal(a.state,'resting');
 const ctx={land,time:0,seaLevel:0,nests:[],nestCare:true};
 const dist=r=>Math.hypot(r.x-r.homeX,r.z-r.homeZ);
 let worst=0,away=0;
 for(let i=1;i<=6000;i++){
  land.climate.solarHour=(12+i*.004)%24;
  ctx.time+=.05;
  stepRaccoons([a],.05,ctx);
  if(i%500)continue;
  const [b]=initial(key);
  worst=Math.max(worst,Math.abs(dist(a)-dist(b)));
  away=Math.max(away,dist(a));
  assert.ok(Math.abs(a.energy-b.energy)<.04&&Math.abs(a.hunger-b.hunger)<.05);
  assert.equal(b.state,a.state);
 }
 assert.ok(worst<.5&&away>40&&dist(a)<.25);
});

test('a nose reaches one local tern egg, the same debit survives a save and offsets only that search channel',()=>{
 const x=beach(),{a,sim,eco,land}=x,{site,p,ctx}=place(x);
 assert.equal(smallWildlifeView(sim,land,'raccoon',a).subject,a);
 const b=eco.seabirdBudgets.royalTerns,source='royalTerns.eggs';
 const adjacent=eco.foodAt(source,'gulf:1'),exported=eco.energyFlow.exported;
 assert.equal(site.remaining,1);
 assert.equal(broodTarget(a,ctx,36),site);
 assert.equal(raidBrood(a,site,ctx),false);
 const heading=a.yaw;
 walk(a,ctx,8);
 assert.ok(a.attention?.kind==='food'&&Math.abs(a.gazeYaw)>.01&&Math.abs(a.yaw-heading)<.6);
 const before=structuredClone(a.stride);
 for(const lag of [0,.5,1])for(const part of raccoonParts(sampleStride(a,lag),lag===0)){
  assert.ok(Number.isFinite(part.center.length())&&part.l>0&&part.h>0&&part.w>0);
 }
 assert.deepEqual(a.stride,before);
 for(let i=0;i<200&&!a.captures;i++)walk(a,ctx,1);
 assert.equal(a.captures,1);
 assert.ok(a.stride.contacts&&raccoonHead(a).nose.distanceTo(p)<=p.radius+.035*a.len);
 assert.equal(site.remaining,0);
 const amount=b.woodland.observed.eggs;
 assert.ok(amount>0);
 assert.ok(Math.abs(eco.energyFlow.exported-exported-amount)<1e-12);
 assert.ok(Math.abs(eco.foodAt(source,'gulf:1')-adjacent)<1e-14);
 assert.ok(Object.values(raidResiduals(eco)).every(x=>Math.abs(x)<1e-12));
 sim.time=ctx.time;
 const save=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const copy=new CoastalFaunaSim(seed),restored=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 Object.assign(copy,{nestCare:true,habitatTravel:true,smallBedWildlife:true,articulatedBirds:true});
 copy.restorePopulation(save,land,restored);
 const r=copy.sectorRecords.get(key).raccoons[0];
 assert.deepEqual(r.raidFood,a.raidFood);
 assert.deepEqual(raccoonHead(r).nose,raccoonHead(a).nose);
 assert.deepEqual(r.stride.tail.nodes,a.stride.tail.nodes);
 const budget=restored.seabirdBudgets.royalTerns;
 assert.equal(budget.woodland.observed.eggs,amount);
 const cell=restored.foodPatches[source].cells[key];
 assert.equal(cell[mealChannel('raccoons')].paid,amount*PATCH_COUNT);
 assert.equal(searchBrood(restored,budget,key,1,1/PATCH_COUNT,source,'eggs',amount,1),0);
 assert.equal(budget.woodland.background.eggs,undefined);
 assert.equal(raidBrood(r,site,{...ctx,ecology:restored,time:ctx.time+20}),false);
 walk(r,{...ctx,ecology:restored},150);
 assert.ok(r.raidFood.digestion>0&&Math.abs(raidFoodError(r.raidFood))<1e-10);
 assert.equal(r.captures,1);
});

test('daylight, a parent, submersion and loss of support stop a raid',()=>{
 const x=beach(),{a,land}=x,{site,ctx}=place(x);
 const parent=site.parent;
 land.climate={...land.climate,solarHour:12};
 assert.equal(nightSearch(land.climate),0);
 assert.equal(broodTarget(a,ctx,36),undefined);
 land.climate={...land.climate,solarHour:1};
 assert.equal(nightSearch(land.climate),1);
 assert.equal(broodTarget(a,{...ctx,seaLevel:2},36),undefined);
 Object.assign(parent,{x:site.x,z:site.z,y:site.y+.14,airborne:false,state:'incubating',visibility:1,fear:0,energy:.88,stamina:.95});
 assert.equal(broodTarget(a,ctx,36),undefined);
 walk(a,ctx,1);
 Object.assign(ctx,{windSpd:0,windX:0,windZ:0,birds:[parent]});
 for(let i=0;i<30&&!a.releaseAlarm;i++){
  ctx.time+=1/60;
  defendNest(parent,1/60,ctx);
 }
 assert.ok(a.releaseAlarm);
 assert.equal(site.remaining,1);
 const p=broodPoint(site,land);
 const tip=raccoonHead(a).nose;
 const airborne={...a,x:a.x+p.x-tip.x,y:a.y+p.y-tip.y,z:a.z+p.z-tip.z,releaseAlarm:null,
  alertStage:0,stride:{...a.stride,contacts:0}};
 parent.x+=6;
 assert.equal(raidBrood(airborne,site,ctx),false);
});

test('a mobile gull chick outgrows the reach of a nest search and only a small chick funds a meal',()=>{
 const x=beach(),{a,land,eco}=x,{site,ctx,p}=place(x,'laughingGulls');
 const chick={id:17,alive:true,downy:true,len:.085,width:.052,growth:.4,visibility:1,natalSite:site,
  x:p.x,z:p.z,y:land.height(p.x,p.z)+.048};
 site.phase='young';site.children=[chick];
 assert.equal(broodTarget(a,ctx,36),undefined);
 chick.growth=.07;
 assert.equal(broodTarget(a,ctx,36),chick);
 walk(a,ctx,160);
 assert.equal(chick.alive,false);
 assert.equal(a.captures,1);
 assert.ok(eco.seabirdBudgets.laughingGulls.woodland.observed.chicks>0);
 assert.ok(Object.values(raidResiduals(eco)).every(x=>Math.abs(x)<1e-12));
});

test('the live population carries a visitor, its raid and its progress between sectors',()=>{
 const x=beach(),{a,sim,land,eco}=x,{site}=place(x);
 for(let i=0;i<84;i++)sim.step(.04,land,null,null,eco);
 assert.equal(site.remaining,0);
 assert.equal(a.captures,1);
 const amount=a.raidFood.input,meal=eco.seabirdBudgets.royalTerns.woodland.observed.eggs;
 const pos=[a.x,a.z];
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(b=>b.sectorKey!==key);
 sim.time+=2;
 sim.spawnSector(0,land,'gulf');
 const list=sim.sectorRecords.get(key).raccoons;
 assert.equal(list.length,1);
 const r=list[0];
 assert.equal(r.id,a.id);
 assert.equal(r.captures,1);
 assert.equal(r.raidFood.input,amount);
 assert.ok(Math.abs(raidFoodError(r.raidFood))<1e-10);
 assert.ok(Math.hypot(pos[0]-r.x,pos[1]-r.z)<2.2);
 assert.equal(eco.seabirdBudgets.royalTerns.woodland.observed.eggs,meal);
 assert.ok(r.stride.feet.every(f=>Number.isFinite(f.ky)));
});

test('a visitor can discover an actual unattended nest from its woodland range without moving either site',()=>{
 const {sim,land,eco}=beach(153,19);
 sim.spawnSector(2,land,'gulf');
 sim.syncCalendar(land);
 const rec=sim.sectorRecords.get('gulf:2'),[a]=rec.raccoons;
 const nests=rec.nurseries.filter(s=>s.plan.type==='nest'&&s.phase==='eggs');
 const site=nests.find(s=>s.parent.guild==='royalTerns');
 const ctx={land,seaLevel:0,time:0,nests,nestCare:true,ecology:eco};
 const initial=site.remaining;
 assert.ok(Math.hypot(a.x-site.x,a.z-site.z)>6);
 for(const parent of [site.parent,site.mate])if(parent)parent.carried=true;
 for(let i=0;i<600&&!a.captures;i++){
  ctx.time+=.1;
  land.climate.solarHour=(19+.08*ctx.time)%24;
  stepRaccoons([a],.1,ctx);
 }
 assert.equal(a.captures,1);
 assert.equal(site.remaining,initial-1);
 assert.ok(nightSearch(land.climate)>0);
 assert.ok(Object.values(raidResiduals(eco)).every(x=>Math.abs(x)<1e-12));
});
