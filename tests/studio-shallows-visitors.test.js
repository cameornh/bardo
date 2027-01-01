import test from 'node:test';
import assert from 'node:assert/strict';
import {Ray,Vector3} from 'three';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {DEFAULT_COASTAL_CLIMATE} from '../src/asset-studio/coastal-climate.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {changeFood,localStock} from '../src/asset-studio/coastal-food.js';
import {ecologyHoursPerSecond} from '../src/asset-studio/coastal-origins.js';
import {advanceBottomHunt,takeBottomPrey,winterPassage} from '../src/asset-studio/bottom-forage.js';
import {bottomSites,stepBottomSites,rakeAtBill} from '../src/asset-studio/shallow-visitors.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {archiveSites,returnSites} from '../src/asset-studio/wildlife-travel.js';
import {preyExposure,consumePrey} from '../src/asset-studio/coastal-ai.js';
import {randomSequence} from '../src/asset-studio/family.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';

const seed=2187,key='bay:0',gulf='gulf:0',source='sandAmphipods';
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:21,solarHour:1};
const copy=o=>JSON.parse(JSON.stringify(o));
const near=(x,y=0,epsilon=1e-9)=>assert.ok(Math.abs(x-y)<epsilon,x+' vs '+y);
const present=a=>a.present&&a.alive!==false;
function field(depth=.76){
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,climate);
 const land={height:()=>-depth,climate:{...climate},shoreDistance:()=>238};
 return {ecology,land,seaLevel:0,bioHours:0,time:0};
}
function surveys(ctx,n=5,patch=1){
 const rng=randomSequence(133);
 return Array.from({length:n},(_,i)=>bottomSites(key,[{x:4+3*i,z:4,bed:-.76,patch}],ctx.land,null,rng));
}
function opening(ctx,group){
 const sites=surveys(ctx).flatMap(s=>s[group]);
 for(const a of sites)a.offset=0;
 stepBottomSites(sites,0,ctx);
 const a=sites.find(present);
 assert.ok(a,group);
 return a;
}
function tick(ctx,list,seconds,dt=1/24){
 ctx.time=seconds;ctx.bioHours=seconds*ecologyHoursPerSecond;
 stepBottomSites(list,dt,ctx);
}

test('night sifting and winter diving share local prey but never the same meal credit',()=>{
 const {ecology:e}=field(),control=field().ecology;
 const initial=e.resources[source],bed=e.resources.sedimentFood;
 const neighbour=localStock(e,source,'bay:1'),balance=e.marineBalance();
 const take=(channel,k=key,day=21,hour=1)=>takeBottomPrey(e,k,channel,day,hour);
 near(take('sifting',key,21,12));near(take('diving',key,188));near(take('diving',gulf));
 const shrimp=take('sifting'),duck=take('diving');
 assert.ok(shrimp>0&&duck>0);
 near(take('sifting'));near(take('diving'));
 near(initial-e.resources[source],shrimp+duck);
 near(e.resources.sedimentFood-bed,.3*(shrimp+duck));
 near(localStock(e,source,'bay:1'),neighbour);
 near(e.marineBalance(),balance);
 e.restore(copy(e.snapshot()));
 near(take('sifting'));near(take('diving'));
 for(const eco of [e,control])advanceBottomHunt(eco,.1,21,1);
 near(e.resources[source],control.resources[source],1e-8);
 near(e.resources.sedimentFood,control.resources.sedimentFood,1e-8);
 near(e.marineBalance(),balance);
 assert.ok(e.energyFlow.replacedFeeding>0);
 changeFood(e,source,key,-2);
 near(take('sifting'));near(take('diving'));
 assert.ok(take('diving','bay:1')>0);
});

test('a bare bed, dry flat, summer and local depletion close different parts of the survey',()=>{
 assert.ok(winterPassage(315)>0&&winterPassage(315)<winterPassage(12));
 for(const [bare,dry,summer,depleted] of [[false,false,false,false],[true],[false,true],[false,false,true],[false,false,false,true]]){
  const ctx=field(dry?-.12:.76);
  if(summer)ctx.land.climate.dayOfYear=196;
  if(depleted)changeFood(ctx.ecology,source,key,-2);
  const batches=surveys(ctx,6,bare?0:1);
  for(const k of ['pinks','scaup']){
   const list=batches.flatMap(b=>b[k]);
   for(const a of list)a.offset=0;
   stepBottomSites(list,0,ctx);
   assert.equal(list.some(present),!(dry||depleted||(k==='pinks'?bare:summer)),k);
  }
 }
});

test('web strokes reach food in shallow water, followed by a buoyant ascent. Deep beds are beyond the dive',t=>{
 const ctx=field(),a=opening(ctx,'scaup'),q=copy(a),deep=field(6);
 q.bed=q.bedY=-6;
 const states=new Set(),start={x:a.x,z:a.z};
 let contact,low=0,impulse=0;
 for(let i=1;i<=420;i++){
  ctx.exchange=new WaterExchange(ctx,1/24);
  tick(ctx,[a],i/24);tick(deep,[q],i/24);
  ctx.exchange.finish();
  for(const c of ctx.exchange.cells.values())impulse+=Math.hypot(c.jx,c.jy,c.jz);
  states.add(a.state);low=Math.min(low,a.y);
  if(!contact&&a.intake){
   const {tip,radius}=billLandmarks(a);
   contact=tip.y;
   near(tip.y,-.76,2*radius);near(rakeAtBill(a,ctx));
  }
 }
 assert.ok(contact<-.74&&low<-.57);
 assert.ok(states.has('diving')&&states.has('surfacing')&&states.has('paddling'));
 assert.ok(impulse>0&&Math.hypot(a.x-start.x,a.z-start.z)>.04);
 assert.equal(q.intake,undefined);
 t.diagnostic('Bill depth '+(-contact).toFixed(3)+' m, body depth '+(-low).toFixed(3)+' m. '+[...states].join(', '));
});

test('the floating pose displaces the bird’s weight before its first stroke, with no planted feet',()=>{
 const first=field(),a=opening(first,'scaup');
 const {seaLevel}=first;
 const {eye,tip}=billLandmarks(a);
 near((.5+(seaLevel-a.y)/(.29*a.len))*1003,800);
 assert.ok(eye.y>seaLevel&&tip.y>seaLevel);
 assert.ok(a.bipedRig.motion.feet.every(f=>!f.plant&&f.y<seaLevel&&f.y>a.bed));
 for(const hz of [30,60]){
  const ctx=field(),bird=copy(a);
  for(let i=1;i<=hz*12&&!bird.intake;i++){
   ctx.exchange=new WaterExchange(ctx,1/hz);
   tick(ctx,[bird],i/hz,1/hz);
   ctx.exchange.finish();
  }
  assert.ok(bird.intake>0,hz+' Hz dive');
 }
});

test('shrimp brace in daylight, rake after dark, and lose purchase in a strong current',()=>{
 const ctx=field(),a=opening(ctx,'pinks');
 ctx.land.climate.solarHour=12;
 for(let i=1;i<=30;i++)tick(ctx,[a],i/24);
 assert.ok(a.arrow.grip&&a.state==='resting'&&!a.intake);
 const cover=preyExposure(a,ctx.ecology,'pinfish');
 assert.ok(cover<preyExposure({...a,bedCanopy:.15},ctx.ecology,'pinfish'));
 ctx.land.climate.solarHour=23;
 for(let i=31;i<=80;i++)tick(ctx,[a],i/24);
 assert.ok(a.intake>0);
 const start=a.x;
 ctx.sea={flow:()=>({x:.91,y:0,z:0})};
 for(let i=81;i<=100;i++)tick(ctx,[a],i/24);
 assert.ok(!a.arrow.grip&&a.x>start+.12);
 const predator={speciesId:'spotted-seatrout',guild:'spottedSeatrout',energy:.6,x:a.x,y:a.y,z:a.z,len:.54};
 const previous=ctx.ecology.guilds.seagrassShrimp;
 const narrow={...predator,len:.16};
 assert.equal(consumePrey(narrow,{...a,len:.14},.05,ctx),false);
 near(ctx.ecology.guilds.seagrassShrimp,previous);
 assert.ok(consumePrey(predator,a,.05,ctx));
 assert.equal(a.alive,false);
 assert.ok(ctx.ecology.guilds.seagrassShrimp<previous);
 assert.equal(consumePrey(predator,a,.05,ctx),false);
});

test('a close approach redirects gaze and propulsion without snapping either body',()=>{
 for(const group of ['pinks','scaup']){
  const ctx=field(),a=opening(ctx,group),list=[a];
  const L=a.len,start=a.yaw;
  ctx.stimuli={player:{x:a.x+.63*L*Math.sin(start),y:a.y,z:a.z-.63*L*Math.cos(start)},senseThreat:()=>null};
  const turn=()=>Math.atan2(Math.sin(a.yaw-start),Math.cos(a.yaw-start));
  tick(ctx,list,1/60,1/60);
  assert.ok(a.releaseAlarm&&a.attention?.kind==='player',group);
  assert.ok(Math.abs(turn())<.16,group);
  ctx.stimuli=null;
  for(let j=2;j<=12;j++)tick(ctx,list,j/60,1/60);
  assert.ok(Math.abs(turn())>.005,group);
  if(a.arrow){
   assert.ok(Math.abs(a.arrow.eyes[0].pan-a.arrow.eyes[1].pan)>.01);
   assert.ok(a.arrow.tail.some(j=>Math.abs(j.rate)>.05));
  }else assert.ok(a.bipedRig.spread>0&&Math.abs(a.gazeYaw)>.04);
 }
});

test('new visits match uninterrupted paddling and shrimp posture through the first live step',t=>{
 const old=field(),fresh=field(),batches=surveys(old,6);
 const prior=batches.flatMap(({pinks,scaup})=>[...pinks,...scaup]);
 for(const p of prior)p.interval=.96;
 const list=copy(prior);
 for(let i=-288;i<=0;i++)tick(old,prior,i/24,i===-288?0:1/24);
 const before=fresh.ecology.resources[source];
 stepBottomSites(list,0,fresh);
 near(fresh.ecology.resources[source],before);
 const rows=list.filter(present);
 assert.ok(rows.some(a=>a.arrow)&&rows.some(a=>a.bipedRig));
 const compare=()=>{
  for(const [i,a] of list.entries()){
   const b=prior[i];
   assert.equal(a.id,b.id);assert.equal(a.present,b.present);
   if(!a.present)continue;
   assert.equal(a.state,b.state);
   for(const k of ['x','y','z','yaw','len','vx','vy','vz'])
    assert.ok(Math.abs(a[k]-b[k])<.0001,a.id+' '+i+' '+k+' '+a[k]+' vs '+b[k]);
   if(a.arrow){
    near(a.arrow.grip,b.arrow.grip);near(a.arrow.beat,b.arrow.beat,.0001);
   }else{
    near(a.air,b.air);near(a.bipedRig.neckPitch,b.bipedRig.neckPitch);
   }
  }
 };
 compare();tick(old,prior,1/24);tick(fresh,list,1/24);compare();
 t.diagnostic(rows.length+' matched individuals in '+new Set(rows.map(a=>a.state)).size+' states');
});

test('independent bay and Gulf visitors survive handling, transfer, save, travel and detail changes',()=>{
 const land=new Wetland(seed,climate,null,1,initialRunup);
 const {ecology}=field();
 const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,articulatedBirds:true});
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const bay='bay:1';
 sim.spawnSector(1,land,'bay');
 sim.spawnSector(0,land,'gulf');
 const rec=k=>sim.sectorRecords.get(k);
 const adult=rec(gulf).pinks.find(present);
 assert.ok(adult?.adult&&adult.len>.10);
 const retained=rec(bay).pinks.find(present),drake=rec(bay).scaup.find(present);
 assert.ok(retained&&!retained.adult&&retained.len<adult.len&&drake);
 const start=retained.arrow.beat;
 sim.step(1/60,land,{speed:2,x:1,z:1},null,ecology);
 assert.notEqual(retained.arrow.beat,start);
 for(const a of [retained,drake]){
  const {x,y,z}=a;
  const focus=smallWildlifeView(sim,land,a.kind,{x,z});
  assert.equal(focus.subject,a);
  const pick=view.pick(new Ray(new Vector3(x,y+.016,z),new Vector3(0,-1,0)));
  assert.equal(pick.materialId,a.arrow?'crab-chitin':'bird-plumage');
  assert.ok(pick.propLabel.includes(a.commonName));
  const before=copy(a);
  const detail=d=>{
   const range=[];
   const rows=collectFaunaEllipsoids(sim,{x:x+d,y,z},60,[],null,(b,i,j)=>{if(a===b)range.push(i,j);},1,500);
   assert.equal(range.length,2);
   const shape=rows.slice(...range);
   assert.ok(shape.length&&shape.every(q=>Number.isFinite(q.cx+q.cy+q.cz)));
   return shape.length;
  };
  assert.ok(detail(.5)>detail(22));
  assert.deepEqual(copy(a),before);
 }
 const [x,z]=worldAtShore(land,-34,13);
 for(const [group,a] of [['pinks',retained],['scaup',drake]]){
  const point=new Vector3(a.x,a.y,a.z),yaw=a.yaw;
  assert.equal(view.beginGrab(point,.002),1);
  assert.ok(a.carried);
  const target=new Vector3(x,a.arrow?-.18:.36,z);
  view.moveGrab(target,new Vector3(.21,.03,-.07));view.endGrab();
  assert.ok(a.releaseAlarm&&!a.carried);
  near(a.yaw,yaw);
  assert.ok(rec(gulf)[group].includes(a)&&!rec(bay)[group].includes(a));
  assert.equal([...sim.sectorRecords.values()].flatMap(r=>r[group]).filter(v=>v.id===a.id).length,1);
 }
 const groups=['scaup','pinks'];
 const state=()=>groups.map(k=>copy(rec(gulf)[k]));
 const saved=state();
 sim.restorePopulation(copy(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(state(),saved);
 const now={seaLevel:0,ecology,land,bioHours:sim.bioHours,time:sim.time};
 const trip={hour:sim.bioHours,scaup:copy(saved[0]),pinks:copy(saved[1])};
 archiveSites(trip,land,0,sim.time);
 const archived=copy(trip);
 for(const group of groups){
  const restored=copy(rec(gulf)[group]);
  const after=returnSites({...sim,time:sim.time+.5},land,gulf,trip,group,0);
  stepBottomSites(after,0,{...now,time:sim.time+.5});
  for(let i=1;i<=12;i++)stepBottomSites(restored,1/24,{...now,time:sim.time+i/24});
  const moved=after.find(a=>a.transferred);
  const ref=restored.find(a=>a.id===moved.id);
  assert.ok(Math.hypot(moved.x-x,moved.z-z)>.001);
  for(const k of ['x','y','z','yaw'])near(moved[k],ref[k],1e-6);
  assert.deepEqual(copy(trip),archived);
 }
});
