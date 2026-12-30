import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {beachPrimrose,primroseRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {growthOnDay,plantWindow,seasonalMarks} from '../src/asset-studio/coastal-phenology.js';
import {flowerPoint} from '../src/asset-studio/plant-sight.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {miningBeeSites,stepFlowerBees,beeMouth,nestFit} from '../src/asset-studio/blueberry-bee.js';
import {pondhawkPose} from '../src/asset-studio/pondhawk-body.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {nectarMass,bloomAt,advanceDunes} from '../src/asset-studio/coastal-dunes.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {drawFlowerBees} from '../src/asset-studio/blueberry-bee-form.js';

const seed=2187,id='beach-evening-primrose',key='gulf:0';
const scene=exampleWorlds.find(w=>w.id==='wetland');
const library=scene.create(null,seed,{live:true}),plantAssets=reedFamily(library,true);
const variant=plantAssets.findIndex(a=>a.speciesId===id),plant=plantAssets[variant];

const copy=a=>JSON.parse(JSON.stringify(a));
const near=(a,b,tol=1e-10)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const soil={elevation:.8,waterTable:.05,slope:.05,organicMatter:.16,rosemaryInhibition:0,burial:.012,
 sandMobility:.19,saltSpray:.08,salinity:.08,duneCover:.34,pioneerCover:.71,strand:.39,moisture:.11,slopeX:0,slopeZ:0};
const climate={dayOfYear:115,solarHour:8.2,airTemperature:24,seaLevelOffset:0};

function patch(){
 const roots=[.56,1.26,1.98].map((x,i)=>({id:'a'+i,x,y:.8,z:1,yaw:i,size:.18,variant,speciesId:id}));
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,climate);
 return {ecology,land:{height:()=>.8,climate:{...climate},environment:()=>({...soil})},plantAssets,
  plantSites:(i,j)=>!i&&!j?roots:[],seaLevel:0,windSpeed:1,time:0,bioHours:0};
}
function tick(ctx,list,n=1){
 for(let i=0;i<n;i++){
  ctx.time+=1/60;
  ctx.bioHours+=ecologyHoursPerSecond/60;
  stepFlowerBees(list,1/60,ctx);
 }
}
function survey(ctx){
 return miningBeeSites(ctx,()=>[.1,1],24,key,randomSequence(874));
}

test('open sand predicts primrose occupancy and the joint spread of age and size under turnover',t=>{
 const n=5000,rand=randomSequence(507);
 const mean=v=>v.reduce((s,x)=>s+x,0)/v.length;
 const moments=c=>{
  const age=c.map(p=>p.years),size=c.map(p=>p.size);
  return [c.length/n,mean(age),Math.sqrt(mean(age.map(x=>x*x))-mean(age)**2),
   mean(size),mean(c.map(p=>p.size*p.years))-mean(size)*mean(age)];
 };
 function sample(e){
  const out=[],land={climate,shoreDistance:()=>21,environment:()=>e};
  for(let i=0;i<n/20;i++)recruitStolons(land,i,0,1000,out,variant,rand,beachPrimrose);
  return out;
 }
 for(const e of [soil,{...soil,burial:.074}]){
  const {arrival,loss,fit}=primroseRates(e,0),generated=sample(e);
  assert.ok(generated.every(p=>p.origin==='seed rain'&&!p.parent));
  // Independent event simulation from bare sand. No gaps compete
  // in this test of the limiting solution at fixed exposure.
  const old=[];
  for(let i=0;i<n;i++){
   let at=0;
   while((at-=Math.log1p(-rand())/arrival)<30){
    const born=at;
    at-=Math.log1p(-rand())/loss;
    if(at>30){
     const years=30-born;
     old.push({years,size:(beachPrimrose.scale[0]+beachPrimrose.scale[1]*fit)*(1-.77*Math.exp(-3*years))});
    }
   }
  }
  const a=moments(generated),b=moments(old);
  t.diagnostic(JSON.stringify({burial:e.burial,generated:a,running:b}));
  a.forEach((v,i)=>near(v,b[i],[.032,.11,.17,.006,.005][i]));
  assert.ok(a[4]>0);
 }
 for(const change of [{elevation:.1},{duneCover:1},{salinity:.68},{burial:.13}]){
  assert.equal(sample({...soil,...change}).length,0);
 }
});

test('new crowns fit the wind simulation and expose the same organs to light, picking and feeding',()=>{
 assert.ok(instancedReed(plant));
 assert.equal(plantAssets[variant-1].speciesId,'seaside-spurge');
 assert.ok(plantAssets.reduce((sum,p)=>sum+p.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 assert.ok(!reedFamily(scene.create(null,seed),true).some(p=>p.speciesId===id));
 const bloom=plantWindow(id,'bloom-throat'),capsule=plantWindow(id,'fruit-capsule');
 const petals=plant.parts.flatMap(p=>seasonalMarks(id,p).filter(m=>m.id.startsWith('petal-')));
 assert.equal(petals.length,16);
 for(const p of petals)assert.equal(plantWindow(id,p.id),bloom);
 const ctx=patch(),root=ctx.plantSites(0,0)[0];
 for(const [day,hour,active,fruit] of [[115,20,1,0],[116,1,1,0],[116,8,1,0],[116,13,0,0],[325,23,0,1],[20,23,0,0]]){
  ctx.land.climate.solarHour=hour;
  near(growthOnDay(bloom,day,root.x,root.z,hour),active);
  assert.equal(!!flowerPoint(ctx,root,day),!!active);
  near(growthOnDay(capsule,day,root.x,root.z,hour),fruit);
 }
 const at=h=>growthOnDay(bloom,115,root.x,root.z,h);
 assert.ok(at(18)>0&&at(18)<at(19)&&at(9.5)>0&&at(9.5)<at(8));
 near(at(24),at(0));
 assert.ok(bloomAt(115,true,8)>bloomAt(115,true,13));
 near(bloomAt(115,false,8),bloomAt(115,false,13));
});

test('selfing charges low vegetation for capsules even with no insect flight',()=>{
 function fruit(day,hour){
  const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
  e.dunes.fruit=e.dunes.nectar=0;
  e.startShoreBudget();
  advanceDunes(e,.25,{season:{day},windSpeed:2,marineLight:0,airTemperature:22,
   rainRecharge:.43,overwashFlux:0,sandPotential:0},hour);
  near(e.duneBalance('fruit'),0,1e-13);
  near(e.seedLots.fruitVine,0);
  return e;
 }
 const night=fruit(115,21),closed=fruit(115,13);
 assert.ok(night.duneBudgets.fruit.allocated>0&&night.seedLots.fruit>0);
 near(night.duneBudgets.fruit.allocated,closed.cycles.duneFloraVigor-night.cycles.duneFloraVigor,1e-12);
 near(closed.duneBudgets.fruit.allocated,0);
 near(fruit(24,21).duneBudgets.fruit.allocated,0);
});

function start(ctx){
 const sites=survey(ctx).slice(0,1);
 Object.assign(sites[0],{seed:7,offset:0});
 stepFlowerBees(sites,0,ctx);
 return sites;
}

test('mining bee visits require a drained nest and nearby open flowers, with no exclusive host',()=>{
 for(const edit of [{burial:.19},{sandMobility:1},{moisture:.9}])near(nestFit({...soil,...edit},0),0);
 for(const change of [ctx=>ctx.seaLevel=1,ctx=>ctx.land.climate.dayOfYear=225,ctx=>ctx.land.climate.solarHour=13,
  ctx=>ctx.plantSites=()=>[],ctx=>ctx.land.environment=()=>({...soil,organicMatter:.82})]){
  const ctx=patch();change(ctx);
  assert.ok(!start(ctx)[0].present);
 }
 const alt=patch(),f=plantAssets.findIndex(p=>p.speciesId==='blanketflower'),roots=alt.plantSites(0,0);
 alt.plantSites=(i,j)=>i||j?[]:roots.map(p=>({...p,speciesId:'blanketflower',variant:f}));
 const list=start(alt);
 assert.ok(list[0].present);
 tick(alt,list,6);
 assert.equal(list[0].attention.id,roots[0].id);
});

test('only planted mouth contact spends food, transfers pollen between plants and loads the brushes',()=>{
 const ctx=patch(),e=ctx.ecology,sites=start(ctx),a=sites[0],mass=animalMass(a),yaw=a.yaw;
 const sugar=e.dunes.nectar,cover=e.cycles.duneFloraVigor,exported=e.energyFlow.stageExported,vine=e.seedLots.fruitVine;
 ctx.windSpeed=16;
 tick(ctx,sites,10);
 assert.ok(!a.airborne&&a.buzz.feet.every(Boolean));
 ctx.windSpeed=1;
 tick(ctx,sites,4);
 assert.ok(a.buzz.amplitude>0&&Math.abs(a.yaw-yaw)<1);
 near(e.dunes.nectar,sugar);
 for(let i=0;!a.provision&&i<160;i++)tick(ctx,sites);
 assert.ok(a.provision?.mass>0&&a.buzz.feet.some(Boolean));
 near(animalMass(a)-mass,a.provision.mass);
 near(a.buzz.vibration,0);
 const [x,y,z]=beeMouth(a),q=flowerPoint(ctx,ctx.plantSites(0,0)[0],climate.dayOfYear);
 assert.ok(Math.hypot(x-q.x,y-q.y,z-q.z)<=q.r);
 near(e.duneBudgets.fruit.allocated,0);
 for(let i=0;!e.duneBudgets.fruit.allocated&&i<420;i++)tick(ctx,sites);
 assert.ok(e.duneBudgets.fruit.allocated>0&&a.attention.id!==q.id);
 const eaten=(sugar-e.dunes.nectar)*nectarMass;
 assert.ok(eaten>0);
 near(e.duneBudgets.nectar.predators.miningBees,eaten,1e-14);
 near(e.seedLots.fruitVine,vine);
 near(e.duneBalance('nectar'),0);near(e.duneBalance('fruit'),0);
 near(cover-e.cycles.duneFloraVigor,e.duneBudgets.fruit.allocated+e.energyFlow.stageExported-exported-eaten,1e-13);
 const paid=e.dunes.nectar,load=a.provision.mass;
 ctx.marshStand={parked:new Map(ctx.plantSites(0,0).map(p=>[p.id,{saved:new Map(plant.parts.map(k=>[k.id,{sawn:true}]))}]))};
 tick(ctx,sites,25);
 assert.ok(a.buzz.feet.every(v=>!v)&&a.airborne);
 tick(ctx,sites,215);
 near(e.dunes.nectar,paid,1e-14);
 near(a.deliveredKg,load);
 assert.ok(!a.provision);
});

test('entering a region reconstructs foraging progress and pollen loads without charging for past meals',t=>{
 const ctx=patch(),e=ctx.ecology;
 function population(){
  const rng=randomSequence(5734),sites=[];
  for(let i=0;i<6;i++)sites.push(...miningBeeSites(ctx,()=>[.1,1],24,'gulf:'+i,rng));
  stepFlowerBees(sites,0,ctx);
  return sites;
 }
 const running=population();
 const inventory=()=>[e.dunes.nectar,e.cycles.duneFloraVigor,e.energyFlow.stageExported,e.dunes.fruit];
 const [nectar,cover]=inventory();
 // All original visits have ended. Hold the resource boundary fixed.
 for(let i=0;i<2040;i++){
  tick(ctx,running);
  changeFood(e,'dune.nectar',key,nectar-e.dunes.nectar);
  changeFood(e,'duneFloraVigor',key,cover-e.cycles.duneFloraVigor);
 }
 const before=inventory(),fresh=population();
 assert.deepEqual(inventory(),before);
 assert.deepEqual(fresh.map(a=>[a.id,a.present]),running.map(a=>[a.id,a.present]));
 const mean=v=>v.reduce((s,x)=>s+x,0)/v.length;
 const sd=v=>Math.sqrt(mean(v.map(x=>x*x))-mean(v)**2);
 function moments(sites){
  const bees=sites.filter(a=>a.present);
  const x=bees.map(a=>Math.hypot(a.x-a.homeX,a.z-a.homeZ)),load=bees.map(a=>(a.provision?.mass??0)/animalMass(a));
  const effort=bees.map(a=>a.buzz.amplitude);
  return [mean(x),sd(x),mean(load),sd(load),mean(x.map((v,i)=>v*load[i]))-mean(x)*mean(load),mean(effort)];
 }
 const count=fresh.filter(a=>a.present).length;
 assert.ok(count>12);
 for(let step=0;step<2;step++){
  const a=moments(fresh),b=moments(running);
  t.diagnostic(JSON.stringify({step,count,generated:a,running:b}));
  assert.ok(a[1]>.2&&a[2]>.01&&a[3]>.01);
  a.forEach((v,i)=>near(v,b[i],[.06,.06,.004,.003,.004,.04][i]));
  tick({...ctx},fresh);tick(ctx,running);
 }
});

test('drawing different levels of detail leaves flight, gaze, legs and wing phase continuous',()=>{
 const ctx=patch(),sites=start(ctx),a=sites[0];
 tick(ctx,sites,8);
 const saved=copy(sites);
 function draw(distance){
  const out=[],add=(list,...v)=>{
   assert.ok(v.every(Number.isFinite));
   const e={};list.push(e);return e;
  };
  drawFlowerBees(sites,{x:a.x+distance,y:a.y,z:a.z},12,out,add,add,null,null,800);
  assert.ok(out.some(e=>e.materialId==='insect-wing')&&out.some(e=>e.materialId==='fauna-eye-gloss'));
  return out.length;
 }
 assert.ok(draw(.04)>draw(.72)&&draw(.72)>draw(5));
 assert.deepEqual(copy(sites),saved);
 const {x,y,z,yaw}=a;
 tick({...ctx},saved);tick(ctx,sites);
 assert.ok(Math.hypot(a.x-x,a.y-y,a.z-z)<.04&&Math.abs(a.yaw-yaw)<.35);
 assert.deepEqual(copy(sites),copy(saved));
});

test('a pebble hits an airborne miner in the visitor list and transfers momentum',()=>{
 const ctx=patch(),sites=start(ctx),a=sites[0];
 tick(ctx,sites,12);
 assert.ok(a.airborne);
 const sim={agents:[],sectorRecords:new Map([[key,{miningBees:sites}]])};
 const props={view:{garden:{fauna:{sim}}},land:ctx.land};
 const sea={height:()=>0,flow:()=>({x:0,z:0}),seaLevel:0};
 const dt=.03,stone={px:a.x-.12,pz:a.z,lift:.1,floor:a.y-.106,radius:.006,thickness:.012,
  vx:10,vy:0,vz:0,invMass:500};
 const m=animalMass(a),momentum=v=>m*a[v]+stone[v]/stone.invMass;
 const fields=['vx','vy','vz'],prior=fields.map(momentum);
 const t=animalContacts(props,sea,dt).sweep(stone,dt);
 assert.ok(t>0&&stone.vx<10&&a.recoil);
 fields.forEach((v,i)=>near(momentum(v),prior[i]));
});

function spring(day,solarHour,i=0){
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 Object.assign(land.climate,{dayOfYear:day,solarHour,airTemperature:24});
 const sim=new CoastalFaunaSim(seed),eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(seed,land.climate);
 Object.assign(sim,{land,habitatTravel:true,marshAssets:plantAssets,ecology:eco});sim.spawnSector(i,land,'gulf');
 return {land,sim,eco};
}
const miners=(sim,k=key)=>sim.sectorRecords.get(k).miningBees;

test('an independent wild miner follows its wing when carried, travels and escapes after restore',()=>{
 const {land,sim,eco}=spring(115,8.2,1),home='gulf:1',away='bay:2';
 sim.spawnSector(2,land,'bay');
 const sites=miners(sim,home),a=sites.find(b=>b.present),i=sites.indexOf(a);
 assert.ok(a&&a.kind==='mining-bee'&&a.forage.flowers.some(p=>p.speciesId===id));
 const rose=a.forage.flowers.find(p=>p.speciesId===id);
 const tile=()=>land.crowns(Math.floor(rose.x/REED_TILE),Math.floor(rose.z/REED_TILE),plantAssets);
 const prior=copy(tile().find(p=>p.id===rose.id));
 assert.equal(prior.speciesId,id);
 const state=copy(sites);
 const view=smallWildlifeView(sim,land,'mining-bee',a);
 assert.equal(view.subject,a);
 assert.ok(new Vector3(...view.position).distanceTo(new Vector3(a.x,a.y,a.z))>.03);
 assert.ok(land.crownView(plantAssets,[rose.x,rose.y,rose.z],id));
 assert.deepEqual(copy(tile().find(p=>p.id===rose.id)),prior);
 assert.deepEqual(copy(sites),state);
 const grab=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const wing=new Vector3(...pondhawkPose(a).wing(1,false,0,.47));
 assert.equal(grab.beginGrab(wing,.0006),1);
 assert.ok(a.carried);
 const [x,z]=worldAtShore(land,246,120);
 grab.moveGrab(new Vector3(x,Math.max(.56,land.height(x,z)+.28),z));
 assert.ok(Math.hypot(a.x-x,a.z-z)<.035);
 const ctx={land,ecology:eco,plantAssets,seaLevel:0,windSpeed:1,time:sim.time,bioHours:sim.bioHours};
 const held=[a.x,a.y,a.z];
 stepFlowerBees(sites,1/30,ctx);
 assert.deepEqual([a.x,a.y,a.z],held);
 grab.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm&&a.handMemory&&!sites[i].present);
 assert.equal(miners(sim,away).find(b=>b.id===a.id),a);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 const dest=miners(sim,away),b=dest.find(v=>v.id===a.id);
 assert.deepEqual(copy(b),copy(a));
 tick(ctx,dest,16);
 assert.ok(b.airborne&&b.buzz.amplitude>0&&Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)>.02);
 tick(ctx,dest,120);
 assert.ok(!b.releaseAlarm);
 const later={...ctx,bioHours:ctx.bioHours+48,time:ctx.time+600};
 stepFlowerBees(dest,0,later);stepFlowerBees(miners(sim,home),0,later);
 assert.ok(dest.every(v=>v.id!==a.id));
 assert.equal(miners(sim,home)[i].site,a.site);
 assert.notEqual(miners(sim,home)[i].id,a.id);
});

test('streaming the same stretch twice preserves current visits and worker decisions',()=>{
 const {land,sim,eco}=spring(115,8.2,1),k='gulf:1',sites=miners(sim,k);
 const rec={hour:sim.bioHours,miningBees:copy(sites)};
 archiveSites(rec,land,0,sim.time);
 const frozen=copy(rec);
 function revisit(seconds){
  const time=sim.time+seconds;
  const next=returnSites({...sim,time},land,k,rec,'miningBees',0);
  stepFlowerBees(next,0,{land,plantAssets,ecology:eco,time,bioHours:sim.bioHours,seaLevel:0});
  return copy(next);
 }
 assert.deepEqual(revisit(0),copy(sites));
 assert.deepEqual(revisit(3),revisit(3));
 assert.deepEqual(revisit(3).map(a=>a.id),sites.map(a=>a.id));
 assert.deepEqual(copy(rec),frozen);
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
  const live=miners(sim,k),worker=miners(world.root.sim,k);
  assert.deepEqual(worker.map(a=>[a.id,a.state,a.focusId]),live.map(a=>[a.id,a.state,a.focusId]));
  for(const [j,a] of live.entries())if(a.present){
   const b=worker[j];
   for(const field of ['x','y','z','yaw','energy'])near(a[field],b[field]);
   near(a.buzz.phase,b.buzz.phase);
   near(a.provision?.mass??0,b.provision?.mass??0);
  }
 }
});
