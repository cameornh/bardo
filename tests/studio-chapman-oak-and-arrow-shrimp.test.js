import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {chapmanOak,recruitChapman,rootRates} from '../src/asset-studio/dune-scrub.js';
import {plantWindow,growthOnDay,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {scrubMast} from '../src/asset-studio/coastal-dunes.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {arrowShrimp,arrowAge,arrowLimbs,shrimpSpine,surveyArrows,poseBlade,newArrow,arrowQuality,arrowOccupancy,broodDays} from '../src/asset-studio/arrow-shrimp.js';
import {dietFor} from '../src/asset-studio/coastal-diets.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {shelfCuts} from '../src/asset-studio/intertidal-settlement.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {preyExposure,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {notice} from '../src/asset-studio/animal-attention.js';

const seed=2187,key='bay:0',id=arrowShrimp.id;
const shore=()=>new Wetland(seed,undefined,null,1,initialRunup);
const close=(a,b=0,tol=1e-9)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const mean=xs=>xs.reduce((s,x)=>s+x,0)/xs.length;
const spread=xs=>{const m=mean(xs);return Math.sqrt(mean(xs.map(x=>(x-m)**2)));};
const soil={depthToWater:1.4,elevation:1.6,waterTable:.2,salinity:.04,saltSpray:.11,moisture:.19,
 slope:.03,shoreDistance:90,duneCover:.87,sandMobility:.09,rosemaryInhibition:0,
 slopeX:0,slopeZ:0,windExposure:.4,windDirX:1,windDirZ:0};
function scrub(e,n,size){
 const bed={seed,shoreDistance:()=>90,environment:()=>e},map=new Map();
 for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const out=[];
  recruitChapman(bed,i,j,size,out,[0,1]);
  for(const p of out){
   assert.ok(!map.has(p.id));
   map.set(p.id,p);
  }
 }
 return map;
}

test('Chapman rootstocks match long turnover on two soils and retain younger, correlated shoots',t=>{
 const rng=randomSequence(293);
 for(const saltSpray of [.11,.405]){
  const e={...soil,saltSpray},rates=rootRates(e),reference=[],sample=[],young=[],old=[];
  const plot=scrub(e,20,30);
  for(let i=0;i<10000;i++){
   let year=0;
   while((year-=Math.log1p(-rng())/rates.arrival)<500){
    const end=year-Math.log1p(-rng())/rates.loss;
    if(end>=500){reference.push(500-year);break;}
    year=end;
   }
  }
  const counts=new Map();
  for(const p of plot.values())if(p.parent){
   const root=plot.get(p.parent);
   assert.ok(root);
   close(root.age,p.rootAge);close(root.hueShift,p.hueShift);
   assert.ok(p.age+Math.hypot(root.x-p.x,root.z-p.z)/.38<=root.age);
   counts.set(p.parent,(counts.get(p.parent)??0)+1);
  }
  for(const p of plot.values())if(!p.parent){
   sample.push(p.age);
   if(p.age<=3)young.push(counts.get(p.id)??0);
   if(p.age>12)old.push(counts.get(p.id)??0);
  }
  close(sample.length/10000,reference.length/10000,.024);
  close(mean(sample)/mean(reference),1,.08);close(spread(sample)/spread(reference),1,.09);
  close(mean(young));assert.ok(mean(old)>1);
  t.diagnostic(JSON.stringify({saltSpray,roots:sample.length,control:reference.length,
   mean:mean(sample),controlMean:mean(reference),sd:spread(sample),controlSD:spread(reference),shoots:mean(old)}));
 }
 for(const change of [{salinity:.2},{sandMobility:.48},{depthToWater:.34},{moisture:.67},{rosemaryInhibition:1}]){
  assert.equal(scrub({...soil,...change},4,18).size,0);
 }
 assert.deepEqual(scrub(soil,6,18),scrub(soil,9,12));
});

test('only mature Chapman crowns flower and bear acorns, and only ripe cover can supply the seed bank',()=>{
 const land=shore(),scene=exampleWorlds.find(w=>w.id==='wetland');
 const lib=scene.create(null,seed,{live:true}),assets=reedFamily(lib,true);
 const species=chapmanOak.id,variants=assets.filter(a=>a.speciesId===species);
 assert.equal(variants.length,2);
 assert.ok(!reedFamily(scene.create(null,seed),true).some(a=>a.speciesId===species));
 assert.ok(assets.reduce((s,a)=>s+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const materials=new Map(lib.materials.map(m=>[m.id,m]));
 for(const a of variants){
  assert.ok(instancedReed(a));
  const marks=a.parts.flatMap(p=>{
   const group=seasonalMarks(species,p);
   for(const m of group)assert.ok(supportedMark(p,m,materials),m.id);
   return group;
  });
  for(const name of ['bloom-','fruit-ripe-','fruit-cup-','fruit-green-']){
   assert.equal(marks.some(m=>m.id.startsWith(name)),!a.id.endsWith('-young'));
  }
 }
 const leaf=plantWindow(species,'leaf-0');
 assert.deepEqual([55,127,267,334].map(day=>growthOnDay(leaf,day)),[0,1,1,1]);
 assert.ok(scrubMast(.85,265)>0);close(scrubMast(0,265));close(scrubMast(.85,175));close(scrubMast(.85,355));
 const shot=land.crownView(assets,land.transectViewpoints().scrub.target,species);
 const [x,,z]=shot.target;
 assert.ok(land.crowns(Math.floor(x/REED_TILE),Math.floor(z/REED_TILE),assets).some(p=>p.speciesId===species));
});

function flat(){
 const land=shore(),eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'bay');
 const census=()=>sim.agents.filter(a=>a.speciesId===id);
 const a=census().find(b=>b.lifeStage==='adult');
 const ctx={land,ecology:eco,seaLevel:0,time:0,windSpd:0,windX:0,windZ:0,worldAtShoreFn:worldAtShore,smallBedWildlife:true};
 const step=(n=1)=>{for(let i=0;i<n;i++){ctx.time+=1/60;updateAgentAI(a,1/60,ctx);}};
 return {land,sim,eco,census,a,ctx,step};
}

test('age, size and sex in a steady meadow agree with survivors of five years of settlement',t=>{
 const rng=randomSequence(342),sample=[],control=[];
 for(let i=0;i<15000;i++){
  const female=rng()<180/330;
  sample.push({female,...arrowAge(female,rng(),rng())});
 }
 // Independent, equally frequent arrivals of either sex. Count all
 // survivors at the observation date, including very recent settlers.
 for(let i=0;i<5*365;i++)for(let j=0;j<90;j++){
  const female=rng()<.5,age=(i+rng())*24,maxAge=(female?180:150)*(.8+.4*rng())*24;
  if(age<maxAge)control.push({female,age,maxAge,growth:Math.min(1,age/(.15*maxAge))});
 }
 const stats=xs=>{
  const ages=xs.map(a=>a.age/24);
  return [mean(ages),spread(ages),xs.filter(a=>a.female).length/xs.length,
   xs.filter(a=>a.growth<1).length/xs.length,mean(xs.filter(a=>a.female).map(a=>a.age/24))];
 };
 const a=stats(sample),b=stats(control);
 t.diagnostic(JSON.stringify({sample:a,control:b}));
 for(const [i,tol] of [2,2,.017,.013,3].entries())close(a[i],b[i],tol);
});

test('a connected meadow with mates reaches the surveyed occupancy under two standing stocks',t=>{
 assert.deepEqual(dietFor('seagrassShrimp',id),{epiphytes:1});
 assert.ok(dietFor('seagrassShrimp','grass-shrimp').sedimentFood>0);
 const eco={canopyAt:()=>.83,foodAt:k=>k==='marineOxygen'?.8:.35};
 const rng=randomSequence(621),sites=3000;
 // Resolve actual settlement and age-dependent departures daily, starting
 // empty. A contiguous meadow supplies mates throughout this control.
 for(const stock of [.09,.32]){
  const q=arrowQuality(eco,key,stock),exits=[];
  let living=0;
  for(let day=0;day<365*5;day++){
   living-=exits[day]??0;
   const vacancy=Math.max(0,1-living/(sites*Math.sqrt(q)));
   const arrivals=Math.floor(vacancy*q*sites/broodDays+rng());
   for(let j=0;j<arrivals;j++){
    const at=day+Math.round(newArrow(rng).maxAge/24);
    exits[at]=(exits[at]??0)+1;
    living++;
   }
  }
  t.diagnostic(JSON.stringify({stock,initial:arrowOccupancy(q),advanced:living/sites}));
  close(living/sites,arrowOccupancy(q),.02);
 }
});

test('survey slots need a real blade, a living meadow, oxygen and a food supply',()=>{
 const {land,sim}=flat();
 const sites=sim.sectorRecords.get(key).habitat.get(id);
 const plots=sites.map(s=>({x:s.x,z:s.z,bed:s.bedY,a:s.homeAlong,d:s.homeD,patch:.88}));
 function scan(k){
  const eco={canopyAt:()=>k==='canopy'?.12:.93,foodAt:name=>name===k?.02:.63},out=[];
  surveyArrows(land,plots,eco,key,randomSequence(612),p=>out.push(p));
  return out;
 }
 const usual=scan();
 assert.ok(usual.some(p=>!p.vacant));
 for(const k of ['canopy','epiphytes','seagrassShrimp','marineOxygen']){
  const bare=scan(k);
  assert.deepEqual(bare.map(s=>s.blade.id),usual.map(s=>s.blade.id));
  assert.ok(bare.every(p=>p.vacant));
 }
 for(const p of plots)p.x=p.z=0;
 const barren=[];
 surveyArrows({seed,height:()=>.9},plots,{canopyAt:()=>1,foodAt:()=>1},key,randomSequence(612),p=>barren.push(p));
 assert.equal(barren.length,0);
});

test('planted feet allow grazing and reduce exposure until that individual blade is taken',()=>{
 const {a,sim,eco,ctx,step,census}=flat();
 assert.ok(census().some(b=>b.lifeStage==='juvenile'));
 assert.equal(new Set(census().map(b=>b.id)).size,census().length);
 assert.ok(census().every(b=>b.arrow.tail.length===6));
 Object.assign(a,{foodSector:key,energy:.54,satiation:.27,bedCanopy:.91});
 const coat=()=>eco.foodAt('epiphytes',key);
 const pre=coat();
 step(45);
 assert.ok(coat()<pre&&a.energy>.54);
 assert.deepEqual(arrowLimbs(a),{grip:1,bite:1});
 const aligned=preyExposure(a,eco,'pinfish');
 assert.ok(aligned<.8);
 assert.ok(preyExposure({...a,yaw:a.yaw+Math.PI/2},eco,'pinfish')>aligned);
 const blade=a.arrow.blade;
 const [tile,...part]=blade.id.split('/');
 const fringe={id:part.join('/'),wound:{length:0}};
 const props={cuts:new Map([[tile,[{fringe}]]])};
 ctx.bladeCuts=shelfCuts(props).blades;
 const stop=coat();
 step();
 assert.equal(a.arrow.grip,0);
 assert.equal(preyExposure(a,eco,'pinfish'),1);
 close(coat(),stop);
 step(360);
 assert.ok(a.arrow.grip>0&&a.arrow.blade.id!==blade.id);
 fringe.wound.length=.55;ctx.bladeCuts=shelfCuts(props).blades;
 const short=poseBlade(blade,ctx,.91);
 fringe.wound.replaced=true;ctx.bladeCuts=shelfCuts(props)?.blades;
 const full=poseBlade(blade,ctx,.91);
 close((short.y-blade.root[1])/(full.y-blade.root[1]),.55);
 a.bedCanopy=.15;
 const rest=coat();step(55);
 close(coat(),rest);close(a.arrow.grip);
 assert.equal(a.state,'swimming');
 assert.equal(sim.agents.includes(a),true);
});

test('the live bay exposes independent grazers and identifies the shell when inspected',()=>{
 const {a,land,sim,census,eco}=flat();
 const start=census().map(b=>b.id);
 const beat=a.arrow.beat;
 for(let i=0;i<4;i++)sim.step(1/60,land,{speed:2,x:1,z:1},null,eco);
 assert.notEqual(a.arrow.beat,beat);
 assert.deepEqual(census().map(b=>b.id),start);
 for(const b of sim.agents.filter(b=>b.sampledOccupancy)){
  assert.ok(b.emerged&&b.visibility===1,b.speciesId);
  assert.ok(Number.isFinite(b.x+b.y+b.z+b.bedCanopy));
 }
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim});
 const ray=new Ray(new Vector3(a.x,a.y+.025,a.z),new Vector3(0,-1,0));
 const pick=view.pick(ray);
 assert.match(pick.propLabel,/Arrow shrimp/);
 assert.equal(pick.materialId,'crab-chitin');
 // Exhaust just the shrimp stock. Other meadow residents keep their
 // shells and continue to forage. Exchange retires the depleted sample.
 const hermits=sim.agents.filter(b=>b.speciesId==='bay-hermit-crab');
 assert.ok(hermits.length);
 const read=eco.foodAt.bind(eco);
 eco.foodAt=(pool,...args)=>pool==='seagrassShrimp'?.02:read(pool,...args);
 sim.step(1/60,land,null,null,eco);
 assert.ok(census().every(b=>!b.emerged));
 assert.ok(hermits.every(b=>b.emerged));
 sim.bioHours+=3;
 sim.exchangeGrassShrimp(3);
 assert.equal(census().length,0);
});

test('strong current overcomes purchase and the animal can swim back and hold station',()=>{
 const {a,ctx,step}=flat();
 const support=a.arrow.support;
 const distance=()=>Math.hypot(a.x-support.x,a.y-support.y,a.z-support.z);
 const current={x:.008,y:0,z:0};
 ctx.sea={flow:()=>current};step(24);
 assert.equal(a.arrow.grip,1);
 const initial=a.arrow.tail.map(q=>q.angle);
 current.x=.45;current.z=.25;
 // The resisting tail bends most before the body catches up with the flow.
 const bend=()=>Math.max(...a.arrow.tail.map((q,i)=>Math.abs(q.angle-initial[i])));
 step(4);
 const peak=bend();
 assert.ok(peak>.001);
 step(11);
 assert.equal(a.arrow.grip,0);
 assert.ok(distance()>a.len);
 assert.ok(bend()<peak);
 current.x=current.z=0;step(360);
 assert.ok(a.arrow.grip>0&&distance()<.2*a.len);
 assert.ok(a.speed<.001);
});

test('the hand frees one body and its tail drives a rearward escape against the surrounding water',()=>{
 const {a,sim,eco,land,ctx,step}=flat();
 const yaw=a.yaw,eyes=structuredClone(a.arrow.eyes);
 notice(a,'visitor','player',a.x+.1,a.y+.05,a.z,.99,0,2);
 step(12);
 assert.ok(a.arrow.eyes.every((e,i)=>Math.abs(e.pan-eyes[i].pan)>.09));
 assert.ok(Math.abs(a.arrow.eyes[0].pan-a.arrow.eyes[1].pan)>.2);
 close(yaw,a.yaw);
 const view=smallWildlifeView(sim,land,id,a);
 assert.ok(view?.position.every(Number.isFinite));assert.equal(view.subject,a);
 const hand=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=new Vector3(a.x,a.y,a.z);
 assert.equal(hand.beginGrab(p,.004),1);
 hand.moveGrab(p.add(new Vector3(.03,.09,0)),new Vector3());
 assert.ok(a.carried&&!a.arrow.support&&!a.arrow.grip);
 const x=a.x,z=a.z,initial=a.arrow.tail[2].angle;
 hand.endGrab();
 assert.ok(a.releaseAlarm&&!a.carried);
 close(a.vx);close(a.vz);
 const m=animalMass(a),water={mass:200*m,u:0,v:0,w:0,jx:0,jy:0,jz:0};
 ctx.exchange={at:()=>water};
 for(let i=0;i<5;i++){
  const prev=a.yaw;
  step();
  assert.ok(Math.abs(a.yaw-prev)<=5/60+1e-9);
 }
 assert.ok(a.arrow.tail[2].angle>initial+.08);
 assert.ok((a.x-x)*Math.cos(yaw)+(a.z-z)*Math.sin(yaw)<-.04*a.len);
 close(water.jx/m+a.vx);close(water.jy/m+a.vy);close(water.jz/m+a.vz);
 const pose=structuredClone(a.arrow),nodes=shrimpSpine(a);
 for(const detail of [.01,2]){
  const out=collectFaunaEllipsoids({agents:[a]},new Vector3(x+.17,a.y,z),68,[],null,null,detail);
  assert.ok(out.length>=16&&out.every(e=>Number.isFinite(e.cx+e.cy+e.cz+e.r+e.g+e.b)));
 }
 assert.deepEqual(a.arrow,pose);assert.deepEqual(shrimpSpine(a),nodes);
 const saved=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 const other=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,smallBedWildlife:true});
 other.restorePopulation(saved,land,eco);
 const b=other.agents.find(r=>r.speciesId===id&&r.slot===a.slot);
 assert.deepEqual(b.arrow,pose);
 assert.deepEqual(shrimpSpine(b),nodes);
 assert.ok(b.releaseAlarm);
 delete ctx.exchange;
 step(360);
 assert.ok(!a.releaseAlarm&&a.arrow.grip>0&&a.state==='grazing');
});

test('travel preserves a new perch and an empty survey stays empty',()=>{
 const {a,land,sim,census,ctx,step,eco}=flat();
 const old=a.arrow.blade.id;
 ctx.bladeCuts={[old]:0};step(350);
 assert.ok(a.arrow.grip&&a.arrow.blade.id!==old);
 const snapshot=()=>census().map(b=>[b.slot,b.age,b.sex,b.arrow.blade.id,b.arrow.grip,b.x,b.y,b.z]);
 const before=snapshot();
 archiveSector(sim,key);
 sim.agents=[];sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);
 sim.spawnSector(0,land,'bay');
 assert.deepEqual(snapshot(),before);
 sim.agents=sim.agents.filter(b=>b.speciesId!==id);
 sim.restorePopulation(sim.populationSnapshot(),land,eco);
 assert.equal(census().length,0);
});

test('only a pair of the same species can fund a new arrow shrimp',()=>{
 for(const both of [true,false]){
  const {sim,eco,census}=flat();
  const female=census().find(a=>a.sex==='F'&&a.lifeStage==='adult');
  const male=sim.agents.find(a=>a.speciesId===(both?id:'grass-shrimp')&&a.sex==='M'&&a.lifeStage==='adult');
  assert.ok(male);
  const pair=[female,male];
  for(const b of pair)Object.assign(b,{age:70*24,energy:1});
  sim.agents=pair.slice();
  for(let i=0;i<540&&!eco.energyFlow.births;i++){
   sim.bioHours+=3;sim.exchangeGrassShrimp(3);
  }
  const young=census().filter(a=>!pair.includes(a));
  assert.equal(young.length,both?1:0);
  if(!both)continue;
  const b=young[0];
  assert.equal(b.lifeStage,'juvenile');
  assert.ok(b.arrow&&b.arrow.tail.length===6&&b.arrow.blade);
  assert.ok(female.energy<1&&male.energy<1);
 }
});
