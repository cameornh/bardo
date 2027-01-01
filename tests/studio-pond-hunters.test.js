import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {advanceSurfaceHunt,skimEmergence,surfaceSupply} from '../src/asset-studio/swale-emergence.js';
import {changeFood,localStock} from '../src/asset-studio/coastal-food.js';
import {pondHunterSites,hunterPose,rowers} from '../src/asset-studio/pond-hunters.js';
import {row} from '../src/asset-studio/backswimmer-body.js';
import {stepRowers} from '../src/asset-studio/backswimmer.js';
import {animalMass,dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {archiveSites,returnSites,travelPocket} from '../src/asset-studio/wildlife-travel.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';

const key='gulf:0',seed=2187,beetle='diving-beetle',bug='giant-water-bug',kinds=[beetle,bug];
const copy=a=>JSON.parse(JSON.stringify(a));
const close=(a,b=0,e=1e-9)=>assert.ok(Math.abs(a-b)<e,a+' vs '+b);
const pond=(depth=.31,salinity=.09)=>({height:()=>-depth,environment:()=>({salinity}),shoreDistance:()=>87,climate:{seaLevelOffset:0}});
const living=(sites,kind)=>sites.filter(a=>a.present&&a.kind===kind);
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const spread=(v,m=mean(v))=>Math.sqrt(mean(v.map(x=>(x-m)**2)));
const hand=sim=>Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});

function reservoir(){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed);
 return e;
}
function survey(n=8,overrides={}){
 const field={land:pond(),ecology:reservoir(),time:0,bioHours:0,seaLevel:0,...overrides};
 const points=Array.from({length:n},(_,i)=>({x:2*i+1,z:3}));
 const sites=pondHunterSites(points,randomSequence(33),key);
 stepRowers(sites,0,field);
 return {field,sites};
}

test('water loss grounds the swimmers, empties staggered sites and allows new visits after reflooding',t=>{
 const {sites,field}=survey(48);
 const ids=sites.map(a=>a.id),stock=field.ecology.resources.swaleLarvae;
 const count=list=>kinds.map(k=>living(list,k).length);
 const deep=count(sites),shallow=count(survey(48,{land:pond(.042)}).sites);
 t.diagnostic(JSON.stringify({deep,shallow}));
 assert.ok(deep.every((n,i)=>n>shallow[i])&&shallow[1]>shallow[0]);
 for(const land of [pond(0),pond(.4,.39)])assert.deepEqual(count(survey(20,{land}).sites),[0,0]);
 field.land=pond(-.015);
 for(let i=1;i<=30;i++)stepRowers(sites,1/60,{...field,time:i/60});
 for(const a of sites.filter(a=>a.present)){
  assert.equal(a.state,'stranded');
  assert.ok(a.y>=a.bed&&a.speed<.0001);
 }
 assert.deepEqual(count(sites),deep);
 close(field.ecology.resources.swaleLarvae,stock);
 stepRowers(sites,0,{...field,time:50,bioHours:4});
 assert.deepEqual(count(sites),[0,0]);
 stepRowers(sites,0,{...field,time:150,bioHours:12,land:pond()});
 assert.deepEqual(sites,survey(48,{time:150,bioHours:12}).sites);
 assert.ok(count(sites).every(n=>n>10)&&sites.every((a,i)=>ids[i]!==a.id));
});

test('jaws and hooks must cross the emerging prey layer and share one local ration',()=>{
 const {sites}=survey();
 for(const kind of kinds){
  const [adult]=living(sites,kind);
  const plan=rowers[kind];
  for(const [depth,salt,paid] of [[.034,.1,true],[.128,.1,false],[-.079,.1,false],[.045,.45,false]]){
   const a=copy(adult),e=reservoir(),field={land:pond(.31,salt),ecology:e,seaLevel:0,bioHours:0,time:.01};
   const initial=e.resources.swaleLarvae;
   Object.assign(a,{x:1,z:1,y:-depth,hazard:0});
   Object.assign(a.oars,{hold:0,grip:0});
   const width=()=>{const [l,r]=plan.contacts(hunterPose(a));return new Vector3(...l).distanceTo(new Vector3(...r));};
   const open=width();
   stepRowers([a],.01,field);
   if(!paid){
    close(e.resources.swaleLarvae,initial);
    assert.ok(!a.oars.hold);
    continue;
   }
   const bill=e.origins.surfaceHunt;
   assert.ok(bill.observed>0&&a.oars.hold>0&&a.attention.kind==='food');
   close(initial-e.resources.swaleLarvae,bill.recycled+bill.exported);
   close(skimEmergence(e,a.foodSector));
   for(let i=2;i<=12;i++)stepRowers([a],.01,{...field,time:i*.01});
   assert.ok(width()<open*.55);
   const background=reservoir();
   advanceSurfaceHunt(e,.1);advanceSurfaceHunt(background,.1);
   close(e.resources.swaleLarvae,background.resources.swaleLarvae,1e-8);
  }
 }
 const empty=reservoir();
 changeFood(empty,'swaleLarvae',key,-100);
 assert.ok(localStock(empty,'swaleLarvae',key)<.021);
 const depleted=survey(8,{ecology:empty}).sites;
 assert.ok(!depleted.some(a=>a.foodSector===key&&a.present));
 assert.ok(depleted.some(a=>a.foodSector!==key&&a.present));
 assert.ok(survey(8).sites.some(a=>a.foodSector===key&&a.present));
});

test('a generated pond matches an independent running census at the same phase after turnover',t=>{
 const n=40,{sites,field}=survey(n),ids=sites.map(a=>a.id);
 const summary=list=>{
  const depth=list.map(a=>a.surface-a.y),air=list.map(a=>a.oars.air);
  const d=mean(depth),o=mean(air),covariance=mean(air.map((v,i)=>(v-o)*(depth[i]-d)));
  return [d,spread(depth,d),o,spread(air,o),covariance,mean(list.map(a=>a.speed))];
 };
 // Run a fixed supply control alongside the pond in which observed
 // meals draw down the available food. Both start at the same phase.
 const fixed=copy(sites),constant=reservoir();
 constant.barrierWildlife=false; // Disable debits but leave prey available.
 for(let i=1;i<=1140;i++){
  field.time=i/30;field.bioHours=field.time*ecologyHoursPerSecond;
  stepRowers(sites,1/30,field);
  stepRowers(fixed,1/30,{...field,ecology:constant});
 }
 const fresh=survey(n,{time:field.time,bioHours:field.bioHours});
 assert.ok(field.ecology.origins.surfaceHunt.observed>0&&!fresh.field.ecology.origins.surfaceHunt);
 for(const [i,b] of fresh.sites.entries()){
  const a=sites[i];
  assert.ok(a.id!==ids[i]&&b.id===a.id&&a.present===b.present);
  if(!b.present)continue;
  for(const axis of ['x','y','z'])close(fixed[i][axis],b[axis],1e-6);
  close(fixed[i].oars.air,b.oars.air,1e-6);
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)<.05*a.size);
 }
 const stats=[];
 for(const kind of kinds){
  const running=summary(living(sites,kind)),opening=summary(living(fresh.sites,kind));
  t.diagnostic(JSON.stringify({kind,running,opening}));
  const steady=summary(living(fixed,kind));
  steady.forEach((v,i)=>close(v,opening[i],1e-7));
  running.forEach((v,i)=>close(v,opening[i],[.0002,.0002,.002,.002,.00001,.0004][i]));
  assert.ok(opening[1]>.0004&&opening[3]>.0001);
  stats.push(opening);
 }
 assert.ok(stats[0][0]>stats[1][0]&&stats[0][5]>stats[1][5]);
 const before=copy(fresh.sites);
 stepRowers(fresh.sites,0,fresh.field);
 assert.deepEqual(copy(fresh.sites),before);
});

test('paddle forces react on the water, passive bodies drift and a blocked air inlet costs oxygen',()=>{
 const {sites,field}=survey();
 for(const kind of kinds){
  const [adult]=living(sites,kind);
  function run(drive,turn,scale=1){
   const a=copy(adult),exchange=new WaterExchange(field,1);
   // Mirror both turns about the same hydraulic cell centre.
   Object.assign(a,{x:0,z:0,y:-.11,yaw:0,vx:0,vy:0,vz:0,sizeScale:scale});
   Object.assign(a.oars,{drive,turn,phase:0,spin:0,incline:-.49,air:1});
   const mass=animalMass(a);
   for(let i=0;i<30;i++)row(a,1/60,{...field,exchange},drive,turn,-.49);
   const water=axis=>Array.from(exchange.cells.values()).reduce((p,c)=>p+c[axis],0);
   close(mass*a.vx+water('jx'),0,1e-12);
   close(mass*(a.vy+9.81*.5)+water('jy'),0,1e-12);
   close(mass*a.vz+water('jz'),0,1e-12);
   assert.ok(a.oars.air<1);
   return a;
  }
  const left=run(1,-.68),right=run(1,.68),rest=run(0,0),straight=run(1,0,.85);
  close(left.yaw,-right.yaw,1e-6);
  close(left.x,right.x,1e-6);
  close(straight.yaw);
  assert.ok(left.yaw<-.1&&straight.x>rest.x+.001);
  for(let i=0;i<180;i++)row(straight,1/60,field,0,0,0);
  assert.ok(straight.speed<.001);
  rest.oars.air=.41;
  for(let i=0;i<600;i++)row(rest,1/60,{...field,flow:{x:.046}},0,0,0);
  close(rest.vx,.046,.002);
  assert.ok(rest.oars.air>.84&&rest.y<0);
 }
});

test('closing the grip preserves the length of every segment in the jaws and hooks',()=>{
 const {sites}=survey();
 for(const kind of kinds){
  const [a]=living(sites,kind);
  const links=g=>{
   a.oars.grip=g;
   const {jaws,legs}=hunterPose(a);
   const chain=jaws.length?[jaws[0].root,jaws[0].elbow,jaws[0].tip]:
    [legs[0].root,legs[0].knee,legs[0].foot,legs[0].tip];
   return chain.slice(1).map((p,i)=>new Vector3(...p).distanceTo(new Vector3(...chain[i])));
  };
  const open=links(0);
  for(const grip of [.2,.65,1])links(grip).forEach((v,i)=>close(v,open[i],1e-12));
 }
});

test('a posed hind leg accepts a live grab, both hunters keep paddling when carried, then react to release and danger',()=>{
 const {sites,field}=survey();
 for(const kind of kinds){
  const [a]=living(sites,kind),before=copy(a);
  const sim=Object.assign(new CoastalFaunaSim(seed),{land:field.land,ecology:field.ecology,
   sectorRecords:new Map([[key,{pondHunters:[a]}]])});
  const fauna=hand(sim),view=()=>smallWildlifeView(sim,field.land,a.kind,a);
  const seat=view();
  assert.equal(seat.subject,a);
  const near=collectFaunaEllipsoids(sim,new Vector3(...seat.position),68,[],null,null,1,820);
  const far=collectFaunaEllipsoids(sim,new Vector3(a.x,6,a.z),68,[],null,null,1,820);
  assert.ok(near.length>far.length&&far.length>0);
  assert.ok(near.every(m=>['insect-chitin','fauna-eye-gloss'].includes(m.materialId)));
  assert.equal(envelope(a,dimensions(a),field.land).length,far.length);
  assert.deepEqual(copy(a),before);
  const tip=new Vector3(...hunterPose(a).legs[2].tip);
  assert.equal(fauna.beginGrab(tip,.00045),1);
  assert.equal(view(),null);
  const grip={mass:animalMass(a)},release=struggle(grip,fauna.hand);
  const goal=tip.clone().add(new Vector3(.15,.22,0)),dt=1/60;
  for(let i=0;i<20;i++){
   grip.struggle(new Vector3(60,9.81,0),{velocity:new Vector3()},dt);
   fauna.moveGrab(goal,new Vector3(.028,0,0));
   stepRowers([a],dt,field);
  }
  assert.ok(a.carried&&a.oars.phase!==before.oars.phase&&a.y>.04);
  const {x,y,yaw}=a;
  release();fauna.endGrab();
  assert.ok(!a.carried&&a.handMemory&&a.releaseAlarm);
  close(a.yaw,yaw);
  stepRowers([a],dt,{...field,time:dt});
  close(a.vx,.028);
  assert.ok(a.y<y);
  for(let i=2;i<=150;i++)stepRowers([a],dt,{...field,time:i*dt});
  assert.ok(a.y<0&&a.y>a.bed+.01&&Math.hypot(a.x-x,a.z-before.z)>.005);
  const {yaw:prior,gazeYaw:gaze}=a;
  const player={x:a.x+.06*Math.sin(a.yaw),y:a.y+.05,z:a.z-.06*Math.cos(a.yaw)};
  for(let i=151;i<=155;i++)stepRowers([a],dt,{...field,time:i*dt,stimuli:{player,time:i*dt,land:field.land}});
  assert.ok(a.releaseAlarm&&a.attention.kind==='player');
  assert.ok(Math.abs(a.yaw-prior)<1&&Math.abs(a.gazeYaw-gaze)>.01);
 }
});

function island(){
 const land=new Wetland(seed,undefined,null,1,initialRunup),eco=reservoir();
 eco.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,smallBedWildlife:true,articulatedWorms:true});
 sim.spawnSector(0,land,'gulf');
 return {sim,land,eco};
}
const hunters=(sim,k=key)=>sim.sectorRecords.get(k).pondHunters;

test('travel and a cross-island carry preserve the individual and leave just one future census site',()=>{
 const {land,sim,eco}=island();
 const before=copy(hunters(sim));
 assert.equal(new Set(before.map(a=>a.id)).size,before.length);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 assert.deepEqual(copy(hunters(sim)),before);
 const rec={hour:sim.bioHours,pondHunters:copy(hunters(sim))};
 archiveSites(rec,land,0,sim.time);
 const saved=copy(rec),stock=eco.resources.swaleLarvae;
 function away(seconds){
  const time=sim.time+seconds,list=returnSites({...sim,time},land,key,rec,'pondHunters',0);
  stepRowers(list,0,{land,ecology:eco,time,bioHours:sim.bioHours,seaLevel:0});
  return copy(list);
 }
 assert.deepEqual(away(0),before);
 const next=away(2);
 assert.deepEqual(next,away(2));
 assert.deepEqual(copy(rec),saved);
 close(eco.resources.swaleLarvae,stock);
 const dest='bay:1';
 sim.spawnSector(1,land,'bay');
 const fauna=hand(sim);
 for(const [i,kind] of kinds.entries()){
  const [a]=living(hunters(sim),kind);
  assert.equal(smallWildlifeView(sim,land,kind,a).subject.id,a.id);
  const moved=next.find(b=>b.id===a.id);
  assert.ok(moved.oars.phase!==a.oars.phase||moved.oars.spin!==a.oars.spin||moved.gazeYaw!==a.gazeYaw);
  assert.equal(fauna.beginGrab(new Vector3(a.x,a.y,a.z),.0006),1);
  const [x,z]=worldAtShore(land,246,72+2*i);
  fauna.moveGrab(new Vector3(x,Math.max(.2,land.height(x,z)+.1),z));
  fauna.endGrab();
  assert.equal(hunters(sim,dest).find(b=>b.id===a.id),a);
  assert.ok(a.releaseAlarm&&a.handMemory&&!a.carried);
  assert.ok(!hunters(sim).some(b=>b.id===a.id)&&!hunters(sim).find(b=>b.site===a.site).present);
 }
 const released=copy(hunters(sim,dest));
 sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 assert.deepEqual(copy(hunters(sim,dest)),released);
 const visitors=hunters(sim,dest),field={land,ecology:eco,seaLevel:.22,bioHours:sim.bioHours};
 for(let i=1;i<=180;i++)stepRowers(visitors,1/60,{...field,time:i/60});
 assert.ok(visitors.every(a=>!a.releaseAlarm));
 const later={...field,bioHours:sim.bioHours+72,time:210};
 stepRowers(visitors,0,later);
 stepRowers(hunters(sim),0,later);
 assert.equal(visitors.length,0);
 for(const a of released){
  const vacancies=hunters(sim).filter(b=>b.site===a.site);
  assert.ok(vacancies.length===1&&vacancies[0].cycle>a.cycle);
 }
});

test('worker decisions keep both hunters, their strokes and their common food budget in sync',()=>{
 const {land,sim,eco}=island();
 const first=kinds.map(kind=>living(hunters(sim),kind)[0]);
 for(const a of first){
  a.hazard=0;a.oars.hold=0;a.y=a.surface-.029;
 }
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const world=new DecisionWorld({seed,climate:land.climate,state,coastVersion:1,barrierRunup:initialRunup});
 const wind={speed:land.climate.prevailingWindSpeed,heading:land.climate.prevailingWindHeading};
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind,climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<4;i++){
  eco.advanceRealSeconds(input.dt,input.climate,wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(copy(hunters(world.root.sim)),copy(hunters(sim)));
  assert.deepEqual(world.root.eco.origins.surfaceHunt,eco.origins.surfaceHunt);
  close(world.root.eco.resources.swaleLarvae,eco.resources.swaleLarvae);
 }
 assert.ok(first.every(a=>a.oars.grip>0)&&eco.origins.surfaceHunt.observed>0);
});

test('the first census after a month follows a local export and recovery of larvae in a distant swale',t=>{
 const {land,sim,eco}=island(),site='gulf:4';
 const wind={speed:land.climate.prevailingWindSpeed,heading:land.climate.prevailingWindHeading};
 const advance=h=>{
  eco.step(h,land.climate,wind);
  sim.bioHours+=h;
  sim.time+=h/ecologyHoursPerSecond;
 };
 for(let i=0;i<12;i++)advance(60);
 const initial=surfaceSupply(eco,site),control=localStock(eco,'swaleLarvae',key);
 assert.ok(initial>0);
 // Export the accessible stock through the boundary. Leave the
 // inaccessible reserve, neighbouring stock and water levels alone.
 const before=eco.resources.swaleLarvae,out=-changeFood(eco,'swaleLarvae',site,-1);
 assert.ok(out>0);
 close(before-out,eco.resources.swaleLarvae);
 close(surfaceSupply(eco,site),0);
 close(localStock(eco,'swaleLarvae',key),control);
 sim.spawnSector(4,land,'gulf');
 const sites=hunters(sim,site);
 assert.ok(sites.length&&sites.every(a=>!a.present&&a.foodSector===site));
 advance(24);
 const recovered=surfaceSupply(eco,site);
 assert.ok(recovered>0);
 stepRowers(sites,0,{land,ecology:eco,seaLevel:0,bioHours:sim.bioHours,time:sim.time});
 const counts=kinds.map(kind=>living(sites,kind).length);
 t.diagnostic(JSON.stringify({initial,out,recovered,counts}));
 assert.ok(counts.every(n=>n>0));
});

test('a confined swimmer follows the reachable channel during an absence',()=>{
 const {sites,field}=survey();
 const land={...field.land,height:(x,z)=>Math.hypot(x,z)<.095?-.26:.15};
 for(const kind of kinds){
  const a=copy(living(sites,kind)[0]);
  Object.assign(a,{x:0,z:0,homeX:0,homeZ:0,bed:-.26,y:-.056,vx:0,vy:0,vz:0});
  a.confined=!!travelPocket(a,land,0);
  assert.ok(a.confined);
  const saved={pondHunters:[a],hour:0};
  archiveSites(saved,land,0,0);
  const replay=bed=>{
   const ctx={...field,time:2,flow:{x:.22},land:bed};
   const list=returnSites(ctx,bed,key,saved,'pondHunters',0);
   stepRowers(list,0,ctx);
   assert.equal(list[0].id,a.id);
   return list[0];
  };
  const enclosed=replay(land),open=replay(field.land);
  assert.ok(Math.hypot(enclosed.x,enclosed.z)<.095);
  assert.ok(open.x>.14&&open.x<.6);
 }
});
