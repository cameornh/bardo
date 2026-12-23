import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {axialBody,stepAxial} from '../src/asset-studio/axial-motion.js';
import {notice} from '../src/asset-studio/animal-attention.js';
import {links,sampleSpine,spinePose} from '../src/asset-studio/serpentine.js';
import {setBarriers} from '../src/asset-studio/wildlife-barriers.js';
import {CoastalEcologySim} from '../src/asset-studio/coastal-ecology.js';
import {CoastalFaunaSim,CoastalFaunaView,collectFaunaEllipsoids} from '../src/asset-studio/coastal-fauna.js';
import {stepDuneSites} from '../src/asset-studio/coastal-dune-fauna.js';
import {struggle} from '../src/asset-studio/island-shore/struggle.js';
import {dimensions} from '../src/asset-studio/wildlife-anatomy.js';
import {envelope} from '../src/asset-studio/wildlife-envelope.js';
import {Wetland} from '../src/asset-studio/wetland.js';
import {initialRunup} from '../src/asset-studio/barrier-geology.js';
import {smallWildlifeView} from '../src/asset-studio/wildlife-camera.js';

const dt=1/60,drive={speed:.38,heading:0};
const snake=()=>({kind:'snakes',size:1.1,x:0,y:1,z:0,bed:1,yaw:0,phase:0,
 visits:0,rest:0,rank:0,homeX:-4,homeZ:4,vacantUntil:0,present:true});
const centre=nodes=>{
 const c=new Vector3();let mass=0;
 for(const q of nodes){mass+=q.m;c.addScaledVector(q,q.m);}
 return c.divideScalar(mass);
};
function stretch({nodes,length}){
 let error=0;
 for(let i=1;i<nodes.length;i++){
  const p=nodes[i-1],q=nodes[i];
  error=Math.max(error,Math.abs(Math.hypot(q.x-p.x,q.y-p.y,q.z-p.z)/length-1));
 }
 return error;
}
function fixture(mu=.74){
 const a=snake(),land={height:()=>1,frictionAt:()=>mu};
 const physics={animalLoads:[]},ctx={land,physics,time:0};
 const body=axialBody(a,land);
 const tick=(command=drive)=>{ctx.time+=dt;stepAxial(a,dt,ctx,command);};
 return {a,land,body,tick,ctx,loads:physics.animalLoads};
}
function beam(x,z,hx,hz){
 return {x,y:1,z,hx,hy:.2,hz,id:37,handle:13,axes:[1,0,0,0,1,0,0,0,1],g:{box:[hx,.2,hz]}};
}

test('a free wave needs external traction, travels in different orientations and comes to rest',()=>{
 for(const [mu,yaw] of [[0,0],[.04,0],[.74,0],[.74,Math.PI/2]]){
  const land={height:()=>1,frictionAt:()=>mu},a=snake();
  a.yaw=yaw;
  const body=axialBody(a,land),start=centre(body.nodes);
  let peak=0;
  for(let i=0;i<240;i++){
   stepAxial(a,dt,{land},{...drive,heading:yaw});
   peak=Math.max(peak,Math.abs(a.z));
   assert.ok(stretch(body)<.005);
  }
  const d=centre(body.nodes).sub(start);
  if(!mu)assert.ok(Math.hypot(d.x,d.z)<1e-8&&peak>.08);
  else if(mu<.1)assert.ok(d.x>.1&&d.x<.7);
  else assert.ok(d.x*Math.cos(yaw)+d.z*Math.sin(yaw)>1.3);
  for(let i=0;i<100;i++)stepAxial(a,dt,{land});
  if(mu>.1)assert.ok(body.nodes.every(q=>Math.hypot(q.vx,q.vz)<.01));
 }
});

test('mid-body contact slides, gives the obstacle an impulse and can propel an otherwise slipping body',()=>{
 for(const wall of [false,true]){
  const {a,body,land,tick,loads}=fixture(wall?.74:0),q=body.nodes[12];
  const post=wall?beam(.30,0,.03,3):beam(q.x,q.z+.05,.03,.02);
  const start=centre(body.nodes);
  setBarriers(land,{version:1,parts:[post]});
  for(let i=0;i<140;i++){
   tick();
   assert.ok(stretch(body)<.015);
   for(const p of body.nodes)assert.ok(Math.abs(p.x-post.x)>=post.hx||Math.abs(p.z-post.z)>=post.hz);
  }
  assert.ok(loads.length&&loads.every(l=>l.id===post.id&&l.handle===post.handle));
  if(wall){
   assert.ok(a.x<.253&&a.x>.23);
   setBarriers(land,{version:2,parts:[]});
   for(let i=0;i<120;i++)tick();
   assert.ok(a.x>.46);
  }else{
   assert.ok(centre(body.nodes).distanceTo(start)>.1);
   assert.ok(loads.some(l=>Math.abs(l.impulse.z)>.0001));
  }
 }
});

test('a turn and a new focus propagate without snapping, including across draw and restore',()=>{
 const {a,ctx,body,tick,land}=fixture();
 const sim={land,agents:[],sectorRecords:new Map([['gulf:0',{duneSites:[a]}]])};
 let step=0;
 for(let i=0;i<120;i++){
  const old=body.nodes.map(q=>new Vector3().copy(q));
  tick({...drive,heading:1.57});
  for(const [j,q] of body.nodes.entries())step=Math.max(step,old[j].distanceTo(q));
 }
 assert.ok(a.z>.8&&step<.05);
 const snapshot=structuredClone(a),other=structuredClone(a);
 for(const [pixels,distance] of [[240,9],[900,.4],[340,28]]){
  const rows=collectFaunaEllipsoids(sim,{x:a.x,y:a.y+distance,z:a.z},40,[],null,null,.5,pixels);
  assert.ok(rows.length>=links);
 }
 assert.deepEqual(a,snapshot);
 for(let i=0;i<50;i++){
  tick(null);stepAxial(other,dt,ctx);
 }
 assert.deepEqual(a,other);
 const targets=[-1,1].map(sign=>{
  const v=structuredClone(a);
  const angle=v.yaw+sign*.74;
  notice(v,'meal','prey',v.x+Math.cos(angle),v.y+.02,v.z+Math.sin(angle),1,ctx.time,1);
  for(let j=0;j<25;j++)stepAxial(v,dt,{land,time:ctx.time+j*dt});
  return v;
 });
 assert.ok(targets[1].yaw-targets[0].yaw>1);
 assert.deepEqual(targets[0].spine.joints,targets[1].spine.joints);
});

test('a middle grip lifts the contacted link, gravity loads both ends and release preserves the bend',()=>{
 const {a,ctx,body,land}=fixture();
 const sim=new CoastalFaunaSim(2187),ecology=new CoastalEcologySim();
 Object.assign(ctx,{ecology,habitatTravel:true,drivenSpines:true,seaLevel:0,bioHours:0,foodSector:'gulf:0'});
 Object.assign(sim,{land,ecology,habitatTravel:true,sectorRecords:new Map([['gulf:0',{duneSites:[a]}]])});
 const fauna=Object.assign(Object.create(CoastalFaunaView.prototype),{sim,view:{islandShore:{}}});
 const p=new Vector3().copy(body.nodes[12]);
 assert.equal(fauna.beginGrab(p,.005),1);
 assert.equal(body.pin.i,12);
 const grip={mass:fauna.hand[0].mass},release=struggle(grip,fauna.hand);
 const advance=()=>{ctx.time+=dt;stepDuneSites([a],dt,ctx);};
 let reaction=0;
 for(let i=0;i<94;i++){
  if(i<60)p.y+=.012;
  const force=new Vector3(0,9.81,0);
  grip.struggle(force,{position:p,velocity:new Vector3()},dt);
  fauna.moveGrab(p);advance();
  assert.ok(stretch(body)<.06);
  if(i>60)reaction+=Math.abs(body.pin.fy);
 }
 assert.ok(reaction>0&&a.carried);
 assert.ok(p.distanceTo(body.nodes[12])<.01&&a.y<p.y-.25&&body.nodes[24].y<p.y-.1);
 const bend=structuredClone(a.spine.joints),yaw=a.yaw;
 release();fauna.endGrab();
 assert.deepEqual(a.spine.joints,bend);
 assert.ok(a.releaseAlarm&&!a.carried&&!body.pin&&a.yaw===yaw);
 for(let i=0;i<60;i++)advance();
 assert.ok(body.nodes.every(q=>q.y>=1+q.r-1e-8&&q.y<1.06));
 const pose=sampleSpine(a,.5),hull=envelope(pose,dimensions(a),land);
 for(let j=1;j<=links;j++){
  const p=new Vector3(...spinePose(pose,j-1,land)),q=new Vector3(...spinePose(pose,j,land));
  assert.ok(hull[j].center.distanceTo(p.lerp(q,.5))<1e-8);
 }
});

test('a newly loaded daylight sector offers a real coachwhip before the first frame',()=>{
 const land=new Wetland(2187,undefined,null,1,initialRunup),eco=new CoastalEcologySim();
 eco.reset(2187,land.climate);
 const sim=new CoastalFaunaSim(2187);
 Object.assign(sim,{spectralWildlife:true,smallBedWildlife:true,habitatTravel:true});
 CoastalFaunaView.prototype.configure.call({sim,view:{}},land,eco);
 const [x,,z]=land.transectViewpoints().beach.target;
 sim.ensureSectorsAround(x,z,land);
 const shot=smallWildlifeView(sim,land,'snakes',{x,z});
 assert.ok(shot?.subject?.spine?.body);
 shot.subject.present=false;
 assert.notEqual(smallWildlifeView(sim,land,'snakes',{x,z})?.subject,shot.subject);
});

test('weight and slip pass through material anchors on a moving support',()=>{
 const {a,body,tick,loads,land}=fixture(),start=centre(body.nodes);
 land.height=()=>.8;
 const plank=beam(0,0,3,3);
 plank.y=.8;
 for(let i=0;i<65;i++){
  loads.length=0;
  setBarriers(land,{version:i,parts:[{...plank,z:Math.max(0,i-5)*.001}]});
  tick(null);
 }
 const mass=body.nodes.reduce((s,q)=>s+q.m,0);
 assert.ok(Math.abs(centre(body.nodes).z-start.z-.06)<.002);
 const push=loads.reduce((s,l)=>s+l.impulse.y,0);
 assert.ok(Math.abs(push+9.81*dt*mass)<1e-5);
 setBarriers(land,{version:66,parts:[]});
 for(let i=0;i<35;i++)tick(null);
 assert.ok(Math.abs(a.y-.8)<.001);
});
