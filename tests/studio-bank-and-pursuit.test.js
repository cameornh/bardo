import assert from 'node:assert/strict';
import test from 'node:test';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {consumePrey,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {advanceMigration,passageError} from '../src/asset-studio/coastal-migration.js';
import {baitTransferError,baitfishBalance} from '../src/asset-studio/coastal-baitfish.js';
import {seedBluefish,surveyBluefish,bluefishPace} from '../src/asset-studio/bluefish.js';
import {sightPrey} from '../src/asset-studio/gulf-hunting.js';
import {syncVisitorPresence,stepGulfHunters} from '../src/asset-studio/gulf-visitors.js';
import {fishHead,drawCoastalFish} from '../src/asset-studio/fish-form.js';
import {gulfSector} from '../src/asset-studio/wildlife-presence.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {response} from '../src/asset-studio/wildlife-defence.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {bankStem,grazeBank,purple} from '../src/asset-studio/bank-grazing.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {establishEcology,regionalSample} from '../src/asset-studio/island-shore/ecology-history.js';
import {stanceGrip} from '../src/asset-studio/coastal-kinematics.js';

const live={naturalOrigins:true,barrierWildlife:true};
const seed=2187,dt=1/60,copy=o=>JSON.parse(JSON.stringify(o));
const near=(a,b=0,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b);
function shoal(){
 const land={height:()=>0,climate:{...DEFAULT_COASTAL_CLIMATE,dayOfYear:200,seaLevelOffset:1}};
 const ecology=new CoastalEcologySim(live);
 ecology.reset(seed,land.climate);
 advanceMigration(ecology,2,{season:{day:200},waterTempC:27});
 const fish=seedBluefish(land,(land,x,z)=>[x,z],24,randomSequence(9),ecology.migration.bluefish);
 for(const [i,a] of fish.entries()){
  Object.assign(a,{id:7+i,rank:0});
  syncVisitorPresence(a,ecology,0);
 }
 return {fish,ctx:{land,ecology,seaLevel:1,forageFish:[],time:0,habitatTravel:true}};
}
function trial(){
 const {fish,ctx}=shoal(),e=ctx.ecology;
 const a=Object.assign(fish[0],{x:1,y:.68,z:1,homeX:1,homeZ:1,yaw:0,vx:0,vz:0,size:.16,bed:0,surface:1});
 const p={x:1.65,y:.72,z:1.1,visibility:1,emerged:true,alive:true,id:4,bedY:0,bedCanopy:0,
  guild:'baitfish',speciesId:'baitfish',width:.011,len:.065,sizeScale:1,foodSector:gulfSector(a)};
 ctx.forageFish.push(p);
 function step(){
  ctx.time+=dt;
  stepGulfHunters([a],dt,ctx);
 }
 return {a,p,ctx,e,step};
}

function bank(){
 const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:78};
 const land=new Wetland(seed,climate,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const ecology=new CoastalEcologySim(live);
 ecology.reset(seed,climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'bay');
 const a=sim.agents.find(a=>a.speciesId===purple&&a.lifeStage==='adult'&&a.state==='feeding');
 const ctx={land,ecology,seaLevel:-.1,time:0,elapsedHours:.001,windSpd:0,windX:0,windZ:0,waterHeightAtFn:()=>-.1};
 function step(){
  const prev=a.yaw;
  ctx.time+=dt;
  a.phase+=6.5*dt;
  updateAgentAI(a,dt,ctx);
  const turn=a.yaw-prev;
  assert.ok(Math.abs(Math.atan2(Math.sin(turn),Math.cos(turn)))<.16);
 }
 return {a,ctx,sim,e:ecology,step};
}

function balance(e){
 near(baitTransferError(e));near(passageError(e));
 for(const n of Object.values(baitfishBalance(e)))near(n);
 near(e.shoreCrabBalance('fiddlerCrabs'));
}

test('a bluefish leads a moving baitfish above the ambush zone and pays for one bite at the jaw',()=>{
 const {a,p,ctx,e,step}=trial();
 const stock=()=>e.foodAt(p.guild,p.foodSector),before=stock(),neighbor=e.foodAt(p.guild,'gulf:1');
 assert.equal(sightPrey(a,ctx,3,a.bed+1.3*2*a.size),undefined);
 assert.equal(sightPrey(a,ctx,3),p);
 assert.equal(consumePrey(a,p,.21,ctx),false);
 p.vz=.035;
 for(let i=0;i<220&&p.alive;i++){
  p.z+=p.vz*dt;
  const yaw=a.yaw;
  step();
  assert.ok(Math.abs(a.yaw-yaw)<.14);
  if(i===24){
   assert.equal(a.attention.kind,'prey');
   assert.ok(a.y>.7&&a.yaw>0);
   near(stock(),before);
   assert.deepEqual(fishHead(copy(a)),fishHead(a));
  }
 }
 const {lip,radius}=fishHead(a);
 assert.ok(Math.hypot(lip.x-p.x,lip.y-p.y,lip.z-p.z)<=radius+p.width/2);
 assert.ok(!p.alive&&a.captures===1&&stock()<before);
 assert.equal(consumePrey(a,p,.21,ctx),false);
 near(e.foodAt(p.guild,'gulf:1'),neighbor);
 balance(e);
 const back=new CoastalEcologySim(live);
 back.restore(copy(e.snapshot()));balance(back);
 near(back.foodAt(p.guild,p.foodSector),stock());
 near(back.migration.bluefish.meals,e.migration.bluefish.meals);
});

test('a blocked, oversized or lost target cannot fund a pursuit meal',()=>{
 const {a,p,ctx,e,step}=trial(),before=e.foodAt(p.guild,p.foodSector);
 p.sizeScale=2;
 step();assert.equal(a.state,'schooling');
 p.sizeScale=1;
 const land=ctx.land;
 ctx.land={...land};
 setBarriers(ctx.land,null,{version:1,islands:[{packets:[{radius:.1,position:{x:1.38,y:.71,z:1.06}}]}]});
 step();assert.equal(a.state,'schooling');
 ctx.land=land;
 step();assert.equal(a.state,'pursuing baitfish');
 p.emerged=false;
 step();assert.equal(a.state,'pursuing baitfish');
 for(let i=0;i<90;i++)step();
 assert.equal(a.state,'schooling');
 assert.ok(p.alive);near(e.foodAt(p.guild,p.foodSector),before);
 for(let t=0;t<120;t++)advanceMigration(e,6,{season:{day:12},waterTempC:8});
 near(e.migration.bluefish.mass);balance(e);
 p.emerged=true;
 const {x,z}=a;
 step();near(a.x,x);near(a.z,z);
});

test('the driven tail recoils against flowing water after release and does not depend on drawing detail',()=>{
 const paths=[];
 for(const current of [0,.3]){
  const {a,ctx,step}=trial();
  const water={mass:50,u:current,v:0,w:0,jx:0,jy:0,jz:0};
  ctx.exchange={at:()=>water};
  const mass=animalMass(a);
  a.carried=true;step();
  near(a.x,1);near(a.z,1);
  a.carried=false;
  response(a,Math.PI/2);
  for(let i=0;i<37;i++){
   const yaw=a.yaw;step();
   assert.ok(Math.abs(a.yaw-yaw)<.14);
   near(mass*a.vx+water.jx);near(mass*a.vy+water.jy);near(mass*a.vz+water.jz);
  }
  assert.ok(a.stamina<1&&a.yaw>1&&a.fishSpine.nodes.some(n=>n.offset!==0));
  assert.equal(a.state,'evading');
  const prior=copy(a);
  for(const distance of [.6,20]){
   const out=[];
   drawCoastalFish(out,a,2*a.size,1,distance,(out,x,y,z)=>{const part={x,y,z};out.push(part);return part;});
   assert.ok(out.length>0);
   assert.deepEqual(copy(a),prior);
  }
  paths.push(a.x);
 }
 assert.ok(paths[1]>paths[0]+.04);
});

test('new and established schools share a heading while retaining individual depth and stroke',t=>{
 const {fish,ctx}=shoal();
 assert.ok(fish.length>=4);
 const before=copy(ctx.ecology.migration.bluefish);
 surveyBluefish(fish,ctx);
 assert.deepEqual(copy(ctx.ecology.migration.bluefish),before);
 function sample(){
  const mean=fish.reduce((n,a)=>n+a.speed,0)/fish.length;
  const ys=fish.map(a=>a.y);
  assert.ok(fish.every(a=>a.speed>.1&&Math.cos(a.yaw-fish[0].yaw)>.96));
  assert.equal(new Set(fish.map(a=>a.fishSpine.swimPhase)).size,fish.length);
  return [mean,Math.max(...ys)-Math.min(...ys),Math.hypot(fish[0].x-fish.at(-1).x,fish[0].z-fish.at(-1).z)];
 }
 const start=sample(),poses=fish.map(a=>[a.x,a.z,a.yaw]);
 const ticks=Math.round(2*Math.PI/bluefishPace/dt);
 for(let i=0;i<ticks;i++){ctx.time+=dt;stepGulfHunters(fish,dt,ctx);}
 for(const [j,a] of fish.entries()){
  const [x,z,yaw]=poses[j];
  assert.ok(Math.hypot(a.x-x,a.z-z)<a.size);
  assert.ok(Math.cos(a.yaw-yaw)>.99);
 }
 const end=sample();
 for(let i=0;i<start.length;i++)assert.ok(start[i]>.1&&Math.abs(start[i]-end[i])<.15*start[i]);
 t.diagnostic('School speed, depth range, end spacing at load and a full circuit later '+JSON.stringify([start,end]));
});

const leaves='swaleFloraVigor',guild='fiddlerCrabs',bay='bay:0';
test('a tidal bank needs rooted cordgrass in reach, including across a tile edge',()=>{
 const sim={},nearby={id:'reed',x:.02,z:.1,size:.93,yaw:0,speciesId:'smooth-cordgrass'};
 const land={crowns:(i,j)=>i===0&&j===0?[nearby]:[]};
 const find=(d,cache=new Map())=>bankStem(sim,land,cache,-d,.1,.44);
 const cache=new Map(),stem=find(.2,cache);
 assert.equal(stem.id,nearby.id);
 assert.equal(find(.5,cache),undefined);
 sim.marshStand={active:new Map([[stem.id,{records:[{part:{id:'base-0'},jointBroken:true}]}]])};
 assert.equal(find(.2,cache),undefined);
 sim.marshStand=undefined;
 nearby.speciesId='sand-cordgrass';
 assert.equal(find(.2),undefined);
});

test('a loaded bank crab can graze only at the claw, loses the stem and shelters on flood',()=>{
 const {a,ctx,e,step}=bank(),stem=a.forageStem;
 const log=e.shoreCrabBudgets[guild].observed;
 const supply=()=>e.foodAt(leaves,bay);
 assert.ok(stanceGrip(a,ctx.land)>0);
 assert.equal(a.attention.id,stem.id);
 assert.ok(!log[leaves]);
 const before=supply(),other=e.foodAt(leaves,'bay:1');
 const dry=ctx.waterHeightAtFn;
 const claws=copy(a.crabRig.claws);
 for(const c of a.crabRig.claws)c.open=.71;
 assert.ok(!grazeBank(a,ctx,dry));
 for(const c of a.crabRig.claws){c.open=.15;c.tipY+=stem.height;}
 assert.ok(!grazeBank(a,ctx,dry));
 for(const [i,c] of a.crabRig.claws.entries())Object.assign(c,claws[i]);
 for(let i=0;i<80;i++)step();
 assert.ok(log[leaves]>0&&supply()<before);near(other,e.foodAt(leaves,'bay:1'));
 const after=supply(),dist=()=>Math.hypot(a.x-a.burrowX,a.z-a.burrowZ);
 const initial=dist();
 ctx.marshStand={parked:new Map([[stem.id,{saved:new Map([['base-0',{jointBroken:true}]])}]])};
 for(let i=0;i<35;i++)step();
 assert.equal(a.state,'returning');assert.ok(dist()<initial);
 near(supply(),after);
 ctx.marshStand=null;
 ctx.waterHeightAtFn=()=>a.burrowY+.2;
 for(let i=0;i<360&&a.alertStage!==3;i++)step();
 assert.equal(a.state,'burrowed');near(dist());
 for(let i=0;i<100;i++)step();
 near(supply(),after);
 ctx.waterHeightAtFn=dry;
 for(let i=0;i<480&&a.state!=='feeding';i++)step();
 assert.equal(a.state,'feeding');
 balance(e);
});

test('a finite cut is shared with the background bank, with no feeding at high water or below the plant reserve',()=>{
 const {e}=bank();
 const bite=()=>e.feedLocal(guild,leaves,bay,1,1,purple);
 e.tide.effectiveDatumM=.5;
 near(bite());
 e.tide.effectiveDatumM=0;
 const start=e.cycles[leaves];
 const fraction=bite(),amount=e.shoreCrabBudgets[guild].observed[leaves];
 near(fraction,1);assert.ok(amount>0);near(start-e.cycles[leaves],amount);
 near(bite());balance(e);
 const back=new CoastalEcologySim(live);
 back.restore(copy(e.snapshot()));
 near(back.foodAt(leaves,bay),e.foodAt(leaves,bay));
 near(back.feedLocal(guild,leaves,bay,1,1,purple));
 back.cycles[leaves]=.15;
 near(back.feedLocal(guild,leaves,'bay:2',1,1,purple));
});

test('a saved bank and shoal resume their poses and return to the same stems and passage after travel',()=>{
 const {sim,ctx:{land},e}=bank();
 sim.spawnSector(0,land,'gulf');
 const school=()=>sim.sectorRecords.get('gulf:0').bluefish;
 const bankCrabs=()=>sim.agents.filter(q=>q.speciesId===purple);
 const owners=()=>bankCrabs().map(a=>[a.slot,a.forageStem?.id,a.sex,a.crabStage]);
 const slots=()=>school().map(a=>[a.id,a.size,a.visit]);
 const poses=()=>copy([bankCrabs().map(a=>[a.x,a.z,a.yaw,a.crabRig.claws[0].tipX,a.state]),school().map(a=>[a.x,a.z,a.yaw,a.fishSpine])]);
 const stems=owners(),passage=slots(),pose=poses(),phase=school()[0].route;
 assert.ok(stems.length&&passage.length>=4);
 sim.restorePopulation(copy(sim.populationSnapshot()),land,e);
 assert.deepEqual(owners(),stems);assert.deepEqual(slots(),passage);assert.deepEqual(poses(),pose);
 const ledger=copy(e.shoreCrabBudgets[guild]);
 for(const key of [bay,'gulf:0']){
  archiveSector(sim,key);
  sim.loadedSectors.delete(key);sim.sectorRecords.delete(key);
  sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
 }
 sim.time+=25;
 for(const band of ['bay','gulf'])sim.spawnSector(0,land,band);
 assert.deepEqual(owners(),stems);assert.deepEqual(slots(),passage);
 assert.deepEqual(copy(e.shoreCrabBudgets[guild]),ledger);
 const group=school();
 assert.ok(group.every(a=>Number.isFinite(a.yaw)&&a.speed>0&&a.fishSpine?.driven));
 assert.ok(group.every(a=>Math.cos(a.yaw-group[0].yaw)>.8));
 near(group[0].route,(phase+25*bluefishPace)%(2*Math.PI));
 for(const [j,a] of group.entries()){
  const [x,z]=pose[1][j];
  assert.ok(Math.hypot(a.x-x,a.z-z)>2*a.size);
 }
});

test('the coast worker and the local simulation agree on bank contacts and swimming poses',()=>{
 const {sim,ctx:{land},e}=bank(),climate=land.climate;
 sim.spawnSector(0,land,'gulf');
 const state=structuredClone(new WildlifeState().encode({sim,eco:e}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const world=new DecisionWorld({seed,climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const wind={speed:climate.prevailingWindSpeed,heading:climate.prevailingWindHeading};
 const tick={dt:1/30,barrierRunup:land.barrierRunup,wind,climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 function animals(s){
  const crabs=s.agents.filter(a=>a.speciesId===purple);
  const fish=s.sectorRecords.get('gulf:0').bluefish;
  assert.ok(crabs.length&&fish.length);
  return crabs.concat(fish);
 }
 for(let i=0;i<6;i++){
  e.setCanopyState(tick.canopy);
  e.advanceRealSeconds(tick.dt,climate,wind);
  sim.stimuli.setPlayer(null,tick.dt);
  sim.step(tick.dt,land,wind,null,e,{stand:{},islandClock:{}});
  world.step(tick);
  const remote=animals(world.root.sim),local=animals(sim);
  assert.deepEqual(local.map(a=>a.id),remote.map(a=>a.id));
  for(const [j,a] of local.entries()){
   const b=remote[j];
   assert.equal(a.state,b.state);
   for(const k of ['x','y','z','yaw'])near(a[k],b[k]);
   if(a.crabRig)near(a.crabRig.claws[0].tipX,b.crabRig.claws[0].tipX);
   else near(a.fishSpine.nodes.at(-1).offset,b.fishSpine.nodes.at(-1).offset);
  }
 }
});

test('a dated passage can backfill a legacy coast without charging baitfish twice or refilling a spent visit',()=>{
 const sky=new CoastalWeatherSim(seed),e=new CoastalEcologySim({...live,briefSquid:true,sketchWildlife:true,shoreGels:true});
 const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:211,solarHour:0};
 sky.reset(seed,'steady',climate);
 establishEcology(e,seed,climate,null,sky);
 const legacy=copy(e.snapshot()),prior=regionalSample(seed,241).state.migration.bluefish;
 legacy.season.day=211;
 legacy.baitfishBudget.audit.visitor-=legacy.migration.bluefish.meals;
 delete legacy.migration.bluefish;
 e.restore(legacy);
 assert.ok(prior.mass>0&&prior.meals>0);
 assert.deepEqual(e.migration.bluefish,prior);
 near(e.guilds.baitfish,legacy.guilds.baitfish);balance(e);
 advanceMigration(e,2,{season:{day:211},waterTempC:10});
 const later=copy(e.snapshot());e.restore(later);
 near(e.migration.bluefish.mass);near(e.guilds.baitfish,later.guilds.baitfish);balance(e);
 const isolated=new CoastalEcologySim({barrierWildlife:true});
 assert.equal(isolated.migration.bluefish,undefined);
});
