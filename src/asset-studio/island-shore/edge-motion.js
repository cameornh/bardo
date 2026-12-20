// Compare poses on the swash clock. The old edge is carried to today's
// world by the target's rigid transform so that common motion cancels.
import {Quaternion,Vector3} from 'three';
import {balance,impact,payFrom} from './work-balance.js';
import {sampleFlexible,elementTarget} from './flexible-motion.js';
import {orientation} from './held-pose.js';
import {fixed,rigidEndpoint,exchangeWork} from './contact-work.js';
import {sweepEdges} from './cutting.js';

const V=(...args)=>new Vector3(...args);

export function transported(edges,before,after){
 const turn=after.q.clone().multiply(before.q.clone().invert());
 const carry=p=>p.clone().sub(before.p).applyQuaternion(turn).add(after.p);
 return edges.map(e=>({a:carry(e.a),b:carry(e.b)}));
}

export function sampleTargets(shore){
 const prior=shore.edgePoses,poses=shore.edgePoses=new WeakMap(),moving=[],solids=[];
 function add(id,p,q,r){
  const old=prior?.get(id);
  const pose={p,q,r,id};
  poses.set(id,pose);
  if(old&&(old.p.distanceToSquared(p)>1e-12||1-Math.abs(q.dot(old.q))>1e-12)){
   pose.old={p:old.p,q:old.q};
   moving.push(pose);
  }
 }
 for(const rod of shore.sim.paintedHinges?.rodWorld?.rods??[])sampleFlexible(rod,prior,poses,moving);
 for(const body of shore.sim.fabrics?.objects.keys()??[])sampleFlexible(body,prior,poses,moving);
 for(const st of shore.props.dynamicGroups.values()){
  if(st.line?.rod){sampleFlexible(st.line.rod,prior,poses,moving,st);continue;}
  const g=st.g;
  if(g.spent||!(g.timber||g.coral||g.blade||g.wrackSector))continue;
  const wash=st.swashHeld;
  add(st,V(g.x+st.dx+(wash?.dx??0),g.baseH+st.dy+(wash?.dy??0),g.z+st.dz+(wash?.dz??0)),orientation(st),g.r);
 }
 for(const r of shore.sim.bodies?.values()??[]){
  if(!r.cutFactory||!r.field?.shapes)continue;
  const planar=r.field.shapes.some(shape=>shape.faces||shape.type==='box');
  if(!planar&&r.body.isFixed())continue;
  add(r,V().copy(r.body.translation()),new Quaternion().copy(r.body.rotation()),r.probeRadius+r.probeCenter.length());
  if(planar)solids.push(poses.get(r));
 }
 return {moving,solids};
}

// Scalar velocity and inverse mass along n, plus the conjugate impulse.
// Use the degrees of freedom each solver actually advances.
function linear(s,n,w,speed){
 return {speed,inverse:w,push(j){
  s.vx=(s.vx??0)+j*w*n.x;s.vy=(s.vy??0)+j*w*n.y;s.vz=(s.vz??0)+j*w*n.z;
 }};
}

function heldEndpoint(st,s,n,w,speed){
 const grips=st?.handles??[];
 let mass=0,momentum=0;
 for(const {grip} of grips){
  mass+=grip.mass;
  momentum+=grip.mass*grip.carrier.velocity.dot(n);
 }
 // A kinematically sampled prop can have no hand (e.g. recorded motion).
 // For physical holds always re-read velocity after any earlier impulses.
 if(mass>0){w=1/mass;speed=momentum*w;}
 const base=linear(s,n,w,speed);
 return {speed,inverse:w,push(j){
  base.push(j);
  if(s!==st&&st)linear(st,n,w,speed).push(j);
  for(const {grip} of grips)grip.carrier.velocity.addScaledVector(n,j*w);
 }};
}

export function stoneEndpoint(s,center,p,n,travel){
 const w=s.invMass;
 if(s.held)return heldEndpoint(s.carrier,s,n,w,travel);
 const arm=p.clone().sub(center).cross(n),iw=2.5*w/(s.radius*s.radius);
 const speed=V(s.vx,s.vy,s.vz).dot(n)+arm.dot(V(s.wx,s.wy,s.wz));
 const base=linear(s,n,w,speed);
 return {speed,inverse:w+arm.lengthSq()*iw,push(j){
  base.push(j);
  s.wx+=arm.x*j*iw;s.wy+=arm.y*j*iw;s.wz+=arm.z*j*iw;
  s.awake=true;s.speed=Math.hypot(s.vx,s.vz);
 }};
}

function stockEndpoint(st,p,n,travel){
 if(!st||st.embedded||st.locked||st.g.fixed||!(st.g.mass>0))return fixed;
 const w=1/st.g.mass;
 if(st.held)return heldEndpoint(st,st,n,w,travel);
 const b=st.bodyState;
 if(b){
  const arm=p.clone().sub(b.pos).cross(n),iw=w*b.inertia;
  return {speed:n.dot(b.vel)+arm.dot(b.omega),inverse:w+arm.lengthSq()*iw,push(j){
   b.vel.addScaledVector(n,j*w);b.omega.addScaledVector(arm,j*iw);
   st.vx=b.vel.x;st.vy=b.vel.y;st.vz=b.vel.z;st.sleeping=false;
  }};
 }
 const lever=(p.z-st.g.z-st.dz)*n.x-(p.x-st.g.x-st.dx)*n.z;
 const iw=3*w/Math.max(.03,st.g.r**2);
 const d=n.clone();
 if(st.supported&&n.y<0)d.y=0;
 const speed=V(st.vx,st.vy,st.vz).dot(d)+lever*(st.spin??0);
 const base=linear(st,d,w,speed);
 return {speed,inverse:w*d.lengthSq()+lever*lever*iw,push(j){
  base.push(j);st.spin=(st.spin??0)+j*lever*iw;st.sleeping=false;
 }};
}

function displacement(p,pose){
 if(!pose?.old)return V();
 const old=p.clone().sub(pose.p).applyQuaternion(pose.q.clone().invert()).applyQuaternion(pose.old.q).add(pose.old.p);
 return old.sub(p).negate();
}

// All ridges swept by one source share a limit, across targets. A pair
// resolved in swash already lost its kinetic energy. Consume that loss
// rather than applying the collision impulse a second time.
function against(frame,target){
 const {shore,source,previous,current,dt}=frame;
 if(shore.solvedEdges?.get(source.id)?.has(target))return [];
 const pose=target?.pose??(target&&shore.edgePoses.get(target));
 const old=pose?.old?transported(previous,pose.old,pose):previous;
 const backed=target?.activate||target?.supported||target?.g?.fixed||target?.locked||target?.embedded;
 // Use the unconstrained mass for a loose body. For an unknown support
 // the sweep is an upper bound. Resolve the actual blocked axes at p.
 let receiver=0;
 if(target?.endpoint)receiver=target.inverse;
 else if(target?.body)receiver=target.body.invMass();
 else if(target?.g?.mass>0&&(!backed||!source.inverse))receiver=1/target.g.mass;
 const inv=source.inverse+receiver;
 if(!inv)return [];
 const strokes=sweepEdges(old,current,1/inv,dt);
 if(!strokes.length)return strokes;
 const pool=shore.rodImpacts?.get(source.id.body)?.get(target?.element)
  ??shore.timber?.impacts?.get(source.id)?.get(target);
 const budget=strokes[0].budget;
 const {left,remaining}=budget;
 budget.left=Math.max(0,budget.left-frame.spent);
 budget.remaining=Math.max(0,budget.remaining-frame.spent);
 function pay(sweep,p,amount,all,direction){
  const capacity=(direction?remaining:left)-frame.spent;
  if(all&&amount>capacity)return 0;
  amount=Math.min(amount,capacity);
  if(!(amount>0))return 0;
  let paid;
  if(pool){
   paid=payFrom(pool,amount,all);
   if(pool.kind)sweep.balance=pool;
  }else{
   const n=direction??sweep.stroke.clone().normalize();
   const travel=displacement(p,pose).dot(n)/dt;
   const a=source.endpoint(p,n,travel+sweep.stroke.dot(n)/dt);
   const b=target?.endpoint?target.endpoint(p,n):
    target?.body?rigidEndpoint(target.body,p,n):stockEndpoint(target?.activate?.()??target,p,n,travel);
   const event=exchangeWork(a,b,amount,all);
   if(!event)return 0;
   const book=balance('sweep',source.id,target,p);
   impact(book,event.speed,event.impulse,event.k);
   // exchangeWork has already debited the two velocities. Use its exact
   // payment to avoid cancellation for tiny cuts in fast moving stock.
   book.remaining=event.work;
   paid=payFrom(book,event.work);
   sweep.balance=book;
   (shore.edgeWork??=[]).push(book);
   shore.onContactWork?.({...event,point:p,direction:n});
  }
  if(!sweep.spent&&paid>0)frame.loaded.push(sweep);
  frame.spent+=paid;
  return paid;
 }
 for(const sweep of strokes){sweep.pay=pay;sweep.target=target;}
 return strokes;
}

export function edgeFrame(shore,source,previous,current,dt){
 const frame={shore,source,previous,current,dt,spent:0,loaded:[]};
 const sweeps=against(frame,null);
 sweeps.frame=frame;
 return sweeps;
}
export function inTargetFrame(sweeps,target){
 if(!sweeps.frame||!target)return sweeps;
 if(target===sweeps.frame.source.id)return [];
 return against(sweeps.frame,target);
}

export function withinSweep(sweeps,body){
 const frame=sweeps.frame,sample=frame?.shore.edgePoses.get(body);
 if(!sample||!frame.bounds)return true;
 const {p,reach}=frame.bounds;
 return p.distanceToSquared(sample.p)<=(reach+sample.r)**2;
}
export function elementSweeps(sweeps,body,ids,points,element){
 const frame=sweeps.frame;
 if(!frame)return sweeps;
 if(frame.bounds){
  const {p,reach}=frame.bounds;
  let d=0;
  for(let i=1;i<points.length;i++)d=Math.max(d,points[0].distanceToSquared(points[i]));
  if(p.distanceToSquared(points[0])>(reach+Math.sqrt(d))**2)return [];
 }
 const target=elementTarget(frame,body,ids,points,element);
 return target?against(frame,target):[];
}
