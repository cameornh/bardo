import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {bedById,ventilators} from '../src/asset-studio/coastal-bed-stocks.js';
import {stepBedAnimal,canSettle} from '../src/asset-studio/coastal-bed-animals.js';
import {activity,engagement,findGallery,gallery,galleryHeight,galleryRates,stepGalleries,throughput,vent} from '../src/asset-studio/bed-gallery.js';
import {consolidate} from '../src/asset-studio/sediment-pocket.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {surveyMeals} from '../src/asset-studio/coastal-bed-meals.js';
import {packReserves} from '../src/asset-studio/wildlife-metabolism.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';

const saved=v=>JSON.parse(JSON.stringify(v));
const point=a=>new Vector3(a.x,a.y,a.z);
const residents=sim=>sim.agents.filter(a=>bedById.get(a.speciesId)?.duct);
const pose=a=>saved([a.speciesId,a.x,a.y,a.z,a.yaw,a.gait,a.attention,a.gazeYaw,a.stride,a.spine,a.pumping,a.state,a.feedTimer]);
const wind={speed:2,x:1,z:1},key='gulf:0';
function beach(){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 Object.assign(sim,{smallBedWildlife:true,habitatTravel:true,articulatedWorms:true,ecology:eco});
 sim.spawnSector(0,land,'gulf');
 const pair=residents(sim),rec=sim.sectorRecords.get(key);
 assert.deepEqual(pair.map(a=>a.speciesId),ventilators.map(s=>s.id));
 assert.ok(pair[0].id!==pair[1].id);
 const ctx={land,ecology:eco,seaLevel:0,sectors:sim.sectorRecords,habitatTravel:true,time:0};
 const tick=()=>{eco.advanceRealSeconds(.05,land.climate,wind);sim.step(.05,land,wind,null,eco);};
 return {land,sim,eco,rec,ctx,tick,pair};
}

test('both mouths control water and oxygen exchange at either orientation and size',()=>{
 const a={x:0,z:0,yaw:0,len:.1,sizeScale:1,speciesId:ventilators[0].id};
 const land={height:()=>-1},eco={foodAt:()=>.75};
 for(const yaw of [0,.73,Math.PI])for(const s of ventilators){
  let previous;
  for(const sizeScale of [.5,1]){
   const animal={...a,yaw,sizeScale,speciesId:s.id};
   const p=gallery(animal,land),ctx={land,ecology:eco};
   p.bound=1;
   const open=throughput(animal,p,ctx,0,1);
   assert.ok(open.flow>0&&open.used>0&&open.oxygen>0&&open.oxygen<.73);
   if(previous)assert.ok(Math.abs(open.flow/previous.flow-8)<1e-10&&Math.abs(open.oxygen-previous.oxygen)<1e-10);
   previous=open;
   assert.equal(throughput(animal,p,ctx,0,0).flow,0);
   assert.equal(throughput(animal,p,ctx,-1,1).flow,0);
   assert.equal(galleryHeight(p,0,0),0);
   for(const b of p.ports){
    assert.ok(galleryHeight(p,b.x+p.r,b.z)>0);
    const buried=h=>throughput(animal,p,{...ctx,land:{height:(x,z)=>-1+(x===b.x&&z===b.z?h*p.r:0)}},0,1);
    const half=buried(.5*(.75+.66*s.duct.lining));
    assert.ok(half.flow>0&&half.flow<open.flow&&half.oxygen<open.oxygen);
    assert.equal(buried(2).flow,0);
    assert.equal(buried(2).used,0);
    assert.equal(buried(2).ration,0);
   }
   p.bound=0;
   assert.deepEqual(vent(p,land,0,1,1,.1),{flow:0,oxygen:0});
  }
 }
});

test('the opening survey matches occupied banks, with stronger retention by the lined tube',t=>{
 const {pair,eco,ctx,rec}=beach();
 const initial=rec.galleries.map(p=>p.bound);
 for(const a of pair){
  const p=findGallery(rec.galleries,a),s=bedById.get(a.speciesId);
  const air=activity(eco.foodAt('marineOxygen',key)),site={bedY:p.bed,scour:p.scour};
  const prior=galleryRates(p,eco,key,undefined,air),old={bound:0};
  for(let i=0;i<3600;i++)consolidate(old,prior,.05);
  assert.ok(Math.abs(old.bound-p.bound)<1e-7);
  assert.ok(a.pumping>.5&&a.state==='filtering'&&a.age>0);
  assert.ok(canSettle(s,eco,key,site));
  for(const scarce of ['marineOxygen','sedimentFood',s.pool]){
   const depleted={foodAt:k=>k===scarce?.02:eco.foodAt(k,key),canopyAt:()=>1};
   assert.ok(!canSettle(s,depleted,key,site));
  }
  const exposed={...p,scour:.8};
  const rates=lining=>galleryRates({...exposed,lining},eco,key,{x:.15,z:0},air);
  assert.ok(rates(1).limit>rates(0).limit);
  assert.ok(!engagement(p,{...a,yaw:a.yaw+Math.PI/2}));
  assert.ok(!engagement(p,{...a,carried:true}));
  assert.ok(!engagement(p,{...a,alive:false}));
 }
 for(let j=1;j<=600;j++){
  ctx.time=j*.05;
  for(const a of pair)stepBedAnimal(a,.05,ctx);
  stepGalleries(rec,key,ctx,.05);
 }
 assert.equal(rec.galleries.length,2);
 const later=rec.galleries.map(p=>p.bound);
 for(const [i,a] of pair.entries()){
  assert.ok(Math.abs(initial[i]-later[i])<.015);
  assert.ok(a.pumping>.5);
 }
 t.diagnostic(JSON.stringify({initial,later}));
});

test('an additional day of meals preserves the range and timing of gut contents without charging a second history',()=>{
 const {pair,ctx,eco,rec}=beach(),before=eco.marineBalance();
 for(const a of pair){
  const p=findGallery(rec.galleries,a),q=throughput(a,p,ctx,0,a.pumping);
  const d=bedById.get(a.speciesId).duct,rate=2*Math.PI*d.hz*a.pumping;
  const active=[],passive=[];
  packReserves(a,.05,ctx,0,active);
  packReserves({...a,pumping:0},.05,ctx,0,passive);
  assert.ok(active[8]>passive[8]);
  const samples=[[],[]];
  for(let i=0;i<96;i++){
   const resident={...a,age:72,phase:i*.371,gait:i*.819,satiation:.3,energy:.6};
   for(const row of samples){
    surveyMeals(resident,ctx,()=>q.ration,rate);
    row.push([resident.satiation,resident.feedTimer]);
    resident.phase+=300*(2.5+4*(resident.activity??1));
    resident.gait+=300*rate;
   }
   surveyMeals(resident,ctx,()=>0,rate);
   assert.equal(resident.satiation,0);
  }
  const [first,later]=samples.map(row=>{
   const mean=fn=>row.reduce((sum,[x,y])=>sum+fn(x,y),0)/row.length;
   const gut=mean(x=>x),timer=mean((x,y)=>y);
   return [gut,timer,Math.sqrt(mean(x=>(x-gut)**2)),mean((x,y)=>(x-gut)*(y-timer))];
  });
  assert.ok(first[2]>.005&&first[3]>0,JSON.stringify(first));
  for(const [i,v] of first.entries())assert.ok(Math.abs(v-later[i])<[.025,.22,.02,.017][i],JSON.stringify([first,later]));
 }
 assert.equal(eco.marineBalance(),before);
});

test('the same seabed inventory pays for feeding and microbial oxidation only while ventilated',()=>{
 const {eco,ctx,rec,pair,land}=beach();
 for(const a of pair){
  const p=findGallery(rec.galleries,a),s=bedById.get(a.speciesId);
  const before=eco.marineBalance();
  const read=()=>[s.food,s.pool,'marineOxygen','marineNutrients','microbes'].map(k=>eco.foodAt(k,key));
  const [plankton,stock,oxygen,minerals,cells]=read();
  a.satiation=.15;a.feedTimer=0;
  stepBedAnimal(a,.05,ctx);
  const [p1,s1,o1,m1,c1]=read();
  assert.ok(p1<plankton&&s1>stock&&o1<oxygen&&m1>minerals&&c1>cells);
  assert.ok(eco.marineBudget[s.flux]>0&&a.satiation>.15);
  const cover=Object.create(land),after=read(),lip=p.ports[0];
  cover.height=(x,z)=>land.height(x,z)+(Math.hypot(x-lip.x,z-lip.z)<p.r?2*p.r:0);
  a.feedTimer=0;
  stepBedAnimal(a,.05,{...ctx,land:cover});
  assert.deepEqual(read(),after);
  assert.ok(Math.abs(eco.marineBalance()-before)<1e-10);
 }
 const first=rec.galleries[0],hole=Object.create(land);
 hole.height=(x,z)=>land.height(x,z)-(Math.hypot(x-first.x,z-first.z)<first.r?4*first.r:0);
 stepGalleries(rec,key,{...ctx,land:hole},.05);
 assert.equal(rec.galleries.length,1);
 assert.ok(!rec.galleries.includes(first));
});

test('the camera sees the joints used for contact, and a different intake current moves the gaze',()=>{
 const {pair,ctx,sim,land}=beach();
 for(const a of pair){
  const vp=smallWildlifeView(sim,land,a.speciesId,a);
  assert.equal(vp.subject,a);
  const before=pose(a),eye=new Vector3(...vp.position);
  const count=focal=>{
   let parts;
   const rows=collectFaunaEllipsoids(sim,eye,2,[],null,(owner,start,end)=>{if(owner===a)parts=end-start;},1,focal);
   assert.ok(rows.length&&rows.every(e=>Number.isFinite(e.cx+e.cy+e.cz+e.ax+e.ay+e.az+e.thirdRatio)));
   return parts;
  };
  assert.ok(count(1200)>count(8));
  assert.ok(envelope(a,dimensions(a),land).length>60);
  assert.deepEqual(pose(a),before);
  const turn=[];
  for(const side of [-1,1]){
   const flow={x:side*.013*Math.sin(a.yaw),z:-side*.013*Math.cos(a.yaw)};
   for(let i=1;i<=24;i++){
    ctx.time+=.02;
    const yaw=a.yaw;
    stepBedAnimal(a,.02,{...ctx,flow});
    assert.ok(Math.abs(Math.sin(a.yaw-yaw))<.19);
   }
   turn.push(a.gazeYaw);
  }
  assert.ok(Math.abs(turn[0]-turn[1])>.025&&a.gazeWeight>.02,JSON.stringify(turn));
  assert.ok(a.pumping>0);
 }
});

test('lifting stops ventilation, displaced animals sink, escape and work fresh sediment across a save',t=>{
 const {sim,eco,land,pair,rec,tick}=beach();
 sim.agents=pair;
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const original=saved(rec.galleries);
 for(const a of pair){
  const start=point(a),p=findGallery(rec.galleries,a),bound=p.bound;
  assert.equal(fauna.beginGrab(start,.003),1);
  assert.equal(fauna.hand[0].animal,a);
  const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
  grip.struggle(new Vector3(30,0,0),{velocity:new Vector3()},1/60);
  const goal=start.clone().add(new Vector3(.43,.08,0));
  fauna.moveGrab(goal);
  for(let i=0;i<5;i++)tick();
  assert.ok(a.carried&&!a.pumping&&point(a).distanceTo(start)>.28);
  assert.ok(p.bound<bound&&p.x===original[pair.indexOf(a)].x&&p.z===original[pair.indexOf(a)].z);
  release();
  fauna.endGrab();
  assert.ok(!a.carried&&a.releaseAlarm);
  const held=point(a);
  tick();
  assert.ok(a.y>p.bed+.01&&point(a).distanceTo(held)<a.len);
  assert.ok(!a.pumping);
 }
 const running=[],travel=[0,0];
 for(let i=0;i<155;i++){
  tick();
  for(const [j,a] of pair.entries()){
   if(!a.falling&&a.state==='escaping')running[j]??=point(a);
   if(running[j])travel[j]=Math.max(travel[j],running[j].distanceTo(point(a)));
  }
 }
 assert.ok(travel.every(d=>d>.001),JSON.stringify(travel));
 assert.equal(rec.galleries.length,4);
 const state=saved(sim.populationSnapshot()),before=pair.map(pose),banks=saved(rec.galleries);
 t.diagnostic(JSON.stringify({travel,bound:banks.map(p=>p.bound)}));
 sim.restorePopulation(state,land,eco);
 const local=()=>residents(sim).filter(a=>a.sectorKey===key);
 const forms=()=>saved(sim.sectorRecords.get(key).galleries);
 assert.deepEqual(local().map(pose),before);
 assert.deepEqual(forms(),banks);
 const visit=x=>sim.ensureSectorsAround(...worldAtShore(land,-12,x),land);
 visit(864);
 assert.equal(local().length,0);
 sim.time+=18;
 const away=saved(sim.populationSnapshot());
 const home=()=>{
  visit(12);
  assert.equal(local().length,2);
  const returned=forms();
  assert.ok(returned[0].bound<banks[0].bound&&returned[1].bound<banks[1].bound);
  for(const a of local())assert.ok(findGallery(returned,a));
  return [local().map(pose),returned];
 };
 const first=home();
 sim.restorePopulation(away,land,eco);
 assert.deepEqual(home(),first);
});

test('worker and main simulation agree, keeping abandoned openings when a survey is empty',()=>{
 const {sim,land,eco,pair,tick}=beach();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 for(let i=0;i<4;i++){tick();worker.step({...input,dt:.05,tick:i+1});}
 const banks=s=>saved(s.sectorRecords.get(key).galleries);
 assert.deepEqual(residents(worker.root.sim).map(pose),pair.map(pose));
 assert.deepEqual(banks(worker.root.sim),banks(sim));
 for(const a of pair)a.alive=false;
 const empty=saved(sim.populationSnapshot()),before=banks(sim);
 sim.restorePopulation(empty,land,eco);
 assert.equal(residents(sim).length,0);
 assert.deepEqual(banks(sim),before);
 for(const [,s] of empty.active)delete s.galleries;
 sim.restorePopulation(empty,land,eco);
 assert.equal(residents(sim).length,2);
 assert.equal(banks(sim).length,2);
});
