import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {urchins,bedById,mealGain,mealInterval} from '../src/asset-studio/coastal-bed-stocks.js';
import {StimulusField} from '../src/asset-studio/coastal-ai.js';
import {exchange} from '../src/asset-studio/coastal-population.js';
import {seedBedAnimals,stepBedAnimal,canSettle} from '../src/asset-studio/coastal-bed-animals.js';
import {walkUrchin,settleUrchin,urchinRation} from '../src/asset-studio/urchins.js';
import {bottomLayer,coverHeight,workingDepth,stirBanks,urchinPlots} from '../src/asset-studio/urchin-bed.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {sampleStride} from '../src/asset-studio/ground-stride.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {packReserves,reserveRates,advanceReserves} from '../src/asset-studio/wildlife-metabolism.js';

const key='gulf:0',wind={speed:2,x:1,z:1};
const point=a=>new Vector3(a.x,a.y,a.z);
const save=x=>JSON.parse(JSON.stringify(x));
const residents=sim=>sim.agents.filter(a=>a.urchin);
const pose=a=>save([a.speciesId,a.x,a.y,a.z,a.yaw,a.vx,a.vy,a.vz,a.gait,a.urchin,a.burrowDepth,
 a.stride,a.attention,a.state,a.feedTimer,a.satiation,a.age]);
const hand=sim=>Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
function beach(){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{ecology:eco,land,habitatTravel:true,smallBedWildlife:true,articulatedWorms:true});
 sim.spawnSector(0,land,'gulf');
 const pair=residents(sim);
 assert.deepEqual(pair.map(a=>a.speciesId),urchins.map(s=>s.id));
 assert.notEqual(pair[0].id,pair[1].id);
 const ctx={land,ecology:eco,seaLevel:0,time:0,habitatTravel:true,sectors:sim.sectorRecords};
 const tick=()=>{eco.advanceRealSeconds(.05,land.climate,wind);sim.step(.05,land,wind,null,eco);};
 return {land,eco,sim,pair,ctx,tick};
}
const flat=(cut,sheet=0)=>({height:()=>-1,sedimentAt:()=>({cut,sheet})});

test('the same sand sheet opens deposit feeding and covers exposed film',()=>{
 const plots=[{x:1,z:0,bed:-1}];
 for(const s of urchins){
  const n=Number(!!s.urchin.dig);
  assert.equal(urchinPlots(s,flat(1),plots).length,1-n);
  assert.equal(urchinPlots(s,flat(1,.06),plots).length,n);
  assert.equal(urchinPlots(s,flat(0),plots).length,n);
 }
 const {pair,eco,ctx}=beach();
 for(const a of pair){
  const s=bedById.get(a.speciesId);
  assert.ok(a.age>0&&a.age<a.maxAge&&a.stride.contacts>0);
  const read=()=>[s.food,s.pool,'sedimentFood'].map(k=>eco.foodAt(k,key));
  const before=read(),balance=eco.marineBalance();
  a.feedTimer=0;a.satiation=.14;
  stepBedAnimal(a,.05,ctx);
  const after=read();
  assert.ok(eco.marineBudget[s.flux]>0&&a.satiation>.14);
  assert.ok(after[0]<before[0]&&after[1]>before[1]);
  if(!s.urchin.dig)assert.ok(after[2]>before[2]);
  assert.ok(Math.abs(eco.marineBalance()-balance)<1e-10);
  for(const scarce of [s.food,'marineOxygen',s.pool]){
   const depleted={foodAt:k=>k===scarce?.02:eco.foodAt(k,key)};
   assert.equal(canSettle(s,depleted,key,a),false);
   if(scarce!==s.pool)assert.equal(urchinRation(a,s,{...ctx,ecology:depleted}),0);
  }
  const other=flat(s.urchin.dig?1:0);
  other.height=()=>a.bedY;
  assert.equal(urchinRation(a,s,{...ctx,land:other}),0);
 }
});

test('the displaced cap balances its rim and only passing through a bank loosens grains',()=>{
 const s=urchins[1],a={len:s.span,width:s.width*s.span,height:s.span*s.height,sizeScale:1,
  x:0,z:0,bedY:-1,burrowDepth:.012};
 const layer=bottomLayer(flat(0),0,0,-1,a.len);
 const depth=(u,flow=0)=>workingDepth(u,s,layer,1,flow).depth;
 assert.ok(depth(a)>depth(a,1));
 assert.equal(depth({...a,sizeScale:2}),2*depth(a));
 assert.equal(workingDepth(a,s,layer,0,0).depth,0);
 assert.equal(workingDepth(a,s,{...layer,soft:0},1,0).depth,0);
 const rimVolume=(coverHeight(a,a.height)-a.height)*Math.PI*a.len*a.width;
 assert.ok(Math.abs(rimVolume-Math.PI*a.len*a.width*a.height/6)<1e-16);
 const p={bound:.65,length:.012,width:.004,x:0,z:0,bed:-1},q={...p,x:.2};
 const g={...p,r:.004,ports:[{x:0,z:.002},{x:.04,z:0}]};
 const rec={pockets:[p,q],galleries:[g]};
 stirBanks(rec,a,0,0);stirBanks(rec,{...a,burrowDepth:0},.003,0);
 assert.equal(p.bound,.65);assert.equal(g.bound,.65);
 stirBanks(rec,a,.00001,0);
 assert.ok(p.bound<.65&&p.bound>0&&g.bound<.65&&g.bound>0);
 assert.equal(q.bound,.65);
});

test('the foot pose stays continuous through a turn and does not depend on drawing detail',()=>{
 const {sim,pair,land,ctx}=beach();
 for(const a of pair){
  const before=pose(a),vp=smallWildlifeView(sim,land,a.speciesId,a);
  assert.equal(vp.subject,a);
  const eye=new Vector3(...vp.position);
  const count=focal=>{
   let parts=[];
   const rows=collectFaunaEllipsoids(sim,eye,2,[],null,(owner,start,end)=>{if(owner===a)parts=[start,end];},1,focal);
   const visible=rows.slice(...parts);
   assert.ok(parts.length&&visible.every(e=>Number.isFinite(e.cx+e.cy+e.cz+e.ax+e.ay+e.az+e.thirdRatio)));
   return visible.length;
  };
  assert.ok(count(1200)>count(9));
  assert.ok(envelope(a,dimensions(a),land).length>35);
  assert.deepEqual(pose(a),before);
  const s=bedById.get(a.speciesId),yaw=a.yaw,target=yaw+1.18;
  const start=point(a);
  assert.equal(a.attention.kind,'food');
  for(let i=1;i<=30;i++){
   const old=a.yaw,prev=point(a);
   ctx.time=i*.025;
   walkUrchin(a,.025,ctx,s,0,target);
   assert.ok(Math.abs(Math.sin(a.yaw-old))<.08);
   const half=sampleStride(a,.5);
   assert.ok(point(half).distanceTo(prev.lerp(point(a),.5))<1e-8);
  }
  assert.equal(a.urchin.bearing,target);
  assert.ok(point(a).distanceTo(start)>.01*a.len);
  if(s.urchin.oral)assert.ok(Math.sin(a.yaw-yaw)>.01);
  else assert.ok(Math.abs(Math.sin(a.yaw-yaw))<.12);
 }
});

test('a passing disturbance interrupts feeding, then low oxygen stops the loaded feet',()=>{
 const {pair,ctx,eco}=beach();
 for(const a of pair){
  const stimuli=new StimulusField();
  const s=bedById.get(a.speciesId),dt=.025;
  assert.equal(a.attention.kind,'food');
  const meal=a.satiation;
  stimuli.emit(a.x+2*a.len,a.y,a.z,'vibration',1,.8,0,0,0,.14,'impact');
  stimuli.step(dt);
  stepBedAnimal(a,dt,{...ctx,stimuli,time:stimuli.time});
  assert.equal(a.attention.id,'impact');
  assert.ok(Math.cos(a.urchin.bearing)<-.95&&a.urchin.effort===0);
  assert.equal(a.satiation,meal);
  for(let i=0;i<220;i++){
   stimuli.step(dt);
   stepBedAnimal(a,dt,{...ctx,stimuli,time:stimuli.time});
  }
  assert.equal(a.attention.kind,'food');
  assert.ok(!a.releaseAlarm&&a.speed>.05*s.speed);
  // Ask for a quarter turn as oxygen runs out. The imbalance
  // between loaded feet can turn steering alone into translation.
  a.urchin.bearing=a.yaw+Math.PI/2;
  a.urchin.scan=3;
  const ecology={foodAt:name=>name==='marineOxygen'?.02:eco.foodAt(name,key)};
  for(let i=1;i<=80;i++)
   stepBedAnimal(a,dt,{...ctx,ecology,time:stimuli.time+i*dt});
  assert.ok(a.stride.contacts&&a.speed<.01*s.speed,a.speciesId+' '+a.speed);
  assert.ok(Math.abs(a.stride.rate)<.005,a.speciesId+' yaw '+a.stride.rate);
  assert.equal(a.urchin.effort,0);
 }
});

test('a hand releases each urchin to the current, then feet take load and it retreats',t=>{
 const {sim,pair,ctx,land,eco}=beach();
 sim.agents=pair;
 const fauna=hand(sim);
 for(const a of pair){
  const start=point(a);
  assert.equal(fauna.beginGrab(start,.002),1);
  assert.equal(fauna.hand[0].animal,a);
  const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
  const goal=start.clone().add(new Vector3(.12,.17,0));
  for(let i=0;i<6;i++){
   const f=new Vector3(30,0,0);
   grip.struggle(f,{velocity:new Vector3()},1/60);
   fauna.moveGrab(goal);
   assert.ok(f.x<30);
  }
  assert.ok(a.carried&&!a.stride.contacts&&!a.burrowDepth);
  assert.ok(point(a).distanceTo(start)>.15);
  release();fauna.endGrab();
  assert.ok(!a.carried&&a.releaseAlarm);
  const p=point(a);
  for(let i=0;i<6;i++)stepBedAnimal(a,.016,{...ctx,flow:{x:.36,z:0}});
  assert.ok(a.x>p.x&&a.y<p.y&&a.y>a.bedY+.04&&a.falling);
  assert.equal(urchinRation(a,bedById.get(a.speciesId),ctx),0);
  let landed,travel=0;
  for(let i=0;i<360;i++){
   ctx.time+=.025;stepBedAnimal(a,.025,ctx);
   if(a.stride.contacts&&a.state==='escaping')landed??=point(a);
   if(landed)travel=Math.max(travel,Math.hypot(a.x-landed.x,a.z-landed.z));
  }
  assert.ok(travel>.04*a.len,a.speciesId+' '+travel);
  t.diagnostic(JSON.stringify({id:a.speciesId,travel}));
 }
 const active=save(sim.populationSnapshot()),before=pair.map(pose);
 sim.restorePopulation(active,land,eco);
 assert.deepEqual(residents(sim).map(pose),before);
});

test('live simulation, decision worker and an active restore preserve loaded feet and excavation',()=>{
 const {sim,pair,land,eco,tick}=beach();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 const depth=pair[1].burrowDepth;
 assert.ok(depth>.2*pair[1].height);
 for(let i=0;i<7;i++){
  tick();worker.step({...input,dt:.05,tick:i+1});
  assert.ok(pair[1].bedY+.55*pair[1].height*pair[1].sizeScale-pair[1].y>.75*depth);
 }
 assert.deepEqual(residents(worker.root.sim).map(pose),pair.map(pose));
 const active=save(sim.populationSnapshot()),before=pair.map(pose);
 sim.restorePopulation(active,land,eco);
 assert.deepEqual(residents(sim).map(pose),before);
 for(const a of residents(sim))a.alive=false;
 const empty=save(sim.populationSnapshot());
 sim.restorePopulation(empty,land,eco);
 assert.equal(residents(sim).length,0);
 for(const [,entry] of empty.active)delete entry.urchinSurvey;
 sim.restorePopulation(empty,land,eco);
 assert.equal(residents(sim).length,2);
});

test('individuals carried into an occupied sector return with their own reserves and no duplicate at home',()=>{
 const {sim,pair,land,eco}=beach();
 const load=along=>sim.ensureSectorsAround(...worldAtShore(land,38,along),land);
 load(24);
 const fauna=hand(sim),target='gulf:1';
 for(const a of pair){
  const other=residents(sim).find(u=>u.speciesId===a.speciesId&&u.sectorKey===target);
  assert.ok(other);
  assert.equal(fauna.beginGrab(point(a),.001),1);
  fauna.moveGrab(point(other).add(new Vector3(.02,.10,.02)));
  fauna.endGrab();
  assert.equal(a.sectorKey,target);
  assert.ok(!a.burrowDepth&&!a.stride.contacts);
 }
 const roster=()=>residents(sim).filter(a=>a.sectorKey===target)
  .map(a=>[a.speciesId,a.len,a.maxAge,a.satiation]).sort();
 const before=roster();
 assert.equal(before.length,4);
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 assert.deepEqual(roster(),before);
 load(1950);
 assert.equal(roster().length,0);
 sim.time+=45;
 load(24);
 assert.deepEqual(roster(),before);
 assert.ok(!residents(sim).some(a=>a.sectorKey===key));
});

test('a resolved deposit over hard ground can be cleared to reveal the same feeding surface',()=>{
 let change=.04;
 const land={...flat(1),_sandTerrainRef:{version:1,offset:()=>change}};
 const at=()=>bottomLayer(land,0,0,change-1,.04);
 assert.equal(at().film,0);
 assert.equal(at().soft,.04);
 change=.005;
 assert.equal(at().film,.5);
 change=0;
 assert.equal(at().film,1);
 assert.equal(at().deposit,0);
});

test('opening depths, gut contents and oxygen response agree with continued excavation and four days of meals',t=>{
 const {pair,ctx,eco}=beach(),rng=randomSequence(4110),dt=.05;
 const before=eco.marineBalance();
 for(const base of pair){
  const s=bedById.get(base.speciesId),land=flat(s.urchin.dig?0:1);
  const first=[],later=[];
  for(let i=0;i<48;i++){
   const oxygen=.25+rng()*.89,portion=.65+rng()*.35;
   const ecology={foodAt:name=>name==='marineOxygen'?oxygen:eco.foodAt(name,key)*portion,waterTempC:eco.waterTempC};
   const field={...ctx,ecology,land,sectors:null};
   const a=structuredClone(base);
   Object.assign(a,{x:0,z:0,bedY:-1,gait:6.28*rng(),phase:6.28*rng(),yaw:6.28*rng(),age:120+24*rng(),
    sizeScale:.8+.28*rng(),energy:.68,satiation:.41,hunger:undefined,fatigue:undefined});
   a.urchin={scan:0,bearing:a.yaw,effort:0};
   settleUrchin(a,s,land,ecology,0);
   first.push([oxygen,a.burrowDepth/(a.height*a.sizeScale),a.satiation,a.stride.contacts]);
   // Start the control at the surface with no previously collected
   // detritus. Measure repeated strokes, including unloaded intervals.
   a.y=-1+.55*a.height*a.sizeScale;a.bed=-1;a.burrowDepth=0;
   let ration=0;
   for(let j=0;j<330;j++){
    field.time+=dt;
    const rate=walkUrchin(a,dt,field,s,0,null);
    if(j>=230)ration+=rate/100;
   }
   const row=[],rates=[],state=[];
   packReserves(a,dt,field,0,row);
   reserveRates(row,0,rates,0);
   row[2]=0;
   let timer=0;
   for(let j=0;j<96/(dt*ecologyHoursPerSecond);j++){
    advanceReserves(row,rates,state);
    row[1]=state[0];row[2]=state[1];row[3]=state[2];
    a.phase+=dt*(2.5+4*(a.activity??1));
    a.gait+=dt*6*a.speed/(a.len*a.sizeScale);
    timer=Math.max(0,timer-dt);
    if(timer<=0&&row[2]<=.72&&ration){
     row[2]=Math.min(1,row[2]+mealGain*ration);
     timer=mealInterval(a);
    }
   }
   later.push([oxygen,a.burrowDepth/(a.height*a.sizeScale),row[2],a.stride.contacts]);
  }
  const summary=group=>{
   const mean=fn=>group.reduce((v,row)=>v+fn(row),0)/group.length;
   const o=mean(r=>r[0]),d=mean(r=>r[1]),g=mean(r=>r[2]);
   return [d,Math.sqrt(mean(r=>(r[1]-d)**2)),mean(r=>(r[0]-o)*(r[1]-d)),g,
    Math.sqrt(mean(r=>(r[2]-g)**2)),mean(r=>r[3])];
  };
  const start=summary(first),running=summary(later);
  t.diagnostic(JSON.stringify({id:s.id,start,running}));
  if(s.urchin.dig)assert.ok(start[0]>.31&&start[1]>.01&&start[2]>0);
  else assert.equal(start[0],0);
  assert.ok(start[4]>.02&&start[5]>2);
  for(const [i,v] of start.entries())
   assert.ok(Math.abs(v-running[i])<[.035,.02,.003,.045,.026,2.5][i],JSON.stringify({start,running}));
 }
 assert.equal(eco.marineBalance(),before);
});

function transect(random){
 const land={...flat(1),barrierRunup:true,height:()=>-4};
 const ecology={origins:true,barrierWildlife:true,foodAt:()=>1,canopyAt:()=>0};
 const sim={land,ecology,agents:[]};
 const rec={random,habitat:new Map(),seagrass:[{x:0,z:0,bed:-4,patch:0,a:0}],
  create:a=>sim.agents.push({...a,sectorKey:key})};
 function sample(){
  const record=spec=>{
   if(bedById.get(spec.speciesId)?.urchin)rec.habitat.set(spec.speciesId,[spec]);
  };
  seedBedAnimals(land,rec,random,record,ecology,key,true,false,false,true,true);
 }
 return {land,rec,sim,sample};
}

test('adult exchange can colonize a newly covered or uncovered bed without resetting the sector',()=>{
 for(const s of urchins){
  const {land,rec,sim,sample}=transect(randomSequence(1194));
  let covered=!s.urchin.dig;
  land.sedimentAt=()=>({cut:1,sheet:covered?.05:0});
  sample();
  const site=rec.habitat.get(s.id)[0];
  assert.ok(site.vacant);
  rec.habitat=new Map([[s.id,[site]]]);
  exchange(sim,key,rec,720);
  assert.equal(sim.agents.length,0);
  covered=!covered;
  exchange(sim,key,rec,720);
  assert.equal(sim.agents.length,1);
  assert.equal(sim.agents[0].age,0);
  assert.equal(sim.agents[0].lifeStage,'adult');
  covered=!covered;
  exchange(sim,key,rec,720);
  assert.equal(sim.agents.length,1);
 }
});

test('the opening age and residence time retain the length bias of an occupied site',t=>{
 const rng=randomSequence(9101),n=2048;
 for(const s of urchins){
  const {land,rec,sim,sample}=transect(rng);
  const life=s.urchin.lifeDays*24;
  if(s.urchin.dig)land.sedimentAt=()=>({cut:0});
  const first=[],later=[];
  for(let i=0;i<n;i++){
   sample();
   const site=rec.habitat.get(s.id)[0];
   if(!site.vacant)first.push([site.age/life,site.maxAge/life]);
   rec.habitat=new Map([[s.id,[site]]]);
   // Step the real exchange law across gaps. Fast-forward only
   // occupied intervals on this uniform, continuously fed site.
   let remaining=(19+rng()*6)*life;
   while(remaining>0){
    const dt=Math.min(6,remaining);
    exchange(sim,key,rec,dt);
    remaining-=dt;
    const a=sim.agents.pop();
    if(!a)continue;
    if(remaining<a.maxAge)later.push([remaining/life,a.maxAge/life]);
    remaining-=a.maxAge;
   }
  }
  const stats=group=>{
   const mean=fn=>group.reduce((v,[a,b])=>v+fn(a,b),0)/group.length;
   const age=mean(a=>a),stay=mean((a,b)=>b);
   return [group.length/n,age,Math.sqrt(mean(a=>(a-age)**2)),stay,mean((a,b)=>(a-age)*(b-stay))];
  };
  const initial=stats(first),long=stats(later);
  t.diagnostic(JSON.stringify({id:s.id,initial,long}));
  assert.ok(initial[0]>.99&&initial[4]>0&&long[4]>0);
  for(const [i,v] of initial.entries())assert.ok(Math.abs(v-long[i])<[.005,.03,.02,.016,.005][i]);
 }
});
