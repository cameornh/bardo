import test from 'node:test';
import assert from 'node:assert/strict';
import {PerspectiveCamera,Vector3,Ray} from 'three';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,shellBedAt,collectFaunaEllipsoids,worldAtShore} from '../src/asset-studio/coastal-fauna.js';
import {walker,seat,sweepShellBeds} from '../src/asset-studio/clam-vault.js';
import {stepShellBeds,resumeShellBed} from '../src/asset-studio/giant-clam.js';
import {shellObstacles} from '../src/asset-studio/clam-physiology.js';
import {animalMass,dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {checkReturnStep} from '../src/asset-studio/wildlife-travel.js';
import {animalContacts} from '../src/asset-studio/island-shore/loose-impact.js';
import {carrionAxes,volume} from '../src/asset-studio/immersed-body.js';
import {StudioWalk} from '../src/asset-studio/walk.js';
import {WildlifeHover} from '../src/asset-studio/wildlife-hover.js';

const beach=()=>new Wetland(2187,{dayOfYear:155,solarHour:12},null,1,initialRunup);
const survey=(land,i=0)=>shellBedAt(land,i,land.seed,true);
const close=(x,y,tol=1e-7)=>assert.ok(Math.abs(x-y)<=tol,x+' vs '+y);
const standing=a=>({x:a.x,y:a.y+seat*a.len+walker.eye,z:a.z});
function run(land,shellBed,t,other={},hz=30){
 const ctx={land,seaLevel:0,...other};
 for(let i=0;i<Math.round(t*hz);i++)stepShellBeds([{shellBed}],1/hz,ctx);
 return ctx;
}

test('adult dimensions, clearances and daylight equilibrium across the occupied shelf',t=>{
 const land=beach(),residents=[],pearls=[];
 let clearance=Infinity,lo=Infinity,hi=0,total=0;
 for(let i=-80;i<=80;i++){
  const bed=survey(land,i);
  const adults=bed.filter(b=>b.valves);
  for(const a of adults){
   lo=Math.min(lo,a.len);hi=Math.max(hi,a.len);total+=a.len;
   assert.ok(a.len>=6&&a.len<9.1&&a.height>3.3);
   assert.equal(a.valves.length,2);
   assert.equal(a.valves[0].side,-a.valves[1].side);
   const p=bed.find(q=>q.loose&&q.x===a.x&&q.z===a.z);
   close(animalMass(a)+(p?animalMass(p):0),a.len**3*(.045*2650+.022*1050));
   // Measure the free stroke of the standing capsule under closed lips.
   const b=structuredClone(a),player=standing(b);
   run(land,[b],3,{stimuli:{player}},15);
   assert.ok(b.hinge.angle<.001);
   const to={...player,y:player.y+5};
   assert.ok(sweepShellBeds([{shellBed:[b]}],player,to));
   clearance=Math.min(clearance,to.y-player.y);
   residents.push(a);
   if(p)pearls.push(p);
  }
 }
 for(const [i,b] of residents.entries())for(let k=i+1;k<residents.length;k++){
  const q=residents[k];
  if(Math.abs(b.x-q.x)>10||Math.abs(b.z-q.z)>10)continue;
  assert.ok(Math.hypot(b.x-q.x,b.z-q.z)>(b.len+q.len)*.5);
 }
 assert.ok(clearance>.18);
 assert.ok(pearls.length>.1*residents.length);
 const sample=residents.slice(0,40);
 sample.push(...pearls.filter(p=>sample.some(b=>b.valves&&b.x===p.x&&b.z===p.z)));
 const before=structuredClone(sample);
 run(land,sample,20,{},15);
 for(const [i,b] of sample.entries()){
  close(b.y,before[i].y,.001);
  if(b.valves){
   close(b.hinge.energyJ,b.hinge.capacityJ);
   close(b.hinge.angle,before[i].hinge.angle);
  }
 }
 t.diagnostic(JSON.stringify({adults:residents.length,pearls:pearls.length,lo,hi,mean:total/residents.length,clearance}));
});

test('the live walk camera can dive, stand, hit the ceiling and rise once stored energy is exhausted',()=>{
 const land=beach(),bed=survey(land),a=bed[0],camera=new PerspectiveCamera();
 const sectorRecords=new Map([['gulf:0',{shellBed:bed}]]);
 const view={camera,controls:{target:new Vector3(),update(){}},sea:{height:()=>0},islandShore:{},sand:land,
  garden:{land,fauna:{sim:{agents:[],sectorRecords}}}};
 camera.position.set(a.x,1,a.z);
 const walk=new StudioWalk(view);
 walk.enter();
 const player=camera.position;
 const go=(key,t)=>{
  for(let i=0;i<t*30;i++){
   walk.step(1/30,new Set([key]));
   run(land,bed,1/30,{stimuli:{player}});
  }
 };
 go('KeyQ',4);
 close(player.y,standing(a).y,.001);
 assert.equal(a.state,'closed');
 const held=a.hinge.energyJ;
 const middle=player.clone();
 go('KeyW',.1);
 assert.ok(player.distanceTo(middle)>.24&&player.y>middle.y);
 go('KeyS',.1);go('KeyQ',.6);
 close(player.y,middle.y,.001);
 go('Space',4);
 assert.ok(player.y<a.y+.36*a.len&&a.hinge.energyJ<held);
 go('Space',10);
 assert.ok(a.hinge.spent&&a.hinge.angle>.6&&player.y>0);
 // Orbiting the player-free interior does not renew the withdrawal.
 walk.exit();
 run(land,bed,120,{},10);
 close(a.hinge.energyJ,a.hinge.capacityJ);
 assert.ok(!a.hinge.spent&&a.hinge.angle>.6);
});

test('the same opening admits moving wildlife and large solids, rejects neighbours and braces at a blocked lip',()=>{
 const land=beach(),[adult,p]=survey(land);
 function body(h,w=.57,z=0){
  return {len:w,height:h,width:w,x:adult.x-z*Math.sin(adult.yaw),y:adult.y+seat*adult.len+h/2,
   z:adult.z+z*Math.cos(adult.yaw),emerged:true,yaw:adult.yaw};
 }
 const trial=(b,extra={})=>{
  const a=structuredClone(adult);
  run(land,[a],3,{agents:[b],...extra});
  return a;
 };
 assert.ok(trial(body(.11,.11)).hinge.angle>.6);
 assert.ok(trial(body(1,.62,adult.len*.44)).hinge.angle>.6);
 assert.ok(trial({...body(1),alive:false}).hinge.angle>.6);
 assert.ok(trial({...body(1),y:adult.y+.48*adult.len}).hinge.angle>.6);
 const b=body(1),shut=trial(b);
 assert.ok(shut.hinge.angle<.001);
 const r=body(1);
 const rock={px:r.x,pz:r.z,floor:r.y-.5,lift:0,thickness:1,radius:.34};
 const withRock=trial(p,{sea:{stones:{local:new Map([[1,rock]])}}});
 assert.ok(withRock.hinge.angle<.001);
 const tall=body(4),braced=trial(tall);
 assert.ok(braced.hinge.angle>.04&&braced.hinge.angle<.45&&braced.state==='braced');
 run(land,[braced],14,{agents:[tall]});
 assert.ok(braced.hinge.spent&&braced.hinge.angle>.55);
 const start={...b};
 function rise(a){
  const v={...b,y:a.y+.6*a.len};
  checkReturnStep(v,start.x,start.y,start.z,land,0,0,shellObstacles(new Map([[0,{shellBed:[a]}]])));
  return v.y;
 }
 assert.ok(rise(adult)>adult.y+.5*adult.len);
 close(rise(shut),start.y);
});

test('a spent ligament opens passively in darkness, with recovery limited by incoming light',()=>{
 const land=beach(),[a]=survey(land),stimuli={player:standing(a)};
 const b=structuredClone(a);
 run(land,[a],6,{stimuli},60);run(land,[b],6,{stimuli},15);
 close(a.hinge.energyJ,b.hinge.energyJ,.01);
 land.climate.solarHour=0;
 run(land,[a],12,{stimuli});
 assert.equal(a.hinge.energyJ,0);
 assert.ok(a.hinge.spent&&a.hinge.angle>.6);
 const restored=JSON.parse(JSON.stringify(a));
 resumeShellBed({shellBed:[restored]},90,land);
 close(restored.hinge.energyJ,0);
 land.climate.solarHour=12;
 resumeShellBed({shellBed:[restored]},150,land);
 close(restored.hinge.energyJ,restored.hinge.capacityJ);
 assert.ok(!restored.hinge.spent);
});

function live(){
 const land=beach();
 const eco=new CoastalEcologySim({naturalOrigins:true,barrierWildlife:true,sketchWildlife:true});
 eco.reset(2187,land.climate);
 const sim=Object.assign(new CoastalFaunaSim(2187),{habitatTravel:true,subtidalLife:true,smallBedWildlife:true,
  sketchWildlife:true,land,ecology:eco});
 sim.spawnSector(0,land,'gulf');
 const bed=()=>sim.sectorRecords.get('gulf:0').shellBed;
 const view=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const restore=()=>sim.restorePopulation(JSON.parse(JSON.stringify(sim.populationSnapshot())),land,eco);
 return {sim,view,land,bed,restore,eco};
}

test('moderate contact and a hard strike against carbonate leave the hinge, exposed tissue can rupture',()=>{
 const land=beach(),[adult]=survey(land);
 function strike(speed,closed){
  const a=structuredClone(adult);
  if(closed)a.hinge.angle=0;
  const sim={agents:[],sectorRecords:new Map([[0,{shellBed:[a]}]])};
  const props={view:{garden:{fauna:{sim}}},land},dt=.4;
  const s={px:a.x,pz:a.z,floor:-20,lift:20+a.y+(closed?4:1),radius:.07,thickness:.14,
   vx:0,vy:-speed,vz:0,invMass:1/3.5};
  const contacts=animalContacts(props,{height:()=>0},dt);
  contacts.sweep(s,dt);
  return [a,contacts.hit.part?.materialId];
 }
 const [light]=strike(6,false),[hard,part]=strike(17,false),[covered,shield]=strike(17,true);
 assert.ok(light.alive&&light.alarm);
 assert.equal(part,'clam-mantle');
 assert.equal(shield,'shell-calc');
 assert.ok(!hard.alive&&covered.alive);
});

test('a live hinge keeps its identity through restore, released carbonate and flesh conserve mass and translation',()=>{
 const {sim,view,land,bed,restore,eco}=live();
 const a=bed()[0],pearl=bed()[1],ids=a.valves.map(v=>v.id);
 const player=standing(a),snapshot=structuredClone(a);
 const rows=collectFaunaEllipsoids(sim,player,10).filter(r=>r.clam);
 assert.equal(rows.length,3);
 assert.equal(new Set(rows.map(r=>r.clam[2])).size,3);
 assert.deepEqual(a,snapshot);
 for(let i=0;i<50;i++){
  sim.stimuli.setPlayer(player,.05);
  sim.step(.05,land,{speed:1,x:1,z:0},null,eco);
 }
 const energy=a.hinge.energyJ;
 const hover=new WildlifeHover({surfacePicking:true});
 const inside=new Vector3().copy(player);
 const closed=collectFaunaEllipsoids(sim,inside,10,[],null,hover.record);
 const roof=hover.pick(new Ray(inside,new Vector3(0,1,0)),closed,null);
 assert.equal(roof.animal,a);
 assert.match(roof.propLabel,/closed · closing energy [1-9][0-9]%/);
 restore();
 const b=bed()[0];
 assert.deepEqual(b.valves.map(v=>v.id),ids);
 close(b.hinge.energyJ,energy);
 assert.equal(b.state,'closed');
 b.alive=false;b.vx=.43;
 const count=sim.carcasses.length;
 stepShellBeds(sim.sectorRecords.values(),0,{land,seaLevel:0,ecology:eco},sim);
 const [left,right,p]=bed(),car=sim.carcasses.at(-1);
 assert.equal(sim.carcasses.length,count+1);
 assert.deepEqual([left.id,right.id],ids);
 assert.equal(p.id,pearl.id);
 const wet=volume(carrionAxes(car))*car.densityKgM3;
 close(animalMass(left)+animalMass(right)+wet,animalMass(b));
 close(animalMass(left)*left.vx+animalMass(right)*right.vx+wet*car.vx,animalMass(b)*b.vx);
 for(const q of [left,right]){
  assert.ok(!q.hinge&&q.valve);
  assert.ok(envelope(q,dimensions(q)).every(e=>e.valveSide===q.side&&e.materialId==='shell-calc'));
 }
 const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
 const hit=view.pickGrab(new Ray(new Vector3(b.x+6*s,b.y,b.z-6*c),new Vector3(-s,0,c)),null,15);
 assert.equal(hit.animal,left);
 assert.equal(view.beginGrab(hit.point,.08,left),1);
 const z=right.z,x=right.x;
 view.moveGrab(hit.point.clone().add(new Vector3(4*s,2,-4*c)),new Vector3());
 view.endGrab();
 close(right.x,x);close(right.z,z);
 run(land,bed(),3);
 assert.ok(Math.hypot(left.x-right.x,left.z-right.z)>3.9);
 close(left.y,land.height(left.x,left.z)+left.height/2,.001);
 restore();
 const travel=along=>sim.ensureSectorsAround(...worldAtShore(land,-212,along),land);
 travel(1250);sim.time+=30;travel(24);
 assert.deepEqual(bed().filter(q=>q.valve).map(q=>q.id),ids);
 assert.equal(bed().filter(q=>q.id===pearl.id).length,1);
 assert.ok(!bed().some(q=>q.id===b.id));
});
