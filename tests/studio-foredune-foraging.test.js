import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {Wetland,REED_TILE} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../src/asset-studio/coastal-climate.js';
import {wrackCenter} from '../src/asset-studio/coastal-props.js';
import {canopyHabitat} from '../src/asset-studio/canopy-stream.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,instancedReed,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {validateLibrary} from '../src/asset-studio/model.js';
import {supportedMark} from '../src/asset-studio/gaussian-marks.js';
import {blanketflower,blanketRates,recruitStolons} from '../src/asset-studio/drift-seed.js';
import {seasonalMarks,plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {flowerPoint} from '../src/asset-studio/plant-sight.js';
import {nectarMass,bloomAt} from '../src/asset-studio/coastal-dunes.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {localStock,reserve} from '../src/asset-studio/coastal-food.js';
import {nestingSand,waspSupply,sandWaspSites,stepSandWasps,waspMouth} from '../src/asset-studio/sand-wasp.js';
import {pondhawkPose,basketContact,trackQuarry} from '../src/asset-studio/pondhawk-body.js';
import {drawSandWasps} from '../src/asset-studio/sand-wasp-form.js';
import {wingFlight} from '../src/asset-studio/dune-flight.js';

const seed=2187,id=blanketflower.id,scene=exampleWorlds.find(w=>w.id==='wetland');
const soil={elevation:.5,moisture:.19,salinity:.13,saltSpray:.42,slope:.055,sandMobility:.45,
 organicMatter:.03,strand:.62,burial:.01,rosemaryInhibition:0,pioneerCover:.17,duneCover:.11};
const climate={dayOfYear:155,solarHour:12,airTemperature:27};
const json=a=>JSON.parse(JSON.stringify(a));
const near=(a,b=0,tol=1e-11)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const mean=a=>a.reduce((s,x)=>s+x,0)/a.length;
const sd=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)));};
const key='gulf:0',present=a=>a.present;
let library;
function plants(){
 library??=scene.create(null,seed,{live:true});
 return reedFamily(library,true);
}
function field(){
 const land={height:()=>soil.elevation,environment:()=>soil,climate:{...climate}};
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,land.climate);
 const plantAssets=plants(),variant=plantAssets.findIndex(p=>p.speciesId===id);
 const stem={id:'flower',x:.23,y:.5,z:.12,yaw:0,variant,size:.31,speciesId:id};
 return {land,ecology,plantAssets,plantSites:()=>[stem],seaLevel:0,windSpeed:1,time:0,bioHours:0};
}
function survey(ctx,n=3,arrival=false,seed=1){
 const rng=randomSequence(seed),a=[];
 for(let i=0;i<n;i+=3)a.push(...sandWaspSites(ctx,()=>[0,0],()=>0,0,'gulf:'+i,rng));
 if(arrival)a.forEach((w,i)=>{w.seed=7+i;w.offset=0;});
 stepSandWasps(a,0,ctx);
 return a;
}
function tick(ctx,a,n=1){
 for(let i=0;i<n;i++){
  ctx.time+=1/60;
  stepSandWasps([a],1/60,ctx);
 }
}
const fly=()=>({guild:'kelpFlies',speciesId:'kelp-fly',alive:true,emerged:true,visibility:1,
 airborne:true,foodSector:key,id:'adult',x:.24,y:.63,z:.15,len:.008,width:.003,height:.003});

test('seed rain and loss predict occupancy and age spread after forty years in open and shaded sand',t=>{
 const rng=randomSequence(144),n=5000;
 for(const change of [{moisture:.78},{elevation:.1},{salinity:.83},{rosemaryInhibition:1},{burial:.2},{sandMobility:1.65}]){
  near(blanketRates({...soil,...change},0).arrival);
 }
 for(const organicMatter of [.03,.39]){
  const e={...soil,organicMatter},land={shoreDistance:()=>23,climate:{},environment:()=>e};
  const {arrival,loss}=blanketRates(e,0),ages=[],control=[];
  for(let i=0;i<n/20;i++){
   const roots=[];
   recruitStolons(land,i,0,1000,roots,0,rng,blanketflower);
   for(const p of roots){
    assert.ok(!p.parent&&p.origin==='seed rain'&&p.size>0&&p.years>0);
    ages.push(p.years);
   }
  }
  for(let i=0;i<n;i++){
   let t=0;
   while((t-=Math.log1p(-rng())/arrival)<40){
    const born=t;
    if((t-=Math.log1p(-rng())/loss)>40)control.push(40-born);
   }
  }
  const stats=a=>[a.length/n,mean(a),sd(a)];
  t.diagnostic(JSON.stringify({organicMatter,generated:stats(ages),evolved:stats(control)}));
  near(ages.length/n,arrival/(arrival+loss),.025);
  stats(ages).forEach((v,i)=>near(v,stats(control)[i],[.03,.09,.12][i]));
 }
});

test('blanketflowers append a live crown, retain supported rays and exchange their blooms for seed heads',()=>{
 const all=plants(),assets=all.slice(0,1+all.findIndex(p=>p.speciesId===id));
 const plant=assets.at(-1),palette=new Map(library.materials.map(m=>[m.id,m]));
 validateLibrary(json(library));
 assert.ok(!reedFamily(scene.create(null,seed),true).some(p=>p.speciesId===id));
 assert.equal(plant.speciesId,id);
 assert.ok(instancedReed(plant)&&assets.reduce((sum,a)=>sum+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 const bloom=plantWindow(id,'ray-base-0'),fruit=plantWindow(id,'fruit-core');
 assert.deepEqual([155,310,15].map(day=>[growthOnDay(bloom,day),growthOnDay(fruit,day)]),[[1,0],[0,1],[0,0]]);
 assert.ok(bloomAt(253,true)>bloomAt(253));
 for(const part of plant.parts.slice(1)){
  const marks=seasonalMarks(id,part);
  const center=marks.find(m=>m.id==='bloom-disc');
  assert.ok(marks.filter(m=>m.id.startsWith('ray-tip-')).length>=11);
  assert.ok(marks.some(m=>m.id==='fruit-core'));
  for(const m of marks){
   assert.ok(supportedMark(part,m,palette),m.id);
   if(plantWindow(id,m.id))assert.deepEqual(m.root,center.root);
  }
 }
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 const [u,v]=worldAtShore(land,36,3);
 const [x,,z]=land.crownView(assets,[u,0,v],id).target;
 const worker=Object.assign(Object.create(Wetland.prototype),structuredClone(canopyHabitat(land)));
 const meta=assets.map(({id,speciesId,ecology})=>({id,speciesId,ecology:{palmRole:ecology.palmRole}}));
 const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE),crowns=land.crowns(i,j,assets);
 assert.deepEqual(worker.crowns(i,j,meta),crowns);
 assert.deepEqual(crowns.filter(p=>p.speciesId!==id),land.crowns(i,j,assets.slice(0,-1)));
 const p=crowns.find(p=>p.speciesId===id);
 assert.ok(p&&blanketRates(land.environment(p.x,p.z),0).arrival>0);
});

test('a wasp draws on shared nectar and sets fruit only when it reaches a flowering, intact stem',()=>{
 const ctx=field(),e=ctx.ecology,p=ctx.plantSites()[0],q=flowerPoint(ctx,p,155);
 const a=survey(ctx,3,true).find(present),before=e.dunes.nectar,exported=e.energyFlow.stageExported;
 a.energy=.29;
 tick(ctx,a,5);
 assert.equal(a.attention.id,p.id);near(e.dunes.nectar,before);
 for(let i=0;i<120&&e.dunes.nectar===before;i++)tick(ctx,a);
 const paid=(before-e.dunes.nectar)*nectarMass;
 assert.ok(paid>0&&a.buzz.feet.some(Boolean));
 const [x,y,z]=waspMouth(a);
 assert.ok(Math.hypot(x-q.x,y-q.y,z-q.z)<q.r);
 near(e.duneBudgets.nectar.predators.sandWasps,paid);
 near(e.energyFlow.stageExported-exported,paid);
 near(e.duneBalance('nectar'));near(e.duneBalance('fruit'));
 assert.ok(e.duneBudgets.fruit.allocated>0);
 const held=e.dunes.nectar;
 ctx.marshStand={parked:new Map([[p.id,{saved:new Map([['root',{sawn:true}]])}]])};
 tick(ctx,a,32);
 assert.ok(a.airborne&&a.buzz.feet.every(v=>!v));near(e.dunes.nectar,held);
 delete ctx.marshStand;ctx.land.climate.dayOfYear=316;
 assert.equal(flowerPoint(ctx,p,316),null);
 tick(ctx,a,60);near(e.dunes.nectar,held);
});

test('a natural nest survey reaches real blanketflowers on the broad terrace of seed 2187',()=>{
 const ctx=field(),land=ctx.land=new Wetland(seed,undefined,null,1,initialRunup);
 land.regionalPalms=land.varyPlantTraits=true;
 ctx.windSpeed=land.climate.prevailingWindSpeed;
 ctx.plantSites=(i,j)=>land.crowns(i,j,ctx.plantAssets);
 const sites=[],rng=randomSequence(918);
 const wrack=(_,d,y)=>wrackCenter(d+land.x*ALONG_DIR_X+land.z*ALONG_DIR_Z,y);
 for(let i=-4;i<=4;i++)sites.push(...sandWaspSites(ctx,worldAtShore,wrack,48*i+24,'gulf:'+i,rng));
 stepSandWasps(sites,0,ctx);
 const reached=new Set();
 for(let j=1;j<=1800;j++){
  ctx.time=j/60;ctx.bioHours=ctx.time*ecologyHoursPerSecond;
  stepSandWasps(sites,1/60,ctx);
  for(const a of sites)if(a.state==='visiting'){
   const p=a.forage.flowers.find(p=>p.id===a.attention.id);
   reached.add(p.speciesId);
  }
 }
 assert.ok(reached.has(id)&&reached.size>1);
 assert.ok(ctx.ecology.duneBudgets.nectar.predators.sandWasps>0);
 near(ctx.ecology.duneBalance('nectar'));
});

test('only an airborne fly within the grasp and lift limits can become a provision',()=>{
 const ctx=field(),e=ctx.ecology,a=survey(ctx,3,true).find(present);
 a.energy=.89;
 const p=fly(),stock=()=>localStock(e,p.guild,key),opening=stock(),mass=animalMass(a);
 ctx.prey=[p];
 for(const change of [{airborne:false},{carried:true},{lifeStage:'juvenile'},{sizeScale:3}]){
  const b=json(a);ctx.prey=[{...p,...change}];
  tick(ctx,b,60);near(stock(),opening);assert.ok(!b.provision);
 }
 ctx.prey=[p];ctx.elapsedHours=0;
 tick(ctx,json(a),60);near(stock(),opening);assert.ok(p.alive);
 ctx.elapsedHours=.001;
 const before=e.guilds[p.guild],x=e.energyFlow.stageExported;
 let contact=false;
 for(let i=0;i<90&&p.alive;i++){
  contact=trackQuarry(structuredClone(a),p,1/60,ctx.time);
  tick(ctx,a);
 }
 assert.ok(!p.alive&&contact&&a.provision&&a.energy<.89);
 near(animalMass(a),mass+animalMass(p));
 const paid=before-e.guilds[p.guild];
 assert.ok(paid>0&&stock()<opening);
 near(e.flierBudgets[p.guild].predators.sandWasps,paid);
 near(e.energyFlow.stageExported-x,paid);near(e.flierBalance(p.guild));
 const loaded=json(a),empty=json(a);
 delete empty.provision;
 for(const b of [loaded,empty])wingFlight(b,1/60,ctx,0,.06,0,1,false);
 assert.ok(loaded.buzz.amplitude>empty.buzz.amplitude);
 const flooded=json(a);
 tick({...ctx,land:{...ctx.land,environment:()=>({...soil,moisture:.89})}},flooded,90);
 assert.ok(flooded.provision&&!flooded.deliveredKg);
 tick(ctx,a,90);
 assert.ok(!a.provision);near(a.deliveredKg,animalMass(p));near(animalMass(a),mass);
 near(before-e.guilds[p.guild],paid);
});

test('a moving fly can cross the legs between frames, but a near miss or a different fly cannot',()=>{
 const ctx=field(),initial=survey(ctx,3,true).find(present);
 for(const [height,changed] of [[0,false],[.024,false],[0,true]]){
  const a=json(initial),dt=1/30;
  Object.assign(a,{airborne:true,y:.81,yaw:0});
  const [x,y,z]=pondhawkPose(a).legs[1].foot;
  const p={...fly(),x:x-.02,y:y+height,z,vx:.04/dt};
  assert.ok(!basketContact(a,p)&&!trackQuarry(a,p,dt,0));
  const saved=json(a);
  p.x+=dt*p.vx;
  if(changed)p.id='other';
  assert.ok(!basketContact(a,p));
  for(const b of [a,saved])assert.equal(trackQuarry(b,p,dt,dt),!height&&!changed);
 }
});

test('pursuit reaches a flying target travelling across the strand',()=>{
 for(const direction of [-1,1]){
  const ctx=field(),a=survey(ctx,3,true).find(present),dt=1/30;
  a.energy=.92;
  const p={...fly(),vx:direction*.84,vz:.35},e=ctx.ecology;
  ctx.prey=[p];ctx.elapsedHours=dt*ecologyHoursPerSecond;
  for(let i=0;i<90&&p.alive;i++){
   ctx.time+=dt;
   stepSandWasps([a],dt,ctx);
   if(p.alive){p.x+=dt*p.vx;p.z+=dt*p.vz;}
  }
  assert.ok(!p.alive&&a.provision&&a.state==='provisioning');
  near(e.flierBalance('kelpFlies'));
  tick(ctx,a,160);
  near(a.deliveredKg,animalMass(p));
 }
});

test('new surveys sample ongoing flights without spending present prey or nectar',t=>{
 const ctx=field(),eco=ctx.ecology,prey=fly();
 const n=294;
 const genesis=survey(ctx,n);
 const stats=sites=>{
  const adults=sites.filter(present),h=adults.map(a=>a.y-a.bed);
  return [adults.length/n,mean(h),sd(h),mean(adults.map((a,i)=>h[i]*a.buzz.amplitude)),mean(adults.map(a=>a.energy))];
 };
 const opening=stats(genesis);
 near(opening[0],waspSupply(eco,key),.085);
 assert.ok(opening[2]>.03);
 const mature=structuredClone(genesis);
 stepSandWasps(mature,0,{...ctx,time:3000,bioHours:240});
 const later=stats(mature);
 t.diagnostic(JSON.stringify({opening,later}));
 later.forEach((v,i)=>near(v,opening[i],[.11,.06,.05,.06,.1][i]));
 assert.deepEqual(json(mature),json(survey({...ctx,time:3000,bioHours:240},n)));
 for(const change of [{moisture:.6},{duneCover:.89},{slope:.51},{sandMobility:2}]){
  const e={...soil,...change};
  near(nestingSand(e,0));
  assert.ok(!survey({...ctx,land:{...ctx.land,environment:()=>e}},30).some(present));
 }
 const before=[eco.dunes.nectar,eco.guilds.kelpFlies,eco.energyFlow.stageExported];
 ctx.prey=[prey];
 const requests=survey(ctx,45);
 assert.ok(requests.some(a=>a.deliveredKg||a.provision));
 assert.ok(prey.alive);
 const saved=json(requests);
 stepSandWasps(requests,0,ctx);
 assert.deepEqual(json(requests),saved);
 assert.deepEqual([eco.dunes.nectar,eco.guilds.kelpFlies,eco.energyFlow.stageExported],before);
 eco.dunes.nectar=reserve('dune.nectar');
 assert.ok(!survey(ctx,30).some(present));
});

test('continuous flights agree with new visits at the same phase on an empty strand',t=>{
 const ctx={...field(),plantSites:()=>[]},n=30;
 const running=survey(ctx,n);
 // Keep the regional supply and weather steady and exclude contacts.
 // Two complete arrival intervals elapse even for the longest visits.
 for(let i=1;i<=1800;i++){
  ctx.time=i/30;ctx.bioHours=ctx.time*ecologyHoursPerSecond;
  stepSandWasps(running,1/30,ctx);
 }
 const fresh=survey(ctx,n);
 assert.ok(fresh.filter(present).length>5);
 for(let j=0;j<2;j++){
  let maxDistance=0,maxEnergy=0;
  for(const [i,a] of running.entries()){
   const b=fresh[i];
   assert.deepEqual([a.present,a.id],[b.present,b.id]);
   if(!a.present)continue;
   maxDistance=Math.max(maxDistance,Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z));
   maxEnergy=Math.max(maxEnergy,Math.abs(a.energy-b.energy));
  }
  t.diagnostic(JSON.stringify({maxDistance,maxEnergy}));
  assert.ok(maxDistance<.002&&maxEnergy<.001);
  ctx.time+=1/30;ctx.bioHours=ctx.time*ecologyHoursPerSecond;
  for(const sites of [running,fresh])stepSandWasps(sites,1/30,ctx);
 }
});

test('the same planted feet, gaze, turn and wing load survive changes in drawing detail and water entry',()=>{
 const ctx=field(),a=survey(ctx,3,true).find(present);
 ctx.land.climate.solarHour=2;
 tick(ctx,a,20);
 assert.ok(!a.airborne&&a.buzz.feet.filter(Boolean).length===6);
 const feet=json(a.buzz.feet);
 tick(ctx,a,5);assert.deepEqual(json(a.buzz.feet),feet);
 ctx.land.climate.solarHour=12;
 a.energy=.84;ctx.prey=[fly()];
 const yaw=a.yaw;
 tick(ctx,a,4);
 assert.ok(Math.abs(a.yaw-yaw)<1&&a.attention.id==='adult'&&a.buzz.amplitude>0);
 const saved=json(a);
 function draw(d){
  const graphics=[];
  const add=(out,...v)=>{
   assert.ok(v.every(Number.isFinite));
   const g={};out.push(g);return g;
  };
  drawSandWasps([a],{x:a.x+d,y:a.y,z:a.z},12,graphics,add,add,null,null,800);
  assert.ok(graphics.some(e=>e.materialId==='insect-wing')&&graphics.some(e=>e.bandPigment));
  return graphics.length;
 }
 assert.ok(draw(.14)>draw(1)&&draw(1)>draw(7));
 assert.deepEqual(json(a),saved);
 ctx.prey[0].airborne=false;
 tick(ctx,a,10);
 assert.notEqual(a.attention.id,'adult');
 for(const scale of [.82,1.18])for(const flow of [-.32,.32]){
  const b={...json(a),y:.55,bed:.5,vx:0,vy:0,vz:0,sizeScale:scale},dt=1/120;
  b.buzz.feet=[];b.buzz.amplitude=0;
  const exchange=new WaterExchange({flow:{x:flow,y:0,z:0}},dt);
  stepSandWasps([b],dt,{...ctx,seaLevel:.72,exchange});
  const cell=exchange.cells.values().next().value;
  assert.ok(b.y>.55&&!b.airborne&&Math.sign(b.vx)===Math.sign(flow));
  near(b.buzz.amplitude);
  near(cell.jx+b.vx*animalMass(b));
  near(cell.jy+(b.vy+9.81*dt)*animalMass(b));
 }
});

function live(){
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(seed),{ecology,land,habitatTravel:true,smallBedWildlife:true});
 sim.spawnSector(0,land,'gulf');
 return {land,sim,ecology};
}
const roster=(sim,sector=key)=>sim.sectorRecords.get(sector).sandWasps;

test('grabbing a wing, crossing the island, releasing and restoring transfer one animal',()=>{
 const {sim,land,ecology}=live();
 sim.spawnSector(1,land,'bay');
 const a=roster(sim).find(present),i=roster(sim).indexOf(a);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const wing=new Vector3(...pondhawkPose(a).wing(1,false,0,.42));
 assert.equal(fauna.beginGrab(wing,.0006),1);
 assert.ok(a.carried);
 const [x,z]=worldAtShore(land,246,72);
 fauna.moveGrab(new Vector3(x,Math.max(.51,land.height(x,z)+.28),z));
 assert.ok(Math.hypot(x-a.x,z-a.z)<.06);
 fauna.endGrab();
 const target=()=>roster(sim,'bay:1');
 assert.equal(target()[0],a);
 assert.ok(!a.carried&&a.handMemory&&a.releaseAlarm&&!roster(sim)[i].present);
 assert.ok(!roster(sim).some(b=>b.id===a.id));
 const saved=json(target());
 sim.restorePopulation(json(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(json(target()),saved);
 const b=target()[0],ctx={land,ecology,seaLevel:.1,time:sim.time,bioHours:sim.bioHours};
 tick(ctx,b,15);
 assert.ok(b.airborne&&b.buzz.amplitude>0&&Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)>.025);
 tick(ctx,b,100);assert.ok(!b.releaseAlarm);
 const later={...ctx,bioHours:ctx.bioHours+48,time:ctx.time+600};
 stepSandWasps(target(),0,later);stepSandWasps(roster(sim),0,later);
 assert.equal(target().length,0);
 assert.equal(roster(sim)[i].site,a.site);assert.notEqual(roster(sim)[i].id,a.id);
});

test('travelling and the wildlife worker preserve survey identity and the same live flight',()=>{
 const {sim,land,ecology:eco}=live(),sites=roster(sim);
 const record={hour:sim.bioHours,sandWasps:json(sites)};
 archiveSites(record,land,0,sim.time);
 const frozen=json(record);
 function visit(seconds){
  const time=sim.time+seconds;
  const a=returnSites({...sim,time},land,key,record,'sandWasps',0);
  stepSandWasps(a,0,{land,ecology:eco,time,bioHours:sim.bioHours,prey:sim.agents,seaLevel:0});
  return json(a);
 }
 assert.deepEqual(visit(0),json(sites));
 assert.deepEqual(visit(3),visit(3));
 assert.deepEqual(visit(3).map(a=>a.id),sites.map(a=>a.id));
 assert.deepEqual(json(record),frozen);
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const world=new DecisionWorld({seed,climate:land.climate,state,coastVersion:1,barrierRunup:initialRunup});
 const input={dt:1/30,barrierRunup:land.barrierRunup,wind:{speed:land.climate.prevailingWindSpeed,
  heading:land.climate.prevailingWindHeading},climate:land.climate,canopy:1,perches:[],edits:[],broken:[],bodies:[],player:null};
 for(let i=0;i<4;i++){
  eco.advanceRealSeconds(input.dt,input.climate,input.wind);
  sim.stimuli.setPlayer(null,input.dt);
  sim.step(input.dt,land,input.wind,null,eco,{stand:{},islandClock:{}});
  world.step(input);
  assert.deepEqual(json(roster(world.root.sim)),json(sites));
 }
});
