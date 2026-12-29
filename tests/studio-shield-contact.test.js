import test from 'node:test';
import assert from 'node:assert/strict';
import {adultTraits} from '../src/asset-studio/horseshoe-life.js';
import {createWalker,horseshoe,walkBottom,suspendWalker,tailPose} from '../src/asset-studio/benthic-walker.js';
import {walkerPoint} from '../src/asset-studio/shield-geometry.js';
import {finishShields,resolveShields,shieldOverlap} from '../src/asset-studio/shield-contact.js';
import {animalMass} from '../src/asset-studio/wildlife-anatomy.js';
import {stepBedAnimal} from '../src/asset-studio/coastal-bed-animals.js';
import {visitTide} from '../src/asset-studio/spawning-shore.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {drawHorseshoe} from '../src/asset-studio/horseshoe-crab.js';
import {beachDecisionSteps} from '../src/asset-studio/playback-pacing.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';
import {establishEcology} from '../src/asset-studio/island-shore/ecology-history.js';

const {cos,sin,hypot,abs}=Math;
const interval=beachDecisionSteps/120;
const near=(a,b,tol=1e-10)=>assert.ok(abs(a-b)<tol,a+' vs '+b);
const gap=(a,b)=>hypot(a.x-b.x,a.z-b.z);
function pair({yaw=0,slope=0,spacing=.238,side=0,scale=1}={}){
 const c=cos(yaw),s=sin(yaw);
 const land={height:(x,z)=>slope*(x*c+z*s),climate:{dayOfYear:96}};
 function adult(sex,u,v,id){
  const a={...adultTraits(land,()=>.5,sex,scale*(u*c-v*s),scale*(u*s+v*c)),
   id,lifeStage:'adult',speciesId:'horseshoe-crab',sizeScale:scale,energy:.88,alive:true,
   yaw,vx:0,vz:0,vy:0,phase:0,gait:0,fear:0,satiation:.87,stateTimer:0,feedTimer:0};
  a.y=a.bedY+.5*scale*a.height;
  a.walk=createWalker(a);
  return a;
 }
 const female=adult('F',0,0,1),male=adult('M',-spacing,side,2);
 const group=[male,female];
 return {land,group,female,male};
}

function totals(group){
 let px=0,pz=0,L=0,K=0;
 for(const a of group){
  const m=animalMass(a),I=m*horseshoe.inertia*(a.len*a.sizeScale)**2;
  px+=m*a.vx;pz+=m*a.vz;
  L+=m*(a.x*a.vz-a.z*a.vx)+I*a.walk.spin;
  K+=.5*(m*(a.vx*a.vx+a.vz*a.vz)+I*a.walk.spin**2);
 }
 return {px,pz,L,K};
}

test('oblique shield impacts share momentum, load the turn and dissipate energy at either scale',()=>{
 for(const yaw of [0,1.74,-2.51])for(const scale of [1,.6]){
  const {land,group,male,female}=pair({spacing:.23,side:.025,yaw,scale});
  male.vx=.27*cos(yaw)+.04*sin(yaw);male.vz=.27*sin(yaw)-.04*cos(yaw);
  const before=totals(group);
  assert.ok(shieldOverlap(male,female).depth>.003*scale);
  const initialMale={...male},initialFemale={...female};
  resolveShields(group,land,.3);
  const after=totals(group);
  near(before.px,after.px);near(before.pz,after.pz);near(before.L,after.L);
  assert.ok(after.K<before.K*.9);
  assert.ok(abs(female.walk.spin)>.1&&abs(male.walk.spin)>.1);
  assert.ok(hypot(female.vx,female.vz)>.06);
  assert.ok(gap(female,initialFemale)<gap(male,initialMale));
  assert.ok((shieldOverlap(male,female)?.depth??0)<1e-8);
 }
});

test('a gap, a different elevation, suspension and an intervening wall prevent a shield impulse',()=>{
 for(const change of [
  ({male})=>{male.x-=.24;},({male})=>{male.y+=.2;},
  ({female})=>{female.carried=true;},({female})=>{female.falling=true;},
  ({land})=>setBarriers(land,null,{version:1,islands:[{packets:[
   {position:{x:-.12,y:.035,z:0},radius:.012}]}]})
 ]){
  const s=pair({spacing:.233});
  change(s);s.male.vx=.25;
  const before=structuredClone(s.group);
  resolveShields(s.group,s.land,.3);
  assert.deepEqual(s.group,before);
 }
 const s=pair({spacing:.234});
 resolveShields(s.group,s.land,.3);
 assert.equal(totals(s.group).K,0);
});

test('a tail rests across a neighbouring shield without a mate or body impact, then drops clear',()=>{
 const {land,group,male,female}=pair({spacing:.283});
 female.sex='M';
 const tip=()=>walkerPoint(female,...tailPose(female.walk).tip).y;
 const start=tip();
 assert.equal(shieldOverlap(male,female),undefined);
 resolveShields(group,land,.3);
 assert.ok(tip()>start+.035);
 assert.equal(totals(group).K,0);
 male.z+=.45;
 for(let i=0;i<12;i++)walkBottom(female,.05,land,.3,0,0,0,undefined,horseshoe,false);
 assert.ok(tip()<start);
});

test('walking away never tows an adjacent adult, even in the old clasp position',()=>{
 for(const yaw of [0,1.4])for(const scale of [1,.6]){
  const {land,group,male,female}=pair({yaw,scale,spacing:.25});
  const ctx={land,seaLevel:.3,shieldSteps:[]},first={...male},lead={...female};
  for(let i=0;i<2.5/interval;i++){
   for(const a of group)walkBottom(a,interval,land,.3,a.bedY,a.yaw,
    a===female&&i>=4?.043:0,undefined,horseshoe,false,{steps:ctx.shieldSteps});
   finishShields(ctx,interval,group);
   assert.equal(ctx.shieldSteps.length,0);
  }
  near(gap(male,first),0);
  assert.ok(gap(female,lead)>.05);
  assert.equal(male.walk.contacts,10);
  assert.ok(male.walk.feet.every(f=>!f.grasping&&!f.load&&!f.reaching));
 }
});

function approach(i,waveRunupM){
 const s=pair({slope:.078,spacing:.239+i*.006,side:.008*i});
 s.female.yaw=.09*i;s.male.yaw=-.2*i;
 for(const a of s.group)a.walk=createWalker(a);
 const tide={effectiveDatumM:.07,astroTideM:.07,tideRateMPerHr:.01,springNeap:1,waveRunupM};
 const ecology={benthicBrood:{clutches:[]},waterTempC:23,tide,foodAt:()=>1};
 return {...s,time:0,bioHours:0,seaLevel:.07,ecology,nearList:kind=>kind==='spawners'?s.group:[],shieldSteps:[]};
}
function step(ctx){
 ctx.time+=interval;ctx.bioHours+=interval*.08;
 for(const a of ctx.group)if(!a.carried)stepBedAnimal(a,interval,ctx);
 finishShields(ctx,interval,ctx.group);
}
test('initial and continued approaches agree on mutual facing, bearing and separation',()=>{
 const times=[];
 for(const wave of [.09,.64])for(let i=0;i<6;i++){
  const first=approach(i,wave),live=approach(i,wave);
  visitTide(first,first.group,()=>first.ecology.tide,3*.08);
  for(let j=0;j<3/interval;j++){
   const yaw=live.female.yaw;
   step(live);
   assert.ok(abs(live.female.yaw-yaw)<=3*interval);
  }
  const seconds=first.female.pairing?.seconds??0;
  near(seconds,live.female.pairing?.seconds??0);
  if(wave>.5){assert.equal(seconds,0);continue;}
  times.push(seconds);
  near(first.male.yaw,live.male.yaw,.015);
  near(first.female.yaw,live.female.yaw,.015);
  near(gap(...first.group),gap(...live.group),.002);
 }
 assert.ok(times.some(t=>t>0&&t<3));
});

test('turning away, separation, a hand or a different visitor breaks a continuous pause',()=>{
 for(const reason of ['turn','separate','lift','switch','barrier']){
  const ctx=approach(0,.09),{female,male,group,land}=ctx;
  for(let i=0;i<3/interval;i++)step(ctx);
  assert.ok(female.pairing.seconds>.5);
  const saved=structuredClone(group);
  for(const pixels of [8,72,420,18])for(const a of group){
   drawHorseshoe(a,land,pixels,[],(_, ...args)=>{
    assert.ok(args.every(Number.isFinite));return {};
   },1);
  }
  assert.deepEqual(group,saved);
  if(reason==='turn')male.yaw+=Math.PI;
  if(reason==='separate')male.x-=.3;
  if(reason==='lift'){
   male.carried=true;
   suspendWalker(male,interval,land,.3);
   assert.equal(male.walk.contacts,0);
  }
  if(reason==='switch')group[0]={...male,id:77};
  if(reason==='barrier')setBarriers(land,null,{version:1,islands:[{packets:[
   {position:{x:(female.x+male.x)/2,y:.035,z:(female.z+male.z)/2},radius:.06}]}]});
  step(ctx);
  assert.ok((female.pairing?.seconds??0)<=interval,reason);
  if(reason==='switch')assert.equal(female.pairing.id,77);
  assert.equal(ctx.ecology.benthicBrood.clutches.length,0);
 }
});

test('the June guide pair resumes its pause with the same partner after a save',()=>{
 const seed=733,land=new Wetland(seed,{...DEFAULT_COASTAL_CLIMATE,dayOfYear:155,solarHour:6.32},null,1,initialRunup);
 const c=land.climate,wind={speed:c.prevailingWindSpeed,heading:c.prevailingWindHeading,turbulence:.72};
 const weather=new CoastalWeatherSim(seed,{evolvingClouds:true});
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true,briefSquid:true,shoreGels:true});
 weather.reset(seed,weather.mode,c,wind);
 establishEcology(eco,seed,c,wind,weather);
 land.surfaceWetness=weather.surfaceWetness;
 land.sandMobilityMultiplier=eco.sandMobilityMultiplier();
 const sim=new CoastalFaunaSim(seed);
 Object.assign(sim,{smallBedWildlife:true,articulatedWorms:true,articulatedBirds:true,marineCarrion:true,
  subtidalLife:true,spectralWildlife:true,sketchWildlife:true,habitatTravel:true,ecology:eco});
 sim.spawnSector(4,land,'bay');
 const adults=()=>sim.agents.filter(a=>a.walk&&a.lifeStage==='adult');
 const facing=()=>adults().find(a=>a.pairing?.seconds>0);
 const attending=a=>adults().find(b=>b.id===a.pairing.id);
 const pose=a=>[a.x,a.y,a.z,a.yaw,a.vx,a.vz,a.walk];
 const before=facing();
 assert.ok(before&&attending(before));
 const pair=structuredClone([pose(before),pose(attending(before))]);
 const elapsed=before.pairing.seconds;
 const clutches=structuredClone(eco.benthicBrood.clutches);
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 const after=facing();
 assert.deepEqual([pose(after),pose(attending(after))],pair);
 assert.equal(after.pairing.seconds,elapsed);
 assert.deepEqual(eco.benthicBrood.clutches,clutches);
 const sea={seaLevel:eco.tide.effectiveDatumM,height:()=>sea.seaLevel,flow:()=>({x:0,z:0})};
 eco.ecoHours+=interval*.08;
 sim.step(interval,land,wind,sea,eco,{islandClock:{wildlifeStride:beachDecisionSteps}});
 near(after.pairing.seconds,elapsed+interval);
 assert.ok(hypot(after.x-pair[0][0],after.z-pair[0][2])<.03);
 near(eco.marineBalance(),0,1e-9);

 // An older save can contain a partly completed dig and loaded front feet.
 // Keep the adults and their existing nests, but begin any new pause afresh.
 const legacy=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 for(const [,sector] of legacy.active)for(const row of sector.rows){
  const saved=row[24];
  if(!saved?.walk)continue;
  if(saved.pairing){delete saved.pairing;saved.dig=1.4;}
  if(row[16]==='M')Object.assign(saved.walk.feet[0],{reaching:true,grasping:true,enclosing:true,curl:1,load:.6});
 }
 const count=adults().length;
 sim.restorePopulation(legacy,land,eco);
 assert.equal(adults().length,count);
 assert.ok(adults().every(a=>!a.dig&&!a.pairing&&a.walk.feet.every(f=>!f.grasping&&!f.load&&!f.reaching)));
 assert.deepEqual(eco.benthicBrood.clutches,clutches);
});
