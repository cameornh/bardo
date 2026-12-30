import assert from 'node:assert/strict';
import test from 'node:test';
import {randomSequence} from '../src/asset-studio/family.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {instancedReed,reedFamily,ReedStand} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {flowerPoint} from '../src/asset-studio/plant-sight.js';
import {groundcherry,perennialRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {CoastalFaunaSim,worldAtShore,pushSegment} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {darkling,insectBalance,advanceInsects} from '../src/asset-studio/coastal-insects.js';
import {insectTransferError} from '../src/asset-studio/coastal-insect-audit.js';
import {localStock,reserve} from '../src/asset-studio/coastal-food.js';
import {wrackError} from '../src/asset-studio/wrack-stock.js';
import {stepDarklings,drawDarklings,wrackSuitability} from '../src/asset-studio/beach-darkling.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {canHunt} from '../src/asset-studio/coastal-diets.js';

const json=a=>JSON.parse(JSON.stringify(a));
const id=groundcherry.id,key='gulf:0',weather={airTemperature:27,windSpeed:2};
const summer=()=>new Wetland(2187,{dayOfYear:155,solarHour:12,airTemperature:27},null,1,initialRunup);
const options={barrierWildlife:true,naturalOrigins:true};
function island(){
 const land=summer(),eco=new CoastalEcologySim(options);
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{land,ecology:eco,articulatedBirds:true,shapedBeachBirds:true,
  habitatTravel:true,sketchWildlife:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'gulf');
 const sites=sim.sectorRecords.get(key).darklings;
 return {land,eco,sim,sites,a:sites.find(a=>a.present)};
}

test('live dune gaps hold related crowns with seasonal flowers, fruit and working nectar contacts',()=>{
 const beach=exampleWorlds.find(t=>t.id==='wetland'),lib=beach.create(null,2187,{live:true});
 assert.ok(!reedFamily(beach.create(null,2187),true).some(a=>a.speciesId===id));
 const stand=new ReedStand({sand:{landscape:{regionalPalms:true}}},json(lib));
 const asset=stand.assets.find(a=>a.speciesId===id);
 assert.ok(instancedReed(asset));
 for(const p of asset.parts.filter(p=>p.id.startsWith('shoot-'))){
  assert.ok(p.marks.every(m=>supportedMark(p,m,stand.materials)));
  const bloom=plantWindow(id,'bloom-'),fruit=plantWindow(id,seasonalMarks(id,p).find(m=>m.id.startsWith('fruit-')).id);
  assert.ok(growthOnDay(bloom,155)>.5&&growthOnDay(fruit,155)===0);
  assert.ok(growthOnDay(fruit,275)>.5&&growthOnDay(bloom,275)===0);
 }
 const land=summer(),assets=reedFamily(lib,true),others=assets.map(a=>a.speciesId===id?null:a);
 land.regionalPalms=land.varyPlantTraits=true;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const meta=assets.map(({id,speciesId,ecology})=>({id,speciesId,ecology:{palmRole:ecology.palmRole}}));
 const ctx={land,plantAssets:assets,seaLevel:0};
 let founders=0,daughters=0,flowers=0;
 for(let along=-320;along<=320;along+=18){
  const [i,j]=worldAtShore(land,29,along).map(x=>Math.floor(x/REED_TILE));
  const sites=land.crowns(i,j,assets);
  assert.deepEqual(worker.crowns(i,j,meta),sites);
  assert.deepEqual(sites.filter(p=>p.speciesId!==id),land.crowns(i,j,others));
  for(const p of sites.filter(p=>p.speciesId===id)){
   const e=land.environment(p.x,p.z);
   assert.ok(perennialRates(e,0).arrival>0&&p.years>0);
   if(p.parent){
    const root=sites.find(q=>q.id===p.parent);
    assert.ok(root.years>p.years);
    const d=Math.hypot(root.x-p.x,root.z-p.z);
    assert.ok(d>=.35&&d<.83);
    assert.ok(Math.abs(d-(root.years-p.years)*(.42+.86*root.vitality))<1e-10);
    daughters++;
   }else founders++;
   if(flowerPoint(ctx,p,155))flowers++;
   assert.equal(flowerPoint(ctx,p,2),null);
  }
 }
 assert.ok(founders>10&&daughters>5&&flowers>10,JSON.stringify({founders,daughters,flowers}));
});

test('seed and runner survey matches forty years of turnover in open sand under two seed supplies',()=>{
 const rng=randomSequence(476),fixed={elevation:1,salinity:.15,saltSpray:.5,moisture:.26,organicMatter:.12,
  strand:.14,slope:.08,sandMobility:.6,rosemaryInhibition:0,burial:0,pioneerCover:.8};
 for(const change of [{elevation:0},{burial:.18},{salinity:.62},{organicMatter:.6},{pioneerCover:0}])
  assert.equal(perennialRates({...fixed,...change},0).arrival,0);
 const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
 const counts=[];
 for(const pioneerCover of [.16,.8]){
  const e={...fixed,pioneerCover},land={shoreDistance:()=>20,climate:{},environment:()=>e};
  const {arrival,loss,fit}=perennialRates(e,0);
  const generated=[],control=[];
  for(let trial=0;trial<500;trial++){
   // Separate gaps by much more than the runner length.
   const out=[];
   recruitStolons(land,trial,0,1e4,out,0,rng);
   for(const p of out)if(!p.parent)generated.push([p.years,out.filter(q=>q.parent===p.id).length]);
   for(let gap=0;gap<20;gap++){
    let t=0,rooted=false;
    for(;;){
     const next=t-Math.log1p(-rng())/(rooted?loss:arrival);
     if(next>40)break;
     t=next;rooted=!rooted;
    }
    if(!rooted)continue;
    let buds=0;
    for(let k=0;k<4;k++){
     const birth=t+(.35+.48*rng())/(.42+.86*fit);
     if(birth<40&&rng()<Math.sqrt(fit)&&birth-Math.log1p(-rng())/loss>40)buds++;
    }
    control.push([40-t,buds]);
   }
  }
  const measures=a=>[a.length/10000,mean(a.map(([age])=>age)),mean(a.map(([age])=>age**2))**.5,
   mean(a.map(([,buds])=>buds)),mean(a.map(([age,buds])=>age*buds))];
  const a=measures(generated),b=measures(control);
  for(const [i,tol] of [.02,.17,.24,.08,.18].entries())assert.ok(Math.abs(a[i]-b[i])<tol,JSON.stringify({a,b}));
  counts.push(a[0]);
 }
 assert.ok(counts[1]>1.9*counts[0]);
});

test('all archived coasts have live stages before play with distinct summer and winter abundance',()=>{
 const coasts=new Set();
 for(let seed=1;seed<=40;seed++){
  const summer=regionalSample(seed,181).state;
  if(coasts.has(summer.seed))continue;
  coasts.add(summer.seed);
  const winter=regionalSample(seed,44).state;
  for(const e of [summer,winter])assert.ok(Object.values(e.insects[darkling]).every(x=>x>0));
  assert.ok(summer.insects[darkling].adults>winter.insects[darkling].adults);
 }
 assert.equal(coasts.size,4);
 assert.equal(new CoastalEcologySim().insects[darkling],undefined);
});

test('wrack loss, flooding, adult exchange and predator catches close both sides of the food ledger',()=>{
 const {eco}=island(),other='gulf:1';
 assert.ok(eco.burnWrack(key,undefined,1)>0);
 assert.equal(localStock(eco,'wrack',key),reserve('wrack'));
 const opening=eco.resources.wrack;
 for(let i=0;i<24;i++)advanceInsects(eco,.25,184,weather);
 const b=eco.insectBudgets[darkling];
 assert.equal(b.rations[key].fraction,0);
 assert.ok(b.rations[other].fraction>0&&b.wrack>0);
 assert.ok(Math.abs(opening-eco.resources.wrack-b.wrack)<1e-12);
 assert.ok(localStock(eco,darkling+'.adults',key)<localStock(eco,darkling+'.adults',other));
 assert.equal(b.leaves+b.litter,0);
 assert.ok(eco.recordPredation('racerunners',darkling,.002,'adults',other)>0);
 assert.equal(eco.recordPredation('tigerBeetles',darkling,.002,'adults',other),0);
 assert.ok(eco.recordPredation('tigerBeetles',darkling,.002,'nymphs',other)>0);
 const before=b.wrack;
 advanceInsects(eco,.25,184,{...weather,tide:{effectiveDatumM:3}});
 assert.equal(b.wrack,before);
 const restored=new CoastalEcologySim(options);
 restored.restore(json(eco.snapshot()));
 assert.deepEqual(restored.insects[darkling],eco.insects[darkling]);
 for(const e of [eco,restored]){
  advanceInsects(e,.25,184,weather);
  for(const err of [insectBalance(e,darkling),insectTransferError(e,darkling),wrackError(e.origins.rafts),e.shoreBalance().wrackError])
   assert.ok(Math.abs(err)<1e-11,err);
 }
 assert.deepEqual(restored.insects[darkling],eco.insects[darkling]);
});

test('stable damp strand sites keep distinct beetles through save, travel and return',()=>{
 assert.equal(wrackSuitability(.45,0)+wrackSuitability(.45,.95)+wrackSuitability(1,.2),0);
 const {sim,land,eco,sites,a}=island();
 assert.ok(a&&a.present&&a.size>=.005&&a.size<=.0078);
 assert.equal(new Set(sites.map(a=>a.id)).size,sites.length);
 assert.ok(sites.every(a=>a.quality>0&&a.edge.id.startsWith('wrack/')));
 assert.ok(canHunt({guild:'racerunners'},a,eco));
 assert.ok(!canHunt({guild:'tigerBeetles'},a,eco));
 const before=json(sites);
 sim.restorePopulation(json(sim.populationSnapshot()),land,eco);
 assert.deepEqual(json(sim.sectorRecords.get(key).darklings),before);
 const saved={hour:sim.bioHours,darklings:before};
 archiveSites(saved,land,0,sim.time);
 assert.ok(saved.darklings.every(a=>!a.stride&&!('x' in a)));
 sim.time+=30;
 const back=returnSites(sim,land,key,saved,'darklings',0);
 assert.deepEqual(back.map(a=>a.id),sites.map(a=>a.id));
 assert.ok(back.every(a=>Number.isFinite(a.x+a.y+a.z)));
});

test('six feet turn and carry the mouth to a strand, then a moved beetle searches the receiving shore',()=>{
 const {eco,a}=island();
 const land={height:()=>0,climate:{solarHour:0}},ctx={land,ecology:eco,seaLevel:-1};
 const tick=(b,i)=>stepDarklings([b],1/60,{...ctx,time:i/60});
 Object.assign(a,{x:0,z:0,y:.234*a.size,bed:0,yaw:1.8,edge:{x:.032,z:0,r:.004,id:'leaf'},rank:0,quality:1,rest:0,stride:null});
 advanceInsects(eco,.25,184,weather);
 const stock=eco.resources.wrack;
 tick(a,1);
 assert.ok(a.yaw>1.3&&!a.feeding);
 for(let i=2;i<=60;i++)tick(a,i);
 assert.ok(a.x>.003&&Math.abs(a.yaw)<.2&&a.stride.contacts>0);
 assert.equal(a.attention.id,'leaf');
 const copy=json(a);
 for(let i=61;i<=180;i++){tick(a,i);tick(copy,i);}
 assert.deepEqual(json(a),json(copy));
 assert.equal(a.feeding,'wrack');
 assert.ok(a.stride.feet.length===6&&a.stride.feet.every(f=>f.plant&&f.load>0));
 assert.equal(eco.resources.wrack,stock);
 const near=[],far=[],pose=json(a);
 drawDarklings([a],a,8,near,pushSegment);
 drawDarklings([a],{x:3,y:0,z:0},8,far,pushSegment);
 assert.ok(near.length>far.length&&far.length>0);
 assert.deepEqual(json(a),pose);
 // Move across a survey boundary. A depleted receiving cell cannot
 // borrow a meal from the other side, even with the mouth still in reach.
 eco.burnWrack('gulf:1',undefined,1);
 a.x+=60;a.edge.x+=60;
 tick(a,181);
 assert.equal(a.foodSector,'gulf:1');
 assert.ok(a.present&&!a.feeding);
 const y=a.y;
 ctx.land.height=()=>-.01;
 tick(a,182);
 assert.ok(a.y<y&&a.y>y-.01&&a.stride.contacts===0);
});
