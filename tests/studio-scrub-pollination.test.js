import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {duneBlueberry,blueberryRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {growthOnDay,plantWindow,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {flowerPoint,plantScreen} from '../src/asset-studio/plant-sight.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {nectarMass,bloomAt,pollenVisit} from '../src/asset-studio/coastal-dunes.js';
import {reserve,changeFood} from '../src/asset-studio/coastal-food.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {pondhawkPose} from '../src/asset-studio/pondhawk-body.js';
import {blueberryBeeSites,nestFit,stepBlueberryBees,beeMouth} from '../src/asset-studio/blueberry-bee.js';
import {drawBlueberryBees} from '../src/asset-studio/blueberry-bee-form.js';

const seed=2187,key='gulf:0',id=duneBlueberry.id,season=78;
const scene=exampleWorlds.find(w=>w.id==='wetland');
const library=scene.create(null,seed,{live:true}),plantAssets=reedFamily(library,true);
const variant=plantAssets.findIndex(a=>a.speciesId===id),plant=plantAssets[variant];
const soil={elevation:.8,waterTable:.05,slope:.05,organicMatter:.25,rosemaryInhibition:0,burial:0,
 sandMobility:.19,saltSpray:.08,salinity:.08,duneCover:1,moisture:.11};
const copy=a=>JSON.parse(JSON.stringify(a));
const near=(x,y=0,tol=1e-11)=>assert.ok(Math.abs(x-y)<tol,x+' vs '+y);
const mean=arr=>arr.reduce((a,b)=>a+b,0)/arr.length;
const sd=arr=>Math.sqrt(mean(arr.map(x=>x*x))-mean(arr)**2);
const present=a=>a.present;
const climate={dayOfYear:season,solarHour:11.5,airTemperature:25};

function ecology(c){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(seed,c);
 return e;
}
function patch(count=3){
 const blooms=[.56,1.26,1.98].slice(0,count).map((x,i)=>({id:'b'+i,x,y:.8,z:1,yaw:i,size:.3,variant,speciesId:id}));
 const land={climate:{...climate},height:()=>soil.elevation,environment:()=>soil};
 return {land,ecology:ecology(land.climate),plantAssets,plantSites:(i,j)=>i===0&&j===0?blooms:[],
  windSpeed:1.1,seaLevel:0,time:0,bioHours:0};
}
function visitors(ctx,n=1,atStart=false){
 const rng=randomSequence(874),sites=[];
 for(let i=0;i<n;i++)sites.push(...blueberryBeeSites(ctx,()=>[.1,1],24,'gulf:'+i,rng));
 if(atStart)sites.forEach(a=>{a.offset=0;a.seed=7;});
 stepBlueberryBees(sites,0,ctx);
 return sites;
}
function tick(ctx,list,n=1,dt=1/60){
 for(let i=0;i<n;i++){
  ctx.time+=dt;
  ctx.bioHours+=dt*ecologyHoursPerSecond;
  stepBlueberryBees(list,dt,ctx);
 }
}

test('scrub seed rain and mortality recover occupancy, age spread and size on two kinds of sand',t=>{
 const rng=randomSequence(978),n=6000;
 for(const edit of [{waterTable:.73},{salinity:.4},{saltSpray:.53},{rosemaryInhibition:1},
  {organicMatter:.01},{burial:.21},{sandMobility:.76},{duneCover:0}]){
  near(blueberryRates({...soil,...edit},0).arrival);
 }
 for(const organicMatter of [.25,.146]){
  const e={...soil,organicMatter},land={shoreDistance:()=>88,climate:{},environment:()=>e};
  const {arrival,loss}=blueberryRates(e,0),generated=[],mature=[];
  for(let i=0;i<n/20;i++){
   const stands=[];
   recruitStolons(land,i,0,1000,stands,0,rng,duneBlueberry);
   for(const a of stands){
    assert.ok(a.origin==='seed rain'&&a.years>0&&a.size>0);
    generated.push(a);
   }
  }
  // Independent alternating colonization and loss from bare sand.
  for(let i=0;i<n;i++){
   let time=0;
   while((time-=Math.log1p(-rng())/arrival)<100){
    const born=time;
    if((time-=Math.log1p(-rng())/loss)>100)mature.push(100-born);
   }
  }
  const moments=a=>[a.length/n,mean(a),sd(a)];
  const now=moments(generated.map(p=>p.years)),later=moments(mature);
  t.diagnostic(JSON.stringify({organicMatter,now,later}));
  now.forEach((v,i)=>near(v,later[i],[.032,.68,.86][i]));
  const sizes=generated.sort((a,b)=>a.years-b.years).map(a=>a.size);
  assert.ok(sizes[0]<sizes.at(-1)*.4&&sizes.every((x,i)=>!i||x>=sizes[i-1]));
 }
});

test('existing stands retain their indices and each flower and berry follows its own cane',()=>{
 assert.equal(plantAssets[variant-1].speciesId,'blanketflower');
 assert.ok(!reedFamily(scene.create(null,seed),true).some(p=>p.speciesId===id));
 assert.ok(instancedReed(plant)&&plantAssets.reduce((n,a)=>n+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const palette=new Map(library.materials.map(m=>[m.id,m]));
 for(const cane of plant.parts){
  const marks=seasonalMarks(id,cane);
  for(const m of marks)assert.ok(supportedMark(cane,m,palette),m.id);
  const organs=['bloom-bell-0','fruit-green-0','fruit-ripe-0'].map(key=>marks.find(m=>m.id===key));
  for(const m of organs)assert.deepEqual(m.root,organs[0].root);
  const stages=[season,130,165,316].map(day=>organs.map(m=>growthOnDay(plantWindow(id,m.id),day)));
  assert.deepEqual(stages,[[1,0,0],[0,1,0],[0,0,1],[0,0,0]]);
 }
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const [x,,z]=land.crownView(plantAssets,land.transectViewpoints().scrub.target,id).target;
 const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE),roots=land.crowns(i,j,plantAssets);
 const old=plantAssets.map(a=>a===plant?null:a);
 assert.deepEqual(roots.filter(p=>p.speciesId!==id),land.crowns(i,j,old));
 const bush=roots.find(p=>p.speciesId===id);
 assert.ok(bush&&blueberryRates(land.environment(bush.x,bush.z),0).arrival>0);
 const q=flowerPoint({land,plantAssets,seaLevel:0},bush,season,.6);
 const screen=copy(plantScreen(plant));
 assert.deepEqual(flowerPoint({land,plantAssets:[{screen}],seaLevel:0},{...bush,variant:0},season,.6),q);
 assert.ok(q.y>bush.y&&q.r>0);
 assert.ok(bloomAt(season,true)>bloomAt(season));
});

test('emergence needs a usable nest, nectar and live spring flowers, including across a tile seam',()=>{
 for(const edit of [{moisture:.91},{slope:.48},{organicMatter:.71},{sandMobility:1.5},{burial:.2}]){
  near(nestFit({...soil,...edit},0));
 }
 for(const change of [c=>c.seaLevel=1.6,c=>c.land.climate.dayOfYear=178,c=>c.plantSites=()=>[],
  c=>c.land.environment=()=>({...soil,moisture:.89}),c=>c.ecology.dunes.nectar=reserve('dune.nectar'),
  c=>c.ecology.succession.background.scrub=0]){
  const ctx=patch();change(ctx);
  assert.ok(!visitors(ctx,4).some(present));
 }
 const ctx=patch(),sites=blueberryBeeSites(ctx,()=>[-.23,1],0,key,randomSequence(1));
 stepBlueberryBees(sites,0,ctx);
 assert.ok(sites.some(present));
});

test('planted bees remove pollen and nectar, cross between shrubs and stop feeding on cut stems',()=>{
 const ctx=patch(),e=ctx.ecology,a=visitors(ctx,1,true).find(present);
 const start=e.dunes.nectar,exported=e.energyFlow.stageExported,cover=e.cycles.duneFloraVigor;
 const mass=animalMass(a),yaw=a.yaw;
 tick(ctx,[a],4);
 assert.ok(Math.abs(a.yaw-yaw)<1&&a.buzz.amplitude>0);
 assert.equal(a.attention.id,'b0');
 near(e.dunes.nectar,start);
 for(let i=0;i<100&&!a.provision;i++)tick(ctx,[a]);
 assert.ok(a.provision&&animalMass(a)>mass&&a.buzz.feet.some(Boolean)&&a.buzz.vibration>0);
 const [x,y,z]=beeMouth(a),q=flowerPoint(ctx,ctx.plantSites(0,0)[0],season,.6);
 assert.ok(Math.hypot(x-q.x,y-q.y,z-q.z)<=q.r);
 const sugar=(start-e.dunes.nectar)*nectarMass;
 near(e.duneBudgets.nectar.predators.blueberryBees,sugar);
 near(e.energyFlow.stageExported-exported,sugar+cover-e.cycles.duneFloraVigor);
 near(e.duneBudgets.fruit.allocated);
 for(let i=0;i<120&&e.duneBudgets.fruit.allocated===0;i++)tick(ctx,[a]);
 assert.ok(e.duneBudgets.fruit.allocated>0&&a.attention.id!=='b0');
 near(e.duneBalance('nectar'));near(e.duneBalance('fruit'));
 near(cover-e.cycles.duneFloraVigor,e.duneBudgets.fruit.allocated+e.energyFlow.stageExported-exported-(start-e.dunes.nectar)*nectarMass);
 const paid=e.dunes.nectar;
 ctx.marshStand={parked:new Map(ctx.plantSites(0,0).map(v=>[v.id,{saved:new Map(plant.parts.map(p=>[p.id,{sawn:true}]))}]))};
 tick(ctx,[a],26);
 near(e.dunes.nectar,paid);
 assert.ok(a.airborne&&a.buzz.feet.every(v=>!v));
 tick(ctx,[a],160);
 assert.ok(!a.provision&&a.deliveredKg>0);
 const resting=copy(a.buzz.feet);
 tick(ctx,[a],6);
 assert.deepEqual(copy(a.buzz.feet),resting);
});

test('no vibration yields no pore pollen and no donor yields no fruit',()=>{
 const ctx=patch(),eco=ctx.ecology;
 const before=eco.cycles.duneFloraVigor;
 const still=pollenVisit(eco,key,season,.1,false,0,0);
 near(still.pollen);near(eco.cycles.duneFloraVigor,before);
 assert.ok(still.sugar>0);
 const buzz=pollenVisit(eco,key,season,.1,false,1,0);
 near(buzz.pollen,buzz.sugar);
 near(eco.duneBudgets.fruit.allocated);
 const solo=patch(1),a=visitors(solo,1,true).find(present);
 tick(solo,[a],380);
 assert.ok(a.provision);
 near(solo.ecology.duneBudgets.fruit.allocated);
});

test('overlapping bloom does not give a known pollen recipient the seed type of its neighbours',()=>{
 const {ecology:eco}=patch();
 const lots=eco.seedLots,{fruit,fruitVine}=lots;
 const visit=species=>pollenVisit(eco,key,110,.18,false,1,1,species);
 visit(id);
 assert.ok(lots.fruit>fruit);
 near(lots.fruitVine,fruitVine);
 const mixed=lots.fruit;
 visit('railroad-vine');
 near(lots.fruit,mixed);
 assert.ok(lots.fruitVine>fruitVine);
 near(eco.duneBalance('fruit'));
});

test('fresh flights sample a running spring, including pollen load, position, work and the next step',t=>{
 const ctx=patch(),n=10,eco=ctx.ecology,running=visitors(ctx,n);
 const snapshot=()=>[eco.cycles.duneFloraVigor,eco.dunes.nectar,eco.dunes.fruit,eco.energyFlow.stageExported];
 // At least two whole generations of visits, no change to the weather.
 // Both samples see the same current stand and food boundary.
 const [cover,sugar]=snapshot();
 for(let i=0;i<2040;i++){
  tick(ctx,running,1,1/30);
  changeFood(eco,'dune.nectar',key,sugar-eco.dunes.nectar);
  changeFood(eco,'duneFloraVigor',key,cover-eco.cycles.duneFloraVigor);
 }
 const before=snapshot(),fresh=visitors(ctx,n);
 assert.deepEqual(snapshot(),before);
 assert.deepEqual(fresh.map(a=>[a.id,a.present]),running.map(a=>[a.id,a.present]));
 function moments(sites){
  const bees=sites.filter(present),distance=bees.map(a=>Math.hypot(a.x-a.homeX,a.z-a.homeZ));
  const load=bees.map(a=>(a.provision?.mass??0)/animalMass(a));
  const work=bees.map(a=>a.buzz.amplitude);
  const cross=mean(distance.map((d,i)=>d*load[i]))-mean(distance)*mean(load);
  return [mean(distance),sd(distance),mean(load),sd(load),cross,mean(work),sd(work)];
 }
 assert.ok(fresh.filter(present).length>20);
 for(let i=0;i<2;i++){
  const a=moments(running),b=moments(fresh);
  t.diagnostic(JSON.stringify({step:i,count:fresh.filter(present).length,a,b}));
  assert.ok(b[1]>.2&&b[2]>.015&&b[3]>.01&&b[6]>.06);
  a.forEach((v,j)=>near(v,b[j],[.05,.04,.003,.003,.002,.04,.04][j]));
  tick({...ctx},fresh);tick(ctx,running);
 }
});

test('light, wind, mouth contact, restrained feet and rendering detail share one continuous pose',()=>{
 const ctx=patch(),a=visitors(ctx,1,true).find(present);
 ctx.land.climate.solarHour=2;
 tick(ctx,[a],15);
 assert.equal(a.buzz.feet.filter(Boolean).length,6);
 ctx.land.climate.solarHour=12;ctx.windSpeed=15;
 tick(ctx,[a],10);
 assert.ok(!a.airborne&&!a.provision);
 ctx.windSpeed=1;
 tick(ctx,[a],6);
 assert.ok(a.airborne&&a.attention.id==='b0');
 const prior=copy(a);
 function draw(d){
  const out=[];
  const add=(out,...v)=>{
   assert.ok(v.every(Number.isFinite));
   const e={};out.push(e);return e;
  };
  drawBlueberryBees([a],{x:a.x+d,y:a.y,z:a.z},14,out,add,add,null,null,800);
  assert.ok(out.some(e=>e.materialId==='insect-wing')&&out.some(e=>e.materialId==='fauna-eye-gloss'));
  return out.length;
 }
 assert.ok(draw(.042)>draw(.92)&&draw(.92)>draw(7));
 assert.deepEqual(copy(a),prior);
 const {x,y,z,yaw}=a;
 tick(ctx,[a]);
 assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)<.052&&Math.abs(a.yaw-yaw)<.32);
 tick({...ctx,time:ctx.time-1/60,bioHours:ctx.bioHours-ecologyHoursPerSecond/60},[prior]);
 near(a.x,prior.x);near(a.buzz.phase,prior.buzz.phase);
});

function spring(){
 const land=new Wetland(seed,{dayOfYear:season},null,1,initialRunup);
 const eco=ecology(land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{ecology:eco,land,habitatTravel:true,marshAssets:plantAssets});
 sim.spawnSector(0,land,'gulf');
 return {land,sim,eco};
}
const roster=(sim,k=key)=>sim.sectorRecords.get(k).blueberryBees;

test('a wild bee can be carried by a wing into another sector and fly away after restore',()=>{
 const {land,sim,eco}=spring();
 sim.spawnSector(1,land,'bay');
 const a=roster(sim).find(present),i=roster(sim).indexOf(a);
 assert.ok(a&&a.provision?.mass>0);
 const grab=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const wing=new Vector3(...pondhawkPose(a).wing(1,false,0,.47));
 assert.equal(grab.beginGrab(wing,.0006),1);
 assert.ok(a.carried);
 const [x,z]=worldAtShore(land,246,72);
 grab.moveGrab(new Vector3(x,Math.max(.56,land.height(x,z)+.28),z));
 assert.ok(Math.hypot(a.x-x,a.z-z)<.045);
 grab.endGrab();
 const dest=()=>roster(sim,'bay:1');
 assert.equal(dest()[0],a);
 assert.ok(!a.carried&&a.releaseAlarm&&a.handMemory&&!roster(sim)[i].present);
 const saved=copy(dest());
 sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 assert.deepEqual(copy(dest()),saved);
 const b=dest()[0],ctx={land,ecology:eco,plantAssets,seaLevel:0,windSpeed:1,time:sim.time,bioHours:sim.bioHours};
 tick(ctx,dest(),16);
 assert.ok(b.airborne&&b.buzz.amplitude>0&&Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)>.02);
 tick(ctx,dest(),120);
 assert.ok(!b.releaseAlarm);
 const later={...ctx,bioHours:ctx.bioHours+48,time:ctx.time+600};
 stepBlueberryBees(dest(),0,later);stepBlueberryBees(roster(sim),0,later);
 assert.equal(dest().length,0);
 assert.equal(roster(sim)[i].site,a.site);
 assert.notEqual(roster(sim)[i].id,a.id);
});

test('a real spring survey retains its flowers, load and attention across travel and the worker boundary',()=>{
 const {land,sim,eco}=spring(),sites=roster(sim);
 const bee=sites.find(present);
 assert.ok(bee&&bee.forage.flowers.some(p=>p.speciesId===id));
 const record={hour:sim.bioHours,blueberryBees:copy(sites)};
 archiveSites(record,land,0,sim.time);
 const frozen=copy(record);
 function visit(seconds){
  const time=sim.time+seconds;
  const a=returnSites({...sim,time},land,key,record,'blueberryBees',0);
  stepBlueberryBees(a,0,{land,plantAssets,ecology:eco,time,bioHours:sim.bioHours,seaLevel:0});
  return copy(a);
 }
 assert.deepEqual(visit(0),copy(sites));
 assert.deepEqual(visit(3),visit(3));
 assert.deepEqual(visit(3).map(a=>a.id),sites.map(a=>a.id));
 assert.deepEqual(copy(record),frozen);
 // The worker samples a serialized terrain and plant screen. Allow
 // floating point roundoff only. Identities and contacts must agree.
 function match(a,b){
  if(typeof b==='number')return near(a,b,1e-10);
  if(b===null||typeof b!=='object')return assert.equal(a,b);
  assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort());
  for(const k in b)match(a[k],b[k]);
 }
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
  match(copy(roster(world.root.sim)),copy(sites));
 }
});
