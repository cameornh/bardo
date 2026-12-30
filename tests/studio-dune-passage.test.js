import test from 'node:test';
import assert from 'node:assert/strict';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {stepBuckeyes,buckeyePose,seedBuckeyes} from '../src/asset-studio/buckeye.js';
import {plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {localStock} from '../src/asset-studio/coastal-food.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {drawBuckeyes} from '../src/asset-studio/buckeye-form.js';
import {advanceDunes,buckeyePassage,butterflyVisit,nectarMass} from '../src/asset-studio/coastal-dunes.js';
import {goldenrod,goldenrodRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {flowerPoint} from '../src/asset-studio/plant-sight.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {backshoreExtension} from '../src/asset-studio/coastal-morphology.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {Wetland,plantedCrowns,REED_TILE} from '../src/asset-studio/wetland.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {CoastalFaunaSim,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';

const key='gulf:0',day=265,id=goldenrod.id;
const climate={dayOfYear:day,solarHour:12,airTemperature:27};
const sunny={airTemperature:27,windSpeed:2,overwashFlux:0,marineLight:.65,season:{day},rainRecharge:.4};
const json=x=>JSON.parse(JSON.stringify(x));
const close=(x,y=0,tol=1e-10)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
function live(saved){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(2187,climate);
 if(saved)e.restore(json(saved.snapshot()));
 return e;
}
function patch(r=0.007){
 const land={height:()=>.5,x:0,z:0,climate:{...climate}};
 const p={id:'flower',x:.23,y:.5,z:.12,yaw:0,variant:0,size:1,speciesId:id};
 const part={id:'stem',segments:[{a:{x:0,y:.26,z:0},r,season:plantWindow(id,'bloom-')}]};
 const plantAssets=[{speciesId:id,screen:{guild:'foredune',parts:[part]}}];
 const ctx={land,ecology:live(),foodSector:key,plantAssets,time:0,seaLevel:0,windSpeed:1};
 const [a]=seedBuckeyes(land,()=>[0,0],0,randomSequence(12),()=>[p]);
 a.rank=0;
 return {a,ctx};
}
function tick(a,ctx,n){
 for(let i=0;i<n;i++){
  ctx.time+=1/60;
  stepBuckeyes([a],1/60,ctx);
 }
}

test('open ground supports related goldenrod shoots at the density and age spread of old stands',t=>{
 const rng=randomSequence(312);
 const soil={elevation:1,salinity:.17,moisture:.31,organicMatter:.1,
  slope:.11,sandMobility:.3,rosemaryInhibition:0,burial:0,duneCover:.82};
 for(const change of [{elevation:0},{burial:.45},{moisture:.95},{organicMatter:.92},{duneCover:0}])
  close(goldenrodRates({...soil,...change},0).arrival);
 for(const duneCover of [.16,.82]){
  const e={...soil,duneCover},land={shoreDistance:()=>31,climate:{},environment:()=>e};
  const {arrival,loss,fit}=goldenrodRates(e,0);
  const total=12000,initial=[],old=[];
  for(let i=0;i<total/20;i++){
   const sites=[];
   recruitStolons(land,i,0,10000,sites,0,rng,goldenrod);
   for(const p of sites)if(!p.parent){
    const children=sites.filter(q=>q.parent===p.id);
    initial.push([p.years,children.length]);
    for(const q of children)close(Math.hypot(p.x-q.x,p.z-q.z),(p.years-q.years)*(.42+.86*fit),1e-8);
   }
  }
  // Independent 50-year renewal histories in isolated openings.
  for(let i=0;i<total;i++){
   let birth=0;
   for(;;){
    birth-=Math.log1p(-rng())/arrival;
    if(birth>50)break;
    const death=birth-Math.log1p(-rng())/loss;
    if(death>50){
     const buds=[];
     for(let k=0;k<4;k++){
      const theta=k*2.4+.34*rng(),d=.35+.48*rng(),start=birth+d/(.42+.86*fit);
      const x=d*Math.cos(theta),z=d*Math.sin(theta);
      if(d<goldenrod.gap||buds.some(p=>Math.hypot(x-p.x,z-p.z)<goldenrod.gap))continue;
      if(start<=50&&rng()<Math.sqrt(fit)&&start-Math.log1p(-rng())/loss>50)buds.push({x,z});
     }
     old.push([50-birth,buds.length]);break;
    }
    birth=death;
   }
  }
  function stats(v){
   const avg=fn=>v.reduce((s,[x,y])=>s+fn(x,y),0)/v.length;
   return [v.length/total,avg(x=>x),Math.sqrt(avg(x=>x*x)),avg((x,y)=>y),avg((x,y)=>x*y)];
  }
  const a=stats(initial),b=stats(old);
  t.diagnostic(JSON.stringify({duneCover,a,b}));
  for(const [i,tol] of [.023,.17,.27,.1,.19].entries())close(a[i],b[i],tol);
 }
});

test('nectar from a visit leaves the sector once and credits only passing adults',()=>{
 const e=live(),sugar=()=>localStock(e,'dune.nectar',key);
 const before=e.dunes.nectar,opening=e.energyFlow.stageExported,local=sugar();
 assert.ok(buckeyePassage(day)>2*buckeyePassage(155));
 assert.equal(butterflyVisit(e,key,day,0),0);
 const meal=butterflyVisit(e,key,day,1);
 assert.ok(meal>0&&sugar()<local);
 close((before-e.dunes.nectar)*nectarMass,meal);
 close(e.energyFlow.stageExported-opening,meal);
 close(e.duneBalance('nectar'));close(e.duneBalance('fruit'));
 assert.equal(butterflyVisit(e,key,day,1),0);
 const copy=live(e),credit=world=>world.foodPatches['dune.nectar'].cells[key].buckeyeVisits;
 assert.deepEqual(credit(copy),credit(e));
 for(const world of [e,copy]){
  const held=credit(world).paid;
  advanceDunes(world,.25,{...sunny,marineLight:0});
  close(credit(world).paid,held);
  advanceDunes(world,.25,sunny);
  assert.ok(credit(world).paid<held);
  for(let i=0;i<24;i++)advanceDunes(world,1,sunny);
  close(world.duneBalance('nectar'));close(world.duneBalance('fruit'));
  assert.ok(world.duneBudgets.nectar.catches.buckeyes>0);
 }
 close(e.dunes.nectar,copy.dunes.nectar);
});

test('a visit needs foot support and proboscis contact, and disappears with the flower',()=>{
 const {a,ctx}=patch();
 tick(a,ctx,8);assert.ok(a.y>.51&&a.attention.id==='flower'&&!a.visits);
 for(let i=0;i<200&&!a.visits;i++)tick(a,ctx,1);
 assert.equal(a.visits,1);
 const {tip,legs}=buckeyePose(a),q=a.buzz.flower;
 assert.ok(Math.hypot(tip[0]-q.x,tip[1]-q.y,tip[2]-q.z)<=q.r);
 assert.ok(a.buzz.feet.some(Boolean));
 assert.ok(legs.some(l=>l.foot[1]===q.y));
 const copy=json(a),other={...ctx,ecology:live(ctx.ecology)};
 assert.ok(envelope(a,dimensions(a),ctx.land).length>=18);
 for(const z of [a.z,a.z+3,a.z+50]){
  const out=[],emit=rows=>{rows.push({});return rows.at(-1);};
  drawBuckeyes([a],{x:a.x,y:a.y+.08,z},10,out,emit,emit);
  assert.ok(z>10?!out.length:out.length>18);
 }
 tick(a,ctx,8);tick(copy,other,8);assert.deepEqual(json(a),json(copy));
 const y=a.y;
 ctx.marshStand={parked:new Map([['flower',{saved:new Map([['stem',{sawn:true}]])}]])};
 tick(a,ctx,18);
 assert.ok(!a.buzz.feet.some(Boolean)&&a.y<y-.02);
 const yaw=a.yaw;
 ctx.stimuli={player:{x:a.x+.09,y:a.y,z:a.z}};
 tick(a,ctx,1);
 assert.ok(a.releaseAlarm&&a.attention.id==='player'&&Math.abs(yaw-a.yaw)<.4);
 const before=a.x;tick(a,ctx,20);assert.ok(a.x<before);
 for(const setting of ['dark','wind','winter']){
  const {a,ctx}=patch();
  if(setting==='dark')ctx.land.climate.solarHour=1;
  if(setting==='wind')ctx.windSpeed=15;
  if(setting==='winter')ctx.land.climate.dayOfYear=8;
  tick(a,ctx,180);assert.ok(!a.visits&&a.state==='resting');
 }
});

test('opening flight height, spread, contact and effort match later visits under steady conditions',t=>{
 const {ctx}=patch(),rng=randomSequence(4181),stem={id:'flower',x:.23,y:.5,z:.12,yaw:0,variant:0,size:1,speciesId:id};
 const group=Array.from({length:60},()=>{
  const [a]=seedBuckeyes(ctx.land,()=>[0,0],0,rng,()=>[stem]);
  a.rank=0;
  return a;
 });
 function stats(){
  const mean=fn=>group.reduce((sum,a)=>sum+fn(a),0)/group.length;
  const h=a=>a.y-a.bed;
  return [mean(h),Math.sqrt(mean(a=>h(a)**2)),mean(a=>a.state==='visiting'),mean(a=>a.buzz.amplitude*h(a))];
 }
 stepBuckeyes(group,0,ctx,true);
 const first=stats(),later=[];
 for(let i=1;i<=1080;i++){
  ctx.time=i/60;
  stepBuckeyes(group,1/60,ctx);
  if(i>=540&&i%90===0)later.push(stats());
 }
 const control=first.map((_,i)=>later.reduce((sum,row)=>sum+row[i],0)/later.length);
 t.diagnostic(JSON.stringify({first,control}));
 for(const [i,tol] of [.04,.035,.16,.019].entries())close(first[i],control[i],tol);
 assert.ok(first[2]>0&&first[2]<1&&first[3]>0);
});

test('a displaced visitor finds the receiving patch and draws only on its flowers',()=>{
 const {a,ctx}=patch();
 const old=ctx.foodSector;
 tick(a,ctx,3);
 Object.assign(a,{x:a.x+62,handMemory:{until:35,retry:2}});
 const newSite={...a.flowers[0],id:'other',x:a.flowers[0].x+62};
 ctx.plantSites=()=>[newSite];
 ctx.stimuli={time:1,player:null};
 tick(a,ctx,160);
 assert.equal(a.visits,1);
 assert.equal(a.flowers[0].id,newSite.id);
 assert.notEqual(a.foodSector,old);
 const cells=ctx.ecology.foodPatches['dune.nectar'].cells;
 assert.ok(cells[a.foodSector].buckeyeVisits.paid>0&&!cells[old]?.buckeyeVisits);
});

test('the terrain tangent supports both wing tips at rest and changed air alters a takeoff',()=>{
 const {a,ctx}=patch();
 ctx.land.climate.solarHour=2;
 ctx.land.height=(x,z)=>.5+.34*(x-a.homeX)-.21*(z-a.homeZ);
 tick(a,ctx,60);
 assert.ok(a.buzz.feet.every(Boolean));
 close(a.buzz.slopeX,.34,1e-6);close(a.buzz.slopeZ,-.21,1e-6);
 const {wing}=buckeyePose(a);
 for(const side of [-1,1]){
  const [x,y,z]=wing(side,.5,1.2);assert.ok(y>ctx.land.height(x,z));
 }
 ctx.land.climate.solarHour=12;
 const b=json(a);
 tick(b,{...ctx,windX:0,windZ:6},10);tick(a,ctx,10);
 assert.ok(b.z>a.z&&b.y>b.bed+.01);
});

test('live autumn dunes supply real flowers and independent travelling adults without debiting the opening survey',t=>{
 const seed=2187,land=new Wetland(seed,climate,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const scene=exampleWorlds.find(w=>w.id==='wetland'),lib=scene.create(null,seed,{live:true});
 const assets=reedFamily(lib,true),i=assets.findIndex(a=>a.speciesId===id),asset=assets[i];
 assert.ok(i>=0&&!reedFamily(scene.create(null,seed),true).some(a=>a.speciesId===id));
 const sprays=asset.parts.filter(p=>p.id.startsWith('spray-'));
 assert.equal(sprays.length,7);
 const materials=new Map(lib.materials.map(m=>[m.id,m]));
 for(const p of sprays)assert.ok(p.marks.every(m=>supportedMark(p,m,materials)));
 const e=live(),ctx={land,plantAssets:assets,ecology:e,seaLevel:0};
 const bloom=plantWindow(id,'bloom-');
 assert.equal(growthOnDay(bloom,155),0);
 assert.ok(growthOnDay(bloom,day)>.8);
 let open=0,buds=0;
 const tiles=new Set();
 for(let along=-180;along<180;along+=19){
  const extra=backshoreExtension(land.coastProfile,land.x*ALONG_DIR_X+land.z*ALONG_DIR_Z+along);
  const [u,v]=worldAtShore(land,extra+35,along).map(x=>Math.floor(x/REED_TILE));
  if(tiles.has(u+','+v))continue;
  tiles.add(u+','+v);
  const sites=land.crowns(u,v,assets);
  // Keep later plants and their variant indices when removing only goldenrod.
  assert.deepEqual(sites.filter(p=>p.speciesId!==id),land.crowns(u,v,assets.map(a=>a===asset?null:a)));
  for(const p of sites.filter(p=>p.speciesId===id)){
   if(p.parent)buds++;
   const q=flowerPoint(ctx,p,day);
   if(q&&q.y>p.y)open++;
   assert.equal(flowerPoint(ctx,p,155),null);
  }
 }
 t.diagnostic(JSON.stringify({open,buds}));
 assert.ok(open>5&&buds>0);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:e,habitatTravel:true,smallBedWildlife:true,
  marshAssets:assets,marshPlaced:[],marshCrowns:(u,v,h=land)=>plantedCrowns(h,u,v,assets,[])});
 const before=e.dunes.nectar;
 for(let j=-2;j<=2;j++)sim.spawnSector(j,land,'gulf');
 const all=[...sim.sectorRecords.values()].flatMap(r=>r.buckeyes);
 const visible=all.filter(a=>a.present);
 t.diagnostic(JSON.stringify({sites:all.length,adults:visible.length,flying:visible.filter(a=>a.buzz.amplitude>.1).length}));
 assert.equal(new Set(all.map(a=>a.id)).size,all.length);
 assert.ok(visible.some(a=>a.buzz.amplitude>.1&&a.y>a.bed+.015));
 assert.ok(visible.every(a=>a.wingSpan>=.045&&a.wingSpan<.07));
 assert.equal(e.dunes.nectar,before);
 const snapshot=json(sim.populationSnapshot()),old=json(all);
 sim.restorePopulation(snapshot,land,e);
 assert.deepEqual(json([...sim.sectorRecords.values()].flatMap(r=>r.buckeyes)),old);
 for(const [key,r] of sim.sectorRecords){
  const rec={hour:sim.bioHours,buckeyes:json(r.buckeyes)};
  archiveSites(rec,land,0,sim.time);
  const immediate=returnSites(sim,land,key,json(rec),'buckeyes',0);
  stepBuckeyes(immediate,0,{...ctx,foodSector:key,time:sim.time},true);
  assert.deepEqual(json(immediate.filter(a=>a.present)),json(r.buckeyes.filter(a=>a.present)));
  const archive=json(rec);
  const back=returnSites({...sim,time:sim.time+12},land,key,rec,'buckeyes',0);
  assert.deepEqual(back.map(a=>a.id),r.buckeyes.map(a=>a.id));
  stepBuckeyes(back,0,{...ctx,foodSector:key,time:sim.time+12},true);
  assert.ok(back.every(a=>Number.isFinite(a.x+a.y+a.z)));
  assert.deepEqual(json(rec),archive);
 }
 assert.equal(e.dunes.nectar,before);
 for(let i=1;i<=360;i++)for(const [key,r] of sim.sectorRecords){
  stepBuckeyes(r.buckeyes,1/60,{...ctx,foodSector:key,time:i/60,windSpeed:1});
 }
 const visits=[...sim.sectorRecords.values()].flatMap(r=>r.buckeyes).reduce((sum,a)=>sum+a.visits,0);
 t.diagnostic('Paid visits '+visits);
 assert.ok(visits>0&&e.dunes.nectar<before);
 close(e.duneBalance('nectar'));close(e.duneBalance('fruit'));
});
