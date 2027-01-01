import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {archiveSector} from '../src/asset-studio/coastal-population.js';
import {consumePrey,preyExposure} from '../src/asset-studio/coastal-ai.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';
import {initBird,beginBird,finishBird} from '../src/asset-studio/shorebird-motion.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {waders,flatAccess,localShare,waderRation} from '../src/asset-studio/coastal-waders.js';
import {semipalmated as bird,huntShallows,inWadingRange} from '../src/asset-studio/snowy-egret.js';
import {fliesPerSector,emergeFliers,localEmergence} from '../src/asset-studio/coastal-fliers.js';
import {filmFit,flyMouth,flyPatch,shoreFly,startShoreFly,stepShoreFly} from '../src/asset-studio/shore-fly.js';
import {exposedEdge} from '../src/asset-studio/wrack-edge.js';
import {advanceGaze} from '../src/asset-studio/animal-attention.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {regionalSample,establishEcology} from '../src/asset-studio/island-shore/ecology-history.js';
import {CoastalWeatherSim} from '../src/asset-studio/coastal-weather.js';

const seed=2187,options={barrierWildlife:true,naturalOrigins:true};
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:21,solarHour:10};
const key='gulf:4',prey='beachHoppers',guild=bird.guild,flies=shoreFly.guild;
const copy=a=>JSON.parse(JSON.stringify(a));
const close=(a,b=0)=>assert.ok(Math.abs(a-b)<1e-9,a+' vs '+b);

function region(){
 const e=new CoastalEcologySim(options);
 e.reset(seed,climate);
 return e;
}

test('a migrant tracks a moving hopper on wet sand and must reach it with the posed bill',()=>{
 const land={climate,height:()=>0},eco=region(),len=.176,height=bird.bodyHeight*len;
 const a={x:0,y:bird.legs*len+.38*height,z:0,yaw:0,len,height,width:bird.width*len,wingSpan:len*bird.span,
  color:bird.color,accent:bird.accent,bedY:0,sizeScale:1,guild,speciesId:bird.id,id:27,
  energy:.62,satiation:.16,phase:0,homeX:0,homeZ:0,bankX:0,bankZ:-1,foodSector:key};
 createBipedRig(a,land);
 initBird(a);
 const p={x:.24,y:.006,z:.044,visibility:1,emerged:true,alive:true,id:19,bedY:0,burrowDepth:0,
  speciesId:'beach-hopper',guild:prey,width:.006,height:.008,len:.017,foodSector:key};
 eco.tide.effectiveDatumM=-.04;
 const ctx={land,ecology:eco,seaLevel:-.04,hoppers:[p],time:0};
 assert.ok(inWadingRange(a,p,ctx));
 for(const level of [-.23,.04])assert.ok(!inWadingRange(a,p,{...ctx,seaLevel:level}));
 for(const change of [{state:'burrowed'},{burrowDepth:.003},{y:.035},{falling:true}])
  assert.ok(!inWadingRange(a,{...p,...change},ctx));
 assert.ok(!inWadingRange({...a,airborne:true},p,ctx));
 assert.ok(!consumePrey(a,p,.16,ctx));
 const local=eco.foodAt(prey,key),other=eco.foodAt(prey,'bay:4');
 let watched=0;
 for(let i=0;i<240&&p.alive;i++){
  p.z+=.00008;
  const {tip,radius}=billLandmarks(a),yaw=a.yaw;
  ctx.time+=1/60;
  beginBird(a);
  huntShallows(a,1/60,ctx,false,consumePrey,preyExposure);
  finishBird(a,1/60,ctx);
  advanceGaze(a,1/60,ctx.time);
  if(a.attention?.id===p.id)watched++;
  assert.ok(Math.abs(yaw-a.yaw)<.15);
  if(!p.alive)assert.ok(Math.hypot(p.x-tip.x,p.y-tip.y,p.z-tip.z)<=radius+.5*p.width);
 }
 assert.ok(watched>10&&!p.alive,'tracked '+watched+' ticks, alive '+p.alive);
 assert.ok(eco.foodAt(prey,key)<local);
 close(eco.foodAt(prey,'bay:4'),other);
 close(eco.hopperBalance());close(eco.seabirdBalance(guild).adults);
 assert.ok(!consumePrey(a,p,.16,ctx));
});

test('wet margins on both coasts, a finite flyway and uneaten local prey limit a stopover',()=>{
 const eco=region(),profile=waders[guild];
 close(localShare(guild,170));close(localShare(guild,18),1);
 for(const effectiveDatumM of [-.8,.8])close(flatAccess(profile,{effectiveDatumM}));
 eco.tide.effectiveDatumM=.012;
 for(const k of [key,'bay:4'])assert.ok(waderRation(eco,guild,prey,k)>0);
 close(waderRation(eco,guild,'fiddlerCrabs',key));
 eco.transfer(prey,null,5,0);
 close(waderRation(eco,guild,prey,key));
});

function beach(){
 const land=new Wetland(seed,undefined,null,1,initialRunup);
 Object.assign(land.climate,climate);
 const eco=region();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology:eco,articulatedBirds:true,
  shapedBeachBirds:true,habitatTravel:true,smallBedWildlife:true});
 const open=()=>{sim.spawnSector(4,land,'gulf');sim.syncCalendar(land);};
 open();
 const shore=()=>sim.agents.filter(a=>a.speciesId===shoreFly.id);
 const visitors=()=>sim.agents.filter(a=>a.speciesId===bird.id);
 return {land,eco,sim,shore,visitors,open};
}

test('a damp wrack meal needs a funded fragment, planted feet and a mouth in contact',()=>{
 const {shore,land,eco}=beach(),ctx={land,ecology:eco,seaLevel:0,elapsedHours:.08/60,time:0};
 const a=shore().find(a=>a.buzz.feet.some(Boolean)&&flyPatch(a,ctx)?.r>a.len&&a.satiation<.8);
 assert.ok(a);
 a.foodSector=key;
 const before=eco.foodAt('wrack',key),other=eco.foodAt('wrack','gulf:5');
 const b=eco.flierBudgets[flies];
 const run=n=>{for(let i=0;i<n;i++){
  ctx.time+=1/60;
  stepShoreFly(a,1/60,ctx);
  advanceGaze(a,1/60,ctx.time);
 }};
 run(8);
 const edge=flyPatch(a,ctx),[x,y,z]=flyMouth(a);
 assert.ok(a.buzz.feet.some(Boolean)&&Math.hypot(x-edge.x,z-edge.z)<=edge.r);
 assert.ok(Math.abs(y-edge.y)<=edge.halfHeight+.055*a.len);
 assert.ok(b.observed.wrack>0&&eco.foodAt('wrack',key)<before);
 close(eco.foodAt('wrack','gulf:5'),other);
 close(eco.flierBalance(flies));
 const paid=b.observed.wrack,old=ctx.land;
 ctx.land={...land,height:(x,z)=>land.height(x,z),environment:()=>({moisture:.01})};
 run(12);
 close(b.observed.wrack,paid);
 ctx.land=old;ctx.seaLevel=edge.y+.012;
 run(10);
 close(b.observed.wrack,paid);
 assert.ok(!a.buzz.feet.some(Boolean));
 close(filmFit(1,.6));close(filmFit(0,.6));
 const spent={...a.forage,spent:true};
 assert.ok(!exposedEdge(spent,{...ctx,seaLevel:0},filmFit));
});

test('starting mid-search reproduces flights and supported landings at the same phases',()=>{
 const land={height:()=>0,environment:()=>({moisture:.29}),climate:{solarHour:10}};
 const ctx={land,seaLevel:-.02,time:0,paused:true};
 const forage={wrackSector:key,x:0,z:0,age:.32,edge:{x:.174,z:0,r:.006,id:'sample'}};
 function flight(i,t){
  ctx.time=t;
  const a={speciesId:shoreFly.id,guild:flies,foodSector:key,len:.0032,
   x:0,y:0,z:0,yaw:0,vx:0,vy:0,vz:0,phase:1,satiation:.4,stamina:1,forage,offset:(i+.5)/60};
  startShoreFly(a,ctx,false);
  return a;
 }
 let airborne=0,folded=0,dy=0,dv=0,dx=0;
 for(let i=0;i<60;i++){
  const a=flight(i,0);
  for(let n=1;n<=600;n++){
   ctx.time=n/60;
   stepShoreFly(a,1/60,ctx);
   advanceGaze(a,1/60,ctx.time);
  }
  const b=flight(i,10);
  assert.equal(a.airborne,b.airborne);
  airborne+=Number(a.airborne);
  if(!a.airborne&&a.buzz.amplitude<.01){
   folded++;
   assert.ok(a.buzz.feet.some(p=>p&&p[1]>0),'feet reach the fragment above the sand');
  }
  dy+=Math.abs(a.y-b.y);
  dx+=Math.abs(a.x-b.x);
  dv+=Math.abs(Math.hypot(a.vx,a.vy,a.vz)-Math.hypot(b.vx,b.vy,b.vz));
 }
 assert.ok(airborne>0&&folded>30);
 assert.ok(dy/60<.00005&&dx/60<.0005&&dv/60<.001);
});

test('both families share emergence without double spending or taking each other’s slots',()=>{
 const eco=region();
 const state={credit:1,seen:localEmergence(eco,key,flies)};
 const site=(speciesId,slot)=>({speciesId,slot,len:.003,width:.001,height:.001});
 const a=site('kelp-fly',0),b=site(shoreFly.id,0);
 const colony={sites:[a,b],flies:state,residents:[a],band:'gulf',sectorIdx:4};
 const sim={ecology:eco,bioHours:81};
 eco.guilds[flies]=1;
 emergeFliers(sim,key,colony,flies,'flies');
 assert.equal(colony.residents[1].speciesId,shoreFly.id);
 close(state.credit);
 colony.residents.pop();
 emergeFliers(sim,key,colony,flies,'flies');
 assert.equal(colony.residents.length,1);
 eco.transfer(flies,null,5,0);
 state.credit=2;
 emergeFliers(sim,key,colony,flies,'flies');
 assert.equal(colony.residents.length,1);
});

test('the mixed survey keeps running flight, contact and the same census through handling and travel',()=>{
 const {land,eco,sim,shore,visitors,open}=beach();
 const residents=()=>sim.agents.filter(a=>a.guild===guild||a.guild===flies);
 const roster=()=>residents().map(a=>[a.speciesId,a.slot,a.sex,a.rank,a.age,a.energy,a.satiation]).sort();
 assert.equal(residents().filter(a=>a.guild===flies).length,fliesPerSector);
 const sea={seaLevel:0,height:()=>0};
 const step=()=>sim.step(1/60,land,null,sea,eco);
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 for(let i=0;i<210;i++){
  step();
  if(shore().some(a=>a.emerged&&a.airborne))break;
 }
 const airborne=shore().find(a=>a.emerged&&a.airborne);
 assert.ok(airborne);
 for(const a of [airborne,visitors().find(a=>a.emerged)]){
  assert.ok(a);
  const pan=smallWildlifeView(sim,land,a.speciesId,a);
  assert.equal(pan.subject,a);
  const pose=()=>a.buzz?flyMouth(a):billLandmarks(a);
  const before=pose();
  const scene={land,agents:[a],shapedBeachBirds:true,joinAnimals:true};
  const rows=collectFaunaEllipsoids(scene);
  assert.ok(rows.length);
  if(a.buzz)assert.equal(rows.filter(e=>e.materialId==='fauna-eye-gloss').length,2);
  else assert.equal(rows.filter(e=>e.bird?.name==='eye'&&e.bird.tag[1]===5).length,2);
  collectFaunaEllipsoids(scene,{x:12,y:4,z:19});
  assert.deepEqual(pose(),before);
  const p=new Vector3().copy(a);
  assert.equal(view.beginGrab(p,a.len*.012),1);
  const grip={mass:view.hand[0].mass},release=struggle(grip,view.hand);
  p.y+=.21;
  for(let j=0;j<12;j++){
   grip.struggle(new Vector3(0,9.81,0),{position:p,velocity:new Vector3()},1/60);
   view.moveGrab(p);
  }
  assert.ok(a.carried);
  if(a.buzz)assert.ok(!a.buzz.feet.some(Boolean));
  else assert.equal(a.bipedRig.supportCount,0);
  const {x,z}=a;
  release();view.endGrab();
  assert.ok(!a.carried&&a.releaseAlarm);
  for(let j=0;j<16;j++)step();
  assert.ok(a.airborne&&Math.hypot(x-a.x,z-a.z)>.01,a.speciesId);
 }
 const state=()=>copy([roster(),shore().map(a=>[a.x,a.y,a.z,a.homeX,a.homeZ,a.yaw,a.yawRate,a.buzz,a.attention,a.releaseAlarm]),
  visitors().map(a=>[billLandmarks(a),a.bipedRig.motion.tail.nodes])]);
 const live=state();
 sim.restorePopulation(copy(sim.populationSnapshot()),land,eco);
 assert.deepEqual(state(),live);
 const expected=roster();
 archiveSector(sim,key);
 sim.sectorRecords.delete(key);sim.loadedSectors.delete(key);
 sim.agents=sim.agents.filter(a=>a.sectorKey!==key);
 sim.time+=31;
 open();
 assert.deepEqual(roster(),expected);
 step();
 assert.ok(residents().every(a=>Number.isFinite(a.x+a.y+a.z)));
});

test('old occupied sites and vacancies survive the split, and exhausted fly stock stays empty',()=>{
 const {land,eco,sim,shore,visitors}=beach();
 const saved=copy(sim.populationSnapshot());
 const sector=new Map(saved.active).get(key);
 const oldFlies=sector.rows.filter(row=>row[0]==='kelp-fly');
 assert.ok(oldFlies.length&&shore().length);
 // Before the split the only recorded adult was Coelopa. Empty slots
 // carry no obligation to add adults, even at a good feeding site.
 delete sector.flyRoster;
 delete sector.semipalmatedSurvey;
 sector.rows=sector.rows.filter(row=>row[0]!==shoreFly.id&&row[0]!==bird.id);
 sim.restorePopulation(saved,land,eco);
 assert.equal(shore().length,0);
 assert.ok(visitors().length);
 const retained=sim.agents.filter(a=>a.guild===flies);
 assert.deepEqual(retained.map(a=>[a.slot,a.age,a.energy]),oldFlies.map(row=>[row[1],row[2],row[6]]));
 eco.transfer(flies,null,5,0);
 sim.step(1/60,land,null,{seaLevel:0,height:()=>0},eco);
 assert.ok(retained.every(a=>!a.emerged));
});

test('a pre-migration save receives only the missing seasonal population',()=>{
 const e=new CoastalEcologySim({...options,sketchWildlife:true,briefSquid:true,shoreGels:true});
 const sky=new CoastalWeatherSim(seed);
 sky.reset(seed,'steady',climate);
 establishEcology(e,seed,climate,null,sky);
 const winter=regionalSample(seed,61).state,summer=regionalSample(seed,211).state;
 assert.ok(winter.guilds[guild]>summer.guilds[guild]);
 assert.ok(summer.seabirdBudgets[guild].away>winter.seabirdBudgets[guild].away);
 const snap=copy(e.snapshot()),expected=e.priorHistory(seed,e.season.day);
 delete snap.guilds[guild];delete snap.seabirdBudgets[guild];delete snap.hopperBudget.audit.opening[guild];
 e.restore(snap);
 close(e.guilds[guild],expected.guilds[guild]);
 close(e.seabirdBudgets[guild].away,expected.seabirdBudgets[guild].away);
 close(e.guilds[prey],snap.guilds[prey]);
 close(e.hopperBalance());close(e.seabirdBalance(guild).adults);
 const current=e.snapshot();
 e.restore(copy(current));
 assert.deepEqual(e.seabirdBudgets[guild],current.seabirdBudgets[guild]);
});
