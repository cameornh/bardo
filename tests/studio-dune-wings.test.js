import assert from 'node:assert/strict';
import test from 'node:test';
import {Vector3} from 'three';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {duneWingSites,stepDuneWings,duneWingPose,wingVisitors} from '../src/asset-studio/dune-wings.js';
import {nectarMass} from '../src/asset-studio/coastal-dunes.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {plantWindow} from '../src/asset-studio/coastal-phenology.js';
import {leafPoint,flowerPoint} from '../src/asset-studio/plant-sight.js';
import {reserve,localStock,changeFood} from '../src/asset-studio/coastal-food.js';
import {wingChords} from '../src/asset-studio/buckeye-wing.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {envelope,nearestPoint} from '../src/asset-studio/wildlife-envelope.js';
import {dimensions,animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {surveySite,gulfSector} from '../src/asset-studio/wildlife-presence.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {Wetland,plantedCrowns} from '../src/asset-studio/wetland.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily} from '../src/asset-studio/reed-stand.js';

const key='gulf:0',flower='dune-sunflower',dt=1/60;
const [butterfly,moth]=wingVisitors;
const clone=v=>JSON.parse(JSON.stringify(v));
const near=(v,w=0,tol=1e-10)=>assert.ok(Math.abs(v-w)<tol,v+' vs '+w);

function world(climate){
 const e=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 e.reset(2187,climate);
 return e;
}

function fixture(profile,count=2){
 const {kind,commonName,scientific}=profile;
 const land={height:()=>.5,x:0,z:0,climate:{solarHour:profile.nocturnal?22:12,
  dayOfYear:profile.nocturnal?194:208,airTemperature:26}};
 const ecology=world(land.climate);
 const plants=Array.from({length:count},(_,i)=>({id:'plant-'+i,speciesId:flower,
  variant:0,x:4+i*.34,y:.5,z:5,size:1,yaw:0}));
 const parts=[{id:'stem',segments:[]},{id:'tip',parent:'stem',segments:[
  {a:{x:0,y:.32,z:0},season:plantWindow(flower,'bloom-'),r:.014},
  {a:{x:0,y:.17,z:0},b:{x:0,y:.21,z:0},leaf:true,season:0,r:.015}]}];
 const plantAssets=[{speciesId:flower,screen:{guild:'foredune',parts}}];
 const ctx={land,ecology,seaLevel:0,bioHours:0,time:0,plantAssets,windSpeed:0};
 const slot=surveySite({kind,commonName,scientific,homeX:3.63,homeZ:5,site:key+'/'+kind,
  offset:0,interval:1.6,seed:7,forage:{plants}});
 return {ctx,slot,plants};
}
function tick(sites,ctx,frames=1){
 for(let i=0;i<frames;i++){
  ctx.time+=dt;ctx.bioHours+=dt*ecologyHoursPerSecond;
  stepDuneWings(sites,dt,ctx);
 }
}
function start(slot,ctx){
 const sites=[clone(slot)];
 stepDuneWings(sites,0,ctx);
 return sites;
}

test('only a supported, reaching butterfly takes nectar, and only a compatible donor sets fruit',()=>{
 const {ctx,slot,plants}=fixture(butterfly);
 const e=ctx.ecology,sites=start(slot,ctx),a=sites[0];
 const opening=e.dunes.nectar,exported=e.energyFlow.stageExported,fruit=e.duneBudgets.fruit.allocated;
 assert.ok(a.present);
 tick(sites,ctx,10);
 assert.equal(a.state,'searching');
 assert.equal(a.attention.id,plants[0].id);
 near(e.dunes.nectar,opening);
 tick(sites,ctx,58);
 assert.equal(a.state,'feeding');
 assert.equal(a.visits,1);
 assert.equal(a.buzz.feet.filter(Boolean).length,4);
 assert.equal(a.dust.id,plants[0].id);
 const point=flowerPoint(ctx,plants[0],ctx.land.climate.dayOfYear,.32);
 const {tip,base}=duneWingPose(a);
 assert.ok(Math.hypot(tip[0]-point.x,tip[1]-point.y,tip[2]-point.z)<=point.r);
 assert.ok(Math.hypot(...base.map((v,i)=>v-tip[i]))<=a.size*butterfly.probe+1e-9);
 const taken=e.duneBudgets.nectar.predators.gulfFritillaries;
 assert.ok(taken>0);
 near((opening-e.dunes.nectar)*nectarMass,taken,1e-14);
 near(e.energyFlow.stageExported-exported,taken*1.18,1e-14);
 near(e.duneBudgets.fruit.allocated,fruit,1e-14);
 const sugar=e.dunes.nectar;
 // A pinned ecology clock permits a physical landing only.
 ctx.elapsedHours=0;tick(sites,ctx,4);delete ctx.elapsedHours;
 near(e.dunes.nectar,sugar,1e-14);
 // Lose the stem rather than the marked blossom itself.
 ctx.marshStand={active:new Map([[plants[0].id,{records:[{part:{id:'stem'},jointBroken:true}]}]])};
 assert.equal(flowerPoint(ctx,plants[0],ctx.land.climate.dayOfYear),null);
 tick(sites,ctx);
 assert.equal(a.buzz.feet.filter(Boolean).length,0);
 assert.equal(a.buzz.target.id,plants[1].id);
 near(e.dunes.nectar,sugar,1e-14);
 tick(sites,ctx,75);
 assert.equal(a.state,'feeding');
 assert.ok(e.duneBudgets.fruit.allocated>fruit);
 assert.equal(a.attention.id,plants[1].id);
 near(e.duneBalance('nectar'));near(e.duneBalance('fruit'));
});

test('a different species of pollen has no effect on seed set',()=>{
 const {ctx,slot}=fixture(butterfly,1),sites=start(slot,ctx);
 const a=sites[0],e=ctx.ecology,fruit=e.duneBudgets.fruit.allocated;
 a.dust={id:'other',species:'blanketflower',cover:1};
 tick(sites,ctx,61);
 assert.equal(a.state,'feeding');
 assert.ok(a.dust.cover<1);
 assert.ok(e.duneBudgets.nectar.predators.gulfFritillaries>0);
 near(e.duneBudgets.fruit.allocated,fruit,1e-14);
});

test('a submerged visitor loses air thrust and exchanges momentum with the water',()=>{
 for(const p of wingVisitors){
  const {ctx,slot}=fixture(p),sites=start(slot,ctx),a=sites[0],mass=animalMass(a);
  const cell={mass:.045,u:.16,v:0,w:-.12,jx:0,jy:0,jz:0};
  Object.assign(ctx,{seaLevel:1.2,exchange:{at:()=>cell}});
  Object.assign(a,{y:.75,vx:0,vy:0,vz:0});
  tick(sites,ctx);
  assert.ok(a.vx>0&&a.vz<0&&a.vy>0&&!a.airborne&&!a.visits);
  near(cell.jx+mass*a.vx);near(cell.jz+mass*a.vz);
  near(cell.jy+mass*(a.vy+9.81*dt));
  assert.ok(cell.u<.16&&cell.w>-.12);
 }
});

test('a moth needs attached foliage and spends its own energy, even at an open flower',()=>{
 const {ctx,slot,plants}=fixture(moth,1),e=ctx.ecology;
 const sites=start(slot,ctx),a=sites[0],energy=a.energy;
 const sugar=e.dunes.nectar,exported=e.energyFlow.stageExported;
 assert.ok(flowerPoint(ctx,plants[0],194));
 tick(sites,ctx,67);
 assert.equal(a.state,'inspecting');
 assert.equal(a.visits,1);
 assert.equal(a.buzz.feet.filter(Boolean).length,6);
 assert.ok(a.energy<energy&&a.buzz.fold>.75);
 const q=leafPoint(ctx,plants[0],194);
 assert.equal(duneWingPose(a).tip,undefined);
 for(const foot of a.buzz.feet)near(foot[1],q.y);
 ctx.marshStand={parked:new Map([[plants[0].id,{saved:new Map([['stem',{sawn:true}]])}]])};
 tick(sites,ctx);
 assert.equal(a.buzz.target,null);
 assert.equal(a.buzz.feet.filter(Boolean).length,0);
 assert.equal(start(slot,ctx)[0].present,false);
 tick(sites,ctx,75);
 assert.ok(a.x<3.7);
 near(e.dunes.nectar,sugar,1e-14);near(e.energyFlow.stageExported,exported,1e-14);
 assert.equal(a.dust,undefined);
});

test('light, wind, substrate, flower season and local forage bound visits independently',()=>{
 for(const p of wingVisitors){
  const {ctx,slot}=fixture(p),{land,ecology}=ctx;
  const hour=land.climate.solarHour;
  land.climate.solarHour=hour===12?22:12;
  const sites=start(slot,ctx),a=sites[0];
  assert.ok(a.present);
  tick(sites,ctx,60);
  assert.equal(a.state,'resting');
  assert.ok(a.buzz.fold>.95&&!a.visits);
  land.climate.solarHour=hour;ctx.windSpeed=14;
  tick(sites,ctx,28);
  assert.equal(a.buzz.target,null);
  ctx.windSpeed=0;
  tick(sites,ctx,22);
  assert.ok(a.airborne&&a.buzz.amplitude>0&&a.attention.id==='plant-0');
  ctx.seaLevel=.9;
  assert.equal(start(slot,ctx)[0].present,false);
  ctx.seaLevel=0;
  ecology.dunes.nectar=reserve('dune.nectar');delete ecology.foodPatches['dune.nectar'];
  near(localStock(ecology,'dune.nectar',key),reserve('dune.nectar'));
  assert.equal(start(slot,ctx)[0].present,p===moth);
 }
 const {ctx,slot}=fixture(butterfly);
 ctx.land.climate.dayOfYear=283;
 assert.ok(butterfly.passage(283)>butterfly.passage(208));
 assert.equal(start(slot,ctx)[0].present,false,'no sunflower bloom at the passage peak');
});

test('the host genus and current organs choose the visitors, even on a worker without nest care',()=>{
 const {ctx,plants}=fixture(moth);
 const roots=id=>plants.map(p=>({...p,speciesId:id}));
 const sample=id=>duneWingSites({...ctx,plantSites:()=>roots(id)},()=>[4,5],0,key,randomSequence(2187)).map(a=>a.kind);
 assert.deepEqual(sample('seabeach-amaranth'),[moth.kind]);
 assert.deepEqual(sample('dune-sunflower'),[butterfly.kind,moth.kind]);
 assert.deepEqual(sample('blanketflower'),[butterfly.kind]);
 assert.deepEqual(sample('dune-blueberry'),[]);
 const sim={habitatTravel:true,marshAssets:[{...ctx.plantAssets[0],speciesId:'seabeach-amaranth'}]};
 const props=habitatPlanting({land:ctx.land,fauna:{sim},props:{}});
 assert.ok(leafPoint({...ctx,plantAssets:structuredClone(props.assets)},roots('seabeach-amaranth')[0],194));
});

test('wing reach follows the moving hinge at two scales, independent of drawing distance',()=>{
 for(const p of wingVisitors){
  const {slot,ctx}=fixture(p),sites=start(slot,ctx);
  tick(sites,ctx,18);
  const a=sites[0];
  for(const sizeScale of [.61,1.26])for(const fold of [0,1]){
   a.sizeScale=sizeScale;a.buzz.fold=fold;a.buzz.amplitude=fold?0:.74;
   const {wing}=duneWingPose(a),parts=envelope(a,dimensions(a),ctx.land);
   for(const side of [-1,1])for(const {rear,front,w,level} of wingChords){
    for(const x of [rear,front]){
     const v=new Vector3(...wing(side,x,w,level));
     assert.ok(parts.some(s=>nearestPoint(s,v).distanceTo(v)<1e-8));
    }
   }
   const sim={agents:[],land:ctx.land,sectorRecords:new Map([[key,{duneWings:sites}]])};
   const before=clone(a);
   const panels=d=>collectFaunaEllipsoids(sim,new Vector3(a.x,a.y+d,a.z),68,[],null,null,1,820)
    .filter(e=>e.scaleWing).map(e=>[e.scaleWing,e.cx,e.cy,e.cz,e.ax,e.ay,e.az,e.sx,e.sy,e.sz]);
   const nearRows=panels(.1);
   assert.equal(nearRows.length,4);
   assert.deepEqual(panels(4),nearRows);
   assert.equal(panels(30).length,0);
   assert.deepEqual(clone(a),before);
  }
 }
});

test('renewal with ongoing flight matches fresh arrivals and the first live step at the same phase',t=>{
 for(const p of wingVisitors){
  const {slot,ctx}=fixture(p),rng=randomSequence(712),warm=fixture(p).ctx;
  const survey=Array.from({length:96},(_,i)=>({...slot,site:'visit/'+i,
   interval:1.3+.65*rng(),seed:rng()*4294967296>>>0,offset:rng()}));
  const running=structuredClone(survey);
  const crowded=p===butterfly?structuredClone(survey):null;
  // Two complete visits at the longest interval. Hold the same stand,
  // daylight and wind throughout the control and the replay.
  warm.time=-50;warm.bioHours=warm.time*ecologyHoursPerSecond;
  stepDuneWings(running,0,warm);
  // These are replicas at the same boundary. Replace exactly the
  // sampled nectar so later arrivals see the same starting supply.
  const e=warm.ecology,supply=e.dunes.nectar;
  for(let i=0;i<3000;i++){
   tick(running,warm);
   const replacement=changeFood(e,'dune.nectar',key,supply-e.dunes.nectar);
   e.duneBudgets.nectar.allocated+=nectarMass*replacement;
  }
  near(localStock(e,'dune.nectar',key),localStock(ctx.ecology,'dune.nectar',key));
  near(e.duneBalance('nectar'));
  if(crowded){
   const limited=fixture(p).ctx;
   limited.time=-50;limited.bioHours=limited.time*ecologyHoursPerSecond;
   const before=localStock(limited.ecology,'dune.nectar',key);
   stepDuneWings(crowded,0,limited);
   tick(crowded,limited,3000);
   const after=localStock(limited.ecology,'dune.nectar',key);
   const visitors=crowded.filter(a=>a.present).length;
   t.diagnostic(JSON.stringify({before,after,visitors}));
   assert.ok(after<before&&visitors<running.filter(a=>a.present).length);
   near(limited.ecology.duneBalance('nectar'));
  }
  const opening=ctx.ecology.energyFlow.stageExported;
  stepDuneWings(survey,0,ctx);
  near(opening,ctx.ecology.energyFlow.stageExported,1e-14);
  const stats=rows=>{
   const animals=rows.filter(a=>a.present),mean=f=>animals.reduce((s,a)=>s+f(a),0)/animals.length;
   const height=a=>a.y-a.bed,h=mean(height);
   return [animals.length,h,Math.sqrt(mean(a=>(height(a)-h)**2)),
    mean(a=>a.buzz.feet.some(Boolean)),mean(a=>a.buzz.amplitude*(height(a)-h)),mean(a=>a.energy)];
  };
  for(const step of [0,1]){
   if(step){tick(running,warm);tick(survey,ctx);}
   const ids=rows=>rows.filter(a=>a.present).map(a=>a.id);
   assert.deepEqual(ids(survey),ids(running));
   const fresh=stats(survey),control=stats(running);
   t.diagnostic(JSON.stringify({kind:p.kind,step,fresh,control}));
   assert.ok(fresh[0]>10&&fresh[3]>0&&fresh[3]<1);
   for(const [i,tol] of [1,.015,.015,.09,.009,.025].entries())near(fresh[i],control[i],tol);
  }
 }
});

test('live adults keep one identity through handling, transfer, checkpoint and return',t=>{
 const seed=2187,land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const ecology=world(land.climate),assets=reedFamily(exampleWorlds.find(w=>w.id==='wetland').create(null,seed,{live:true}),true);
 const plantSites=(i,j,h=land)=>plantedCrowns(h,i,j,assets,[]);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,
  marshAssets:assets,marshPlaced:[],marshCrowns:plantSites});
 const startNectar=ecology.dunes.nectar;
 for(let i=0;i<3;i++)sim.spawnSector(i,land,'gulf');
 const all=()=>[...sim.sectorRecords.values()].flatMap(r=>r.duneWings??[]);
 const active=()=>all().filter(a=>a.present);
 assert.equal(ecology.dunes.nectar,startNectar);
 assert.equal(new Set(active().map(a=>a.id)).size,active().length);
 for(const p of wingVisitors){
  const adults=active().filter(a=>a.kind===p.kind);
  assert.ok(adults.length>0&&adults.every(a=>a.wingSpan>=p.span[0]&&a.wingSpan<=p.span[1]));
  t.diagnostic(p.kind+' '+adults.length+' in three sectors');
 }
 const initial=clone(all());
 sim.restorePopulation(clone(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(clone(all()),initial);
 const hand=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 for(const p of wingVisitors){
  const a=active().find(a=>a.kind===p.kind);
  const from=gulfSector(a),to=from===key?'gulf:1':key;
  const old=sim.sectorRecords.get(from).duneWings,index=old.indexOf(a);
  const {wing}=duneWingPose(a),tip=new Vector3(...wing(1,.41,1.07,.011));
  assert.equal(hand.beginGrab(tip,.0002,a),1);
  assert.ok(a.carried&&!a.buzz.feet.some(Boolean));
  const [x,z]=worldAtShore(land,23,to===key?24:72),y=land.height(x,z)+.14;
  hand.moveGrab(new Vector3(x,y,z),new Vector3(.02,.01,.01));
  hand.endGrab();
  const destination=()=>sim.sectorRecords.get(to).duneWings;
  assert.equal(destination().at(-1),a);
  assert.ok(!old[index].present&&a.releaseAlarm&&a.handMemory);
  near(a.vx,.02);near(a.vy,.01);near(a.vz,.01);
  const original=clone(a);
  sim.restorePopulation(clone(sim.populationSnapshot()),land,ecology);
  const b=destination().at(-1);
  assert.deepEqual(clone(b),original);
  assert.equal(all().filter(row=>row.id===a.id).length,1);
  const field={land,ecology,seaLevel:0,plantSites,plantAssets:assets,time:0,bioHours:0};
  for(const animal of [b,original]){
   const local={...field};
   tick([animal],local);
   assert.equal(animal.state,'evading');
   assert.ok(Math.abs(animal.yaw-a.yaw)<.35);
   tick([animal],local,17);
   assert.ok(animal.airborne&&animal.buzz.amplitude>0&&animal.foodSector===to);
   assert.ok(Math.hypot(animal.x-a.x,animal.z-a.z)>.01);
   assert.ok(Math.hypot(animal.originX-x,animal.originZ-z)<.1);
  }
  assert.deepEqual(clone(b),clone(original));
  const saved={hour:0,duneWings:[clone(b)]};
  archiveSites(saved,land,0,.3);
  const before=clone(saved);
  function back(time){
   const context={...field,time};
   const rows=returnSites(context,land,to,saved,'duneWings',0);
   stepDuneWings(rows,0,context);
   return clone(rows[0]);
  }
  assert.deepEqual(back(.3),clone(b));
  const later=back(.47);
  assert.equal(later.id,b.id);
  assert.deepEqual(later,back(.47));
  assert.ok(Math.hypot(later.x-b.x,later.y-b.y,later.z-b.z)>.001);
  assert.deepEqual(clone(saved),before);
  const expired=[clone(b)];
  delete expired[0].releaseAlarm;delete expired[0].handMemory;
  stepDuneWings(expired,0,{...field,bioHours:5,time:65});
  assert.equal(expired.length,0);
 }
});

test('worker and local surveys agree on flight, plant contact and the food budget',()=>{
 const seed=2187,land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const eco=world(land.climate),assets=reedFamily(exampleWorlds.find(w=>w.id==='wetland').create(null,seed,{live:true}),true);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,habitatTravel:true,
  marshAssets:assets,marshPlaced:[],marshCrowns:(i,j,h=land)=>plantedCrowns(h,i,j,assets,[])});
 sim.spawnSector(1,land,'gulf');
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const climate=land.climate;
 const worker=new DecisionWorld({seed,climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:climate.prevailingWindSpeed,
  heading:climate.prevailingWindHeading},climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 const motions=s=>s.sectorRecords.get('gulf:1').duneWings.filter(a=>a.present).map(a=>[
  a.id,a.x,a.y,a.z,a.yaw,a.state,a.attention?.id,a.buzz.target,a.buzz.feet,a.buzz.phase,a.energy
 ]);
 assert.ok(motions(sim).length>=2);
 for(let i=0;i<4;i++){
  eco.setCanopyState(input.canopy);
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  worker.step(input);
  assert.deepEqual(motions(worker.root.sim),motions(sim));
  near(eco.dunes.nectar,worker.root.eco.dunes.nectar,1e-14);
 }
});
