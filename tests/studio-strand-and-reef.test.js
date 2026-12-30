import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {instancedReed,reedFamily,ReedStand} from '../src/asset-studio/reed-stand.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {seedDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {coastalDatum,gulfTideState} from '../src/asset-studio/coastal-climate.js';
import {beachBean,driftRates,recruitDrift,seabeachAmaranth} from '../src/asset-studio/drift-seed.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {seedEncrusters,stepEncrusters} from '../src/asset-studio/ivory-barnacle.js';
import {seedOysters} from '../src/asset-studio/eastern-oyster.js';
import {porcelainId,porcelainParts} from '../src/asset-studio/porcelain-form.js';
import {porcelainArrival,walkPorcelain,fanClearance,nourishPorcelain} from '../src/asset-studio/porcelain-crab.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

const save=a=>JSON.parse(JSON.stringify(a));
const beach=exampleWorlds.find(t=>t.id==='wetland');
const id=beachBean.id;
const crabs=rec=>rec.encrusters.filter(a=>a.speciesId===porcelainId);
const avg=arr=>arr.reduce((s,x)=>s+x,0)/arr.length;
const spread=arr=>Math.sqrt(avg(arr.map(x=>x*x))-avg(arr)**2);
function island(){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim({barrierWildlife:true,naturalOrigins:true});
 eco.reset(2187,land.climate);
 return {land,eco};
}

test('beach bean has supported trifoliate runners, seasonal flowers and pods in the live strand',()=>{
 const lib=beach.create(null,2187,{live:true});
 const stand=new ReedStand({sand:{landscape:{regionalPalms:true}}},save(lib));
 const i=stand.assets.findIndex(a=>a.speciesId===id),asset=stand.assets[i];
 assert.ok(instancedReed(asset)&&asset.parts.length>=3);
 assert.ok(stand.proxies[i].every(p=>p.shapes.length));
 for(const p of asset.parts.filter(p=>p.id.startsWith('runner-'))){
  assert.ok(p.marks.every(m=>supportedMark(p,m,stand.materials)));
  assert.equal(p.marks.filter(m=>m.id.startsWith('leaf-')).length,21);
  const flower=plantWindow(id,p.marks.find(m=>m.id.startsWith('bloom-')).id);
  const pod=plantWindow(id,seasonalMarks(id,p).find(m=>m.id.startsWith('fruit-')).id);
  assert.ok(growthOnDay(flower,180)>0&&growthOnDay(pod,180)===0);
  assert.ok(growthOnDay(pod,316)>0&&growthOnDay(flower,316)===0);
 }
 assert.ok(!reedFamily(beach.create(null,2187),true).some(a=>a.speciesId===id));
 const {land}=island();
 land.regionalPalms=land.varyPlantTraits=true;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const assets=reedFamily(lib,true);
 // Keep the indices of later plant assets identical across the two surveys.
 const old=assets.map(a=>a.speciesId===id?null:a);
 const strand=assets.map(a=>a.speciesId===seabeachAmaranth.id?null:a);
 const withoutRunner=strand.map(a=>a?.speciesId===id?null:a);
 const meta=assets.map(({id,speciesId,ecology})=>({id,speciesId,ecology:{palmRole:ecology.palmRole}}));
 const view=land.crownView(assets,land.transectViewpoints().beach.target,id);
 assert.ok(view?.position.every(Number.isFinite));
 let n=0,nectar=false,competed=0;
 for(let along=-320;along<=320;along+=18){
  const [i,j]=worldAtShore(land,18,along).map(x=>Math.floor(x/REED_TILE));
  const sites=land.crowns(i,j,assets);
  assert.deepEqual(worker.crowns(i,j,meta),sites);
  // Retain the original strand control before adding amaranth.
  assert.deepEqual(land.crowns(i,j,strand).filter(p=>p.speciesId!==id),land.crowns(i,j,withoutRunner));
  // Later seed rain can use the gap left by an absent runner. Every
  // other crown must still match, including nearby unblocked amaranth.
  const beans=sites.filter(p=>p.speciesId===id);
  const open=land.crowns(i,j,old);
  const crowded=p=>p.speciesId===seabeachAmaranth.id&&
   beans.some(b=>Math.hypot(p.x-b.x,p.z-b.z)<seabeachAmaranth.gap);
  competed+=open.filter(crowded).length;
  assert.deepEqual(sites.filter(p=>p.speciesId!==id),open.filter(p=>!crowded(p)));
  for(const p of beans){
   const e=land.environment(p.x,p.z);
   assert.ok(driftRates(e,0).arrival>0&&p.years>0);
   for(const change of [{strand:0},{salinity:.95},{burial:.16},{elevation:0},{sandMobility:1.5}])
    assert.equal(driftRates({...e,...change},0).arrival,0);
   if(!nectar){
    const visitors=seedDuneSites(land,()=>[p.x,p.z],0,randomSequence(673),()=>[p]);
    nectar=visitors.some(q=>q.kind==='bees'&&q.flowers[q.index].window===plantWindow(id,'bloom-'));
   }
   n++;
  }
 }
 assert.ok(n>12&&nectar);
 assert.ok(competed>0);
});

test('the strand survey agrees with 40 years of arrival and loss on independent open gaps',()=>{
 const rand=randomSequence(321);
 const fixed={elevation:.9,salinity:.2,saltSpray:.6,moisture:.32,organicMatter:.1,
  slope:.07,sandMobility:.82,rosemaryInhibition:0,burial:0};
 const counts=[];
 for(const strand of [.16,.8]){
  const e={...fixed,strand},land={shoreDistance:()=>15,climate:{},environment:()=>e};
  const generated=[],control=[],{arrival,loss}=driftRates(e,0);
  for(let i=0;i<400;i++)recruitDrift(land,i,0,1e5,generated,0,rand);
  for(let i=0;i<400*38;i++){
   let t=0,rooted=false;
   for(;;){
    const next=t-Math.log1p(-rand())/(rooted?loss:arrival);
    if(next>40)break;
    t=next;rooted=!rooted;
   }
   if(rooted)control.push(40-t);
  }
  const ages=generated.map(p=>p.years);
  assert.ok(Math.abs(ages.length-control.length)<.022*400*38);
  assert.ok(Math.abs(avg(ages)-avg(control))<.18);
  assert.ok(Math.abs(spread(ages)-spread(control))<.23);
  counts.push(ages.length);
 }
 assert.ok(counts[1]>1.8*counts[0]);
});

test('current, hinged cover, body size and support govern a live crab independently of the camera',()=>{
 const {land,eco}=island(),key='gulf:1';
 const rec=seedEncrusters(land,1,worldAtShore,null,eco,true);
 const a=crabs(rec).find(a=>a.refuge?.gap>a.height&&a.stride.contacts>=3);
 assert.ok(a);
 const o=rec.encrusters.find(o=>o.id===a.refuge.key);
 assert.equal(o.speciesId,'eastern-oyster');
 const before=save(a),ctx={land,seaLevel:.3};
 assert.ok(smallWildlifeView({sectorRecords:new Map([[key,rec]])},land,porcelainId,a));
 const fine=porcelainParts(a),coarse=porcelainParts(a,false);
 assert.ok(fine.length>coarse.length&&coarse.length>28);
 assert.deepEqual(save(a),before);
 const step=(animal,n,shells=[o],flow={x:0,z:0})=>{
  for(let i=0;i<n;i++)walkPorcelain(animal,1/60,{...ctx,flow},ctx.seaLevel,shells);
 };
 step(a,2);
 assert.ok(a.refuge&&a.stride.feet.length===6);
 const big=save(a);
 big.height=2*a.refuge.gap;big.y=big.bed+.52*big.height;
 step(big,1);
 assert.ok(!big.refuge);
 const exposed=save(a);
 step(exposed,1,[]);
 assert.equal(exposed.refuge,null);
 const spectator=save(exposed),time=5;
 const player={x:a.x+.02,y:a.y+.04,z:a.z+.01,vx:0,vz:0};
 walkPorcelain(spectator,.04,{land,time,stimuli:{time,player,land}},.3,[]);
 assert.equal(spectator.attention.kind,'player');
 assert.ok(spectator.gazeWeight>0&&spectator.alarm>.2);
 const yaw=exposed.yaw;
 step(exposed,1,[],{x:-.012*Math.sin(yaw),z:.012*Math.cos(yaw)});
 const change=()=>Math.atan2(Math.sin(exposed.yaw-yaw),Math.cos(exposed.yaw-yaw));
 assert.ok(Math.abs(change())<.12);
 step(exposed,38,[],{x:-.012*Math.sin(yaw),z:.012*Math.cos(yaw)});
 assert.ok(change()<-.12);
 const released=save(a),floor={height:()=>a.bed-.15};
 walkPorcelain(released,.05,{land:floor},.3,[]);
 assert.ok(released.falling&&released.stride.contacts===0&&released.y<a.y&&released.y>floor.height());
 o.carried=true;
 step(a,1);
 assert.equal(a.refuge,null);
});

test('wet rock receives settlers, disturbed fans close, and filtered food, tissue and deposits balance',()=>{
 const {land,eco}=island(),key='gulf:3';
 const rec=seedEncrusters(land,3,worldAtShore,null,eco,true);
 const b=rec.bases.find(b=>b.openReef),wet={larvae:.6,algae:.67,oxygen:.7};
 const rim={...b,salt:1,porcelainThreshold:10,porcelainExposure:0};
 const advance=(level,water=wet)=>porcelainArrival(rim,4,level,land,null,water);
 advance(b.y);advance(1,{...wet,larvae:0});
 rim.salt=.2;advance(1);
 rim.salt=1;rim.broken=true;advance(1);
 assert.equal(rim.porcelainExposure,0);
 rim.broken=false;advance(1);
 assert.ok(rim.porcelainExposure>0);
 const a=save(crabs(rec)[0]),old=a.massStock;
 const meal=fanClearance(a,2,1,.4,wet);
 assert.ok(meal>0);
 const waste=nourishPorcelain(a,1,meal);
 assert.ok(waste>0&&Math.abs(old+meal-a.massStock-waste)<1e-16);
 assert.equal(fanClearance(a,.05,1,-1,wet),0);
 assert.equal(fanClearance(a,.05,1,.4,{...wet,oxygen:0}),0);
 a.carried=true;
 assert.ok(fanClearance(a,.35,1,.4,wet)<.002*meal);
 a.carried=false;
 assert.ok(fanClearance(a,3,1,.4,wet)>.9*meal);
 const last=a.massStock;
 assert.equal(nourishPorcelain(a,a.life,0),last);
 assert.ok(!a.alive);
 assert.ok(!crabs(seedEncrusters(land,3,worldAtShore,null,eco,false)).length);
});

test('opening tidal history and a longer reef history retain shelter, spread and mixed ages',()=>{
 const {land,eco}=island(),level=coastalDatum(gulfTideState(land.climate));
 function census(years){
  const entries=[],sizes=[];
  let later=0;
  for(const index of [1,3,4,5,6,-2]){
   const rec=seedEncrusters(land,index,worldAtShore);
   seedOysters(rec,land,index,worldAtShore,eco,years,true);
   const group=crabs(rec);
   sizes.push(group.length);
   entries.push(...group.map(a=>({age:a.age,hidden:!!a.refuge,contacts:a.stride.contacts})));
   if(years===5){
    const shells=rec.encrusters.filter(a=>a.speciesId==='eastern-oyster');
    for(const a of group){
     for(let i=0;i<24;i++)walkPorcelain(a,.125,{land},level,shells);
     if(a.refuge)later++;
    }
   }
  }
  const ages=entries.map(a=>a.age);
  return {sizes,n:ages.length,mean:avg(ages),sigma:spread(ages),later,
   hidden:entries.filter(a=>a.hidden).length,walking:entries.filter(a=>a.contacts).length};
 }
 const first=census(5),older=census(8);
 assert.ok(first.n>20&&first.n===older.n&&first.walking>.8*first.n);
 assert.ok(spread(first.sizes)>3&&first.sigma>150&&Math.abs(first.sigma-older.sigma)<30);
 assert.ok(Math.abs(first.mean-older.mean)<35&&first.mean>200);
 assert.ok(first.hidden>.3*first.n&&first.hidden<first.n);
 assert.ok(Math.abs(first.hidden-first.later)<.15*first.n);
 assert.ok(Math.abs(first.hidden-older.hidden)<.26*first.n);
});

test('grab one crab, carry it across the coast, save it in free fall and return after travelling',()=>{
 const {land,eco}=island();
 const sim=Object.assign(new CoastalFaunaSim(2187),{articulatedBirds:true,habitatTravel:true,
  sketchWildlife:true,smallBedWildlife:true,spectralWildlife:true,ecology:eco});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const visit=along=>{sim.ensureSectorsAround(...worldAtShore(land,152,along),land);sim.syncCalendar(land);};
 visit(152);
 const source=sim.sectorRecords.get('gulf:3');
 const a=crabs(source).find(a=>!a.refuge&&!a.falling);
 assert.ok(a&&a.stride.contacts);
 const pick=new Vector3().copy(a);
 assert.equal(view.beginGrab(pick,.0006),1);
 const [x,z]=worldAtShore(land,-4,108);
 view.moveGrab(new Vector3(x,.6,z));
 assert.ok(a.carried&&a.stride.held&&a.alarm===1&&!a.stride.contacts);
 for(const f of a.stride.feet)assert.ok(Math.hypot(f.x-x,f.z-z)<2*a.len);
 const ctx={land,ecology:eco,seaLevel:.5,elapsedHours:.002};
 stepEncrusters(source,'gulf:3',.15,ctx);
 assert.ok(a.carried&&a.openness<.05&&a.y===.6);
 view.endGrab();
 const destination=()=>sim.sectorRecords.get('gulf:2');
 const locate=()=>crabs(destination()).filter(q=>q.id===a.id);
 assert.equal(locate()[0],a);
 assert.ok(!a.carried&&!crabs(source).includes(a));
 const settle=n=>{for(let i=0;i<n;i++)stepEncrusters(destination(),'gulf:2',.025,ctx);};
 settle(1);
 assert.ok(a.y<.6&&a.y>.5&&a.falling&&a.alarm>.5);
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 const back=locate()[0];
 assert.deepEqual(save(back.stride),save(a.stride));
 assert.equal(back.age,a.age);
 settle(560);
 assert.ok(!back.falling&&back.stride.contacts>=3&&back.openness>.7);
 assert.ok(back.alarm<.01&&back.alive);
 const final=save(back.stride);
 visit(1500);visit(152);
 assert.equal(locate().length,1);
 assert.deepEqual(save(locate()[0].stride),final);
});
