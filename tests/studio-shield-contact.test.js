import test from 'node:test';
import assert from 'node:assert/strict';
import {adultTraits} from '../src/asset-studio/horseshoe-life.js';
import {createWalker,horseshoe,walkBottom,suspendWalker,tailPose} from '../src/asset-studio/benthic-walker.js';
import {claspPoint,walkerPoint,hookCenter,hookRadius} from '../src/asset-studio/shield-geometry.js';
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
const hooks=a=>a.walk.feet.filter(f=>f.grasping);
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

// Only the leading animal requests a nonzero walking speed. The follower
// can move forward only through a physical contact with its neighbour.
function advance({land,group,female,male},speed=0,dt=interval,reach=true){
 const ctx={land,seaLevel:.3,shieldSteps:[]};
 for(const a of group)walkBottom(a,dt,land,.3,a.bedY,a.yaw,a===female?speed:0,undefined,
  horseshoe,false,{steps:ctx.shieldSteps,target:reach&&a===male?female:null});
 finishShields(ctx,dt,group);
 assert.equal(ctx.shieldSteps.length,0);
}
function tow(config,mass=1,reach=true,dt=interval){
 const s=pair(config),{male,female}=s;
 male.densityKgM3=mass*1000;
 for(let i=0;i<.5/dt;i++)advance(s,0,dt,reach);
 const m={...male},f={...female};
 for(let i=0;i<2/dt;i++)advance(s,.043,dt,reach);
 return {...s,pulled:gap(male,m),travel:gap(female,f)};
}

test('the two front legs leave the bed, pull a real load, and lose purchase when overloaded',t=>{
 const config={slope:.078,yaw:.2};
 const s=tow(config),heavy=tow(config,2),free=tow(config,1,false);
 const {male,female}=s;
 for(const p of [s,heavy,tow({yaw:2.36}),tow(config,1,true,.05)]){
  const feet=hooks(p.male);
  assert.equal(feet.length,2);
  assert.ok(p.male.walk.contacts<=8);
  assert.ok(p.pulled>.035);
  near(p.pulled,p.travel,.004);
  for(const f of feet){
   assert.ok(!f.plant&&f.load>=0);
   const q=claspPoint(p.female,f.side),h=walkerPoint(p.male,...hookCenter(f));
   assert.ok(hypot(q.x-h.x,q.y-h.y,q.z-h.z)<hookRadius*p.male.len);
  }
 }
 assert.ok(heavy.travel<s.travel*.9&&s.travel<free.travel);
 assert.ok(free.pulled<.0001);
 female.vx=1.9;
 advance(s);
 const load=male.walk.feet.reduce((sum,f)=>sum+(f.load??0),0);
 assert.ok(load>0&&load<=2*7.6*male.len**2+1e-10);
 assert.equal(hooks(male).length,0);
 advance(s);
 assert.ok(male.walk.feet.every(f=>!f.load&&!f.reaching));
 t.diagnostic(JSON.stringify({metres:[s.travel,heavy.travel,free.travel],peakN:load}));
});

test('a lifted plate, losing interest or picking up the leader frees the wrist',()=>{
 for(const mode of ['hinge','release','hold']){
  const s=tow({}),{male,female}=s;
  if(mode==='hinge')female.walk.hinge=.44;
  if(mode==='hold')female.carried=true;
  advance(s,0,interval,mode!=='release');
  assert.ok(male.walk.feet.every(f=>!f.grasping&&!f.load));
  suspendWalker(male,.05,s.land,.3);
  assert.ok(male.walk.feet.every(f=>!f.reaching&&!f.plant&&!f.curl));
 }
});

test('replaying loaded feet is independent of view detail',()=>{
 const s=tow({slope:.078}),{male,female}=s;
 const saved=JSON.parse(JSON.stringify(s.group));
 const [m,f]=saved;
 for(const pixels of [8,72,420,18])for(const a of s.group){
  drawHorseshoe(a,s.land,pixels,[],(_, ...args)=>{
   assert.ok(args.every(Number.isFinite));return {};
  },1);
 }
 assert.deepEqual(s.group,saved);
 for(let i=0;i<8;i++){
  advance(s,.041);
  advance({group:saved,land:s.land,male:m,female:f},.041);
 }
 assert.deepEqual(m,male);assert.deepEqual(f,female);
});

function approach(i,waveRunupM){
 const s=pair({slope:.078,spacing:.239+i*.006,side:.008*i});
 s.female.yaw=.09*i;s.male.yaw=-.2*i;
 for(const a of s.group)a.walk=createWalker(a);
 const tide={effectiveDatumM:.07,astroTideM:.07,tideRateMPerHr:.01,springNeap:1,waveRunupM};
 const ecology={benthicBrood:{clutches:[]},waterTempC:23,tide,foodAt:()=>1};
 return {...s,time:0,bioHours:0,seaLevel:.07,ecology,nearList:kind=>kind==='spawners'?s.group:[],shieldSteps:[]};
}
test('initial and continued approaches agree on grip, bearing and separation, including a rough tide',()=>{
 const counts=[];
 for(const wave of [.09,.64])for(let i=0;i<6;i++){
  const first=approach(i,wave),live=approach(i,wave);
  visitTide(first,first.group,()=>first.ecology.tide,1.5*.08);
  for(let j=0;j<Math.round(1.5/interval);j++){
   live.time+=interval;live.bioHours+=interval*.08;
   for(const a of live.group)stepBedAnimal(a,interval,live);
   finishShields(live,interval,live.group);
  }
  const n=hooks(first.male).length;
  assert.equal(n,hooks(live.male).length);
  if(wave>.5){assert.equal(n,0);continue;}
  counts.push(n);
  near(first.male.yaw,live.male.yaw,.015);
  near(gap(...first.group),gap(...live.group),.002);
 }
 assert.deepEqual(new Set(counts),new Set([0,1,2]));
});

test('the June field guide pair restores with the same loaded wrists and can continue on the live beach',()=>{
 const seed=733,land=new Wetland(seed,{...DEFAULT_COASTAL_CLIMATE,dayOfYear:155,solarHour:9.8},null,1,initialRunup);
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
 const clasp=()=>adults().find(a=>hooks(a).length===2);
 const attending=a=>adults().find(b=>b.id===a.attention.id);
 const pose=a=>[a.x,a.y,a.z,a.yaw,a.vx,a.vz,a.walk];
 const before=clasp();
 assert.ok(before&&attending(before));
 const pair=structuredClone([pose(before),pose(attending(before))]);
 const clutches=structuredClone(eco.benthicBrood.clutches);
 sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 const after=clasp();
 assert.deepEqual([pose(after),pose(attending(after))],pair);
 assert.deepEqual(eco.benthicBrood.clutches,clutches);
 const sea={seaLevel:eco.tide.effectiveDatumM,height:()=>sea.seaLevel,flow:()=>({x:0,z:0})};
 eco.ecoHours+=interval*.08;
 sim.step(interval,land,wind,sea,eco,{islandClock:{wildlifeStride:beachDecisionSteps}});
 assert.ok(hooks(after).some(f=>f.load>0));
 assert.ok(hypot(after.x-pair[0][0],after.z-pair[0][2])<.03);
 near(eco.marineBalance(),0,1e-9);
});
