import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {driveReptile,sampleStride} from '../src/asset-studio/ground-stride.js';
import {reptileHead,reptileFrame,mouthContact} from '../src/asset-studio/reptile-anatomy.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {notice} from '../src/asset-studio/animal-attention.js';
import {stepEscape} from '../src/asset-studio/island-shore/release-response.js';
import {collectFaunaEllipsoids,CoastalFaunaView,CoastalFaunaSim} from '../src/asset-studio/coastal-fauna.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {WildlifeState} from '../src/asset-studio/wildlife-state.js';
import {DecisionWorld} from '../src/asset-studio/wildlife-decisions.js';
import {habitatInput} from '../src/asset-studio/wildlife-habitat.js';
import {followWildlife} from '../src/asset-studio/wildlife-follow.js';
import {smallWildlifeSeat} from '../src/asset-studio/wildlife-camera.js';

const lizard='racerunner',turtle='diamondback-terrapin';
const animal=(speciesId=lizard,len=.17)=>({
 speciesId,len,guild:speciesId===lizard?'racerunners':'terrapins',
 height:len*(speciesId===lizard?.1:.36),width:len*(speciesId===lizard?.13:.64),
 x:0,y:len*(speciesId===lizard?.068:.188),z:0,yaw:0,phase:0,bedY:0,
 visibility:1,emerged:true,alive:true,energy:1,satiation:.65,stamina:1
});
const env=(mu=.74,seaLevel=-1)=>({land:{height:()=>0,frictionAt:()=>mu,
 climate:{seaLevelOffset:seaLevel,solarHour:8,dayOfYear:150}},time:0,seaLevel,habitatTravel:true});
const tick=(a,c,heading=0,speed=0,h=1/60,depthGoal)=>{
 c.time+=h;
 driveReptile(a,h,c,{speed,heading,depthGoal});
 return a.stride;
};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
for(const id of [lizard,turtle]){
 test(id+' bends into a turn, loads diagonal contacts and brakes at two tick rates',()=>{
  for(const hz of [15,60]){
   const a=animal(id),c=env(1.6),h=1/hz,v=id===lizard?.56:.12;
   const s=tick(a,c,0,0,0),frame=reptileFrame(a);
   const tip=()=>s.tail.nodes.at(-1);
   const start={...tip()};
   const feet=structuredClone(s.feet);
   tick(a,c,Math.PI/2,v,h);
   assert.ok(a.yaw>0&&a.yaw<.6&&distance(start,tip())<.024);
   assert.ok(s.feet.some((f,i)=>f.plant&&f.load>0&&distance(f,feet[i])<1e-7));
   let bend=0;
   for(let i=1;i<hz*1.4;i++){
    const yaw=a.yaw;
    tick(a,c,Math.PI/2,v,h);
    bend=Math.max(bend,Math.abs(s.flex));
    assert.ok(Math.abs(a.yaw-yaw)<11*h);
    for(const [j,f] of s.feet.entries()){
     const length=Math.hypot(f.kx-f.hx,f.ky-f.hy,f.kz-f.hz);
     assert.ok(Math.abs(length-frame.feet[j].l1)<1e-6);
    }
    for(const q of s.tail.nodes)assert.ok(q.y>=q.r-1e-8);
   }
   assert.ok(a.z>v*.72&&Math.abs(a.yaw-Math.PI/2)<.04);
   if(id===lizard)assert.ok(bend>.1);
   else assert.equal(bend,0);
   for(let i=0;i<hz;i++)tick(a,c,Math.PI/2,0,h);
   assert.ok(a.speed<.002);
   const slick=animal(id),ice=env(0);
   for(let i=0;i<hz;i++)tick(slick,ice,0,v,h);
   assert.ok(slick.x<.005&&slick.stride.feet.some(f=>f.slip>.002));
  }
 });

 test(id+' attention, handling, falling and release use the same joints as drawing',()=>{
  const a=animal(id,.151),ctx=env();
  tick(a,ctx);
  const start=reptileHead(a);
  notice(a,'target','prey',.1,.04,.3,.86,ctx.time,2);
  for(let i=0;i<25;i++)tick(a,ctx);
  const look=reptileHead(a);
  assert.ok(look.yaw>.48&&Math.abs(a.yaw)<.03);
  assert.ok(mouthContact(a,look.nose)&&!mouthContact(a,start.nose));
  const sim=new CoastalFaunaSim(413);
  Object.assign(sim,{agents:[a],land:ctx.land,habitatTravel:true,shapedTerrapin:true,time:ctx.time});
  const before=structuredClone(a.stride);
  for(const d of [.24,4,19]){
   const rows=collectFaunaEllipsoids(sim,{x:0,y:.05,z:d},36,[],null,null,1,550);
   assert.ok(rows.length>0&&rows.every(e=>Number.isFinite(e.cx+e.cy+e.cz)));
  }
  assert.deepEqual(a.stride,before);
  const pose=sampleStride(a,.5);
  const aim=id===lizard?pose.stride.tail.nodes.at(-1):look.head;
  const p=new Vector3().copy(aim);
  const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
  assert.equal(fauna.beginGrab(p,.004),1);
  fauna.moveGrab(p.add(new Vector3(.2,.15,.08)));
  assert.ok(a.stride.held&&a.stride.feet.every(f=>!f.plant));
  assert.ok(distance(p,id===lizard?a.stride.tail.nodes.at(-1):reptileHead(a).head)<.007);
  fauna.endGrab();
  assert.ok(a.releaseAlarm);
  const startX=a.x,startZ=a.z;
  const step=()=>{ctx.time+=1/60;stepEscape(a,1/60,ctx);};
  step();
  assert.ok(a.state==='falling'&&a.speed<.002);
  for(let i=0;i<80;i++)step();
  assert.ok(Math.hypot(a.x-startX,a.z-startZ)>.03);
  assert.ok(a.stride.contacts>0&&!a.stride.held);
 });
}

test('whiptail tension reaches a rigid barrier and releases when the barrier moves away',()=>{
 const a=animal(),c=env(),loads=[];
 for(let i=0;i<25;i++)tick(a,c);
 const q=a.stride.tail.nodes.at(-1);
 const stick={x:q.x+.007,y:.002,z:q.z,hx:.004,hy:.002,hz:.02,id:4,handle:11,friction:.76,
  axes:[1,0,0,0,1,0,0,0,1],g:{box:[.004,.002,.02]}};
 c.physics={animalLoads:loads};
 setBarriers(c.land,{version:1,parts:[stick]});
 for(let i=0;i<20;i++)tick(a,c,0,.36);
 assert.ok(a.x<.03&&a.stride.tail.load>.02);
 assert.ok(loads.some(row=>row.handle===11&&row.impulse.x>0));
 setBarriers(c.land,null);
 for(let i=0;i<25;i++)tick(a,c,0,.36);
 assert.ok(a.x>.08);
});

test('the same shell walks, floats, strokes, dives, drifts and regains footing',()=>{
 const a=animal(turtle),c=env();
 for(let j=0;j<30;j++)tick(a,c,0,.12);
 const rig=a.stride,x=a.x;
 assert.ok(rig.contacts&&x>.04);
 c.seaLevel=.035;
 for(let j=0;j<45;j++)tick(a,c,0,.12);
 assert.ok(rig.immersion>0&&rig.paddling===0&&rig.feet.some(f=>f.load>0));
 const edge=a.x;
 c.seaLevel=.38;
 for(let j=0;j<160;j++)tick(a,c,0,.12);
 assert.ok(rig.paddling>.9&&!rig.contacts&&a.x>edge+.04&&a.y>.07);
 for(let j=0;j<120;j++)tick(a,c,Math.PI/2,.12);
 assert.ok(a.yaw>1);
 const surface=a.y;
 for(let j=0;j<120;j++)tick(a,c,Math.PI/2,.12,1/60,.035);
 assert.ok(a.y<surface-.015);
 c.seaLevel=-1;
 for(let j=0;j<50;j++)tick(a,c,a.yaw,0);
 assert.ok(a.stride===rig&&rig.contacts===4&&rig.paddling===0);
 for(const flow of [-.15,0,.15]){
  const b=animal(turtle,.2),water=env(0,.25);
  water.sea={flow:()=>({x:0,z:flow})};b.y=.16;
  for(let j=0;j<100;j++)tick(b,water);
  if(flow)assert.ok(b.z/flow>.32);
  else assert.ok(Math.abs(b.z)<.001&&Math.abs(b.x)<.002);
 }
});

test('a live selected resident keeps its articulated pose across save, decision worker and camera updates',()=>{
 const land=new Wetland(2187,{dayOfYear:150,solarHour:9,airTemperature:26},null,1,initialRunup);
 const sim=new CoastalFaunaSim(2187),eco=new CoastalEcologySim();
 eco.reset(2187,land.climate);
 Object.assign(sim,{ecology:eco,habitatTravel:true,shapedTerrapin:true});
 const find=id=>sim.agents.find(a=>a.speciesId===id);
 for(let i=0;i<8&&(!find(lizard)||!find(turtle));i++){
  sim.spawnSector(i,land,'gulf');sim.spawnSector(i,land,'bay');
 }
 const previous=[find(lizard),find(turtle)];
 for(const a of previous){
  assert.ok(a?.stride?.reptile);
  for(let i=0;i<5;i++)driveReptile(a,1/60,{land,seaLevel:0,time:i/60},{heading:a.yaw+.72,speed:.25});
 }
 const save=JSON.parse(JSON.stringify(sim.populationSnapshot()));
 sim.restorePopulation(save,land,eco);
 for(const a of previous)assert.deepEqual(find(a.speciesId).stride,JSON.parse(JSON.stringify(a.stride)));
 const a=find(lizard),graph=new WildlifeState();
 const worker=new DecisionWorld({state:structuredClone(graph.encode({sim,eco})),seed:land.seed,
  climate:land.climate,material:land.sandMaterial,coastVersion:land.coastVersion,
  props:{assets:[],placed:[]},barrierRunup:land.barrierRunup});
 const shot=smallWildlifeSeat(sim,land,lizard,a);
 const camera={position:new Vector3(...shot.position)},controls={target:new Vector3(...shot.target),update(){}};
 const follow=followWildlife({garden:{land,fauna:{sim}},camera,controls},shot);
 const input=habitatInput({garden:{land,fauna:{sim}},camera},{},{x:0,z:1,speed:0});
 const start=controls.target.clone();
 worker.step({...input,liveShore:true,dt:.05,tick:1});
 graph.apply(structuredClone(worker.graph.encode(worker.root)));
 assert.ok(follow());
 assert.ok(controls.target.distanceTo(start)>1e-5);
 assert.equal(controls.target.x,a.x);
 assert.deepEqual(a.stride,worker.root.sim.agents.find(b=>b.id===a.id).stride);
});
