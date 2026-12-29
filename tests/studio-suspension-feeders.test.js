import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {changeFood,localStock} from '../src/asset-studio/coastal-food.js';
import {advanceMigration,passageError} from '../src/asset-studio/coastal-migration.js';
import {stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {sweptRation,seedMenhaden} from '../src/asset-studio/gulf-menhaden.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {seedMarshBed} from '../src/asset-studio/ribbed-mussel.js';
import {stepEncrusters,cementHolds} from '../src/asset-studio/ivory-barnacle.js';
import {valves} from '../src/asset-studio/oyster-form.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {randomSequence} from '../src/asset-studio/family.js';

const copy=o=>JSON.parse(JSON.stringify(o));
const close=(x,y=0,eps=1e-10)=>assert.ok(Math.abs(x-y)<eps,x+' vs '+y);
const id='gulf-menhaden',marsh='bay:0',sea='gulf:0';
function beach(){
 const land=new Wetland(2187,{dayOfYear:155,solarHour:12,airTemperature:27},null,1,initialRunup);
 const eco=new CoastalEcologySim({briefSquid:true,barrierWildlife:true,sketchWildlife:true,shoreGels:true,naturalOrigins:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{
  habitatTravel:true,sketchWildlife:true,smallBedWildlife:true,ecology:eco,land});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const ctx={land,ecology:eco,habitatTravel:true,seaLevel:0,time:0};
 return {land,sim,eco,view,ctx,passage:eco.migration[id]};
}

test('a warm, occupied shelf and plankton are necessary for a nearshore passage',()=>{
 assert.equal(new CoastalEcologySim().migration[id],undefined);
 const {eco,passage}=beach();
 const empty=beach().eco;
 for(let i=0;i<60;i++)for(const e of [eco,empty])advanceMigration(e,1,{season:{day:2},waterTempC:11});
 close(passage.mass);
 for(const k of ['phytoplankton','plankton'])empty.resources[k]=.02;
 for(const e of [eco,empty])advanceMigration(e,1,{season:{day:155},waterTempC:26});
 assert.ok(passage.mass>0&&passage.shelf.mass>0);
 close(empty.migration[id].mass);
 close(passageError(eco));
 assert.deepEqual(seedMenhaden({height:()=>1},()=>[0,0],0,randomSequence(12)),[]);
 const visit=age=>seedMenhaden({height:()=>-3},worldAtShoreAdapter,24,randomSequence(12),{mass:1,age});
 function worldAtShoreAdapter(land,d,u){return [d,u];}
 const early=visit(2)[0],late=visit(2.5)[0];
 close(early.homeX,late.homeX);close(early.homeZ,late.homeZ);
 assert.ok(Math.hypot(early.x-late.x,early.z-late.z)>.1);
});

test('ram filtering measures flow through the immersed opening, then credits both particle classes once',()=>{
 const {ctx,eco,passage}=beach();
 const [a]=seedMenhaden(ctx.land,worldAtShore,24,randomSequence(13));
 Object.assign(a,{yaw:0,vx:.25,vz:0,vy:0,gape:.8,pitch:0,y:-.29,foodSector:sea});
 const drift={...ctx,sea:{flow:()=>({x:.25,z:0})}};
 for(const change of [{carried:true},{vx:0},{yaw:Math.PI},{gape:0},{y:1}])
  close(sweptRation({...a,...change},ctx,.1));
 close(sweptRation(a,drift,.1));
 close(sweptRation(a,{...ctx,exchange:{at:()=>({u:.25})}},.1));
 const food=()=>localStock(eco,'phytoplankton',sea);
 const before=food(),start=passage.meals,total=eco.marineBudget.filterFeeding;
 const eat=q=>sweptRation({...a,...q},ctx,.1);
 const first=eat({});
 assert.ok(first>0&&food()<before);
 close(eat({vx:.5})/first,2,.002);
 close(eat({size:.5*a.size})/first,.25,.002);
 const {plankton,phytoplankton}=passage.filtered.rows;
 assert.ok(plankton.observed>0&&phytoplankton.observed>0);
 close(passage.meals-start,plankton.observed+phytoplankton.observed);
 close(eco.marineBudget.filterFeeding-total,passage.meals-start);
 close(passageError(eco));
 advanceMigration(eco,.25,{season:{day:155},waterTempC:26});
 close(passageError(eco));
 for(const k of ['phytoplankton','plankton'])changeFood(eco,k,sea,-1);
 close(eat({}));
});

test('individual swimmers turn with a driven tail, displace water, escape the hand and return after travel',()=>{
 const {land,eco,view,sim,ctx}=beach();
 sim.spawnSector(0,land);
 const school=()=>sim.sectorRecords.get(sea).menhaden;
 const fish=school(),a=fish[0];
 assert.ok(fish.length>=3&&new Set(fish.map(q=>q.id)).size===fish.length);
 assert.ok(fish.some(q=>q.gape>.1&&q.state==='filtering'));
 assert.ok(fish.every(q=>q.y>q.bed&&q.y<q.surface&&q.fishSpine.driven));
 assert.ok(smallWildlifeView(sim,land,id,a).subject===a);
 const water={u:0,w:.38,mass:3,jx:0,jy:0,jz:0},start=copy(a);
 stepGulfHunters([a],1/60,{...ctx,exchange:{at:()=>water}});
 assert.ok(Math.hypot(water.jx,water.jz)>0&&Math.abs(a.yaw-start.yaw)<.05);
 for(const k of ['x','y','z'])close((a['v'+k]-start['v'+k])*animalMass(a),-water['j'+k]);
 assert.notDeepEqual(a.fishSpine.nodes,start.fishSpine.nodes);
 const anchor=new Vector3().copy(a),target=anchor.clone().add(new Vector3(.21,.1,.04));
 assert.equal(view.beginGrab(anchor,.028,a),1);
 view.moveGrab(target);
 stepGulfHunters(fish,.04,ctx);
 assert.ok(a.carried&&!fish[1].carried);
 close(target.distanceTo(a));view.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm);
 const dropped=copy(a);
 Object.assign(dropped,{y:.30,vy:0});
 stepGulfHunters([dropped],.05,ctx);
 assert.ok(dropped.visibility>0&&dropped.y>.23&&dropped.y<.30);
 for(let i=1;i<=28;i++)stepGulfHunters([dropped],1/30,{...ctx,time:i/30});
 assert.ok(dropped.y<0&&dropped.y>dropped.bed);
 const previous=copy(a);
 for(const distance of [0,5,25])collectFaunaEllipsoids(sim,{x:a.x,y:a.y+distance,z:a.z});
 assert.deepEqual(copy(a),previous);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 const b=school()[0];
 assert.deepEqual(copy(b),previous);
 for(let i=1;i<=12;i++){
  ctx.time=i/60;stepGulfHunters(school(),1/60,ctx);
 }
 assert.ok(b.state==='evading'&&target.distanceTo(b)>.005&&b.gape<.08);
 const route=b.route;
 sim.ensureSectorsAround(...worldAtShore(land,-12,1400),land);
 assert.ok(!sim.sectorRecords.has(sea));
 sim.time+=30;
 sim.ensureSectorsAround(...worldAtShore(land,-12,24),land);
 assert.equal(school()[0].id,b.id);
 assert.notEqual(school()[0].route,route);
 assert.ok(school().every(q=>q.fishSpine?.driven&&q.y>q.bed&&q.y<q.surface));
});

test('marsh shells inherit age and size together in occupied spaces around real stems',t=>{
 const {sim,land,eco}=beach();
 function sample(years){
  const shells=[],roots=new Set(),hosts=new Set();
  let count=0;
  for(let i=-5;i<7;i++){
   const r={};
   seedMarshBed(r,land,i,worldAtShore,sim,randomSequence(500+i),years);
   count+=r.bases.length;
   for(const a of r.encrusters){
    const b=r.bases.find(b=>b.id===a.baseId);
    roots.add(b.stem.id);hosts.add(b.stem.speciesId);
    assert.ok(a.cement&&a.byssus&&a.alive&&!b.empty);
    close(Math.hypot(a.x-b.stem.x,a.z-b.stem.z),.012+.45*a.len);
    shells.push(a);
   }
  }
  assert.ok(hosts.has('smooth-cordgrass')&&hosts.has('needlerush'));
  const mean=f=>shells.reduce((s,a)=>s+f(a)/shells.length,0);
  const length=mean(a=>a.len),age=mean(a=>a.age);
  return {count,occupied:shells.length,roots:roots.size,length,age,
   spread:Math.sqrt(mean(a=>(a.len-length)**2)),cov:mean(a=>(a.len-length)*(a.age-age))};
 }
 const start=eco.marineBudget.filterFeeding;
 const recent=sample(5),long=sample(13);
 t.diagnostic(JSON.stringify({recent,long}));
 for(const s of [recent,long]){
  assert.ok(s.occupied>s.roots*1.5&&s.occupied<s.count);
  assert.ok(s.cov>0&&s.spread>.005);
 }
 close(recent.length,long.length,.006);
 close(recent.spread,long.spread,.006);
 close(recent.age,long.age,3500);
 close(recent.occupied/recent.count,long.occupied/long.count,.12);
 close(eco.marineBudget.filterFeeding,start);
 for(const override of [{marshCrowns:()=>[]},{marshStand:{parked:{get:()=>({saved:new Map(['base-0','tussock-0'].map(k=>[k,{jointBroken:true}]))})}}}]){
  const r={};
  seedMarshBed(r,land,0,worldAtShore,{ecology:eco,...override},randomSequence(500));
  assert.equal(r.bases.length,0);
 }
 changeFood(eco,'plankton',marsh,-1);
 const barren={};
 seedMarshBed(barren,land,0,worldAtShore,sim,randomSequence(500));
 assert.ok(barren.bases.length>0&&!barren.encrusters.length);
});

test('immersion opens both the visible and contact pose, with local depletion, burial and broken stem controls',()=>{
 const {sim,land,eco,ctx}=beach();
 sim.spawnSector(0,land,'bay');
 const r=sim.sectorRecords.get(marsh),a=r.encrusters[0];
 const b=r.bases.find(q=>q.id===a.baseId);
 assert.equal(smallWildlifeView(sim,land,a.speciesId,a).subject.speciesId,'ribbed-mussel');
 const step=(level,more)=>stepEncrusters(r,marsh,.5,{...ctx,elapsedHours:.01,seaLevel:level,...more});
 const paid=()=>eco.marineBudget.filterFeeding;
 const start=paid(),stock=localStock(eco,'phytoplankton',marsh);
 step(-1);
 const closed=valves(a)[1];
 assert.ok(a.openness<.01);close(paid(),start);
 for(let i=0;i<8;i++)step(.6);
 assert.ok(a.openness>.9&&valves(a)[1].center.y>closed.center.y);
 assert.ok(paid()>start&&localStock(eco,'phytoplankton',marsh)<stock);
 const amount=paid();
 const hypoxic=beach().eco;
 changeFood(hypoxic,'marineOxygen',marsh,-1);
 const old=hypoxic.marineBudget.filterFeeding;
 step(.6,{ecology:hypoxic});
 assert.ok(a.openness<.01);close(hypoxic.marineBudget.filterFeeding,old);
 step(.6,{land:{height:()=>1}});
 assert.ok(a.openness<.01);close(paid(),amount);
 changeFood(eco,'phytoplankton',marsh,-1);step(.6);close(paid(),amount);
 const saved=new Map([[b.stem.partId,{jointBroken:true}]]);
 step(.6,{marshStand:{parked:new Map([[b.stem.id,{saved}]])}});
 assert.ok(b.broken&&!a.cement&&r.encrusters.some(v=>v.cement));
 const other=r.encrusters.find(v=>v.cement);
 const load=13800*Math.PI*.43**2*other.len*other.width*.17;
 assert.ok(!cementHolds(copy(other),load,0,0));
 assert.ok(cementHolds({...other,byssus:1},load,0,0));
});

test('a light tug holds, a hard pull detaches one shell, the same shell sinks and reopens in another patch',()=>{
 const {sim,land,view,ctx,eco}=beach();
 for(const i of [0,1])sim.spawnSector(i,land,'bay');
 const r=sim.sectorRecords.get(marsh),[a,b]=r.encrusters;
 const anchor=new Vector3().copy(a);
 assert.equal(view.beginGrab(anchor,.002,a),1);
 view.moveGrab(anchor.clone().addScalar(.0001));assert.ok(a.carried&&a.cement);
 const [x,z]=worldAtShore(land,254,69);
 view.moveGrab(new Vector3(x,.5,z));
 assert.ok(!a.cement&&a.carried&&!b.carried);view.endGrab();
 const rec=()=>sim.sectorRecords.get('bay:1');
 const find=()=>rec().encrusters.find(v=>v.id===a.id);
 assert.ok(find()===a&&a.falling&&!r.encrusters.includes(a));
 const step=()=>stepEncrusters(rec(),'bay:1',.025,{...ctx,seaLevel:.6});
 step();assert.ok(a.y<.5&&a.y>.45&&a.openness<1);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 assert.deepEqual(copy(find()),copy(a));
 for(let i=0;i<500;i++)step();
 const loose=find();
 close(loose.y,loose.bedY+.5*loose.height);
 assert.ok(!loose.falling&&!loose.cement&&loose.openness>.9);
 sim.ensureSectorsAround(...worldAtShore(land,245,1400),land);
 sim.time+=50;
 sim.ensureSectorsAround(...worldAtShore(land,245,52),land);
 assert.equal(find().id,a.id);
 close(find().x,x);close(find().age,loose.age);
 assert.ok(!sim.sectorRecords.get(marsh).encrusters.some(v=>v.id===a.id));
});
