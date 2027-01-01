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
import {advanceMeadowVisits,grazeMeadow,meadowFood} from '../src/asset-studio/bottom-forage.js';
import {reefGround} from '../src/asset-studio/submerged-cover.js';
import {shoalCover,shelter} from '../src/asset-studio/meadow-visitors.js';
import {stepBottomSites,rakeAtBill} from '../src/asset-studio/shallow-visitors.js';
import {sweptExposure} from '../src/asset-studio/gulf-menhaden.js';
import {fishHead} from '../src/asset-studio/fish-form.js';
import {billLandmarks} from '../src/asset-studio/beach-birds.js';
import {followWildlife} from '../src/asset-studio/wildlife-follow.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';
import {archiveSites,returnSites,travelMode} from '../src/asset-studio/wildlife-travel.js';
import {reopenVisits,transferVisitors} from '../src/asset-studio/wildlife-presence.js';
import {WaterExchange} from '../src/asset-studio/animal-water.js';

const seed=2187,key='bay:1',gulf='gulf:0';
const climate={...DEFAULT_COASTAL_CLIMATE,dayOfYear:21,solarHour:1};
const land=new Wetland(seed,climate,null,1,initialRunup);
const copy=a=>JSON.parse(JSON.stringify(a));
const present=a=>a.present&&a.alive!==false;
const near=(x,y=0,e=1e-9)=>assert.ok(Math.abs(x-y)<e,x+' vs '+y);
function field(){
 const ecology=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true});
 ecology.reset(seed,climate);
 return {ecology,land,seaLevel:0,time:0,bioHours:0};
}
const {ecology}=field();
const sim=Object.assign(new CoastalFaunaSim(seed),{land,ecology,habitatTravel:true,smallBedWildlife:true,articulatedBirds:true});
const rec=k=>sim.sectorRecords.get(k);
function survey(){
 if(!rec(key))sim.spawnSector(1,land,'bay');
 return rec(key);
}
function arrivals(group,ctx){
 const sites=survey()[group].map(a=>({...a,offset:0,cycle:null}));
 stepBottomSites(sites,0,ctx);
 return sites.filter(present);
}
function tick(ctx,list,i,dt=1/24){
 ctx.time=i*dt;ctx.bioHours=ecologyHoursPerSecond*ctx.time;
 stepBottomSites(list,dt,ctx);
}

test('local grazing credits survive saves and replace the matching open-coast flux',()=>{
 const {ecology:e}=field(),control=field().ecology;
 const balance=e.marineBalance(),other=localStock(e,'plankton','gulf:2');
 const take=(k,channel,day=21,h=.1)=>grazeMeadow(e,k,channel,day,h);
 near(take(key,'rooting',173));near(take(gulf,'rooting'));near(take(key,'sieving',21,0));
 const grazed=take(key,'rooting'),filtered=take(key,'sieving')+take(gulf,'sieving');
 assert.ok(grazed>0&&filtered>0);
 near(control.cycles.seagrassHealth-e.cycles.seagrassHealth,grazed);
 near(control.resources.plankton-e.resources.plankton,filtered);
 near(e.resources.sedimentFood-control.resources.sedimentFood,.3*(grazed+filtered));
 near(e.marineBalance(),balance);near(localStock(e,'plankton','gulf:2'),other);
 e.restore(copy(e.snapshot()));
 near(take(key,'rooting'));near(take(gulf,'sieving'));
 for(const c of [e,control])advanceMeadowVisits(c,.1,21);
 near(e.resources.plankton,control.resources.plankton,1e-8);
 near(e.cycles.seagrassHealth,control.cycles.seagrassHealth,1e-8);
 near(e.resources.sedimentFood,control.resources.sedimentFood,1e-8);
 near(e.marineBalance(),balance);
 for(const [channel,source] of [['rooting','seagrassHealth'],['sieving','plankton']]){
  changeFood(e,source,key,-5);
  near(meadowFood(e,key,channel));near(take(key,channel));
  assert.ok(meadowFood(e,'bay:2',channel)>0);
 }
});

test('the same school samples plankton only while advancing through water with an open mouth',()=>{
 const ctx=field(),list=arrivals('sardines',ctx),a=list[0];
 assert.ok(list.length>=4);
 assert.equal(travelMode(a),'swim');
 assert.equal(new Set(list.map(a=>a.id)).size,list.length);
 assert.ok(list.some(b=>b.size!==a.size));
 const start=copy(a),before=ctx.ecology.resources.plankton;
 const states=new Set();
 for(let i=1;i<=144;i++){
  ctx.exchange=new WaterExchange(ctx,1/24);
  tick(ctx,list,i);ctx.exchange.finish();
  for(const b of list)states.add(b.state);
 }
 assert.ok(states.has('striking')&&states.has('schooling'));
 assert.ok(a.fishSpine.driven&&a.fishSpine.nodes.some(n=>n.velocity));
 assert.ok(Math.hypot(a.x-start.x,a.z-start.z)>2*a.size);
 assert.ok(ctx.ecology.resources.plankton<before&&list.some(a=>a.intake>0));
 const face=fishHead(a);
 const exposure=u=>sweptExposure({...a,gape:.75,vx:.1,vy:0,vz:0,pitch:0,yaw:0},{land,seaLevel:0,sea:{flow:()=>({x:u})}},.1,face);
 assert.ok(exposure(0)>0&&exposure(-.22)>exposure(0));
 near(exposure(.1));near(exposure(.15));
 near(sweptExposure({...a,carried:true},ctx,.1,face));
 near(sweptExposure({...a,gape:0},ctx,.1,face));
 near(sweptExposure(a,{land,seaLevel:-8},.1,face));
});

test('size changes shelter use, and grass loss or a summer visit removes winter rafts',()=>{
 const ctx=field(),{ecology:e}=ctx;
 const a=arrivals('sardines',ctx)[0],q=arrivals('redheads',ctx)[0];
 assert.equal(travelMode(q),'air');
 const bed=land.height(q.x,q.z);
 assert.ok(shoalCover(land,q.x,q.z,bed)>0);
 near(shoalCover(land,q.x,q.z,.1));
 const grass={...a,forage:{key,patch:1}},reef={...a,forage:{key:gulf,reef:true,patch:0}};
 assert.ok(shelter(grass,e,.06)>shelter(grass,e,.162));
 assert.ok(shelter(reef,e,.162)>shelter(reef,e,.06));
 assert.equal(reefGround(0,0,-33,3),false);
 assert.ok(Array.from({length:50},(_,i)=>reefGround(i,73,-33,1)).some(Boolean));
 const summer=Object.create(land);
 summer.climate={...climate,dayOfYear:170};
 assert.equal(arrivals('redheads',{...ctx,land:summer}).length,0);
 changeFood(e,'seagrassHealth',key,-3);
 near(shelter(grass,e,.06),shelter({...a,forage:{key,patch:0}},e,.06));
 assert.equal(arrivals('redheads',ctx).length,0);
 changeFood(e,'plankton',key,-3);
 assert.equal(arrivals('sardines',ctx).length,0);
});

test('salt acquired at the bed sends a diver to an actual freshwater pool and back',t=>{
 const ctx=field(),a=arrivals('redheads',ctx)[0];
 a.saltLoad=.77;
 let distance=0,drank=false,returned=false,meal=false;
 const list=[a],states=new Set();
 for(let i=1;i<=24*74;i++){
  const load=a.saltLoad,pool=a.pool,{tip}=billLandmarks(a),before=a.intake??0;
  tick(ctx,list,i);
  if(i%30===0)advanceMeadowVisits(ctx.ecology,.1,21);
  assert.equal(a,list[0]);states.add(a.state);
  distance=Math.max(distance,Math.hypot(a.x-a.patchX,a.z-a.patchZ));
  if((a.intake??0)>before){
   const {tip,radius}=billLandmarks(a);
   near(tip.y,land.height(tip.x,tip.z),radius*2);
   assert.ok(a.diving);meal=true;
   if(drank){returned=true;break;}
  }
  if(a.saltLoad<load){
   assert.ok(pool&&tip.y<0&&tip.y>=land.height(tip.x,tip.z)-.01);
   assert.ok(land.environment(tip.x,tip.z,land.height(tip.x,tip.z)).salinity<.22);
   drank=true;
  }
 }
 assert.ok(meal&&drank&&returned&&distance>120);
 for(const state of ['surfacing','seeking fresh water','drinking','returning','diving'])assert.ok(states.has(state));
 t.diagnostic('Farthest distance '+distance.toFixed(1)+' m, resumed feeding after '+ctx.time.toFixed(2)+' seconds');
 for(const dry of [false,true]){
  const fieldLand=Object.create(land);
  if(dry)fieldLand.height=(x,z)=>land.shoreDistance(x,z)<170?.5:land.height(x,z);
  else fieldLand.environment=()=>({salinity:.91});
  const check=field(),duck=arrivals('redheads',check)[0];check.land=fieldLand;
  duck.saltLoad=.93;
  for(let i=1;i<122;i++)tick(check,[duck],i);
  assert.ok(!duck.pool&&duck.saltLoad>=.93);
  assert.equal(rakeAtBill({...duck,carried:true},check),0);
 }
});

test('a feeding trip moves one animal and preserves only the opportunity for the next visit',()=>{
 for(const group of ['redheads','sardines']){
  const ctx=field(),a=arrivals(group,ctx)[0],home={[group]:[a]},away={[group]:[]};
  const sectors=new Map([[key,home],[gulf,away]]),world={land,sectorRecords:sectors,agents:[]};
  const shot=smallWildlifeView(world,land,a.kind,a);
  const camera={position:new Vector3(...shot.position)},controls={target:new Vector3(...shot.target),update(){}};
  const follow=followWildlife({garden:{land,fauna:{sim:world}},camera,controls},shot);
  assert.ok(follow());
  const origin={x:a.x,z:a.z};
  [a.x,a.z]=worldAtShore(land,-32,12);
  transferVisitors(world);
  assert.deepEqual(home[group],[]);
  assert.deepEqual(away[group],[a]);
  assert.ok(follow());
  near(controls.target.x,a.x);near(controls.target.z,a.z);
  if(group==='sardines'){
   const child={...a,adult:false,lifeStage:'juvenile'};
   const hover=new WildlifeHover();
   const rows=collectFaunaEllipsoids({...world,sectorRecords:new Map([[gulf,{sardines:[child]}]])},child,68,[],null,hover.record);
   const ray=new Ray(new Vector3(child.x,child.y+1,child.z),new Vector3(0,-1,0));
   assert.match(hover.pick(ray,rows,null).propLabel,/juvenile/);
  }
  const dormant=copy(home.pendingVisits);
  assert.equal(dormant.length,1);
  Object.assign(a,origin);
  transferVisitors(world);
  assert.deepEqual(away[group],[]);
  assert.deepEqual(home[group],[a]);
  reopenVisits(home,{bioHours:a.interval-.001});
  assert.deepEqual(home[group],[a]);
  assert.deepEqual(copy(home.pendingVisits),dormant);
  ctx.bioHours=a.interval;
  reopenVisits(home,ctx);
  stepBottomSites(home[group],0,ctx);
  assert.equal(home[group].length,1);
  const next=home[group][0];
  assert.equal(next.site,a.site);
  assert.equal(next.cycle,a.cycle+1);
  assert.ok(!next.transferred&&!home.pendingVisits);
  assert.equal(follow(),false);
 }
});

test('a nearby approach turns attention before either body can complete its turn',()=>{
 for(const group of ['redheads','sardines']){
  const ctx=field(),a=arrivals(group,ctx)[0],L=a.len??2*a.size,start=a.yaw;
  ctx.stimuli={player:{x:a.x+L*Math.sin(start),y:a.y,z:a.z-L*Math.cos(start)},senseThreat:()=>null};
  const turn=()=>Math.atan2(Math.sin(a.yaw-start),Math.cos(a.yaw-start));
  tick(ctx,[a],1,1/60);
  assert.ok(a.releaseAlarm&&a.attention?.kind==='player',group);
  assert.ok(Math.abs(turn())<.16);
  ctx.stimuli=null;
  for(let j=2;j<=18;j++)tick(ctx,[a],j,1/60);
  assert.ok(Math.abs(turn())>.005,group);
  if(a.fishSpine)assert.ok(a.fishSpine.nodes.some(n=>Math.abs(n.offset)>.0005));
  else assert.ok(a.bipedRig.spread>0&&Math.abs(a.gazeYaw)>.01);
 }
});

test('a newly surveyed school and raft preserve the spread and grouping of uninterrupted visits',t=>{
 const old=field(),fresh=field();
 const groups=['sardines','redheads'],visits=[];
 // Reconstruct different points in one visit including the freshwater flight.
 for(const group of groups){
  const start=arrivals(group,fresh);
  const seconds=group==='redheads'?36:8;
  const rows=start.map(a=>({...a,offset:seconds*ecologyHoursPerSecond/a.interval,cycle:null}));
  const list=copy(rows),prior=copy(rows);
  const stock=fresh.ecology.marineBalance(),meals=fresh.ecology.marineBudget.meals;
  for(let i=-seconds*24;i<=0;i++){
   old.time=i/24;old.bioHours=i/24*ecologyHoursPerSecond;
   stepBottomSites(prior,i===-seconds*24?0:1/24,old);
  }
  stepBottomSites(list,0,fresh);
  near(fresh.ecology.marineBalance(),stock);near(fresh.ecology.marineBudget.meals,meals);
  const compare=()=>{
   for(const [i,a] of list.entries()){
    const b=prior[i];assert.ok(a.present&&b.present);
    assert.equal(a.id,b.id);assert.equal(a.state,b.state);
    for(const k of ['x','y','z','yaw','vx','vy','vz'])near(a[k],b[k],.0001);
    if(a.fishSpine)near(a.fishSpine.swimPhase,b.fishSpine.swimPhase,.00001);
    else {near(a.air,b.air);near(a.saltLoad,b.saltLoad);}
   }
  };
  compare();tick(old,prior,1);tick(fresh,list,1);compare();
  fresh.time=fresh.bioHours=0;
  visits.push(group+' '+list.length+' ('+[...new Set(list.map(a=>a.state))].join(', ')+')');
 }
 t.diagnostic(visits.join(', '));
});

test('live individuals keep their identity and moving parts through detail changes, a grab, travel and restore',()=>{
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 survey();
 sim.spawnSector(0,land,'gulf');
 sim.step(1/60,land,{speed:1,x:1,z:0},null,ecology);
 const [x,z]=worldAtShore(land,-34,12);
 for(const group of ['sardines','redheads']){
  const a=rec(key)[group].find(present);
  assert.ok(a,group);
  const origin=new Vector3(a.x,a.y,a.z),L=a.len??2*a.size,initial=copy(a);
  assert.equal(smallWildlifeView(sim,land,a.kind,origin).subject,a);
  const pick=view.pick(new Ray(origin.clone().add(new Vector3(0,.015,0)),new Vector3(0,-1,0)));
  assert.ok(pick.propLabel.includes(a.commonName));
  for(const d of [1.7,32]){
   const range=[];
   const rows=collectFaunaEllipsoids(sim,{x:a.x+d*L,y:a.y,z:a.z},60,[],null,(b,i,j)=>{if(a===b)range.push(i,j);},1,500);
   assert.equal(range.length,2);
   const shape=rows.slice(...range);
   assert.ok(shape.length&&shape.every(q=>Number.isFinite(q.cx+q.cy+q.cz)));
   if(a.fishSpine)assert.ok(shape.some(q=>q.fish?.tag[0]===15));
  }
  assert.deepEqual(copy(a),initial);
  const yaw=a.yaw;
  assert.equal(view.beginGrab(origin,.002),1);
  assert.ok(a.carried);
  const pos=new Vector3(x,a.fishSpine?-.19:.61,z);
  view.moveGrab(pos,new Vector3(.31,.02,.02));
  near(a.x,x);near(a.y,pos.y);near(a.z,z);
  view.endGrab();
  assert.ok(a.releaseAlarm&&!a.carried);near(a.yaw,yaw);
  assert.ok(rec(gulf)[group].includes(a)&&!rec(key)[group].includes(a));
  assert.equal([...sim.sectorRecords.values()].flatMap(r=>r[group]).filter(b=>b.id===a.id).length,1);
 }
 const state=()=>copy({sardines:rec(gulf).sardines,redheads:rec(gulf).redheads});
 const before=state(),pending=copy(rec(key).pendingVisits);
 assert.ok(pending.some(p=>p.group==='sardines')&&pending.some(p=>p.group==='redheads'));
 sim.restorePopulation(copy(sim.populationSnapshot()),land,ecology);
 assert.deepEqual(state(),before);
 assert.deepEqual(copy(rec(key).pendingVisits),pending);
 const archive={hour:sim.bioHours,...state()};
 archiveSites(archive,land,0,sim.time);
 const frozen=copy(archive);
 for(const group of ['sardines','redheads']){
  const live=state()[group],trip=returnSites({...sim,time:sim.time+.5},land,gulf,archive,group,0);
  const step=(list,dt,t)=>stepBottomSites(list,dt,{land,ecology,seaLevel:0,bioHours:sim.bioHours,time:sim.time+t});
  step(trip,0,.5);
  for(let i=1;i<=12;i++)step(live,1/24,i/24);
  const a=trip.find(q=>q.transferred&&q.releaseAlarm),b=live.find(q=>q.id===a.id);
  assert.ok(Math.hypot(a.x-x,a.z-z)>.001);
  for(const k of ['x','y','z','yaw','vx','vy','vz'])near(a[k],b[k],1e-6);
  assert.deepEqual(copy(archive),frozen);
 }
});
