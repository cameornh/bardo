import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {randomSequence} from '../src/asset-studio/family.js';
import {redBay,yaupon,bayRates,recruitWoodland,windfallSource,exposeFruit} from '../src/asset-studio/woodland-edge.js';
import {plantWindow,growthOnDay} from '../src/asset-studio/coastal-phenology.js';
import {standSongbird,stepMockingbirds} from '../src/asset-studio/mockingbird.js';
import {Wetland,plantedCrowns} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {exampleWorlds} from '../src/asset-studio/example-worlds.js';
import {reedFamily,MAX_WIND_REFERENCE_PARTS} from '../src/asset-studio/reed-stand.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {climber,stemGrip} from '../src/asset-studio/bank-grazing.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {heldMass} from '../src/asset-studio/sound-work.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {habitatPlanting} from '../src/asset-studio/wildlife-habitat.js';
import {consumePrey,updateAgentAI,surveyFiddler} from '../src/asset-studio/coastal-ai.js';
import {advanceGaze,notice} from '../src/asset-studio/animal-attention.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {checkpointPose} from '../src/asset-studio/wildlife-travel.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';

const seed=2187,dt=1/60,copy=o=>JSON.parse(JSON.stringify(o));
const near=(x,y=0,e=1e-9)=>assert.ok(Math.abs(x-y)<e,x+' ≠ '+y);
const soil={depthToWater:1,elevation:1.4,salinity:.07,saltSpray:.07,moisture:.24,slope:.04,
 organicMatter:.60,shoreDistance:106,duneCover:1,sandMobility:.03,rosemaryInhibition:0,
 slopeX:0,slopeZ:0,windDirX:1,windDirZ:0,windExposure:.3};
function woodland(e,width=800,count=1){
 const land={seed,shoreDistance:()=>106,environment:()=>e},out=[];
 for(let i=0;i<count;i++)for(let j=0;j<count;j++)recruitWoodland(land,i,j,width,out,[0,null,2],redBay);
 return out;
}
const mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
const sd=v=>Math.sqrt(mean(v.map(x=>x*x))-mean(v)**2);

test('red bay occupancy and age spread match independent turnover on two soils',t=>{
 const rng=randomSequence(17);
 for(const saltSpray of [.07,.31]){
  const e={...soil,saltSpray},trees=woodland(e),{arrival,loss}=bayRates(e);
  const ages=trees.map(p=>p.age),control=[];
  for(let i=0;i<10000;i++){
   let time=0;
   while((time-=Math.log1p(-rng())/arrival)<400){
    const born=time;
    time-=Math.log1p(-rng())/loss;
    if(time>=400)control.push(400-born);
   }
  }
  t.diagnostic(JSON.stringify({saltSpray,initial:[ages.length,mean(ages),sd(ages)],control:[control.length,mean(control),sd(control)]}));
  near(ages.length/10000,control.length/10000,.018);
  near(mean(ages)*loss,mean(control)*loss,.08);
  near(sd(ages)*loss,sd(control)*loss,.11);
  assert.ok(mean(trees.filter(p=>p.age<7).map(p=>p.size))<mean(trees.filter(p=>p.age>20).map(p=>p.size)));
 }
 for(const change of [{depthToWater:0},{salinity:.51},{saltSpray:.58},{organicMatter:0},{sandMobility:.5},{duneCover:0}]){
  assert.equal(woodland({...soil,...change},80).length,0);
 }
});

test('crowns shade neighbours across tile edges and fruit needs a surviving branch in season',()=>{
 const order=(a,b)=>a.id.localeCompare(b.id);
 const trees=woodland(soil,160).sort(order);
 assert.deepEqual(trees,woodland(soil,16,10).sort(order));
 assert.ok(trees.some(p=>!p.adult&&p.variant===2&&!windfallSource(p,5)));
 const p=trees.find(p=>p.adult&&p.light<.92&&p.size>.8);
 const drop=()=>windfallSource(p,33);
 assert.ok(drop().interval>windfallSource({...p,light:1},33).interval);
 const low={...p,id:'holly',speciesId:yaupon.id,size:.7,light:1};
 const open=windfallSource(low,1);
 recruitWoodland({seed,shoreDistance:()=>106,environment:()=>soil},0,0,160,[low],[0,null,2],redBay);
 assert.ok(low.light<.7&&windfallSource(low,1).interval>open.interval);
 const field={land:{height:()=>1,climate:{dayOfYear:268}},bioHours:0,seaLevel:0};
 const current=()=>({...drop(),offset:.04});
 const plot=current(),fruit=exposeFruit(plot,field);
 assert.ok(fruit.fell<0&&fruit.radius>=.004&&fruit.radius<.005);
 assert.deepEqual(exposeFruit(copy(plot),field),fruit);
 assert.equal(exposeFruit(current(),{...field,seaLevel:2}),undefined);
 const parked=new Map([[p.id,{saved:new Map([0,1,2].map(i=>['stem-'+i,{sawn:true}]))}]]);
 assert.equal(exposeFruit(current(),{...field,marshStand:{parked}}),undefined);
 field.land.climate.dayOfYear=112;
 assert.equal(exposeFruit(current(),field),undefined);
 const growth=name=>growthOnDay(plantWindow(redBay.id,name),112,p.x,p.z);
 assert.ok(growth('bloom-3')>.9&&!growth('fruit-ripe-3'));
});

const library=exampleWorlds.find(w=>w.id==='wetland').create(null,seed,{live:true});
const assets=reedFamily(library,true);
function coast(){
 const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:78};
 const land=new Wetland(seed,climate,null,1,initialRunup);
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,climate);
 return Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,marshAssets:assets});
}

test('natural woodland supplies finite berries to the same mockingbirds that hunt insects',()=>{
 const sim=coast(),{land,ecology}=sim;
 const trees=assets.filter(a=>a.speciesId===redBay.id);
 assert.equal(trees.length,2);
 assert.ok(assets.reduce((n,a)=>n+a.parts.length,0)<=MAX_WIND_REFERENCE_PARTS);
 for(const a of trees){
  const marks=a.parts.flatMap(p=>p.marks);
  assert.equal(marks.some(m=>m.id.startsWith('fruit-ripe-')),!a.id.endsWith('-young'));
 }
 const seen=new Map();
 sim.marshCrowns=(x,z)=>{
  const key=x+'/'+z;
  if(!seen.has(key))seen.set(key,plantedCrowns(land,x,z,assets,[]));
  return seen.get(key);
 };
 sim.spawnSector(1,land,'gulf');
 const rec=sim.sectorRecords.get('gulf:1');
 const plot=rec.windfalls.find(p=>p.speciesId===redBay.id);
 assert.ok(plot&&[...seen.values()].flat().some(p=>p.id===plot.tree&&p.adult));
 const field={land:{height:()=>0,climate:{...land.climate,dayOfYear:268,solarHour:12}},
  ecology,seaLevel:-1,bioHours:0,time:0,windSpeed:1,sector:{windfalls:[plot]}};
 plot.offset=.06;delete plot.cycle;
 const berry=exposeFruit(plot,field);
 const bird=structuredClone(rec.mockingbirds[0]);
 const x=berry.x-.26,z=berry.z-.145;
 Object.assign(bird,{x,z,y:0,homeX:x,homeZ:z,yaw:0,bed:0,bedY:0,vx:0,vy:0,vz:0,branch:null,
  headYaw:0,airborne:false,gazeWeight:0,attention:null,present:true});
 standSongbird(bird,field.land);
 const rival={...structuredClone(bird),id:'visitor'};
 for(let i=0;i<95;i++){
  field.time+=dt;field.bioHours+=.08*dt;
  stepMockingbirds([bird,rival],dt,field);
 }
 assert.ok(berry.eaten&&!berry.exposed);
 near((bird.fruitKg??0)+(rival.fruitKg??0),4*Math.PI/3*790*berry.radius**3);
 assert.equal(exposeFruit(copy(plot),field),undefined);
});

const bank='bay:0';
const resident=sim=>sim.agents.find(a=>a.speciesId===climber&&a.lifeStage==='adult');
function marsh(){
 const sim=coast(),{land,ecology}=sim;
 sim.spawnSector(0,land,'bay');
 const a=resident(sim),stem=a.forageStem,bed=land.height(stem.x,stem.z);
 const ctx={land,ecology,seaLevel:-.1,time:0,elapsedHours:.001,windSpd:0,windX:0,windZ:0,
  waterHeightAtFn:()=>ctx.seaLevel};
 function run(n){
  for(let i=0;i<n;i++){
   const before=a.yaw;
   ctx.time+=dt;a.phase+=6.5*dt;
   updateAgentAI(a,dt,ctx);
   assert.ok(Math.cos(a.yaw-before)>.98);
  }
 }
 return {a,stem,bed,ctx,sim,run};
}
test('the rising tide transfers weight to opposing planted feet and the ebb restores feeding',()=>{
 const {a,stem,bed,ctx,run}=marsh();
 const stock=()=>ctx.ecology.foodAt('swaleFloraVigor',bank);
 const opening=stock();
 assert.ok(!a.climbAngle&&a.attention.id===stem.id);
 run(110);
 const grazed=stock();
 assert.ok(grazed<opening);
 ctx.seaLevel=bed+.23;
 run(110);
 assert.equal(a.attention.kind,'shelter');
 assert.ok(a.climbAngle>1.5&&a.y>bed+2*a.width&&a.y<ctx.seaLevel);
 const prev=copy(a.crabRig.legs);
 run(1);
 let planted=0;
 for(const [i,leg] of a.crabRig.legs.entries()){
  near(Math.hypot(leg.hipX-leg.kneeX,leg.hipY-leg.kneeY,leg.hipZ-leg.kneeZ),leg.L1);
  near(Math.hypot(leg.footX-leg.kneeX,leg.footY-leg.kneeY,leg.footZ-leg.kneeZ),leg.L2);
  if(leg.inSwing||prev[i].inSwing)continue;
  for(const k of ['footX','footY','footZ'])near(leg[k],prev[i][k]);
  planted++;
 }
 assert.ok(planted>=3&&stemGrip(a,stem,bed)>=1);
 run(530);
 near(a.y,ctx.seaLevel+2.5*a.width,.001);
 near(stock(),grazed);
 const top=a.y;
 run(110);
 near(a.y,top,.0001);
 ctx.seaLevel=-.1;
 run(110);
 assert.ok(a.y<top&&a.y>bed+.10&&stemGrip(a,stem,bed)>=1);
 assert.ok(a.vy<0&&-a.vy<=a.walkCruise+1e-9);
 run(650);
 assert.ok(!a.climbAngle&&a.y<bed+a.width&&stock()<grazed);
 near(ctx.ecology.shoreCrabBalance('fiddlerCrabs'));
});

test('no contact across a gap, no support after cutting or burial, no gain in height beyond the stem',()=>{
 const {a,stem,bed,ctx,run}=marsh();
 const {dx,dz,height}=stem;
 stem.height=.13;
 stem.dx=-dz*.13/height;stem.dz=dx*.13/height;
 ctx.seaLevel=bed+.23;
 run(380);
 assert.ok(a.y>bed+.09&&a.y<bed+stem.height&&a.y<ctx.seaLevel);
 assert.ok(stemGrip(a,stem,bed)>1);
 const side=copy(a);
 for(const leg of side.crabRig.legs)if(leg.side===1)leg.inSwing=true;
 near(stemGrip(side,stem,bed));
 near(stemGrip(a,{...stem,x:stem.x+.3},bed));
 const top=a.y;
 ctx.marshStand={parked:new Map([[stem.id,{saved:new Map([['base-0',{sawn:true}]])}]])};
 run(1);
 assert.ok(a.vy<0&&a.y<top&&a.y>bed+.09);
 run(240);
 assert.ok(!a.climbAngle&&a.y<bed+.04&&a.alertStage!==3);
 ctx.marshStand=null;
 ctx.ecology.cycles.swaleFloraVigor=.15;
 run(560);
 assert.ok(!a.climbAngle);
});

test('a flooded first load and continued stepping use the same rising-water posture',t=>{
 const {a,stem,bed,ctx,run}=marsh();
 const sample=copy(a),history=[];
 const {land,ecology}=ctx;
 for(const depth of [.06,.18,.31]){
  ctx.seaLevel=bed+depth;
  const b=copy(sample);
  surveyFiddler(b,land,ecology,0,ctx.seaLevel);
  assert.ok(stemGrip(b,stem,bed)>1);
  const start=b.y;
  surveyFiddler(b,land,ecology,60,ctx.seaLevel,null,60);
  run(900);
  near(b.y,start,.0001);
  near(a.y,start,.001);
  history.push([depth,start-bed,a.y-bed]);
 }
 t.diagnostic('Water depth, initial and continued elevation in metres '+JSON.stringify(history));
});

test('detail, attention, saving and a return visit preserve one climbing body',()=>{
 const {a,stem,bed,sim,ctx,run}=marsh();
 ctx.seaLevel=bed+.12;
 run(160);
 const key=a.slot;
 const cam=smallWildlifeView(sim,ctx.land,climber,new Vector3(a.x,a.y,a.z));
 assert.equal(cam.subject,a);
 const subset={agents:[a],land:sim.land,sectorRecords:new Map()};
 const draw=point=>collectFaunaEllipsoids(subset,point,68,[],null,null,1,820);
 const pose=copy(checkpointPose(a));
 const close=draw(new Vector3(...cam.position)),far=draw(new Vector3(a.x,a.y+9,a.z));
 assert.ok(close.length>far.length&&far.length>0);
 assert.ok(close.every(v=>Number.isFinite(v.cx+v.cy+v.cz)));
 near(Math.abs(close[0].sy),a.len*a.sizeScale*.5);
 assert.deepEqual(copy(checkpointPose(a)),pose);
 const gaze=a.gazeYaw,head=a.yaw;
 notice(a,'predator','threat',a.x-Math.sin(head),a.y,a.z+Math.cos(head),1,ctx.time);
 advanceGaze(a,dt,ctx.time);
 assert.ok(a.gazeYaw>gaze);
 near(a.yaw,head);
 const saved=copy(checkpointPose(a));
 sim.restorePopulation(copy(sim.populationSnapshot()),ctx.land,ctx.ecology);
 assert.deepEqual(copy(checkpointPose(resident(sim))),saved);
 function visit(seconds){
  archiveSector(sim,bank);
  sim.loadedSectors.delete(bank);sim.sectorRecords.delete(bank);
  sim.agents=sim.agents.filter(a=>a.sectorKey!==bank);
  sim.time+=seconds;
  sim.spawnSector(0,ctx.land,'bay');
  const next=resident(sim);
  assert.equal(next.slot,key);
  assert.equal(next.forageStem.id,stem.id);
  return next;
 }
 const same=visit(0);
 assert.deepEqual(copy(checkpointPose(same)),saved);
 sim.swaleLevel=ctx.seaLevel/same.tideFactor;
 const before=copy(ctx.ecology.shoreCrabBudgets.fiddlerCrabs);
 const later=visit(12);
 assert.ok(later.y>ctx.seaLevel&&stemGrip(later,stem,bed)>1);
 assert.deepEqual(copy(ctx.ecology.shoreCrabBudgets.fiddlerCrabs),before);
});

test('a climbing crab clears the reach of a blue crab until overtopped',()=>{
 const {a,ctx,bed,run}=marsh();
 ctx.seaLevel=bed+.10;
 run(430);
 const e=ctx.ecology;
 e.tide.effectiveDatumM=ctx.seaLevel;
 const strike=()=>consumePrey({guild:'swimmingCrabs',speciesId:'blue-crab',x:a.x,y:ctx.seaLevel,z:a.z,energy:.4},a,.25,ctx);
 assert.equal(strike(),false);
 ctx.seaLevel=e.tide.effectiveDatumM=a.y+.01;
 assert.ok(strike());
 near(e.shoreCrabBalance('fiddlerCrabs'));
 near(e.swimmingCrabBalance());
});

test('a live grab interrupts a climb and release away from the stem leads to an unsupported fall',()=>{
 const {a,stem,bed,run,ctx,sim}=marsh();
 ctx.seaLevel=bed+.1;
 run(320);
 assert.ok(stemGrip(a,stem,bed)>1);
 sim.agents=[a];sim.sectorRecords.clear();
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const start=new Vector3(a.x,a.y,a.z),end=start.clone().add(new Vector3(.32,.31,0));
 assert.equal(fauna.beginGrab(start,.032),1);
 const grip={mass:heldMass(null,null,{fauna},1000)},release=struggle(grip,fauna.hand);
 for(let n=1;n<=25;n++){
  grip.struggle(new Vector3(25,9.81,0),{velocity:new Vector3()},dt);
  fauna.moveGrab(start.clone().lerp(end,n/25));
 }
 assert.ok(a.carried&&!a.climbAngle&&a.y>bed+.28);
 near(stemGrip(a,stem,bed));
 release();fauna.endGrab();
 assert.ok(!a.carried&&a.releaseAlarm&&a.handMemory);
 ctx.seaLevel=bed-.12;
 const height=a.y;
 run(2);
 assert.ok(a.y<height&&a.y>bed+.22);
 run(65);
 near(stemGrip(a,stem,bed));
 assert.ok(a.y<ctx.land.height(a.x,a.z)+.06);
});

test('the worker and local solver agree as a support breaks during a climb',()=>{
 const {a,bed,stem,ctx,sim,run}=marsh();
 ctx.seaLevel=bed+.12;
 run(185);
 const {land,ecology:eco}=ctx,climate=land.climate;
 const state=structuredClone(new WildlifeState().encode({sim,eco}));
 const props=structuredClone(habitatPlanting({land,fauna:{sim},props:{}}));
 const worker=new DecisionWorld({seed,climate,state,props,coastVersion:1,barrierRunup:initialRunup});
 const wind={speed:climate.prevailingWindSpeed,heading:climate.prevailingWindHeading};
 const tick={dt,barrierRunup:land.barrierRunup,wind,climate,canopy:1,perches:[],edits:[],broken:[stem.id],bodies:[],player:null};
 const stand={parked:new Map([[stem.id,{saved:new Map([['base-0',{jointBroken:true}]])}]])};
 const y=a.y;
 for(let i=0;i<5;i++){
  eco.setCanopyState(1);eco.advanceRealSeconds(dt,climate,wind);
  sim.stimuli.setPlayer(null,dt);
  sim.step(dt,land,wind,null,eco,{stand,islandClock:{}});
  worker.step(tick);
  const remote=resident(worker.root.sim);
  assert.ok(a.emerged&&remote.emerged);
  assert.equal(a.id,remote.id);
  for(const k of ['x','y','z','yaw','vy','climbAngle'])near(a[k],remote[k]);
  near(a.crabRig.legs[0].footY,remote.crabRig.legs[0].footY);
 }
 assert.ok(a.y<y);
});
