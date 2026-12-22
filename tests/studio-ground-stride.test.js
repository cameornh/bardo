import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {Shelters} from '../src/asset-studio/animal-shelter.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {mouseLandmarks} from '../src/asset-studio/beach-mouse.js';
import {stepStride,sampleStride} from '../src/asset-studio/ground-stride.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {applyLoads} from '../src/asset-studio/animal-support.js';
import {changeFood,PATCH_COUNT} from '../src/asset-studio/coastal-food.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {world} from '../tools/coastal-recovery.mjs';

const key='gulf:0';
const mouse=()=>({kind:'mice',x:0,y:0,z:0,yaw:0,size:.09,bed:0,visits:0,rank:0,phase:0,
 homeX:-1.9,homeZ:1.9,vacantUntil:0,state:'searching',present:true});
const env=()=>({land:{height:()=>0,climate:{solarHour:23,dayOfYear:150,airTemperature:26}},
 time:0,seaLevel:-1,habitatTravel:true,bioHours:1,foodSector:key,ecology:new CoastalEcologySim()});
const box=(x,y,z,hx,hy,hz)=>({x,y,z,hx,hy,hz,id:4,handle:11,friction:.76,
 axes:[1,0,0,0,1,0,0,0,1],g:{box:[hx,hy,hz]}});
const dist=(p,q)=>Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z);
const tick=(a,c,dt=1/60,heading=0,speed=.24)=>{
 c.time+=dt;
 stepStride(a,dt,c,{heading,speed});
 return a.stride;
};
function detail(a,c,lag=0){
 const sim={agents:[],sectorRecords:new Map([[key,{duneSites:[a]}]]),land:c.land,
  time:c.time,poseLag:lag,shapedBeachMouse:true};
 return collectFaunaEllipsoids(sim,{x:.3,y:.2,z:.2},10,[]);
}

test('a turn loads planted paws, trails a free tail, and brakes without a final pivot',()=>{
 for(const hz of [15,60]){
  const a=mouse(),ctx=env();
  const dt=1/hz;
  stepDuneSites([a],0,ctx);
  const tip=()=>a.stride.tail.nodes.at(-1),start=structuredClone(tip());
  const feet=structuredClone(a.stride.feet);
  stepDuneSites([a],dt,ctx);
  assert.ok(a.yaw>0&&a.yaw<.4&&dist(start,tip())<.011);
  assert.ok(a.stride.feet.some(f=>f.plant&&f.load>0));
  for(const [i,f] of a.stride.feet.entries()){
   if(f.plant)assert.ok(dist(f,feet[i])<1e-6);
   assert.ok(Math.abs(Math.hypot(f.kx-f.hx,f.ky-f.hy,f.kz-f.hz)-(i%2?.011:.013))<1e-7);
  }
  for(let i=1;i<hz;i++){
   const old=a.yaw;
   tick(a,ctx,dt,Math.PI/2);
   assert.ok(Math.abs(a.yaw-old)<dt*10);
  }
  assert.ok(a.z>.17&&Math.abs(a.yaw-Math.PI/2)<.025);
  const atStop={...tip()};
  for(let i=0;i<hz;i++)tick(a,ctx,dt,Math.PI/2,0);
  assert.ok(dist(atStop,tip())>.002&&Math.hypot(a.vx,a.vz)<.001);
  const atRest={...tip()};
  tick(a,ctx,dt,Math.PI/2,0);
  assert.ok(dist(atRest,tip())<.0002);
 }
});

test('slip, loss of support and a moving body change the same stroke',()=>{
 const dry=mouse(),ice=mouse(),c=env(),slippery=env();
 slippery.land.frictionAt=()=>0;
 for(let i=0;i<15;i++){
  tick(dry,c);tick(ice,slippery);
 }
 assert.ok(dry.x>.045&&Math.abs(ice.x)<.001);
 assert.ok(ice.stride.feet.some(f=>f.slip>.005));
 c.land.height=()=>-.25;
 tick(dry,c);
 assert.ok(dry.stride.contacts===0&&dry.y<0&&dry.y>-.01);
 const a=mouse(),ctx=env(),log=box(0,.0025,0,.2,.0025,.1),loads=[];
 a.bed=a.y=.005;
 ctx.physics={animalLoads:loads};
 setBarriers(ctx.land,{version:1,parts:[log]});
 tick(a,ctx,1/60,0,0);
 const first=a.stride.feet[0].x;
 for(let i=1;i<=15;i++){
  const angle=.005*i;
  log.x=.002*i;
  log.axes=[Math.cos(angle),0,Math.sin(angle),0,1,0,-Math.sin(angle),0,Math.cos(angle)];
  setBarriers(ctx.land,{version:i+1,parts:[log]});
  tick(a,ctx,1/60,0,0);
 }
 const foot=a.stride.feet[0];
 assert.ok(Math.abs(foot.x-(log.x+log.axes[0]*first+log.axes[6]*(-.0115)))<1e-6);
 assert.ok(a.x>.02&&foot.plant);
 let fx=0,fy=0;
 const body={isDynamic:()=>true,applyImpulseAtPoint(j){fx+=j.x;fy+=j.y;}};
 const physics={bodies:new Map([[4,{body,colliders:[{handle:7}]}]])};
 applyLoads(physics,loads);assert.equal(fy,0);
 physics.bodies.get(4).colliders[0].handle=11;
 applyLoads(physics,loads);
 assert.ok(fx<0&&fy<-.14);
});

test('a wedged tail resists a pull and transmits tension only while the obstacle remains',()=>{
 const a=mouse(),c=env(),loads=[];
 for(let i=0;i<30;i++)tick(a,c,1/60,0,0);
 const q=a.stride.tail.nodes.at(-1);
 const stick=box(q.x+.005,.001,q.z,.003,.001,.008);
 c.physics={animalLoads:loads};
 setBarriers(c.land,{version:1,parts:[stick]});
 for(let i=0;i<15;i++)tick(a,c);
 assert.ok(a.x<.01&&a.stride.tail.load>.05);
 assert.ok(loads.reduce((v,p)=>v+p.impulse.x,0)>.03);
 setBarriers(c.land,null);loads.length=0;
 for(let i=0;i<15;i++)tick(a,c);
 assert.ok(a.x>.04&&a.stride.tail.load<.02);
 assert.equal(loads.length,0);
});

test('an exit route from cover still needs traction to drive the body',()=>{
 const escape=mu=>{
  const c=env(),a=mouse(),s=c.shelters=new Shelters();
  c.seaLevel=-.1;
  c.land.frictionAt=()=>mu;
  s.tile=()=>[];
  a.coverRun={until:1.35,angle:Math.PI/2};
  for(let i=0;i<10;i++){
   c.time+=1/60;
   s.begin({agents:[a]},c.land,c.seaLevel);
   stepDuneSites([a],1/60,c);
   assert.equal(a.state,'scurrying away');
   assert.equal(a.stride.x,a.x);
   assert.equal(a.stride.z,a.z);
  }
  return a;
 };
 const still=escape(0),running=escape(.82);
 assert.ok(Math.abs(still.yaw)<.01&&Math.hypot(still.x,still.z)<.001);
 assert.ok(running.yaw>.4&&Math.hypot(running.x,running.z)>.002);
});

test('an occluded cricket cannot update the remembered target or feed a mouse through a wall',()=>{
 const c=env(),a=mouse();
 const e=c.ecology=world(2187,150);
 changeFood(e,'sand-field-cricket.adults',key,.8/PATCH_COUNT);
 e.startShoreBudget();
 const bug={kind:'sand-field-cricket',present:true,adult:true,x:.18,z:.09,y:.006,bed:0};
 const hunt=()=>{c.time+=1/60;stepDuneSites([a],1/60,c,[bug]);};
 hunt();assert.equal(a.attention?.kind,'prey');
 setBarriers(c.land,{version:1,parts:[box(.094,.05,0,.01,.05,.3)]});
 bug.z=-.075;
 for(let i=0;i<16;i++)hunt();
 assert.equal(a.attention.z,.09);assert.ok(bug.present);
 assert.ok(mouseLandmarks(a).nose.z>a.z);
 setBarriers(c.land,null);
 for(let i=0;i<120&&bug.present;i++)hunt();
 assert.equal(a.state,'eating cricket');
 assert.ok(!bug.present);
 for(let i=0;i<10;i++)hunt();
 const paws=a.stride.feet.filter((_,i)=>i%2);
 for(const f of paws){
  assert.ok(!f.plant&&f.load===0);
  assert.ok(dist(f,mouseLandmarks(a).nose)<.010);
  const visible=detail(a,c).filter(e=>e.mouse.name==='foot');
  assert.ok(visible.some(row=>dist(f,{x:row.cx,y:row.cy,z:row.cz})<.003));
 }
});

test('drawing, sensing, an interpolated tail grab and release use the articulated body',()=>{
 const a=mouse(),c=env();
 for(let i=0;i<6;i++)tick(a,c,1/60,1);
 const sample=sampleStride(a,.5),saved=structuredClone(a);
 const close=detail(a,c,.5);
 const nose=close.find(p=>p.mouse.name==='nose');
 assert.ok(dist(mouseLandmarks(sample).nose,{x:nose.cx,y:nose.cy,z:nose.cz})<1e-8);
 assert.deepEqual(a,saved);
 const sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{habitatTravel:true,land:c.land,ecology:c.ecology,poseLag:.5});
 sim.sectorRecords.set(key,{duneSites:[a]});
 const hand=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const tail=sample.stride.tail.nodes.at(-1),point=new Vector3(tail.x,tail.y,tail.z);
 assert.equal(hand.beginGrab(point,.0009),1);
 hand.moveGrab(point.add(new Vector3(.08,.13,0)));
 const posed={...a};
 for(let i=0;i<15;i++)stepDuneSites([a],1/60,c);
 assert.equal(dist(posed,a),0);
 assert.ok(a.stride.contacts===0&&a.stride.tail.nodes.at(-1).y<a.y-.015);
 const before=a.yaw;
 hand.endGrab();
 assert.ok(a.releaseAlarm);
 assert.equal(a.yaw,before);
 for(let i=0;i<40;i++)stepDuneSites([a],1/60,c);
 assert.ok(dist(a,posed)>.10);
});

test('a live turn survives a save, a decision worker handoff and a camera change',()=>{
 const land=new Wetland(2187,{dayOfYear:150,solarHour:23,airTemperature:26});
 const sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 eco.reset(2187,land.climate);
 Object.assign(sim,{ecology:eco,habitatTravel:true,shapedBeachMouse:true});
 sim.spawnSector(0,land);
 const find=()=>sim.sectorRecords.get(key).duneSites.find(a=>a.kind==='mice');
 const a=find();a.rank=0;
 const c={...env(),land,ecology:eco};
 for(let i=0;i<4;i++)tick(a,c,1/60,a.yaw+1);
 const save=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(save,land,eco);
 const restored=find();
 assert.deepEqual(restored.stride,JSON.parse(JSON.stringify(a.stride)));
 const wind={x:0,z:1,speed:0},graph=new WildlifeState();
 const worker=new DecisionWorld({state:structuredClone(graph.encode({sim,eco})),seed:land.seed,
  climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,
  props:{assets:[],placed:[]},barrierRunup:land.barrierRunup});
 const input=habitatInput({garden:{land,fauna:{sim}},camera:{position:{x:a.x,z:a.z}}},{},wind);
 const old=restored.x;
 worker.step({...input,liveShore:true,dt:.05,tick:1});
 graph.apply(structuredClone(worker.graph.encode(worker.root)));
 assert.notEqual(restored.x,old);
 const latest=worker.root.sim.sectorRecords.get(key).duneSites.find(a=>a.kind==='mice');
 assert.deepEqual(restored.stride,latest.stride);
 const before=structuredClone(restored.stride);
 for(const d of [.2,5])collectFaunaEllipsoids(sim,{x:a.x,y:a.y+.05,z:a.z+d},15,[],null,null,d,640);
 assert.deepEqual(restored.stride,before);
});
