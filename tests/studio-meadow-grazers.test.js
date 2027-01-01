import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {bedById,meadowGrazers,mealGain,mealInterval} from '../src/asset-studio/coastal-bed-stocks.js';
import {stepBedAnimal,canSettle} from '../src/asset-studio/coastal-bed-animals.js';
import {grazerExposure,browseMeadow,pick,strokeRate} from '../src/asset-studio/meadow-grazers.js';
import {packReserves,reserveRates,advanceReserves} from '../src/asset-studio/wildlife-metabolism.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {changeFood} from '../src/asset-studio/coastal-food.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {surveyMeals} from '../src/asset-studio/coastal-bed-meals.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';

const key='gulf:0',wind={speed:2,x:1,z:1};
const point=a=>new Vector3(a.x,a.y,a.z);
const save=x=>JSON.parse(JSON.stringify(x));
const residents=sim=>sim.agents.filter(a=>a.browse);
const pose=a=>save([a.speciesId,a.x,a.y,a.z,a.yaw,a.vx,a.vy,a.vz,a.gait,a.browse,a.stride,a.gazeYaw,a.attention,a.state,a.feedTimer,a.satiation,a.age]);
function beach(){
 const land=new Wetland(2187,undefined,null,1,initialRunup);
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{ecology:eco,land,habitatTravel:true,smallBedWildlife:true,articulatedWorms:true});
 sim.spawnSector(0,land,'gulf');
 const pair=residents(sim);
 assert.deepEqual(pair.map(a=>a.speciesId),meadowGrazers.map(s=>s.id));
 assert.notEqual(pair[0].id,pair[1].id);
 const ctx={land,ecology:eco,seaLevel:0,time:0,habitatTravel:true,sectors:sim.sectorRecords};
 const tick=()=>{eco.advanceRealSeconds(.05,land.climate,wind);sim.step(.05,land,wind,null,eco);};
 return {land,eco,sim,pair,ctx,tick};
}

test('the occupied span supplies cover and finite food, leaving the bed intact when cut',t=>{
 const {eco,pair,ctx}=beach();
 for(const a of pair){
  const s=bedById.get(a.speciesId),blade=a.browse.blade;
  assert.ok(blade&&a.age>0&&a.age<a.maxAge&&a.stride.contacts>0&&pick(a)>0);
  const read=()=>[s.food,s.pool,'sedimentFood'].map(k=>eco.foodAt(k,key));
  const eat=c=>{a.feedTimer=0;a.satiation=.14;stepBedAnimal(a,.05,c);};
  const before=read(),balance=eco.marineBalance();
  const exposure=grazerExposure(a,ctx);
  assert.ok(exposure<1);
  eat({...ctx,bladeCuts:{'other':0}});
  const after=read();
  assert.ok(a.satiation>.14&&after[0]<before[0]&&after[1]>before[1]&&after[2]>before[2]);
  assert.ok(Math.abs(eco.marineBalance()-balance)<1e-10);
  const cut={...ctx,bladeCuts:{[blade.id]:0}},y=a.y;
  assert.equal(grazerExposure(a,cut),1);
  eat(cut);
  assert.equal(a.browse.bite,0);
  assert.deepEqual(read(),after);
  assert.equal(!!a.falling,!!s.browse.clasp);
  if(s.browse.clasp)assert.ok(!a.stride.contacts&&a.y<y&&a.y>a.bedY+a.len);
  else assert.equal(a.stride.contacts,8);
  for(const scarce of [s.food,'marineOxygen',s.pool,'seagrassHealth']){
   const depleted={foodAt:k=>k===scarce?.02:eco.foodAt(k,key),canopyAt:()=>scarce==='seagrassHealth'?.15:1};
   assert.equal(canSettle(s,depleted,key,a),false);
  }
  t.diagnostic(JSON.stringify({id:s.id,exposure,meal:before[0]-after[0],feetAfterCut:a.stride.contacts}));
 }
});

test('contact, display and picking use the same pose across different detail levels',()=>{
 const {sim,pair,land,ctx}=beach();
 for(const a of pair){
  const before=pose(a),vp=smallWildlifeView(sim,land,a.speciesId,a);
  assert.equal(vp.subject,a);
  const eye=new Vector3(...vp.position);
  const count=focal=>{
   let parts;
   const rows=collectFaunaEllipsoids(sim,eye,2,[],null,(owner,start,end)=>{if(owner===a)parts=end-start;},1,focal);
   assert.ok(rows.length&&rows.every(e=>Number.isFinite(e.cx+e.cy+e.cz+e.ax+e.ay+e.az+e.thirdRatio)));
   return parts;
  };
  assert.ok(count(1200)>count(8));
  assert.ok(envelope(a,dimensions(a),land).length>60);
  assert.deepEqual(pose(a),before);
  const aim=a.browse.eyes.slice();
  const s=bedById.get(a.speciesId);
  const target=a.yaw+1.45;
  for(let i=1;i<=18;i++){
   const yaw=a.yaw;
   ctx.time=i*.025;
   browseMeadow(a,.025,ctx,s,0,target);
   assert.ok(Math.abs(Math.sin(a.yaw-yaw))<.19);
  }
  assert.notDeepEqual(a.browse.eyes,aim);
  assert.equal(a.browse.bite,0);
  assert.ok(!a.stride.onAxis);
 }
});

test('a current overcomes finite grip, a food shortage alone does not',()=>{
 const {pair:[,a],ctx,eco}=beach();
 const scarce={...ctx,ecology:{canopyAt:()=>eco.canopyAt(key,a.bedY,a.homeAlong),foodAt:k=>k==='epiphytes'?.02:eco.foodAt(k,key)}};
 const s=bedById.get(a.speciesId);
 for(let i=0;i<20;i++)assert.equal(browseMeadow(a,.025,scarce,s,0,null),0);
 assert.ok(a.stride.onAxis&&a.stride.contacts===6);
 const start=point(a);
 for(let i=0;i<12;i++)browseMeadow(a,.025,{...ctx,flow:{x:2.4,z:.55}},s,0,null);
 assert.ok(a.x>start.x+a.len&&!a.stride.onAxis);
 assert.equal(a.browse.bite,0);
});

test('a live grab unloads the legs and both animals escape after landing and save their poses',t=>{
 const {sim,pair,ctx,land,eco}=beach();
 sim.agents=pair;
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 for(const a of pair){
  const start=point(a);
  assert.equal(fauna.beginGrab(start,.003),1);
  assert.equal(fauna.hand[0].animal,a);
  const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
  const goal=start.clone().add(new Vector3(.23,.12,0));
  for(let i=0;i<6;i++){
   const f=new Vector3(30,0,0);
   grip.struggle(f,{velocity:new Vector3()},1/60);
   fauna.moveGrab(goal);
   assert.ok(f.x<30);
  }
  assert.ok(a.carried&&!a.stride.contacts&&!a.browse.blade);
  assert.ok(point(a).distanceTo(start)>.2);
  release();fauna.endGrab();
  assert.ok(!a.carried&&a.releaseAlarm);
  const p=point(a);
  stepBedAnimal(a,.016,ctx);
  assert.ok(a.y<p.y&&a.y>a.bedY+.03&&a.falling);
  let landed,travel=0;
  for(let i=0;i<460;i++){
   ctx.time+=.025;stepBedAnimal(a,.025,ctx);
   if(a.stride.contacts&&a.state==='escaping')landed??=point(a);
   if(landed)travel=Math.max(travel,landed.distanceTo(point(a)));
  }
  assert.ok(travel>.04*a.len,a.speciesId+' '+travel);
  t.diagnostic(JSON.stringify({id:a.speciesId,travel}));
 }
 const active=save(sim.populationSnapshot()),before=pair.map(pose);
 sim.restorePopulation(active,land,eco);
 assert.deepEqual(residents(sim).map(pose),before);
});

test('worker handoff preserves the poses and empty surveys stay empty',()=>{
 const {sim,pair,land,eco,tick}=beach();
 const worker=new DecisionWorld({state:structuredClone(new WildlifeState().encode({sim,eco})),
  seed:land.seed,climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:0,y:0,z:0}}},{},wind);
 for(let i=0;i<4;i++){tick();worker.step({...input,dt:.05,tick:i+1});}
 assert.deepEqual(residents(worker.root.sim).map(pose),pair.map(pose));
 const blades=Object.fromEntries(pair.map(a=>[a.browse.blade.id,0]));
 const shelfCuts={blades};
 eco.advanceRealSeconds(.05,land.climate,wind);
 sim.step(.05,land,wind,null,eco,{shelfCuts});
 worker.step({...input,dt:.05,tick:5,shelfCuts});
 assert.deepEqual(residents(worker.root.sim).map(pose),pair.map(pose));
 assert.ok(pair.every(a=>!a.browse.bite&&!a.browse.support));
 for(const a of pair)a.alive=false;
 const empty=save(sim.populationSnapshot());
 sim.restorePopulation(empty,land,eco);
 assert.equal(residents(sim).length,0);
 for(const [,entry] of empty.active)delete entry.browserSurvey;
 sim.restorePopulation(empty,land,eco);
 assert.equal(residents(sim).length,2);
});

test('meadow survey keeps the spread of feeding positions, contacts and cover under live stepping',t=>{
 const {sim,ctx,land}=beach();
 for(const i of [0,1,2,-1,-2,3,4,-4])for(const band of ['gulf','bay'])
  if(i||band!=='gulf')sim.spawnSector(i,land,band);
 for(const s of meadowGrazers){
  const group=residents(sim).filter(a=>a.speciesId===s.id);
  assert.ok(group.length>=12);
  const mean=f=>group.reduce((sum,a)=>sum+f(a),0)/group.length;
  const sample=()=>{
   const height=mean(a=>a.y-a.bedY),bite=mean(a=>a.browse.bite);
   return [bite,mean(a=>a.stride.contacts),height,Math.sqrt(mean(a=>(a.y-a.bedY-height)**2)),
    mean(a=>grazerExposure(a,ctx)),mean(a=>(a.browse.bite-bite)*grazerExposure(a,ctx))];
  };
  const first=sample();
  for(let i=0;i<400;i++){
   ctx.time=i*.05;
   for(const a of group){
    a.phase+=.05*(2.5+4*(a.activity??1));
    browseMeadow(a,.05,ctx,s,0,null);
   }
  }
  const later=sample();
  assert.ok(first[0]>.5&&first[3]>.0001&&first[4]<1);
  for(const [i,v] of first.entries())
   assert.ok(Math.abs(v-later[i])<[.15,.75,.005,.005,.04,.04][i],JSON.stringify({first,later}));
  t.diagnostic(JSON.stringify({id:s.id,n:group.length,first,later}));
 }
});

test('a continuous four-day feeding control preserves gut contents and timing across sizes',t=>{
 const {pair,ctx,eco}=beach(),before=eco.marineBalance();
 for(const a of pair){
  const s=bedById.get(a.speciesId);
  const ration=browseMeadow(a,.05,ctx,s,0,null);
  assert.ok(ration>0);
  const rng=randomSequence(2187),samples=[[],[]],dt=.05;
  for(let i=0;i<768;i++){
   const u={...a,phase:rng()*Math.PI*2,gait:rng()*Math.PI*2,len:s.span*(.86+.26*rng()),
    satiation:.3,energy:.65,age:72+24*rng()};
   const rate=strokeRate(u,s);
   surveyMeals(u,ctx,()=>ration,rate,24+u.age%24);
   samples[0].push([u.satiation,u.feedTimer]);
   // Keep the stomach and the unfinished interval across every midnight.
   // Fixed food and oxygen give an independent control with no second debit.
   const row=[],rates=[],state=[];
   packReserves(u,dt,ctx,0,row);
   reserveRates(row,0,rates,0);
   for(let step=0;step<96/(dt*ecologyHoursPerSecond);step++){
    advanceReserves(row,rates,state);
    row[1]=state[0];row[2]=state[1];row[3]=state[2];
    u.phase+=dt*(2.5+4*(u.activity??1));u.gait+=dt*rate;
    u.feedTimer=Math.max(0,u.feedTimer-dt);
    if(u.feedTimer<=0&&row[2]<=.72){
     row[2]=Math.min(1,row[2]+mealGain*ration);
     u.feedTimer=mealInterval(u);
    }
   }
   samples[1].push([row[2],u.feedTimer]);
   surveyMeals(u,ctx,()=>0,rate);
   assert.equal(u.satiation,0);
  }
  const [first,later]=samples.map(group=>{
   const mean=fn=>group.reduce((sum,[x,y])=>sum+fn(x,y),0)/group.length;
   const gut=mean(x=>x),timer=mean((x,y)=>y);
   return [gut,timer,Math.sqrt(mean(x=>(x-gut)**2)),mean((x,y)=>(x-gut)*(y-timer))];
  });
  assert.ok(first[2]>.03);
  for(const [i,v] of first.entries())
   assert.ok(Math.abs(v-later[i])<[.04,.23,.04,.025][i],JSON.stringify({first,later}));
  t.diagnostic(JSON.stringify({id:s.id,first,later}));
 }
 assert.equal(eco.marineBalance(),before);
});

test('a carried grazer travels with its reserves and cannot leave a copy in the source meadow',()=>{
 const {sim,pair,land,eco}=beach();
 const load=along=>sim.ensureSectorsAround(...worldAtShore(land,38,along),land);
 load(24);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const target='gulf:1';
 for(const a of pair){
  const other=residents(sim).find(p=>p.speciesId===a.speciesId&&p.sectorKey===target);
  assert.ok(other);
  assert.equal(fauna.beginGrab(point(a),.001),1);
  fauna.moveGrab(point(other).add(new Vector3(.02,.10,.02)));
  fauna.endGrab();
  assert.equal(a.sectorKey,target);
  assert.ok(!a.browse.blade&&!a.stride.contacts);
 }
 const population=()=>residents(sim).filter(a=>a.sectorKey===target)
  .map(a=>[a.speciesId,a.len,a.maxAge,a.satiation]).sort();
 const census=population();
 assert.equal(census.length,4);
 sim.restorePopulation(save(sim.populationSnapshot()),land,eco);
 assert.deepEqual(population(),census);
 load(1950);
 assert.equal(population().length,0);
 sim.time+=45;
 load(24);
 assert.deepEqual(population(),census);
 assert.equal(residents(sim).filter(a=>a.sectorKey===key).length,0);
});

test('a paused first survey respects the surviving blades in the shore edit journal',()=>{
 const {pair,eco,land}=beach();
 const cuts=new Map(),removed=new Set();
 for(const a of pair){
  const id=a.browse.blade.id,split=id.indexOf('/'),tile=id.slice(0,split);
  removed.add(id);
  if(!cuts.has(tile))cuts.set(tile,[]);
  cuts.get(tile).push({fringe:{id:id.slice(split+1),wound:{length:0}}});
 }
 const sim=Object.assign(new CoastalFaunaSim(2187),{ecology:eco,land,habitatTravel:true,
  smallBedWildlife:true,articulatedWorms:true});
 sim.ensureSectorsAround(...worldAtShore(land,38,24),land,{shore:{props:{cuts}}});
 const local=residents(sim).filter(a=>a.sectorKey===key);
 assert.equal(local.length,2);
 assert.equal(sim.time,0);
 for(const a of local)assert.ok(!removed.has(a.browse.blade?.id));
});

test('depleting film in a previously unseen bay affects the local meal until the film returns',t=>{
 const {sim,eco,land,ctx}=beach();
 // Let the regional solver advance before visiting the far meadow.
 for(let i=0;i<12;i++)eco.step(60,land.climate,wind);
 const site='bay:4';
 sim.spawnSector(4,land,'bay');
 const group=residents(sim).filter(a=>a.sectorKey===site);
 assert.equal(group.length,2);
 const eat=a=>browseMeadow(a,.05,ctx,bedById.get(a.speciesId),0,null);
 const before=group.map(eat),control=eco.foodAt('epiphytes',key);
 assert.ok(before.some(x=>x>0));
 const balance=eco.marineBalance();
 const shed=-changeFood(eco,'epiphytes',site,-1);
 assert.ok(shed>0);
 assert.ok(Math.abs(changeFood(eco,'sedimentFood',site,shed)-shed)<1e-10);
 assert.ok(Math.abs(eco.marineBalance()-balance)<1e-10);
 assert.deepEqual(group.map(eat),[0,0]);
 assert.ok(Math.abs(eco.foodAt('epiphytes',key)-control)<1e-9);
 eco.step(24,land.climate,wind);
 const after=group.map(eat);
 assert.ok(after.some(x=>x>0));
 t.diagnostic(JSON.stringify({site,before,after}));
});
