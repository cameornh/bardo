import test from 'node:test';
import assert from 'node:assert/strict';
import {subtidal,bedSupply,standingCrop,maskProfile,incisor,toothRadius} from '../src/asset-studio/night-life/subtidal.js';
import {seedSubtidal,bedActivity} from '../src/asset-studio/night-life/residents.js';
import {stepNight,localActivity,lightResponse} from '../src/asset-studio/night-life/forage.js';
import {posture} from '../src/asset-studio/night-life/anatomy.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {notice,perceivePlayer} from '../src/asset-studio/animal-attention.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {placeReturn} from '../src/asset-studio/wildlife-travel.js';
import {travelMode} from '../src/asset-studio/wildlife-locomotion.js';
import {marineBalance} from '../src/asset-studio/coastal-plankton.js';
import {advanceRemains,carcassPortions} from '../src/asset-studio/coastal-carrion.js';
import {available,occupied} from '../src/asset-studio/wildlife-presence.js';
import {Vector3} from 'three';

const seed=2187,key='gulf:0';
const land=new Wetland(seed,{dayOfYear:155,solarHour:22},null,1,initialRunup);
const make=s=>({id:1,lifeStage:'adult',speciesId:s.id,height:s.height,width:s.width,len:s.length,x:0,y:-3+.5*s.height,z:0,
 homeX:0,homeZ:0,pace:s.pace,bedY:-3,energy:.3,activity:1,rank:.4,emerged:true,nightGrowth:1,visibility:1,
 color:s.color,subtidal:true,decomposer:true,guild:'decomposers',densityKgM3:s.density,foodSector:key,sectorKey:key,
 yaw:0,phase:0,vx:0,vy:0,vz:0,sizeScale:1,alive:true,stamina:1,sessile:!s.pace});
function habitat(){
 const ecology=new CoastalEcologySim({sketchWildlife:true,naturalOrigins:true});
 ecology.reset(seed,land.climate);
 return {land:{climate:land.climate,height:()=>-3},time:0,seaLevel:0,habitatTravel:true,ecology,carcasses:[],hiddenRemains:[],failing:[]};
}
const movers=subtidal.filter(s=>s.pace);
const still={heading:0,speed:0};
function run(a,ctx,seconds,order){
 for(let i=0;i<Math.round(seconds*30);i++){
  ctx.time+=1/30;
  if(order)driveWalker(a,1/30,ctx,order);
  else stepNight(a,1/30,ctx);
 }
}
function beach(){
 const {ecology}=habitat();
 return Object.assign(new CoastalFaunaSim(seed),{land,ecology,speciesCare:true,sketchWildlife:true,
  smallBedWildlife:true,subtidalLife:true,habitatTravel:true});
}
const carAt=x=>({x,z:0,y:-2.99,radius:.11,len:.26,height:.09,foodSector:key,nutrition:1,unitMass:.008,subtidal:true,ttl:120});
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b);
const balanced=e=>{
 for(const error of Object.values(e.shoreBalance()))near(error,0);
 near(marineBalance(e),0);
};

test('water cover, darkness, organic supply and local scent independently limit emergence',()=>{
 const ctx=habitat();
 for(const s of subtidal){
  const a=Object.assign(make(s),{shade:0,threshold:.64,organic:0});
  assert.equal(bedActivity(a,0,70,1),0);
  assert.equal(bedActivity(a,1,0,1),0);
  assert.ok(bedActivity(a,1,7)>bedActivity(a,1,.1));
  assert.ok(bedActivity(a,1,7)>bedActivity(a,.42,7));
  const before=localActivity(a,.56,ctx);
  ctx.carcasses=[{...carAt(.1),subtidal:false}];
  near(localActivity(a,.56,ctx),before);
  ctx.carcasses=[carAt(.1)];
  assert.ok(localActivity(a,.56,ctx)>before);
  ctx.carcasses=[];
  lightResponse(a,0,.25);
  assert.ok(!a.emerged&&a.visibility>0&&a.visibility<1);
  const state=[a.x,a.y,a.z,a.mealMass];
  stepNight(a,.05,ctx);
  assert.deepEqual([a.x,a.y,a.z,a.mealMass],state);
 }
 assert.equal(bedSupply({foodAt:k=>k==='marineOxygen'?.02:1},key),0);
 assert.equal(bedSupply({foodAt:k=>k==='sedimentFood'?.02:1},key),0);
 assert.equal(standingCrop(0),0);
});

test('first survey samples the mature night distribution under sustained conditions',()=>{
 const ctx=habitat(),residents=[];
 const eco=ctx.ecology={foodAt:k=>k==='sedimentFood'?.4:.66,decompose:(key,request)=>request};
 let r=117;
 const rng=()=>((r=Math.imul(1664525,r)+1013904223>>>0)/4294967296);
 const survey=()=>seedSubtidal(ctx.land,(land,x,z)=>[x,z],0,rng,a=>residents.push(a),false,eco,key,0);
 for(let i=0;i<12;i++)survey();
 assert.equal(residents.length,108);
 assert.ok(new Set(residents.filter(a=>a.speciesId==='giltjaw').map(a=>maskProfile(a.rank).form)).size===3);
 const plants=residents.filter(a=>a.sessile);
 const crop=plants.map(a=>a.nightGrowth);
 assert.ok(Math.max(...crop)>.6&&Math.min(...crop)===0);
 for(const a of plants){
  const mature=a.nightGrowth;
  a.nightGrowth=0;
  for(let i=0;i<600;i++)stepNight(a,.5,ctx);
  near(a.nightGrowth,mature,1e-5);
 }
 residents.length=0;
 ctx.land.height=()=>.01;
 survey();
 assert.equal(residents.length,0);
});

test('a paid marine carcass resists tidal wash, grows a night film and is spent only once',()=>{
 const ctx=habitat(),e=ctx.ecology;
 const paid=e.recordDeath('pinfish','wounds',false,key,.62,'pinfish',null,true);
 const car={...carAt(0),...carcassPortions(.62,paid)};
 ctx.carcasses=[car];
 assert.ok(paid>0);
 near(e.energyFlow.carrion,car.nutrition*car.unitMass);
 assert.equal(e.consumeRemains(car,.2,'hermitCrabs'),0);
 assert.equal(e.decompose(key,.2,car),0);
 advanceRemains(ctx,3,0,1,0);
 near(car.nutrition,.62);
 advanceRemains(ctx,3,0,1,1);
 assert.ok(car.film>0&&car.nutrition<.62&&car.nutrition>0);
 const amount=car.unitMass*car.nutrition;
 near(e.energyFlow.carrion,amount);
 near(e.decompose(key,1,car,true),amount);
 assert.equal(e.decompose(key,1,car,true),0);
 advanceRemains(ctx,1,0,0,1);
 assert.equal(ctx.carcasses.length,0);
 const bed=e.resources.sedimentFood,n=e.resources.marineNutrients,o=e.resources.marineOxygen;
 const fed=e.decompose(key,1,null,true);
 assert.ok(fed>0&&e.resources.marineOxygen<o);
 near(n+.74*fed,e.resources.marineNutrients);
 near(bed-fed,e.resources.sedimentFood);
 near(e.decompose(key,1,null,true),0);
 balanced(e);
});

test('a walker needs mouth contact to feed and a failing bottom animal to pursue',()=>{
 for(const s of movers){
  const ctx=habitat(),e=ctx.ecology;
  const a=make(s),car=carAt(s.hip?1.8:.21);
  ctx.carcasses=[car];e.energyFlow.carrion=car.unitMass;
  run(a,ctx,.2);
  near(car.nutrition,1);
  run(a,ctx,7);
  assert.equal(a.state,'feeding');
  assert.ok(a.mealMass>0);
  near(a.mealMass,(1-car.nutrition)*car.unitMass);
  near(posture(a).mouth.y,-3+.25*car.height,.046);
  near(e.energyFlow.carrion,car.nutrition*car.unitMass);
 }
 const ctx=habitat(),a=make(movers[0]);
 const prey={id:92,alive:true,emerged:true,energy:.6,x:2.5,y:-2.92,z:0,height:.13,len:.46,sizeScale:1};
 let deaths=0;
 ctx.onDeath=()=>deaths++;
 ctx.failing=[prey];
 run(a,ctx,.2);
 assert.notEqual(a.state,'pursuing');
 prey.energy=.03;
 prey.y=-1;
 run(a,ctx,.2);
 assert.notEqual(a.state,'pursuing');
 prey.y=-2.92;
 run(a,ctx,1);
 assert.equal(a.state,'pursuing');
 assert.ok(a.speed>a.pace);
 run(a,ctx,6);
 assert.equal(deaths,1);
 assert.equal(prey.alive,false);
});

test('different masks share one bite edge across head and body rotations',()=>{
 const a=make(movers[0]),teeth=new Set();
 for(const rank of [.08,.42,.82]){
  const mask=maskProfile(rank);
  teeth.add(mask.count);
  for(const tilt of [0,.45,1.3]){
   Object.assign(a,{rank,stoop:tilt,gazeYaw:.73,gazePitch:-.28,gazeWeight:1});
   const {face,mouth}=posture(a);
   const bottom=Array.from({length:mask.count},(_,i)=>face(...incisor(mask,i)).y);
   near(mouth.y,Math.min(...bottom)-a.height*toothRadius);
  }
 }
 assert.ok(teeth.size>=2);
});

test('submerged limbs plant, turn, stop, follow attention and yield to a stronger current independently of detail',()=>{
 for(const s of movers){
  const a=make(s),ctx=habitat();
  run(a,ctx,.5,still);
  assert.equal(a.stride.immersion,1);
  assert.equal(a.stride.feet.length,2*(s.pairs??1));
  const turn={speed:a.pace,heading:1.42};
  const tip=structuredClone(a.stride.tail.nodes.at(-1));
  run(a,ctx,1/30,turn);
  assert.ok(Math.abs(a.yaw)<.32);
  const end=a.stride.tail.nodes.at(-1);
  assert.ok(Math.hypot(end.x-tip.x,end.z-tip.z)<a.pace*.24);
  run(a,ctx,2,turn);
  assert.ok(a.yaw>1&&a.z>0,s.id);
  const stop={speed:0,heading:a.yaw};
  run(a,ctx,1,stop);
  assert.ok(a.speed<.1*a.pace&&a.stride.contacts>0);
  notice(a,17,'food',a.x+1,a.y,a.z,1,ctx.time,2);
  run(a,ctx,.55,stop);
  assert.ok(Math.abs(posture(a).yaw-a.yaw)>.42);
  const pose=structuredClone(a.stride);
  const world=Object.assign(new CoastalFaunaSim(seed),{land:ctx.land,agents:[a]});
  for(const d of [.35,4,11]){
   const points=collectFaunaEllipsoids(world,{x:a.x,y:a.y,z:a.z+d},36,[],null,null,1,550);
   assert.ok(points.length&&points.every(p=>Number.isFinite(p.cx+p.cy+p.cz)));
  }
  assert.deepEqual(a.stride,pose);
  const old=a.x;
  ctx.flow={x:.74,z:0};
  run(a,ctx,.55,stop);
  assert.ok(a.x>old+.001,s.id);
 }
});

test('live grabs lift a single articulated animal, which sinks and escapes on regaining support',()=>{
 for(const s of movers){
  const a=make(s),ctx=habitat();
  run(a,ctx,.25,still);
  const sim=Object.assign(new CoastalFaunaSim(seed),{time:ctx.time,agents:[a],land:ctx.land,habitatTravel:true});
  const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
  const p=new Vector3().copy(a.stride.tail.nodes.at(-1));
  assert.equal(fauna.beginGrab(p,.005),1,s.id);
  fauna.moveGrab(p.add(new Vector3(.21,.3,.18)));
  assert.ok(a.carried&&a.stride.held&&a.stride.feet.every(f=>!f.plant));
  const {x,y,z}=a;
  fauna.endGrab();
  assert.ok(a.releaseAlarm&&!a.carried);
  run(a,ctx,.05);
  assert.equal(a.state,'falling');
  assert.ok(a.y<y&&a.y>y-.15);
  run(a,ctx,2.55);
  assert.ok(Math.hypot(a.x-x,a.z-z)>.01&&!a.stride.held&&a.stride.contacts,s.id);
 }
});

test('the live beach seeds all four species, restores individual growth and motion, and closes at dawn',()=>{
 const sim=beach(),e=sim.ecology,sea={seaLevel:0,height:()=>0};
 sim.spawnSector(1,land,'gulf');
 sim.spawnSector(0,land,'gulf');
 sim.spawnSector(1,land,'bay');
 const all=sim.agents.filter(a=>a.subtidal);
 assert.equal(new Set(all.map(a=>a.id)).size,all.length);
 assert.ok(all.every(a=>a.bedY+a.height<land.climate.seaLevelOffset));
 for(let i=0;i<4;i++)sim.step(.06,land,null,sea,e);
 const active=all.filter(a=>occupied(a,e));
 assert.equal(new Set(active.map(a=>a.speciesId)).size,subtidal.length);
 assert.ok(active.filter(a=>a.sessile).every(a=>a.mealMass>0));
 const copy=x=>JSON.parse(JSON.stringify(x));
 for(const s of subtidal){
  const shot=smallWildlifeView(sim,land,s.id,{x:0,z:0});
  assert.ok(shot?.subject?.subtidal&&shot.position[1]<0,s.id);
 }
 const snapshot=copy(sim.populationSnapshot());
 sim.restorePopulation(snapshot,land,e);
 const restored=sim.agents.filter(a=>a.subtidal);
 assert.equal(restored.length,all.length);
 for(const prev of active){
  const a=restored.find(p=>p.speciesId===prev.speciesId&&p.x===prev.x);
  assert.ok(a?.emerged,prev.speciesId);
  near(a.nightGrowth,prev.nightGrowth);
  near(a.rank,prev.rank);
  near(a.threshold,prev.threshold);
  near(a.homeX,prev.homeX);
  near(a.homeZ,prev.homeZ);
  near(a.mealMass??0,prev.mealMass??0);
  if(a.sessile)continue;
  assert.equal(travelMode(a),'bottom');
  assert.deepEqual(copy(a.stride),copy(prev.stride));
  placeReturn(sim,a.sectorKey,a,0,30,null,0,land);
  assert.ok(a.x!==prev.x||a.z!==prev.z);
  near(a.x,a.stride.x);near(a.z,a.stride.z);
  near(a.bedY,land.height(a.x,a.z));
  assert.ok(a.bedY<0);
 }
 const hour=land.climate.solarHour;
 const before=restored.map(a=>[a.x,a.z,a.mealMass,a.visibility]);
 try{
  land.climate.solarHour=12;
  sim.step(.06,land,null,sea,e);
  restored.forEach((a,i)=>{
   assert.ok(!available(a,e)&&!a.emerged);
   assert.deepEqual([a.x,a.z,a.mealMass],before[i].slice(0,3));
   if(before[i][3])assert.ok(a.visibility>0&&a.visibility<before[i][3]);
  });
  balanced(e);
 }finally{land.climate.solarHour=hour;}
});

test('visual attention starts underwater and fades when the player emerges',()=>{
 for(const s of movers){
  const a=make(s),ctx=habitat();
  run(a,ctx,.1,still);
  const eye=posture(a).head;
  const field={time:ctx.time,land:ctx.land,player:{x:eye.x+.43,y:eye.y,z:eye.z+.47,vx:0,vz:0}};
  perceivePlayer(a,field,0);
  assert.equal(a.attention.id,'player');
  run(a,ctx,.45,still);
  assert.ok(posture(a).yaw>a.yaw+.2);
  const until=a.attention.until;
  field.player.y=2;field.time=ctx.time;
  perceivePlayer(a,field,0);
  near(a.attention.until,until);
  run(a,ctx,3,still);
  assert.ok(!a.attention);
 }
});

test('a natural marine death leaves one funded fall, including across save and expiry',()=>{
 const sim=beach(),e=sim.ecology;
 sim.spawnSector(0,land,'gulf');
 const fish=sim.agents.find(a=>a.guild==='pinfish'&&a.y<0);
 assert.ok(fish);
 fish.maxAge=fish.age;
 sim.step(.06,land,null,{seaLevel:0,height:()=>0},e);
 assert.equal(fish.alive,false);
 let car=sim.carcasses.find(c=>c.subtidal);
 assert.ok(car&&car.nutrition>0);
 near(car.unitMass*car.nutrition,e.energyFlow.carrion);
 const save=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(save,land,e);
 assert.deepEqual(sim.carcasses.filter(c=>c.subtidal),[car]);
 car=sim.carcasses.find(c=>c.subtidal);
 advanceRemains(sim,3,0,car.y-1,1);
 assert.ok(!car.film);
 advanceRemains(sim,4,0,0,1);
 assert.ok(car.film>0);
 const left=car.nutrition,sediment=e.resources.sedimentFood;
 advanceRemains(sim,125,0,0,0);
 near(e.energyFlow.carrion,0);
 near(e.resources.sedimentFood-sediment,left*car.unitMass);
 balanced(e);
});

test('older sector archives receive the marine cohort once, alongside the original community',()=>{
 const sim=beach(),e=sim.ecology;
 sim.subtidalLife=false;
 sim.spawnSector(1,land,'gulf');
 const prior=sim.populationSnapshot(),old=sim.agents.filter(a=>a.decomposer).length;
 sim.subtidalLife=true;
 sim.restorePopulation(prior,land,e);
 assert.equal(sim.agents.filter(a=>a.decomposer&&!a.subtidal).length,old);
 const first=sim.agents.filter(a=>a.subtidal);
 assert.equal(new Set(first.map(a=>a.speciesId)).size,4);
 first.find(a=>!a.sessile).alive=false;
 sim.restorePopulation(sim.populationSnapshot(),land,e);
 assert.equal(sim.agents.filter(a=>a.subtidal).length,first.length-1);
});

test('a body lifted clear of the water can fall back in before regaining its footing',()=>{
 for(const s of movers){
  const ctx=habitat(),a=make(s);
  const level=ctx.seaLevel=ctx.swaleLevel=-1;
  run(a,ctx,.3,still);
  const sim=Object.assign(new CoastalFaunaSim(seed),{time:ctx.time,agents:[a],land:ctx.land,habitatTravel:true});
  const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
  const p=new Vector3().copy(a.stride.tail.nodes.at(-1));
  assert.equal(fauna.beginGrab(p,.005),1);
  fauna.moveGrab(p.add(new Vector3(.11,2.13,.03)));
  assert.ok(a.y-.5*a.height>level);
  lightResponse(a,localActivity(a,1,ctx),.05);
  assert.equal(a.activity,0);
  fauna.endGrab();
  const top=a.y;
  run(a,ctx,.1);
  assert.ok(a.y<top&&a.y>top-.16);
  for(let i=0;i<40;i++){
   lightResponse(a,localActivity(a,1,ctx),1/30);
   run(a,ctx,1/30);
  }
  assert.ok(a.y-.5*a.height<level&&a.activity>0);
 }
});
