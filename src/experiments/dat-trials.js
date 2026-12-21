// CPU reference for small, fully enumerated contact problems. SI units.
import {Vector3,Triangle,Matrix3} from 'three';
import {Deformable} from '../deformable.js';
import {FabricContacts} from '../fabric-contact.js';
import {RodWorld} from '../xpbd-rod.js';
import {node,truncate,edgeDistance} from './planar-dat.js';

const vec=(x,y,z)=>new Vector3(x,y,z);
const ids=[0,1,2];
function pose(t,edges){
 const s=.4*(1-2*t),x=.045*(2*t-1);
 return edges?
  [vec(-.1,-.1*s,0),vec(.1,.1*s,0),vec(-.1,-.1*s,-.004),
   vec(x,-.0045,-.1),vec(x,-.0045,.1),vec(x+.003,-.0045,-.1)]:
  [vec(-.1,-.1*s,-.1),vec(.1,.1*s,-.1),vec(0,0,.15),
   vec(x,-.0045,0),vec(x+.003,-.0045,0),vec(x,-.0045,.003)];
}

// Compare five actual layer projections with/without an additional guard.
// Always enumerate all six vertex–face and nine edge–edge pairs, independent
// of the candidate cache. This separates narrow phase quality from timing.
export function foldTrial(kind,{passes=0,iterations=5,mass=1,recenter=false,sweeps=0,projector=truncate}={}){
 const edges=kind==='edges';
 const start=pose(0,edges);
 const target=kind==='slide'?start.map((p,i)=>p.clone().addScaledVector(vec(0,0,1),i<3?0:.03))
  :pose(kind==='single'?.5:1,edges);
 const solver=new FabricContacts(.002),nodes=start.map(()=>node()),pairs=[];
 const bodies=[0,3].map(offset=>{
  const sheet=new Deformable(3);
  for(const i of ids)sheet.node(i,start[i+offset].toArray(),offset?1:mass,false);
  sheet.previous.set(sheet.positions);
  solver.add(sheet,ids);
  return sheet;
 });
 const a=nodes.slice(0,3),b=nodes.slice(3);
 for(const i of ids){
  pairs.push([[a[i]],b],[[b[i]],a]);
  for(const j of ids)pairs.push([[a[i],a[(i+1)%3]],[b[j],b[(j+1)%3]]]);
 }
 const projected=target.map(p=>p.clone());
 let unresolved=0;
 function run(observe){
  unresolved=0;
  for(let i=0;i<6;i++)target[i].toArray(bodies[i<3?0:1].positions,3*(i%3));
  let limits=0;
  for(let k=0;k<iterations;k++){
   if(projector!==truncate)for(let i=0;i<6;i++){
    (nodes[i].before??=vec()).fromArray(bodies[i<3?0:1].positions,3*(i%3));
   }
   solver.solve();
   if(!passes)continue;
   for(let i=0;i<6;i++){
    const body=bodies[i<3?0:1],offset=3*(i%3);
    nodes[i].w=body.inverseMass[i%3];
    nodes[i].at.fromArray(body.previous,offset);
    nodes[i].goal.fromArray(body.positions,offset);
   }
   const stats=projector(nodes,pairs,passes,{sweeps,observe:k===iterations-1?observe:null});
   unresolved+=stats.unresolved??0;
   limits+=stats.hits;
   // Diagnostic for a free, isolated two-body system. A common translation
   // preserves every relative trajectory but is invalid in a pinned scene.
   const offset=vec();
   if(recenter&&k===iterations-1){
    for(let i=0;i<6;i++)offset.addScaledVector(relative.subVectors(target[i],nodes[i].at),i<3?mass:1);
    offset.divideScalar(3*(mass+1));
   }
   for(let i=0;i<6;i++)nodes[i].at.add(offset).toArray(bodies[i<3?0:1].positions,3*(i%3));
  }
  for(let i=0;i<6;i++)projected[i].fromArray(bodies[i<3?0:1].positions,3*(i%3));
  return limits;
 }
 const relative=vec();
 function measure(){
  const path=[start];
  const limits=run(ps=>path.push(ps.map(p=>p.at.clone())));
  if(!passes)path.push(projected);
  const residual=vec(),torque=vec();
  for(let i=0;i<6;i++){
   residual.addScaledVector(relative.subVectors(projected[i],target[i]),i<3?mass:1);
   torque.addScaledVector(vec().crossVectors(start[i],relative),i<3?mass:1);
  }
  return {limits,unresolved,angularError:torque.length()*60,advance:projected[3].distanceTo(start[3]),momentumError:residual.length()*60,
   minGap:minGap(path,edges),chord:minGap([start,projected],edges)};
 }
 return {run,measure};
}

// Independent path check on the witness point or crossing edges. Both
// witnesses remain in the finite features' interiors in the fold fixtures.
function minGap(path,edges){
 let gap=Infinity;
 const p=path[0].map(()=>vec()),tri=new Triangle(),normal=vec(),d=vec();
 for(let k=1;k<path.length;k++)for(let i=0;i<=128;i++){
  p.forEach((v,j)=>v.lerpVectors(path[k-1][j],path[k][j],i/128));
  if(edges)normal.crossVectors(d.subVectors(p[1],p[0]),normal.subVectors(p[4],p[3])).normalize();
  else tri.set(p[0],p[1],p[2]).getNormal(normal);
  if(normal.y<0)normal.negate();
  gap=Math.min(gap,normal.dot(d.subVectors(p[3],p[0])));
 }
 return gap;
}

// The branch is a kinematically driven capsule with free angular progress.
// Limit all its points together, then use the actual rotation, not its chord.
// Interpolation error on an interval is at most radius * angle² / 8.
export function cordTrial(kind,{passes=0,friction=.45,iterations=5,sweeps=0,projector=truncate,rotation=.75}={}){
 const wrap=kind==='wrap',fast=kind==='crossing';
 const world=new RodWorld({hz:240,iterations,gravity:fast?0:-9.81});
 const dt=1/world.hz,L=.14,R=.04,r=.004,offset=.045;
 const wood=world.add({points:[[-L,0,0],[L,0,0]],pins:[0,1],radius:R,friction});
 const cord=world.add({points:wrap?Array.from({length:15},(_,i)=>{
  const t=Math.PI*i/14;
  return [0,offset*Math.sin(t),offset*Math.cos(t)];
 }):[[0,fast?.08:offset,-.22],[0,fast?.08:offset,.22]],radius:r,friction,damping:0,
  pins:wrap?[0,14]:[],stretch:1e-6,bend:1.2});
 if(!wrap)for(const v of cord.vel)v.set(0,fast?-40:0,fast?0:.9);
 let angle=0,goal=0,limits=0,overlaps=0,min=Infinity,maxStrain=0;
 const place=(p,t)=>{p[0].set(-L*Math.cos(t),-L*Math.sin(t),0);p[1].copy(p[0]).negate();};
 wood.solve=()=>place(wood.p,goal);
 const branch=wood.p.map(node),rope=cord.p.map(node),nodes=[...branch,...rope];
 const pairs=cord.edges.map((e,i)=>[branch,[rope[i],rope[i+1]]]);
 const axis=branch.map(p=>p.at);
 const turn={
  nodes:branch,
  get padding(){return L*(goal-angle)**2/8;},
  advance(){angle+=(goal-angle)*Math.min(branch[0].limit,branch[1].limit);place(axis,angle);}
 };
 const scratch=vec(),a=vec(),b=vec(),bar=[vec(),vec()];
 const steps=fast?1:wrap?120:60;
 let unresolved=0,pinError=0;
 const drive={nodes:branch,pivot:vec(),travel:vec(),axis:vec(0,0,1),angle:0};
 const pins=cord.p.map(p=>p.clone());
 for(let frame=1;frame<=steps;frame++){
  const before=angle;
  goal=wrap?rotation*frame/steps:0;
  world.advance(dt);
  if(passes){
   for(const [list,rod] of [[branch,wood],[rope,cord]])for(let i=0;i<list.length;i++){
    list[i].w=rod.w[i];list[i].at.copy(rod.prev[i]);list[i].goal.copy(rod.p[i]);
   }
   drive.angle=goal-before;
   const result=projector(nodes,pairs,passes,{clearance:R+r,turn,sweeps,drive});
   if(projector!==truncate)angle=Math.atan2(axis[1].y,axis[1].x);
   limits+=result.hits;overlaps+=result.overlaps??0;unresolved+=result.unresolved??0;
   for(const [list,rod] of [[branch,wood],[rope,cord]]){
    list.forEach((p,i)=>rod.p[i].copy(p.at));rod.finish(dt);
   }
  }else angle=goal;
  maxStrain=Math.max(maxStrain,cord.maxStrain());
  for(let i=0;i<pins.length;i++)if(!cord.w[i])pinError=Math.max(pinError,cord.p[i].distanceTo(pins[i]));
  // Sample the actual reconstructed physics tick, including rotational sweep.
  for(let j=0;j<=32;j++){
   const t=j/32;place(bar,before+t*(angle-before));
   for(let i=0;i<cord.edges.length;i++){
    a.lerpVectors(cord.prev[i],cord.p[i],t);b.lerpVectors(cord.prev[i+1],cord.p[i+1],t);
    min=Math.min(min,edgeDistance(a,b,bar[0],bar[1],scratch)-R-r);
   }
  }
 }
 return {limits,overlaps,unresolved,pinError,minGap:min,angle,maxStrain,travel:cord.p[0].z+.22,height:cord.p[0].y,contacts:world.contacts};
}

// A free cylindrical body meets a crossing strand. There are no pins or
// outside forces. Inertia is in the start-of-tick world frame.
export function freeStrike(projector,{mass=.08,offset=.064,speed=40,spin=0,dt=1/240}={}){
 const ps=Array.from({length:4},node),branch=ps.slice(0,2);
 const L=.14,R=.04,clearance=R+.004;
 ps[0].at.x=-L;ps[1].at.x=L;
 ps[2].at.set(offset,.08,-.08);ps[3].at.set(offset,.08,.08);
 const transverse=mass*(L*L/3+R*R/4);
 const drive={mass,inertia:new Matrix3().set(mass*R*R/2,0,0,0,transverse,0,0,0,transverse),
  nodes:branch,pivot:vec(),travel:vec(),axis:vec(0,0,1),angle:spin*dt};
 for(let i=0;i<4;i++){
  const p=ps[i];p.w=i<2?0:50;
  p.goal.copy(p.at);
  if(i<2)p.goal.applyAxisAngle(drive.axis,drive.angle);
  else p.goal.y-=dt*speed;
 }
 const from=ps.map(p=>p.at.clone());
 const {hits,unresolved,motion}=projector(ps,[[branch,ps.slice(2)]],5,{drive,clearance});
 const impulse=motion.linear.divideScalar(dt),angular=motion.angular.divideScalar(dt);
 const P=impulse.clone(),J=angular.clone(),v=vec(),q=from.map(()=>vec());
 const axis=motion.rotation.clone().normalize(),angle=motion.rotation.length();
 const omega=motion.rotation.clone().divideScalar(dt);
 let energy=.5*(mass*motion.travel.lengthSq()/(dt*dt)+omega.dot(v.copy(omega).applyMatrix3(drive.inertia)));
 for(let i=2;i<4;i++){
  const p=ps[i];
  energy+=.5*p.at.distanceToSquared(from[i])/(p.w*dt*dt);
  v.subVectors(p.at,p.goal).divideScalar(p.w*dt);
  P.add(v);J.add(vec().crossVectors(from[i],v));
 }
 let minGap=Infinity;
 for(let j=0;j<=512;j++){
  const t=j/512;
  for(let i=0;i<2;i++)q[i].copy(from[i]).applyAxisAngle(axis,t*angle).addScaledVector(motion.travel,t);
  for(let i=2;i<4;i++)q[i].lerpVectors(from[i],ps[i].at,t);
  minGap=Math.min(minGap,edgeDistance(...q,v)-clearance);
 }
 return {hits,unresolved,minGap,momentumError:P.length(),angularError:J.length(),
  recoil:motion.travel.y/dt,omega:omega.z,impulse:impulse.y,angularImpulse:angular.z,
  energyBefore:.5*transverse*spin*spin+.02*speed*speed,energy};
}
