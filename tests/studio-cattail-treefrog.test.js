import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {growthOnDay,plantWindow} from '../src/asset-studio/coastal-phenology.js';
import {swaleById,cattailRates} from '../src/asset-studio/salt-marsh.js';
import {recruitStolons} from '../src/asset-studio/drift-seed.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {advanceSurfaceHunt,pondDuration,emergingFrog} from '../src/asset-studio/swale-emergence.js';
import {localStock,changeFood} from '../src/asset-studio/coastal-food.js';
import {treefrogSites,stepTreefrogs,tongueContact} from '../src/asset-studio/green-treefrog.js';
import {frogFrame,frogPose,holdFrog,stepFrogBody} from '../src/asset-studio/treefrog-body.js';
import {drawTreefrogs} from '../src/asset-studio/treefrog-form.js';
import {stemAxis} from '../src/asset-studio/scrub-perch.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';

const seed=2187,key='gulf:0',plant=swaleById.get('southern-cattail');
const near=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const copy=p=>JSON.parse(JSON.stringify(p));
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
const scene=exampleWorlds.find(w=>w.id==='wetland'),lib=scene.create(null,seed,{live:true});
const plantAssets=reedFamily(lib,true);
const soil={waterTable:.21,elevation:.085,moisture:.98,slope:.07,sandMobility:.02,duneCover:1,salinity:.09};

test('cattail seed rain, age spread and rhizome reach follow the wet bank across salinities',t=>{
 for(const change of [{salinity:.4},{moisture:.72},{waterTable:.68},{waterTable:0},{burial:.26}])
  near(cattailRates({...soil,...change}).fit,0);
 const rng=randomSequence(635),n=6000;
 for(const salinity of [.09,.32]){
  const e={...soil,salinity},land={shoreDistance:()=>85,climate:{},environment:()=>e};
  const {arrival,loss,fit}=cattailRates(e),ages=[],control=[];
  let spread=0;
  for(let i=0;i<n/20;i++){
   const roots=[];
   recruitStolons(land,i,0,500,roots,0,rng,plant);
   for(const p of roots){
    if(!p.parent){ages.push(p.years);continue;}
    const q=roots.find(r=>r.id===p.parent);
    assert.ok(q&&!q.parent&&p.origin==='rhizome'&&p.years>0);
    near(Math.hypot(q.x-p.x,q.z-p.z),(q.years-p.years)*(.42+.86*fit));
    spread++;
   }
  }
  // Independent alternating arrival/loss process on isolated bare sites.
  for(let i=0;i<n;i++){
   let year=0;
   while((year-=Math.log1p(-rng())/arrival)<80){
    const start=year;
    if((year-=Math.log1p(-rng())/loss)>80)control.push(80-start);
   }
  }
  const stats=a=>[a.length/n,mean(a),sd(a)];
  t.diagnostic(JSON.stringify({salinity,spread,survey:stats(ages),control:stats(control)}));
  assert.ok(spread>0);
  near(ages.length/n,control.length/n,.032);
  near(mean(ages),mean(control),.16);
  near(sd(ages),sd(control),.21);
 }
});

test('tall emergents use open gaps, keep the old crowns and mature on the stalk below a separate pollen tip',()=>{
 const asset=plantAssets.find(p=>p.speciesId===plant.id),palette=new Map(lib.materials.map(m=>[m.id,m]));
 assert.equal(asset.speciesId,plant.id);
 assert.ok(instancedReed(asset)&&!reedFamily(scene.create(null,seed),true).some(a=>a.speciesId===plant.id));
 assert.ok(plantAssets.reduce((n,p)=>n+p.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 let spikes=0;
 for(const p of asset.parts){
  for(const m of p.marks)assert.ok(supportedMark(p,m,palette),m.id);
  const at=id=>p.marks.find(m=>m.id===id+'-0');
  const spike=at('bloom-spike');
  if(!spike)continue;
  spikes++;
  assert.deepEqual(at('fruit-spike').root,spike.root);
  near((at('bloom-pollen').root[1]-spike.root[1]-spike.length)*plant.naturalScale,.059);
  for(const day of [155,290]){
   assert.equal(growthOnDay(plantWindow(plant.id,spike.id),day),day===155?1:0);
   assert.equal(growthOnDay(plantWindow(plant.id,at('fruit-spike').id),day),day===155?0:1);
  }
 }
 assert.equal(spikes,3);
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const [x,,z]=land.crownView(plantAssets,land.transectViewpoints().swale.target,plant.id).target;
 const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE);
 const roots=land.crowns(i,j,plantAssets),prior=land.crowns(i,j,plantAssets.map(p=>p===asset?null:p));
 assert.deepEqual(roots.filter(p=>p.speciesId!==plant.id),prior);
 assert.ok(roots.some(p=>p.speciesId===plant.id));
 for(const p of roots.filter(p=>p.speciesId===plant.id)){
  assert.ok(cattailRates(land.environment(p.x,p.z)).fit>0);
  assert.ok(prior.every(q=>Math.hypot(p.x-q.x,p.z-q.z)>=plant.gap));
 }
});

const present=a=>a.present;
const advance=(ctx,sites,dt=1/60)=>{
 ctx.time+=dt;ctx.bioHours+=dt*ecologyHoursPerSecond;
 stepTreefrogs(sites,dt,ctx);
};
function field(){
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed);
 const land={height:()=>-.11,climate:{dayOfYear:155,solarHour:12,airTemperature:26},environment:()=>soil};
 const roots=[-.16,.16].map((dx,i)=>({id:'stem-'+i,x:10+dx,y:-.11,z:3,size:1,variant:0,yaw:0}));
 const segments=[{a:new Vector3(),b:new Vector3(0,1.2,0),r:.008}];
 const screen={guild:'wetland',radius:.1,parts:[{id:'culm',segments}]};
 return {ecology,land,time:0,bioHours:0,seaLevel:0,placedPlants:roots,plantAssets:[{screen}],
  plantSites:(i,j)=>i===0&&j===0?roots:[]};
}
function survey(ctx,n=12,atStart=true){
 const sites=treefrogSites(Array(n).fill({x:10,z:3}),[{x:10,z:2}],key,randomSequence(341));
 if(atStart)for(const a of sites)a.offset=0;
 stepTreefrogs(sites,0,ctx);
 return sites;
}

test('a fresh pond at a checkpoint retains interruptions between surveys',()=>{
 const histories=new Set();
 let interrupted=0,mature=0;
 for(const regionSeed of [7,22,28,2187]){
  let prior;
  for(let day=1;day<=365;day+=15){
   const {state}=regionalSample(regionSeed,day);
   histories.add(state.seed);
   const hours=state.origins.freshHours;
   assert.ok(Number.isFinite(hours)&&hours>=0&&hours<=75*24);
   assert.equal(pondDuration(state,0),hours);
   // Older intervals must carry through. If conditions failed during
   // these fifteen days the new interval must be younger than that.
   if(prior!=null&&hours>=15*24)assert.equal(hours,Math.min(75*24,prior+15*24));
   if(hours===75*24)mature++;
   else if(hours>0&&hours<15*24)interrupted++;
   prior=hours;
  }
 }
 assert.equal(histories.size,4);
 assert.ok(interrupted&&mature);
});

test('metamorphosis requires uninterrupted freshwater before a froglet can arrive',()=>{
 const ctx=field(),e=ctx.ecology,c=e.cycles,normal=survey(ctx);
 const young=sites=>sites.filter(a=>a.present&&!a.adult).map(a=>a.id);
 assert.ok(young(normal).length&&normal.some(a=>a.present&&a.adult));
 assert.equal(pondDuration(e,0),75*24);
 const salt=c.swaleSalinity;
 c.swaleSalinity=.44;
 advanceSurfaceHunt(e,1);
 c.swaleSalinity=salt;
 assert.equal(e.origins.freshHours,0);
 for(let i=0;i<51;i++)advanceSurfaceHunt(e,24);
 const snapshot=copy(e.snapshot());
 advanceSurfaceHunt(e,24*40);
 assert.equal(e.origins.freshHours,75*24);
 e.restore(snapshot);
 assert.equal(e.origins.freshHours,51*24);
 assert.equal(young(survey(ctx)).length,0);
 for(let i=0;i<40;i++)advanceSurfaceHunt(e,24);
 assert.deepEqual(young(survey(ctx)),young(normal));
 assert.ok(!emergingFrog(35,1800,58)&&emergingFrog(201,1800,58));
 for(const boundary of [{freshwaterLens:.2},{swaleDO:.13}])
  assert.equal(pondDuration({...e,cycles:{...e.cycles,...boundary}},1),0);
 for(const mutate of [q=>q.land.height=()=>.15,q=>q.land.environment=()=>({salinity:.34}),
  q=>q.plantSites=()=>[],q=>{for(const guild of ['sandGnats','kelpFlies'])changeFood(q.ecology,guild,key,-5);}]){
  const q=field();mutate(q);assert.ok(!survey(q).some(present));
 }
});

test('a running night and fresh surveys at the same phase agree on grip, size, effort and the next step',t=>{
 const ctx=field();
 ctx.land.climate.solarHour=22;
 const rng=randomSequence(214);
 const running=treefrogSites(Array(14).fill({x:10,z:3}),[{x:10,z:2}],key,rng);
 // Fixed boundaries. Start one full visit earlier, with different
 // occupancy, and cross an independent renewal for each patch.
 for(const a of running)a.interval=2.4;
 const fresh=copy(running);
 ctx.time=-30;ctx.bioHours=-2.4;
 stepTreefrogs(running,0,ctx);
 for(let i=0;i<900;i++)advance(ctx,running,1/30);
 const current={...ctx};
 stepTreefrogs(fresh,0,current);
 const stats=list=>{
  const all=list.filter(present);
  const wet=all.filter(a=>a.frog.swimming);
  return [all.length,wet.length,sd(all.map(a=>a.len)),mean(all.map(a=>a.y)),sd(all.map(a=>a.y)),
   mean(all.map(a=>a.stamina)),mean(all.map(a=>a.y*a.len))];
 };
 t.diagnostic(JSON.stringify({running:stats(running),fresh:stats(fresh)}));
 assert.ok(stats(fresh)[0]>5&&stats(fresh)[2]>.004&&stats(fresh)[4]>.05);
 for(let i=0;i<2;i++){
  assert.deepEqual(running.map(a=>a.id),fresh.map(a=>a.id));
  const ref=stats(running);
  stats(fresh).forEach((n,j)=>near(n,ref[j],[.01,.01,1e-6,.001,.001,.005,.0001][j]));
  advance(ctx,running);advance(current,fresh);
 }
});

test('planted pads lose purchase when cut or overloaded, and rendering cannot move them',()=>{
 const ctx=field(),a=survey(ctx).find(p=>p.adult&&p.present);
 const b=a.frog,axis=stemAxis(ctx,b.grip);
 assert.ok(b.feet.every(q=>q.stem));
 const locked=copy(b.feet),yaw=a.yaw;
 advance(ctx,[a],.12);
 near(a.yaw,yaw);
 assert.ok(Math.abs(b.turn)+Math.abs(b.nod)>.03);
 assert.deepEqual(b.feet,locked);
 for(const [i,leg] of frogPose(a).legs.entries()){
  near(leg.pad.distanceTo(locked[i]),0);
  near(Math.hypot(leg.pad.x-axis.a.x,leg.pad.z-axis.a.z),axis.radius);
 }
 const image=copy(a);
 function draw(d){
  const marks=[];
  function mark(out,...v){assert.ok(v.every(Number.isFinite));const row={};out.push(row);return row;}
  drawTreefrogs([a],{x:a.x,y:a.y,z:a.z+d},31,marks,mark,mark,null,null,650);
  return marks;
 }
 const close=draw(.12);
 assert.ok(close.length>draw(10).length&&close.some(m=>m.materialId==='fauna-eye-gloss'));
 assert.deepEqual(copy(a),image);
 const heavy=copy(a);
 heavy.densityKgM3*=20;
 advance(ctx,[heavy],.21);
 assert.ok(!heavy.frog.perched&&heavy.y<a.y-.05);
 const moved=copy(a);
 stepTreefrogs([moved],.04,{...ctx,placedPlants:ctx.placedPlants.map(p=>({...p,x:p.x+1}))});
 assert.ok(!moved.frog.perched);
 const id=b.grip.id;
 ctx.marshStand={active:new Map([[id,{records:[{part:{id:b.grip.part},sawn:true}]}]])};
 const y=a.y;
 advance(ctx,[a],.05);
 assert.ok(!b.perched&&a.airborne&&a.y<y-.008&&!b.feet.some(Boolean));
});

test('a jump needs a planted hind foot, a swim stroke transfers momentum to the water',()=>{
 const ctx=field(),a=survey(ctx).find(q=>q.present&&q.adult),dt=1/120;
 const aim={dx:1,dz:0,drive:1,loft:.73};
 holdFrog(a,0);
 Object.assign(a,{yaw:0,vx:0,vy:0,vz:0,y:.2*a.len});
 a.frog.pitch=.08;
 ctx.land.height=()=>0;
 const air=copy(a);air.y=.24;
 const ground={land:ctx.land,seaLevel:-1};
 for(let i=0;i<9;i++)for(const f of [a,air])stepFrogBody(f,dt,ground,null,aim);
 assert.ok(a.airborne&&a.vx>.2&&a.vy>0&&a.y>.22*a.len&&a.stamina<1);
 near(air.vx,0);near(air.vy,-9*9.81*dt);near(air.stamina,1);
 const start=copy(air);
 Object.assign(start,{y:-.11,vy:0,vx:0,vz:0});
 ctx.land.height=()=>-.36;
 for(const current of [-.27,.27]){
  for(const drive of [0,1]){
   const swimmer=copy(start),m=animalMass(swimmer);
   const exchange=new WaterExchange({flow:{x:0,y:0,z:current}},dt);
   for(let i=0;i<7;i++)stepFrogBody(swimmer,dt,{...ctx,exchange},null,{...aim,drive});
   const cells=[...exchange.cells.values()];
   const net=k=>cells.reduce((n,c)=>n+c[k],0);
   near(net('jx')+m*swimmer.vx,0,1e-12);
   near(net('jy')+m*(swimmer.vy+7*9.81*dt),0,1e-12);
   near(net('jz')+m*swimmer.vz,0,1e-12);
   assert.equal(Math.sign(swimmer.vz),Math.sign(current));
   assert.ok(swimmer.frog.swimming);
   if(drive)assert.ok(swimmer.vx>0&&swimmer.stamina<1);
   else near(swimmer.vx,0);
  }
 }
});

test('a warm night permits a strike along the snout, with one live prey debit and no reward for a miss',()=>{
 const ctx=field(),a=survey(ctx).find(p=>p.present&&p.adult);
 const {mouth,head,L}=frogFrame(a);
 const fly={id:'midge',speciesId:'sand-gnat',guild:'sandGnats',foodSector:key,visibility:1,alive:true,airborne:true,
  len:.005,width:.002,height:.002,vx:0,vy:.12,vz:0,emerged:true};
 const at=p=>({...fly,x:p.x,y:p.y,z:p.z});
 const target=at(mouth.clone().addScaledVector(head.dir,.19*L));
 assert.ok(tongueContact(a,target));
 assert.ok(!tongueContact(a,at(mouth.clone().addScaledVector(head.across,.35*L))));
 const e=ctx.ecology,stock=()=>localStock(e,fly.guild,key),before=stock(),count=e.energyFlow.captures;
 for(const [solarHour,airTemperature,carried] of [[12,28,false],[23,7,false],[23,26,true]]){
  Object.assign(ctx.land.climate,{solarHour,airTemperature});
  target.carried=carried;
  stepTreefrogs([copy(a)],1/120,{...ctx,prey:[target]});
  assert.ok(target.alive);near(stock(),before);
 }
 target.carried=false;
 const predators=e.flierBudgets.sandGnats.predators;
 const hunters=[a,copy(a)];
 stepTreefrogs(hunters,1/120,{...ctx,prey:[target]});
 assert.ok(!target.alive&&predators.treefrogs>0&&stock()<before);
 assert.equal(e.energyFlow.captures,count+1);
 assert.equal(hunters[0].state,'feeding');
 assert.notEqual(hunters[1].state,'feeding');
});

function gulf(){
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{ecology:eco,land,habitatTravel:true,marshAssets:plantAssets});
 sim.marshCrowns=(i,j,bed=land)=>bed.crowns(i,j,plantAssets);
 sim.spawnSector(0,land,'gulf');
 return {land,sim,eco};
}
const roster=(sim,k=key)=>sim.sectorRecords.get(k).treefrogs;

test('a wild frog can travel by a foot, fall, and resume after a JSON round trip without replacing the encounter',()=>{
 const {land,sim,eco}=gulf();
 const list=roster(sim),a=list.find(q=>q.frog?.perched),i=list.indexOf(a);
 assert.ok(a);
 const grab=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const toe=frogPose(a).legs[0].pad;
 assert.equal(grab.beginGrab(toe,.0004),1);
 assert.ok(a.carried);
 sim.spawnSector(1,land,'bay');
 const [x,z]=worldAtShore(land,226,70);
 grab.moveGrab(new Vector3(x,Math.max(1,land.height(x,z)+.85),z),new Vector3(.48,.1,.06));
 assert.ok(!a.frog.grip&&a.frog.feet.every(q=>!q));
 grab.endGrab();
 const dest=()=>roster(sim,'bay:1');
 assert.equal(dest()[0],a);
 assert.ok(!a.carried&&a.releaseAlarm&&a.handMemory&&!list[i].present);
 const saved=copy(dest());
 const ctx={land,ecology:eco,plantAssets,seaLevel:0,time:sim.time,bioHours:sim.bioHours};
 const control=copy(saved);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 assert.deepEqual(copy(dest()),saved);
 const air=dest()[0],start=air.y;
 const other={...ctx};
 for(let j=0;j<12;j++){
  advance(ctx,dest());advance(other,control);
  assert.deepEqual(copy(dest()),copy(control));
 }
 assert.ok(air.y<start-.1&&air.airborne&&air.vx>0);
 assert.equal(air.id,a.id);
});

test('archiving retains the planted pose and worker movement agrees with local simulation',()=>{
 const {land,sim,eco}=gulf(),sites=roster(sim);
 const record={hour:sim.bioHours,treefrogs:copy(sites)};
 archiveSites(record,land,0,sim.time);
 const frozen=copy(record);
 function visit(seconds){
  const time=sim.time+seconds;
  const list=returnSites({...sim,time},land,key,record,'treefrogs',0);
  stepTreefrogs(list,0,{land,ecology:eco,time,bioHours:sim.bioHours,plantAssets,plantSites:sim.marshCrowns,
   seaLevel:eco.tide.effectiveDatumM,prey:sim.agents});
  return copy(list);
 }
 assert.deepEqual(visit(0),copy(sites));
 assert.deepEqual(visit(2),visit(2));
 assert.deepEqual(visit(2).map(a=>a.id),sites.map(a=>a.id));
 assert.deepEqual(copy(record),frozen);
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const world=new DecisionWorld({seed,climate:land.climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:land.climate.prevailingWindSpeed,
  heading:land.climate.prevailingWindHeading},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<5;i++){
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  const remote=roster(world.root.sim);
  assert.deepEqual(sites.map(a=>a.id),remote.map(a=>a.id));
  for(const [j,a] of sites.entries()){
   const b=remote[j];
   assert.equal(a.present,b.present);
   if(!a.present)continue;
   near(a.x,b.x);near(a.z,b.z);near(a.y,b.y);near(a.yaw,b.yaw);
   near(a.frog.pitch,b.frog.pitch);near(a.frog.turn,b.frog.turn);
   assert.deepEqual(a.frog.feet.map(Boolean),b.frog.feet.map(Boolean));
  }
 }
});

test('looking away leaves the body in place until planted feet steer it, and passive contact stops a slide',()=>{
 const ctx=field(),a=survey(ctx).find(q=>q.present&&q.adult);
 const {land}=ctx;
 land.height=()=>0;
 const aim={dx:0,dz:1,drive:0,loft:.7};
 const dt=1/120,bed={land,seaLevel:-1};
 holdFrog(a,0);
 Object.assign(a,{yaw:0,y:.2*a.len,vx:.19,vy:0,vz:0,gazeYaw:-.8,gazePitch:0});
 a.frog.pitch=.08;
 const air=copy(a);
 air.y=1;
 for(let i=0;i<48;i++){
  const previous=a.yaw;
  stepFrogBody(a,dt,bed,null,aim);
  stepFrogBody(air,dt,bed,null,aim);
  assert.ok(Math.abs(a.yaw-previous)<=8*dt);
 }
 near(air.yaw,0);near(air.vx,.19);
 assert.ok(air.frog.turn<-.25&&a.frog.turn<-.25);
 near(a.yaw,Math.PI/2,.09);near(a.vx,0);
 const stop=a.yaw;
 for(let i=0;i<24;i++)stepFrogBody(a,dt,bed,null,{...aim,dz:0});
 near(a.yaw,stop,.05);
 assert.ok(a.frog.feet.some(Boolean)&&!a.airborne);
});
