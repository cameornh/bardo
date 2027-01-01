import assert from 'node:assert/strict';
import test from 'node:test';
import {fishingOrder,fishPass,startFisher} from '../src/asset-studio/surface-fishers.js';
import {fishers,fishingBill,bladeContact,billResistance} from '../src/asset-studio/fishing-bill.js';
import {beginBird,finishBird,initBird,sampleBird} from '../src/asset-studio/shorebird-motion.js';
import {advanceGaze} from '../src/asset-studio/animal-attention.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {consumePrey} from '../src/asset-studio/coastal-ai.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {baitTransferError,baitfishBalance} from '../src/asset-studio/coastal-baitfish.js';
import {checkpointPose,restoreCheckpointPose} from '../src/asset-studio/wildlife-travel.js';
import {relocateResident} from '../src/asset-studio/coastal-food.js';
import {feedWaders} from '../src/asset-studio/coastal-waders.js';
import {birdYield,guanoShare} from '../src/asset-studio/coastal-seabirds.js';
import {regionalSample,establishEcology} from '../src/asset-studio/island-shore/ecology-history.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';

const {leastTerns:tern,blackSkimmers:skimmer}=fishers;
const save=o=>JSON.parse(JSON.stringify(o));
const close=(a,b=0,err=1e-10)=>assert.ok(Math.abs(a-b)<err,a+' vs '+b);
const live={barrierWildlife:true,naturalOrigins:true,briefSquid:true};
function stocks(a,ctx){
 const e=ctx.ecology=new CoastalEcologySim(live);
 e.reset(2187,{...DEFAULT_COASTAL_CLIMATE,dayOfYear:175,solarHour:ctx.land.climate.solarHour});
 e.tide.effectiveDatumM=0;
 a.foodSector='gulf:0';
 return e;
}

function shore(day){
 const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:day,solarHour:12};
 const land=new Wetland(2187,climate,null,1,initialRunup);
 const e=new CoastalEcologySim(live);
 e.reset(2187,climate);
 const create=()=>Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,articulatedBirds:true,ecology:e,land});
 return {land,e,create};
}

function trial(b,hour=12,phase=0){
 const sk=b===fishers.blackSkimmers,L=sk?.45:.22;
 const land={height:(x,z)=>z>7?.24:-.37,climate:{solarHour:hour}};
 const a={x:0,y:sk?.081:1.52,z:4,vx:sk?5.8:0,vy:0,vz:0,yaw:0,len:L,width:b.width*L,height:b.bodyHeight*L,wingSpan:L*b.span,
  sizeScale:1,speciesId:b.id,guild:b.guild,energy:.55,satiation:.24,stamina:.82,phase:1,homeX:0,homeZ:0,bankX:0,bankZ:8,airborne:true,
  patrol:{yaw:0,phase,reach:14,sign:1},bedY:-.37};
 const ctx={land,time:0,seaLevel:0,forageFish:[]};
 createBipedRig(a,land);initBird(a);startFisher(a,land,0,0);
 function step(dt=1/30){
  ctx.time+=dt;beginBird(a);const order=fishingOrder(a,ctx);
  a.bipedRig.intent.order=order;advanceGaze(a,dt,ctx.time);finishBird(a,dt,ctx);
  if(order.fishing)fishPass(a,ctx,consumePrey);
 }
 const addFish=(x,y,z)=>{
  const p={id:5,guild:'baitfish',speciesId:'baitfish',emerged:true,visibility:1,alive:true,width:.011,height:.015,len:.062,sizeScale:1,x,y,z,bedY:-.37,foodSector:'gulf:0'};
  ctx.forageFish.push(p);return p;
 };
 return {a,ctx,step,addFish};
}

for(const bird of [tern,skimmer])test(bird.commonName+' catches once at bill contact and debits just the feeding patch',()=>{
 const {a,ctx,addFish,step}=trial(bird,bird===tern?12:0);
 const e=stocks(a,ctx),before=e.foodAt('baitfish','gulf:0'),adjacent=e.foodAt('baitfish','gulf:1');
 const {tip,upper}=fishingBill(a);
 const p=bird===tern?addFish(a.x+1.68,-.068,a.z+.14):addFish(tip.x+.085,-.026,tip.z);
 assert.equal(consumePrey(a,p,.18,ctx),false);
 const states=new Set(),openingX=p.x;
 p.vx=bird===tern?.35:0;
 for(let i=0;i<320&&p.alive;i++){
  p.x+=p.vx/30;
  const yaw=a.yaw;
  step();states.add(a.state);
  assert.ok(Math.abs(Math.sin(a.yaw-yaw))<.32);
  if(p.alive)close(e.foodAt('baitfish','gulf:0'),before);
 }
 assert.equal(p.alive,false);
 assert.equal(a.captures,1);
 if(bird===tern){
  assert.ok(p.x-openingX>1);
  assert.ok(states.has('hovering')&&states.has('plunging')&&states.has('swallowing'));
 }else{
  assert.ok(tip.y<0&&upper.y>0);
  close(ctx.time,1/30);
  // Neither endpoint touches. Only the moving blade can intercept this fish.
  assert.ok(fishingBill(a).tip.x>p.x+.04);
  const end=save(a);
  end.bipedRig.motion.previous=null;
  assert.ok(!bladeContact(end,{...p,alive:true},ctx));
 }
 assert.equal(consumePrey(a,p,.18,ctx),false);
 const taken=before-e.foodAt('baitfish',a.foodSector);
 assert.ok(taken>0);
 close(e.foodAt('baitfish','gulf:1'),adjacent);
 const copy=new CoastalEcologySim(live);
 copy.restore(save(e.snapshot()));
 for(const coast of [e,copy]){
  close(coast.foodAt('baitfish',a.foodSector),before-taken);
  close(baitTransferError(coast));
  for(const n of Object.values(baitfishBalance(coast)))close(n);
  for(const n of Object.values(coast.seabirdBalance(a.guild)))close(n);
 }
});

test('a tern loses sight in darkness, behind a barrier, in muddy water and below the feeding layer',()=>{
 for(const mode of ['day','night','turbid','deep','blocked','gone']){
  const {a,ctx,addFish,step}=trial(tern,mode==='night'?0:12);
  const p=addFish(a.x+1.68,mode==='deep'?-.24:-.068,a.z+.14);
  if(mode==='gone')p.emerged=false;
  if(mode==='turbid')ctx.ecology={cycles:{waterTurbidity:1}};
  if(mode==='blocked'){
   const eye=fishingBill(a).eye;
   const position={x:(p.x+eye.x)/2,y:(p.y+eye.y)/2,z:(p.z+eye.z)/2};
   setBarriers(ctx.land,null,{version:1,islands:[{packets:[{radius:.25,position}]}]});
  }
  step();
  assert.equal(a.attention?.kind==='prey',mode==='day',mode);
  assert.ok(p.alive);
 }
});

test('a skimmer does not steer toward fish and misses deep, oversized, concealed and off-axis prey',()=>{
 const control=trial(skimmer,0);control.step();
 for(const mode of ['deep','wide','hidden','beside']){
  const {a,ctx,addFish,step}=trial(skimmer,0);
  const {tip}=fishingBill(a);
  const p=addFish(tip.x+.085,mode==='deep'?-.14:-.026,tip.z+(mode==='beside'?.07:0));
  if(mode==='wide')p.width=.082;
  if(mode==='hidden')p.visibility=0;
  step();
  assert.ok(p.alive,mode);
  assert.equal(a.attention?.kind==='prey',false);
  for(const k of ['x','y','z','yaw','speed'])close(a[k],control.a[k]);
  assert.equal(consumePrey(a,p,.18,ctx),false);
 }
});

test('bill drag opposes relative flow, returns momentum to the water and vanishes clear of it',()=>{
 const {a,ctx}=trial(skimmer);
 const {mass}=a.bipedRig.motion;
 for(const current of [0,8]){
  const cell={mass:.5,u:current,v:.2,w:-.1,jx:0,jy:0,jz:0};
  ctx.exchange={point:()=>cell};
  const old={...a};
  const change=billResistance(a,ctx,.02);
  assert.ok(change.dx*(current-old.vx)>0);
  for(const k of ['x','y','z'])close(cell['j'+k],-mass*(a['v'+k]-old['v'+k]));
 }
 ctx.seaLevel=-.17;
 assert.equal(billResistance(a,ctx,.02),undefined);
});

for(const bird of [tern,skimmer])test(bird.commonName+' banks away, retains its articulated pose and settles on land',()=>{
 const {a,ctx,step}=trial(bird);
 const y=a.y,yaw=a.yaw,prev=fishingBill(a);
 ctx.stimuli={senseThreat:()=>({threat:.7,threatX:a.x+2,threatY:1,threatZ:a.z+1})};
 step();
 assert.equal(a.state,'flushing');
 assert.ok(Math.abs(a.yaw-yaw)<.12);
 const tip=fishingBill(sampleBird(a,1)).tip;
 for(const k of ['x','y','z'])close(tip[k],prev.tip[k]);
 for(let i=0;i<40;i++)step();
 assert.ok(a.y>y+.75&&a.vx<0);
 const before=save(checkpointPose(a));
 const copy=trial(bird).a;
 restoreCheckpointPose({land:ctx.land},copy,save(before));
 assert.deepEqual(fishingBill(copy).tip,fishingBill(a).tip);
 for(const lag of [0,.25,.5,1]){
  const sample=sampleBird(a,lag);
  assert.deepEqual(sample.bipedRig.motion.tail,sampleBird(copy,lag).bipedRig.motion.tail);
 }
 assert.deepEqual(save(checkpointPose(a)),before);
 delete ctx.stimuli;
 a.satiation=.95;
 for(let i=0;i<360;i++)step();
 assert.equal(a.state,'roosting');
 assert.ok(!a.airborne&&a.bipedRig.supportCount===2);
 a.satiation=.27;
 for(let i=0;i<60;i++)step();
 assert.ok(a.airborne&&a.bipedRig.spread>.9);
});

// Keep the shoreline, daylight and prey field fixed while comparing
// a first visit with the same search phase after three circuits.
for(const bird of [tern,skimmer])test(bird.commonName+' opening flight agrees with established patrols on calm water',()=>{
 const n=Math.round(30*14*6*Math.PI/bird.cruise);
 const rows=[];
 for(const phase of [0,.8,1.5,2,2.5,3.25,4.5,5.8]){
  const {a,step}=trial(bird,12,phase);
  const fresh=trial(bird,12,phase+n/30*bird.cruise/14).a;
  for(let i=0;i<n;i++)step();
  close(a.x,fresh.x,.05);close(a.z,fresh.z,.05);
  close(a.speed,fresh.speed,.15);close(a.y,fresh.y,.09);
  rows.push([fresh,a]);
 }
 const mean=f=>rows.reduce((s,r)=>s+f(r),0)/rows.length;
 const cov=(i,k,j)=>mean(r=>r[i][k]*r[i][j])-mean(r=>r[i][k])*mean(r=>r[i][j]);
 assert.ok(cov(0,'speed','speed')>1);
 close(cov(0,'speed','speed'),cov(1,'speed','speed'),.18);
 close(cov(0,'speed','y'),cov(1,'speed','y'),.06);
});

test('summer visitors and winter vacancies survive travel without paying twice for birds or food',()=>{
 for(const day of [11,175]){
  const {land,e,create}=shore(day),sim=create();
  const before=structuredClone(e.seabirdBudgets);
  const slots=[-4,1],birds=s=>s.agents.filter(a=>fishers[a.guild]&&a.emerged).sort((a,b)=>a.rank-b.rank);
  for(const slot of slots)sim.spawnSector(slot,land);
  sim.syncCalendar(land);
  const census=s=>birds(s).map(a=>[a.guild,a.rank,a.sex,a.age,a.energy,a.satiation]);
  const poses=s=>birds(s).map(a=>[a.speciesId,a.x,a.y,a.z,a.yaw,a.bipedRig.gape,a.bipedRig.spread]);
  assert.equal(birds(sim).some(a=>a.guild===tern.guild),day===175);
  assert.ok(birds(sim).some(a=>a.guild===skimmer.guild));
  const copy=create();
  copy.restorePopulation(save(sim.populationSnapshot()),land,e);
  assert.deepEqual(poses(copy),poses(sim));
  assert.deepEqual(census(copy),census(sim));
  for(const slot of slots){
   const key='gulf:'+slot;
   archiveSector(sim,key);sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);
   sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
  }
  sim.time+=5;
  for(const slot of slots)sim.spawnSector(slot,land);
  sim.syncCalendar(land);
  assert.deepEqual(census(sim),census(copy));
  assert.notDeepEqual(poses(sim),poses(copy));
  assert.ok(birds(sim).every(a=>a.airborne&&a.bipedRig.spread>.9&&Number.isFinite(a.vx+a.vy+a.vz)));
  assert.deepEqual(e.seabirdBudgets,before);
  const sea={seaLevel:e.tide.effectiveDatumM,height:()=>e.tide.effectiveDatumM};
  const returning=birds(sim).map(a=>({a,x:a.x,z:a.z}));
  sim.step(1/30,land,{x:0,z:0,speed:0},sea,e);
  for(const {a,x,z} of returning){
   const distance=Math.hypot(a.x-x,a.z-z);
   assert.ok(a.emerged&&distance>.001&&distance<.27);
  }
 }
});

test('regional fishing uses daylight and clarity only for sight, with no feeding over dry sand',()=>{
 const {a,ctx}=trial(tern);
 const e=stocks(a,ctx);
 function take(bird,{hour=12,haze=0,sea=0}={}){
  const f=e.forcing({...DEFAULT_COASTAL_CLIMATE,dayOfYear:175,solarHour:hour});
  f.tide.effectiveDatumM=sea;
  e.cycles.waterTurbidity=haze;
  const open=e.guilds.baitfish;
  feedWaders(e,bird.guild,.5,f,birdYield,guanoShare(f.avianRoostBoost));
  close(baitTransferError(e));
  return open-e.guilds.baitfish;
 }
 close(take(tern,{hour:0}));
 const clear=take(tern),murky=take(tern,{haze:.8});
 assert.ok(murky>0&&murky<.4*clear);
 const dark=take(skimmer,{hour:0,haze:.85});
 assert.ok(dark>0);close(take(skimmer)/dark,1,.005);
 for(const bird of [tern,skimmer])close(take(bird,{sea:-.72}));
});

test('a depleted local school prevents a catch even on blade contact',()=>{
 const {a,ctx,step,addFish}=trial(skimmer,0);
 const e=stocks(a,ctx),source='baitfish',key=a.foodSector;
 const {tip}=fishingBill(a);
 const p=addFish(tip.x+.085,-.026,tip.z);
 const adjacent=e.foodAt(source,'gulf:1');
 assert.ok(relocateResident(e,source,key,'gulf:1',1)>0);
 close(e.foodAt(source,key),.02);
 assert.ok(e.foodAt(source,'gulf:1')>adjacent);
 step();
 assert.ok(bladeContact(a,p,ctx)&&p.alive);
 assert.ok(!a.captures);
 close(baitTransferError(e));
});

test('a legacy coast inherits missing flyway stocks for its own season without replacing fish or present birds',()=>{
 const e=new CoastalEcologySim({...live,shoreGels:true,sketchWildlife:true});
 const seed=2187,climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:165,solarHour:12};
 establishEcology(e,seed,climate);
 const winter=regionalSample(seed,61).state,summer=regionalSample(seed,211).state;
 close(winter.guilds.leastTerns,.02);
 assert.ok(winter.seabirdBudgets.leastTerns.away>0&&summer.guilds.leastTerns>.02);
 assert.ok(winter.guilds.blackSkimmers>.02&&summer.guilds.blackSkimmers>.02);
 for(const k of Object.keys(fishers)){
  const other=k===tern.guild?skimmer.guild:tern.guild;
  const legacy=save(e.snapshot()),prior=e.priorHistory(seed,legacy.season.day);
  delete legacy.guilds[k];delete legacy.seabirdBudgets[k];delete legacy.baitfishBudget.audit.opening[k];
  e.restore(legacy);
  close(e.guilds[k],prior.guilds[k]);
  close(e.seabirdBudgets[k].away,prior.seabirdBudgets[k].away);
  close(e.guilds.baitfish,legacy.guilds.baitfish);
  assert.deepEqual(e.seabirdBudgets[other],legacy.seabirdBudgets[other]);
  close(baitTransferError(e));
  for(const n of Object.values(e.seabirdBalance(k)))close(n);
 }
});
