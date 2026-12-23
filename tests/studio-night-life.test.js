import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {worldAtShore,CoastalFaunaSim,collectFaunaEllipsoids,CoastalFaunaView} from '../src/asset-studio/coastal-fauna.js';
import {stepNight,lightResponse,localActivity} from '../src/asset-studio/night-life/forage.js';
import {nightById,seedNight,darkness,excitation,microhabitat} from '../src/asset-studio/night-life/residents.js';
import {posture} from '../src/asset-studio/night-life/anatomy.js';
import {driveWalker} from '../src/asset-studio/ground-stride.js';
import {advanceRemains} from '../src/asset-studio/coastal-carrion.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {Vector3} from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import {notice} from '../src/asset-studio/animal-attention.js';
import {placeReturn} from '../src/asset-studio/wildlife-travel.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {available} from '../src/asset-studio/wildlife-presence.js';
const land=new Wetland(2187,{dayOfYear:150,solarHour:22,airTemperature:26},null,1,initialRunup);
const sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
eco.reset(2187,land.climate);
Object.assign(sim,{ecology:eco,habitatTravel:true,smallBedWildlife:true,sketchWildlife:true,speciesCare:true});
const ctx={land:{climate:land.climate,height:()=>0},time:0,seaLevel:-.4,habitatTravel:true,ecology:eco,carcasses:[],failing:[]};
const make=s=>({id:34,axial:s.axial,guild:'decomposers',lifeStage:'adult',pace:s.pace,speciesId:s.id,decomposer:true,
 activity:1,visibility:1,nightGrowth:1,alive:true,sessile:!s.pace,emerged:true,phase:0,homeX:0,homeZ:0,x:0,y:.5*s.height,z:0,yaw:0,rank:.4,
 vx:0,vy:0,vz:0,stamina:1,energy:.3,sizeScale:1,foodSector:'gulf:0',len:s.length,height:s.height,width:s.width,color:s.color,bedY:0,sectorKey:'gulf:0'});
function run(a,duration,order,dt=.05){
 for(let t=0;t<duration-.00001;t+=dt){
  ctx.time+=dt;
  if(order)driveWalker(a,dt,ctx,order);
  else stepNight(a,dt,ctx);
 }
}

const all=[...nightById.values()],mobile=all.filter(s=>s.pace),walkers=mobile.filter(s=>!s.axial);
const still={speed:0,heading:0};
const carAt=x=>({x,z:0,y:0,radius:.11,len:.26,height:.09,foodSector:'gulf:0',nutrition:1,unitMass:.008});
const near=(a,b,epsilon=1e-9)=>assert.ok(Math.abs(a-b)<epsilon,`${a} versus ${b}`);

test('solar elevation gates every eater even under clouds, daylight only collapses the last outline',()=>{
 const climate={...land.climate,dayOfYear:155};
 assert.equal(darkness({...climate,solarHour:12,cloudCover:1}),0);
 assert.ok(darkness({...climate,solarHour:19})>0&&darkness({...climate,solarHour:19})<1);
 assert.ok(darkness({...climate,solarHour:23})>.5);
 for(const s of all){
  const a=make(s);
  ctx.carcasses=[carAt(.2)];
  lightResponse(a,0,.3);
  assert.ok(!available(a,eco)&&a.visibility>0&&a.visibility<1);
  run(a,.5);
  lightResponse(a,0,30);
  assert.ok(a.visibility<.001&&!a.emerged&&!a.mealMass&&a.x===0);
  lightResponse(a,1,2);
  run(a,6);
  assert.ok(a.visibility>.15&&a.emerged,s.id);
 }
 ctx.carcasses=[];
});

test('colonies require accessible litter and moisture, draw from one budget and return nutrients',()=>{
 const pool=()=>eco.foodAt('detritusPool','gulf:0');
 const paid=()=>eco.energyFlow.withdrawn;
 const released=()=>eco.energyFlow.recycled+eco.energyFlow.exported;
 for(const s of all.filter(s=>!s.pace)){
  const x=make(s),y=make(s);
  x.visibility=x.nightGrowth=y.visibility=y.nightGrowth=0;
  const start=pool(),before=paid(),out=released();
  run(x,4);
  assert.ok(x.nightGrowth>0&&x.mealMass>0&&pool()<start);
  near(paid()-before,x.mealMass);
  near(released()-out,x.mealMass);
  stepNight(y,1,{...ctx,seaLevel:.6});
  stepNight(y,1,{...ctx,seaLevel:-3});
  stepNight(y,1,{...ctx,ecology:{decompose:()=>0}});
  assert.equal(y.nightGrowth,0);
  assert.ok(!y.mealMass&&!available(x,eco));
 }
});

test('mouth contact and the last shared ration limit scavenging for every mobile form',()=>{
 for(const s of mobile){
  const a=make(s),car=carAt(s.hip?1.3:s.axial?.13:.27);
  ctx.carcasses=[car];
  eco.energyFlow.carrion=car.unitMass;
  const out=eco.energyFlow.recycled+eco.energyFlow.exported;
  run(a,.25);
  assert.equal(car.nutrition,1);
  run(a,10);
  assert.ok(car.nutrition<1&&a.mealMass>0,s.id);
  assert.ok(Math.abs(posture(a).mouth.y-.0225)<.045,s.id);
  near(a.mealMass,(1-car.nutrition)*car.unitMass);
  near(eco.energyFlow.carrion,car.nutrition*car.unitMass);
  near(eco.energyFlow.recycled+eco.energyFlow.exported-out,a.mealMass);
  near(eco.decompose(car.foodSector,.5,car),car.unitMass-a.mealMass);
  assert.equal(eco.decompose(car.foodSector,.5,car),0);
 }
 ctx.carcasses=[];
});

test('large scavengers accelerate after failing grounded prey and leave healthy or small animals alone',()=>{
 for(const s of mobile.filter(s=>s.hip)){
  const prey={id:17,alive:true,emerged:true,energy:.65,x:3,y:.07,z:0,height:.13,len:.44,sizeScale:1};
  let deaths=0;
  ctx.failing=[prey];ctx.onDeath=()=>deaths++;
  const a=make(s);
  run(a,1);
  assert.equal(a.state,'searching');
  prey.energy=.034;prey.sizeScale=.25;
  run(a,.1);assert.equal(a.state,'searching');
  prey.sizeScale=1;prey.airborne=true;
  run(a,.1);assert.equal(a.state,'searching');
  prey.airborne=false;
  run(a,.8);
  assert.equal(a.state,'pursuing');
  assert.ok(a.speed>s.pace*1.5,s.id);
  assert.equal(prey.energy,.034);
  prey.energy=.7;
  run(a,.1);assert.equal(a.state,'searching');
  prey.energy=.032;
  run(a,12);
  assert.equal(deaths,1,s.id);
  assert.ok(!a.mealMass);
 }
 ctx.failing=[];
});

test('each walker drives planted legs, turns, follows attention and carries articulated appendages',()=>{
 for(const s of walkers){
  const a=make(s);
  run(a,1,{...still,speed:s.pace});
  assert.ok(a.x>.55*s.pace&&a.stride.contacts>0,s.id);
  const last=structuredClone(a.stride.tail.nodes.at(-1));
  run(a,.05,{speed:s.pace,heading:1.5});
  assert.ok(Math.abs(a.yaw)<.42);
  const tail=a.stride.tail.nodes.at(-1);
  assert.ok(Math.hypot(last.x-tail.x,last.z-tail.z)<s.pace*.27);
  run(a,1.6,{speed:s.pace,heading:1.5});
  assert.ok(a.yaw>1&&a.z>0,s.id);
  run(a,1,{speed:0,heading:a.yaw});
  assert.ok(a.speed<.1*s.pace,s.id);
  notice(a,'scrap','food',a.x+1,a.y,a.z,1,ctx.time,2);
  run(a,.55,{speed:0,heading:a.yaw});
  assert.ok(Math.abs(posture(a).yaw-a.yaw)>.42,s.id);
  const body=structuredClone(a.stride);
  const world=Object.assign(new CoastalFaunaSim(2187),{agents:[a],land:ctx.land});
  for(const d of [.3,3,15]){
   const ell=collectFaunaEllipsoids(world,{x:a.x,y:a.y,z:a.z+d},36,[],null,null,1,550);
   assert.ok(ell.length&&ell.every(p=>Number.isFinite(p.cx+p.cy+p.cz)));
  }
  assert.deepEqual(a.stride,body);
 }
});

test('every walker can be caught, carried, dropped, land and flee',()=>{
 for(const s of walkers){
  const a=make(s);
  run(a,.4,still);
  const world=Object.assign(new CoastalFaunaSim(2187),{time:ctx.time,agents:[a],land:ctx.land,habitatTravel:true});
  const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim:world,view:{islandShore:{}}});
  const p=new Vector3().copy(a.stride.tail.nodes.at(-1));
  assert.equal(fauna.beginGrab(p,.005),1,s.id);
  const grip={mass:1},drop=struggle(grip,fauna.hand);
  grip.struggle(new Vector3(),{velocity:new Vector3()},1/60);
  fauna.moveGrab(p.add(new Vector3(.21,.3,.18)));
  assert.ok(a.carried&&a.stride.held&&a.stride.feet.every(f=>!f.plant),s.id);
  const x=a.x,z=a.z;
  assert.ok(a.y>.5*a.height+.17);
  drop();fauna.endGrab();
  assert.ok(a.releaseAlarm&&!a.carried);
  run(a,.05);
  assert.equal(a.state,'falling',s.id);
  run(a,1.8);
  assert.ok(Math.hypot(a.x-x,a.z-z)>.025&&!a.stride.held&&a.stride.contacts,s.id);
 }
});

test('natural sectors supply every form, with articulated checkpoints and terrain-constrained returns',()=>{
 const found=new Map();
 for(let i=0;i<16&&found.size<all.length;i++){
  sim.spawnSector(i,land,'gulf');
  for(const a of sim.agents)if(a.decomposer&&a.emerged)found.set(a.speciesId,a);
 }
 assert.equal(found.size,all.length);
 for(const a of found.values())if(!a.sessile)driveWalker(a,.05,{land,seaLevel:0,time:1},{heading:a.yaw+.3,speed:.12});
 const json=p=>JSON.parse(JSON.stringify(p));
 const save=json(sim.populationSnapshot());
 sim.restorePopulation(save,land,eco);
 for(const prev of found.values()){
  const a=sim.agents.find(p=>p.speciesId===prev.speciesId&&p.x===prev.x);
  assert.ok(a?.decomposer&&a.emerged,prev.speciesId);
  near(prev.nightGrowth,a.nightGrowth);
  if(a.sessile)continue;
  assert.deepEqual(json(a.spine??a.stride),json(prev.spine??prev.stride));
  const x=a.x,z=a.z;
  placeReturn(sim,a.sectorKey,a,0,30,null,0,land);
  assert.ok(a.x!==x||a.z!==z,a.speciesId);
  near(a.x,(a.spine??a.stride).x);near(a.z,(a.spine??a.stride).z);
  near(a.bedY,land.height(a.x,a.z));
 }
});


test('a planted stroke needs purchase even when the target is straight ahead',()=>{
 for(const s of walkers){
  const a=make(s);
  const space={...ctx,land:{...ctx.land,frictionAt:()=>0}};
  for(let j=0;j<32;j++)driveWalker(a,1/32,space,{speed:s.pace,heading:0});
  assert.ok(a.stride.feet.some(f=>f.slip>0),s.id);
  assert.ok(Math.abs(a.x)<s.pace*.16,s.id);
 }
});

test('whole beach clock gates regional mineralization, local feeding, and daylight fade without losing matter',()=>{
 const e=new CoastalEcologySim({sketchWildlife:true,naturalOrigins:true});
 const beach=new Wetland(2187,{...land.climate,solarHour:12},null,1,initialRunup);
 e.reset(2187,beach.climate);
 const world=Object.assign(new CoastalFaunaSim(2187),{land:beach,ecology:e,sketchWildlife:true,
  smallBedWildlife:true,habitatTravel:true});
 world.spawnSector(0,beach,'gulf');
 const locals=world.agents.filter(a=>a.decomposer),sea={seaLevel:0,height:()=>0};
 assert.ok(locals.length>7&&locals.every(a=>!available(a,e)&&!a.visibility));
 const past=e.energyFlow.mineralized;
 const step=hour=>{
  beach.climate.solarHour=hour;
  e.step(.08,beach.climate);
  world.step(.06,beach,null,sea,e);
 };
 step(12);
 assert.equal(e.energyFlow.mineralized,past);
 for(let i=0;i<14;i++)step(22);
 assert.ok(e.energyFlow.mineralized>past);
 assert.ok(locals.some(a=>a.sessile&&a.emerged&&a.mealMass>0));
 assert.ok(locals.some(a=>a.stride?.night&&available(a,e)));
 const before=locals.map(a=>[a.mealMass,a.x,a.z,a.visibility]);
 const dark=e.energyFlow.mineralized;
 step(12);
 assert.equal(e.energyFlow.mineralized,dark);
 locals.forEach((a,i)=>{
  assert.ok(!available(a,e)&&!a.emerged);
  assert.deepEqual([a.mealMass,a.x,a.z],before[i].slice(0,3));
  if(before[i][3])assert.ok(a.visibility>0&&a.visibility<before[i][3]);
 });
 for(const error of Object.values(e.shoreBalance()))near(error,0,1e-8);
 const old=new CoastalFaunaSim(2187);
 old.spawnSector(0,beach,'gulf');
 assert.ok(!old.agents.some(a=>a.decomposer));
});


test('without other eaters the same carcass loses tissue only on the dark part of its clock',()=>{
 const car={...carAt(0),ttl:120};
 const e={foodAt:()=>0,consumeRemains:(car,n)=>{car.nutrition-=n;}};
 const world={carcasses:[car],hiddenRemains:[],land:ctx.land,ecology:e};
 advanceRemains(world,3,0,-1,0);
 near(car.nutrition,1);
 advanceRemains(world,2,0,-1,1);
 assert.ok(car.nutrition<1);
 assert.ok(car.film>0);
 const cover=car.film;
 const after=car.nutrition;
 advanceRemains(world,3,0,-1,0);
 near(car.nutrition,after);
 assert.ok(car.film<cover);
});

test('a legless scavenger propels its body with ground reaction, can be pinched in the middle and escapes after release',()=>{
 const s=nightById.get('black-worm');
 const centre=a=>{
  const n=a.spine.body.nodes;
  return n.reduce((sum,p)=>sum+p.x*p.m,0)/n.reduce((sum,p)=>sum+p.m,0);
 };
 const slide=make(s),a=make(s);
 for(const b of [slide,a]){
  const surface=b===a?ctx:{...ctx,land:{...ctx.land,frictionAt:()=>0}};
  driveWalker(b,0,surface);
  const x=centre(b);
  for(let i=0;i<90;i++)driveWalker(b,1/30,surface,{speed:s.pace,heading:0});
  if(b===slide)near(centre(b),x,1e-7);
  else assert.ok(centre(b)>x+.1);
 }
 const {nodes}=a.spine.body;
 assert.equal(nodes.length,25);
 const z=nodes.at(-1).z;
 run(a,.033,{speed:s.pace,heading:1.2},1/30);
 assert.ok(Math.abs(z-nodes.at(-1).z)<.014);
 run(a,2,{speed:s.pace,heading:1.2},1/30);
 assert.ok(a.spine.course>.65&&a.z>.09);
 const world=Object.assign(new CoastalFaunaSim(2187),{time:ctx.time,agents:[a],land:ctx.land,habitatTravel:true});
 const rig=structuredClone(a.spine);
 for(const d of [.3,3,15]){
  const ell=collectFaunaEllipsoids(world,{x:a.x,y:a.y,z:a.z+d},36,[],null,null,1,550);
  assert.ok(ell.length&&ell.every(p=>Number.isFinite(p.cx+p.cy+p.cz)));
 }
 assert.deepEqual(a.spine,rig);
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim:world,view:{islandShore:{}}});
 const p=new Vector3().copy(nodes[12]);
 assert.equal(fauna.beginGrab(p,.002),1);
 const pin=a.spine.body.pin;
 assert.ok(pin.i>=10&&pin.i<=14);
 const grip={mass:1},drop=struggle(grip,fauna.hand);
 for(let i=0;i<15;i++){
  grip.struggle(new Vector3(),{velocity:new Vector3()},1/60);
  fauna.moveGrab(p.add(new Vector3(.004,.009,0)));
  run(a,1/60,null,1/60);
 }
 assert.ok(a.carried&&nodes[pin.i].y>.1&&nodes[0].y<nodes[pin.i].y);
 drop();fauna.endGrab();
 assert.ok(!a.spine.body.pin&&a.releaseAlarm);
 const x=a.x;
 run(a,1.2,null,1/30);
 assert.ok(!a.carried&&a.contacts&&Math.abs(a.x-x)>.01);
});

test('the scanning tip leads the feet and tracks an object with the same physical head that bites',()=>{
 const a=make(nightById.get('forktail'));
 let lo=0,hi=0;
 for(let i=0;i<90;i++){
  run(a,1/60,still,1/60);
  const {head,mouth}=posture(a);
  assert.equal(head,mouth);
  assert.equal(head,a.stride.tail.nodes.at(-1));
  assert.ok(head.x>a.x+.075&&head.y>=head.r-1e-6);
  lo=Math.min(lo,head.z-a.z);
  hi=Math.max(hi,head.z-a.z);
 }
 assert.ok(lo<-.032&&hi>.032);
 for(const sign of [1,-1]){
  notice(a,'scrap','food',a.x+.127,.022,a.z+.121*sign,1,ctx.time,2);
  run(a,.68,still,1/60);
  assert.ok((posture(a).head.z-a.z)*sign>.043);
 }
});

test('only tapetal eyes carry the directional return, and film has a soft patterned margin',()=>{
 const world=Object.assign(new CoastalFaunaSim(2187),{land:ctx.land});
 for(const s of all){
  const a=make(s);
  if(s.pace)driveWalker(a,0,ctx);
  world.agents=[a];
  const rows=collectFaunaEllipsoids(world,{x:0,y:.1,z:.4},40,[],null,null,1,800);
  assert.ok(rows.length>0,s.name);
  assert.equal(rows.filter(p=>p.retroreflection>0).length,s.hip?2:0,s.name);
  if(s.aggregate){
   assert.ok(rows.every(p=>p.soft>.8&&p.density<1));
   assert.ok(rows.some(p=>p.b>p.r*2)&&rows.some(p=>p.r>p.b));
  }
 }
});

test('darkness, overhead cover and nearby tissue increase emergence without making daytime active',()=>{
 const open=microhabitat(ctx.land,0,0,0);
 const dip=microhabitat({height:(x,z)=>Math.hypot(x,z)*1.4},0,0,0);
 const dusk=.38,world={land:ctx.land,carcasses:[],hiddenRemains:[]};
 assert.ok(dip.shade>open.shade);
 const roofLand={height:()=>0};
 setBarriers(roofLand,{version:1,parts:[{x:0,y:.42,z:0,hx:.3,hy:.3,hz:.3,g:{radius:.3}}]});
 const roof=microhabitat(roofLand,0,0,0);
 assert.ok(roof.shade>.9);
 setBarriers(roofLand,null);
 assert.equal(microhabitat(roofLand,0,0,0).shade,open.shade);
 function visible(patch,level,foodX){
  world.carcasses=foodX==null?[]:[carAt(foodX)];
  let n=0;
  for(let i=0;i<100;i++){
   const a={...make(nightById.get('coal-grub')),...patch,threshold:(i+.5)/100};
   if(localActivity(a,level,world)>.15)n++;
  }
  return n;
 }
 assert.equal(visible(dip,0,0),0);
 assert.ok(visible(open,dusk)>0);
 assert.ok(visible(dip,dusk)>visible(open,dusk));
 assert.ok(visible(open,.92)>visible(open,dusk));
 assert.ok(visible(open,.84,.15)>visible(open,.84,8));
 assert.ok(excitation({...dip,threshold:.12},.93)>excitation({...open,threshold:.12},dusk));
 const lunar=Array.from({length:12},(_,i)=>darkness({...land.climate,solarHour:23,moonOffsetDeg:30*i-180}));
 assert.ok(Math.max(...lunar)-Math.min(...lunar)>.19);
});

test('colonies span exposed and sheltered ground, horn sizes span orders of magnitude and young shoots can depend on films',()=>{
 const sites=[];
 let r=781;
 const rng=()=>((r=Math.imul(r,1664525)+1013904223>>>0)/4294967296);
 for(const bay of [true,false])for(let i=0;i<24;i++){
  seedNight(land,worldAtShore,i*48+24,rng,a=>sites.push(a),bay,eco,(bay?'bay:':'gulf:')+i);
 }
 const bands=new Set(sites.map(a=>Math.floor(land.shoreDistance(a.x,a.z)/45)));
 for(let i=0;i<6;i++)assert.ok(bands.has(i));
 const horns=sites.filter(a=>a.speciesId==='ink-horn');
 const sizes=horns.map(a=>a.height);
 assert.ok(Math.min(...sizes)<.026&&Math.max(...sizes)>1.25);
 const linked=horns.filter(a=>a.onFilm);
 assert.ok(linked.length>1&&linked.length<horns.length*.6);
 for(const a of linked){
  const film=sites.find(p=>p.matKey===a.onFilm);
  assert.ok(film&&Math.hypot(a.x-film.x,a.z-film.z)<film.width*.25);
 }
 const x=make(nightById.get('ink-horn'));
 Object.assign(x,{onFilm:'test',nightGrowth:0});
 const films=new Map([['test',0]]);
 stepNight(x,.16,{...ctx,films});
 assert.equal(x.nightGrowth,0);
 films.set('test',.86);
 stepNight(x,.16,{...ctx,films});
 assert.ok(x.nightGrowth>0&&x.mealMass>0);
});

test('large horn stems stay rooted separately on sloping sand and distant films stay finite',()=>{
 const world=Object.assign(new CoastalFaunaSim(2187),{land:ctx.land});
 const a=make(nightById.get('ink-horn'));
 for(const k of ['height','len','width','y'])a[k]*=10;
 world.agents=[a];
 const stand=slope=>collectFaunaEllipsoids(world,{x:0,y:1,z:3},40,[],{land:ctx.land,height:(x,z)=>slope*z},null,1,800);
 const flat=stand(0);
 assert.equal(flat.length,72);
 for(const slope of [.41,-.28]){
  const rows=stand(slope);
  for(let i=0;i<rows.length;i++){
   const side=Math.floor(i/24)-1;
   near(rows[i].cy-flat[i].cy,slope*a.len*(side*.31-.28),1e-6);
   assert.ok(rows[i].bedAligned);
  }
 }
 world.agents=[];
 world.carcasses=[{...carAt(0),film:.76}];
 const rows=collectFaunaEllipsoids(world,{x:0,y:1,z:20},40);
 assert.ok(rows.some(e=>e.soft>.9));
 for(const e of rows)assert.ok(Number.isFinite(e.cy+e.ax+e.sz+e.thirdRatio));
});

test('a travelling pressure wave drives a continuous sole and loads its support in return',()=>{
 const s=nightById.get('cowl-slug'),a=make(s),surface={height:()=>-.04};
 const slab={x:0,y:-.005,z:0,hx:.4,hy:.005,hz:.4,id:4,handle:11,friction:.75,
  axes:[1,0,0,0,1,0,0,0,1],g:{box:[.4,.005,.4]}};
 const loads=[],space={...ctx,land:surface,physics:{animalLoads:loads}};
 setBarriers(surface,{version:1,parts:[slab]});
 const peaks=new Set();
 let low=Infinity,high=0;
 for(let i=0;i<60;i++){
  loads.length=0;
  driveWalker(a,1/60,space,{speed:s.pace,heading:0});
  const {feet,contacts}=a.stride;
  assert.equal(contacts,feet.length);
  assert.ok(feet.every(f=>f.load>0&&!f.swing&&f.plant&&f.ky==null));
  const peak=feet.reduce((m,f)=>f.load>m.load?f:m);
  peaks.add(peak.x-a.x<0?'rear':'front');
  assert.equal(loads.length,feet.length);
  if(!i)assert.ok(loads.reduce((n,r)=>n+r.impulse.x,0)<0);
  if(i>=20){
   low=Math.min(low,a.vx);
   high=Math.max(high,a.vx);
  }
 }
 assert.equal(peaks.size,2);
 assert.ok(low>s.pace*.8&&high-low<s.pace*.07);
 // Allow the animal to rest, then move the ground underneath it.
 for(let i=0;i<30;i++)driveWalker(a,1/60,space,still);
 let version=1;
 for(const hz of [15,30,60,120]){
  const start=a.x,base=slab.x;
  for(let i=1;i<=hz;i++){
   slab.x=base+.05*i/hz;
   setBarriers(surface,{version:++version,parts:[slab]});
   driveWalker(a,1/hz,space,still);
  }
  near(a.x-start,.05,.004);
 }
 setBarriers(surface,null);
 const y=a.y;
 driveWalker(a,1/60,space,still);
 assert.equal(a.stride.contacts,0);
 assert.ok(a.y<y);
 for(let i=0;i<20;i++)driveWalker(a,1/60,space,still);
 near(a.y,.5*a.height-.04,1e-5);
 assert.ok(a.stride.contacts);
});

test('old mat records keep their growth and receive the new cohort only once',()=>{
 const e=new CoastalEcologySim({sketchWildlife:true});
 e.reset(2187,land.climate);
 const world=Object.assign(new CoastalFaunaSim(2187),{land,ecology:e,habitatTravel:true,smallBedWildlife:true,sketchWildlife:true});
 for(let i=0;i<3;i++)world.spawnSector(i,land,'gulf');
 const count=id=>world.agents.filter(a=>a.speciesId===id).length;
 const mats=count('black-mat'),slugs=count('cowl-slug');
 assert.ok(mats&&slugs);
 const old=world.populationSnapshot();
 for(const [,entry] of old.active){
  entry.nightResidents=true;
  entry.rows=entry.rows.filter(row=>row[0]!=='cowl-slug');
  for(const row of entry.rows)if(row[0]==='black-mat'){
   row[0]='indigo-film';
   row[24].nightGrowth=.443;
  }
 }
 world.restorePopulation(old,land,e);
 assert.equal(count('black-mat'),mats);
 assert.equal(count('cowl-slug'),slugs);
 assert.equal(count('indigo-film'),0);
 for(const a of world.agents.filter(a=>a.speciesId==='black-mat'))near(a.nightGrowth,.443);
 const one=world.agents.find(a=>a.speciesId==='cowl-slug');
 one.alive=false;
 world.restorePopulation(world.populationSnapshot(),land,e);
 assert.equal(count('cowl-slug'),slugs-1);
});

test('porcelain caps keep their individual lean, spread and three pits through a change in detail',()=>{
 const a=make(nightById.get('porcelain-cap'));
 const world=Object.assign(new CoastalFaunaSim(2187),{agents:[a],land:ctx.land});
 const render=d=>collectFaunaEllipsoids(world,{x:0,y:.05,z:d},30,[],null,null,1,800);
 const outline=rows=>rows.filter(e=>e.r>.06).map(e=>[e.cx,e.cy,e.cz,e.ax,e.ay,e.az,e.thirdRatio]);
 const ratios=[],leans=[];
 for(let i=0;i<24;i++){
  a.rank=i/24;
  const close=render(.45);
  const pits=close.filter(e=>e.r<.01);
  assert.equal(pits.length,9);
  // The two outer pits bracket the central slit. Compare their
  // separation to the slit length in the cap's own tilted plane.
  const [left,right,slit]=pits.slice(3,6);
  const dy=right.cy-left.cy,dz=right.cz-left.cz;
  ratios.push(Math.hypot(dy,dz)/(slit.thirdRatio*Math.hypot(slit.sx,slit.sy,slit.sz)));
  leans.push(Math.atan2(dy,dz));
  assert.deepEqual(outline(render(7)),outline(close));
  assert.deepEqual(render(.45),close);
 }
 assert.ok(Math.max(...ratios)>2.5*Math.min(...ratios));
 assert.ok(Math.min(...leans)<-.23&&Math.max(...leans)>.23);
});
