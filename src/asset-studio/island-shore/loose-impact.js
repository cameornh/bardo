import {Vector3} from 'three';
import {mantleImpact} from '../clam-physiology.js';
import {occupied,forEachAnimal} from '../wildlife-presence.js';
import {dimensions,animalMass,contactReach} from '../wildlife-anatomy.js';
import {envelope} from '../wildlife-envelope.js';
import {wavePose} from '../raft-motion.js';
import {pushAnimal} from '../wildlife-recoil.js';
import {cementHolds} from '../ivory-barnacle.js';
import {nearbyStock} from './mound-huts.js';
import {bedBodies,movedParts,pushBedBody} from './bed-impact.js';
import {sweepBody,envelopeTree} from './case-contact.js';
import {advanceRotation,spinSpeed,inertia,torque} from './patch-load.js';
import {key} from './hydraulic-grid.js';

// Grain thickness controls displaced volume. A hollow object can stand
// much taller. Measure the outside support in its release pose separately.
export function bearingHeight(st){
 let top=0;
 for(const i of st.g.indices??[]){
  const e=st.tile.ellipsoids?.[i];
  if(!e||e.spent)continue;
  top=Math.max(top,e.cy+Math.hypot(e.ay,e.by,e.ny)-st.g.baseH-st.dy-(st.g.seat??0));
 }
 return Math.min(2*st.g.grain.length,Math.max(top,st.g.grain.thickness));
}

// Transform the relative sweep to a unit sphere. Approximate the sum of
// the two ellipsoids by adding the loose body's projected radii along the
// three anatomical axes. Gaps between the individual parts remain open.
const d=new Vector3(),v=new Vector3(),n=new Vector3();
const span=(r,h,axis)=>Math.sqrt(Math.max(0,r*r+(h*h-r*r)*axis.y*axis.y));
function crossing(s,h,b,elapsed,hit,land){
 const {a}=b,r=s.radius;
 const vx=a.vx??0,vy=a.vy??0,vz=a.vz??0;
 v.set(s.vx-vx,s.vy-vy,s.vz-vz);
 const px=s.px-vx*elapsed-b.dx,py=s.floor+s.lift+h-vy*elapsed-b.dy,pz=s.pz-vz*elapsed-b.dz;
 if(!b.parts.length)return;
 const floor=a.bed??a.bedY??(s.held?-Infinity:s.floor);
 const grounded=a.stride?.contacts>0||!a.airborne&&vy<=0&&b.pose.y<=floor+.6*b.shape.h+.005;
 if(s.caseReach){
  // Resolve the mouth against the animal's actual fitted surface. Only
  // the nearby case needs this detail, never a full sector of animals.
  if(!b.surface){
   const house=a.hermit?.home||a.stride?.biped==='shell';
   b.surface=envelopeTree(house?envelope(b.pose,b.shape,land,null,true):b.parts);
  }
  d.set(px,py-h,pz);
  const axis=new Vector3();
  function closing(n,arm,t){
   const freeY=n.y<0||!grounded,rockY=n.y>0||s.held||s.lift+t*s.vy>1e-6;
   return n.x*v.x+n.z*v.z+n.y*((rockY?s.vy:0)-(freeY?vy:0))+spinSpeed(s,axis.crossVectors(arm,n));
  }
  const contact=sweepBody(s,b.surface,d,v,hit.time,(n,p,t)=>
   (s.held||s.lift+t*s.vy>=-1e-6)&&closing(n,p,t)<-1e-7);
  if(!contact)return;
  const {time,normal,armA}=contact;
  const rate=closing(normal,armA,time);
  if(time===hit.time&&rate>=hit.closing)return;
  hit.time=time;hit.body=b;hit.normal.copy(normal);hit.closing=rate;hit.axis=axis;hit.part=null;
  hit.freeY=normal.y<0||!grounded;hit.rockY=normal.y>0||s.held||s.lift+time*s.vy>1e-6;
  return;
 }
 for(const e of b.parts){
  d.set(px,py,pz).sub(e.center);
  const l=e.l+span(r,h,e.x),w=e.w+span(r,h,e.z),height=e.h+span(r,h,e.y);
  const x=d.dot(e.x)/l,y=d.dot(e.y)/height,z=d.dot(e.z)/w;
  const u=v.dot(e.x)/l,q=v.dot(e.y)/height,f=v.dot(e.z)/w;
  const B=x*u+y*q+z*f,C=x*x+y*y+z*z-1;
  if(B>=0&&C>-.9999999999)continue;
  const disc=B*B-(u*u+q*q+f*f)*C;
  if(disc<0)continue;
  const t=C<=0?0:C/(Math.sqrt(disc)-B);
  if(!(t<=hit.time)||!s.held&&s.lift+t*s.vy<-.000001)continue;
  n.copy(e.x).multiplyScalar((x+t*u)/l).addScaledVector(e.y,(y+t*q)/height).addScaledVector(e.z,(z+t*f)/w);
  if(n.lengthSq()<1e-16)n.copy(v).negate();
  n.normalize();
  // Only compression into a supporting surface is constrained. A glancing
  // blow can send a rolling pebble up, or lift the animal from its feet.
  const freeY=n.y<0||!grounded;
  const rockY=n.y>0||s.held||s.lift+t*s.vy>1e-6;
  const closing=n.x*v.x+n.z*v.z+n.y*((rockY?s.vy:0)-(freeY?vy:0));
  if(!(closing< -1e-7)||t===hit.time&&closing>=hit.closing)continue;
  hit.time=t;hit.normal.copy(n);hit.body=b;hit.closing=closing;hit.part=e;hit.axis=null;
  hit.freeY=freeY;hit.rockY=rockY;
 }
}

const cell=x=>Math.floor(x/2);
const surveys=new WeakMap();

// Between publications the worker owns wildlife movement. Every local
// mutation (including recoil) first fences the worker and retires its
// graph. Cache ONLY the swept roster for this revision. The sea, loose
// objects, posed parts and bed groups still change on every water step.
function targets(world,visit){
 const {sim,dt,limited,x0,x1,z0,z1}=world;
 const runner=world.props.view.activePhysics?.islandClock?.decisions;
 const graph=sim.beforeWorldEdit&&runner?.root?.sim===sim&&runner.graph;
 const prior=graph&&surveys.get(graph);
 if(prior&&prior.tick===runner.receivedTicks&&prior.dt===dt&&
    (prior.unbounded||limited&&x0>=prior.x0&&z0>=prior.z0&&x1<=prior.x1&&z1<=prior.z1)){
  for(let i=0;i<prior.animals.length;i++)visit(prior.animals[i],prior.reach[i]);
  world.reused=true;
  return;
 }
 // Round coverage outward to full search cells. Use the exact box again
 // in index() so the bin traversal and simultaneous-hit order stay fixed.
 const frame=graph&&{tick:runner.receivedTicks,dt,unbounded:!limited,animals:[],reach:[],
  x0:2*cell(x0),z0:2*cell(z0),x1:-2*cell(-x1),z1:-2*cell(-z1)};
 forEachAnimal(sim.sectorRecords?sim:{agents:sim.agents,sectorRecords:[]},a=>{
  if(a.carried||a.alive===false)return;
  const reach=sweptReach(a,contactReach(a),dt);
  if(frame){
   if(limited&&outside(a,reach,frame))return;
   frame.animals.push(a);frame.reach.push(reach);
  }
  visit(a,reach);
 });
 if(frame)surveys.set(graph,frame);
}
const sweptReach=(a,size,dt)=>size+dt*Math.max(Math.abs(a.vx??0),Math.abs(a.vz??0));
const outside=(a,r,box)=>a.x+r<box.x0||a.x-r>box.x1||a.z+r<box.z0||a.z-r>box.z1;

export function animalContacts(props,sea,dt,pores,bodies){
 const sim=props?.view?.garden?.fauna?.sim;
 if(sim?.agents)return new AnimalContacts(sim,props,sea,dt,pores,bodies);
}

// One spatial index per shore step. Cache the solved geometry only for
// nearby animals and translate it between substeps, never the render LOD.
export class AnimalContacts{
 constructor(sim,props,sea,dt,pores,bodies){
  // Cull distant sectors before allocating per-contact records. A rebound
  // or newly awakened neighbour leaving this box forces a full reindex.
  this.limited=!!bodies;
  if(bodies){
   this.x0=this.z0=Infinity;this.x1=this.z1=-Infinity;
   for(const s of bodies){
    if(!s.awake)continue;
    const r=1+Math.max(s.caseReach??s.radius,.5*(s.bearingHeight??s.thickness))+dt*s.speed;
    this.x0=Math.min(this.x0,s.px-r);this.x1=Math.max(this.x1,s.px+r);
    this.z0=Math.min(this.z0,s.pz-r);this.z1=Math.max(this.z1,s.pz+r);
   }
  }
  this.sim=sim;this.props=props;this.sea=sea;this.dt=dt;this.pores=pores;
  this.hit={normal:new Vector3()};this.serial=0;
 }
 index(){
  this.reused=false;
  const bins=this.bins=new Map(),all=this.all=[];
  const add=(a,reach,record)=>{
   if(this.moved?.has(record?.site??a))return;
   if(this.limited&&outside(a,reach,this))return;
   if(!Number.isFinite(a.x+a.y+a.z+reach))return;
   const b=record??{a};
   b.reach=reach;b.dx=b.dy=b.dz=0;
   all.push(b);
   for(let i=cell(a.x-reach);i<=cell(a.x+reach);i++)for(let j=cell(a.z-reach);j<=cell(a.z+reach);j++){
    const k=key(i,j),bin=bins.get(k);
    if(bin)bin.push(b);else bins.set(k,[b]);
   }
  };
  targets(this,add);
  bedBodies(this.props,this.props.view.activePhysics?.shore,(a,size,b)=>add(a,sweptReach(a,size,this.dt),b));
 }
 find(s,dt,elapsed){
  const hit=this.hit,h=.5*(s.bearingHeight??s.thickness);
  hit.time=dt;hit.body=null;hit.closing=0;hit.axis=null;
  const r=Math.max(h,s.caseReach??s.radius),rx=r+dt*Math.abs(s.vx),rz=r+dt*Math.abs(s.vz);
  if(this.limited&&(s.px-rx<this.x0||s.px+rx>this.x1||s.pz-rz<this.z0||s.pz+rz>this.z1)){
   this.limited=false;this.bins=null;
  }
  if(!this.bins)this.index();
  const i0=cell(s.px-rx),i1=cell(s.px+rx),j0=cell(s.pz-rz),j1=cell(s.pz+rz);
  const serial=++this.serial;
  const scan=list=>{
   for(const b of list){
    if(b.serial===serial)continue;
    b.serial=serial;
    const {a,reach}=b;
    if(Math.abs(a.x-s.px)>rx+reach||Math.abs(a.z-s.pz)>rz+reach)continue;
    if(!b.site){
     b.pose??=a.motor?wavePose(a,this.sea):a;
     const height=reach+r+dt*Math.abs(s.vy)+this.dt*Math.abs(a.vy??0);
     if(Math.abs(b.pose.y-(s.floor+s.lift+h))>height)continue;
    }else b.parts??=movedParts(this.props,b);
    if(!b.parts){
     if(!occupied(a,this.sim.ecology)){b.parts=[];continue;}
     b.shape=dimensions(a);
     b.mass=animalMass(a,b.shape);
     b.parts=b.mass>0?envelope(b.pose,b.shape,this.props.land):[];
    }
    crossing(s,h,b,elapsed,hit,this.props.land);
   }
  };
  if((i1-i0+1)*(j1-j0+1)>this.all.length)scan(this.all);
  else for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
   const list=this.bins.get(key(i,j));
   if(list)scan(list);
  }
  if(this.moved)scan(this.moved.values());
  if(this.props.land?.barrierRunup){
   const t=.5*dt;
   nearbyStock(this.props.land,s.px+t*s.vx,s.floor+s.lift+h+t*s.vy,s.pz+t*s.vz,
    r+t*Math.hypot(s.vx,s.vy,s.vz),b=>crossing(s,h,b,elapsed,hit,this.props.land));
  }
  return hit;
 }
 sweep(s,dt,elapsed=0){
  // Advance to first contact and return the time still owed by move().
  // Bound simultaneous contacts just as for the other shore constraints.
  for(let i=0;i<8&&dt>0;i++){
   const {body:b,time,normal,freeY,rockY,closing,axis}=this.find(s,dt,elapsed);
   if(!b)break;
   if(!b.site&&!this.synced&&this.sim.beforeWorldEdit){
    // Replaying pending wildlife decisions may move or replace the target.
    // Validate the hit again before changing either momentum.
    this.synced=true;
    this.sim.beforeWorldEdit('loose body contact');
    this.bins=null;
    continue;
   }
   const {a,mass}=b,{x,y,z}=normal;
   const lateral=x*x+z*z;
   const w=s.invMass*(rockY?1:lateral)+(axis?inertia(s)*axis.lengthSq():0);
   if(a.cement&&w>0){
    // Use the mean load over one physics tick for the substrate joint.
    const f=closing/(w*this.dt);
    a.alarm=1;
    if(!cementHolds(a,x*f,y*f,z*f))a.falling=true;
   }
   const inv=a.cement||a.sessile?0:1/mass;
   const weight=w+inv*(freeY?1:lateral);
   if(!(weight>0))break;
   const j=-closing/weight;
   if(a.valves)mantleImpact(a,this.hit.part,-.5*j*closing,s.radius);
   s.px+=time*s.vx;s.pz+=time*s.vz;
   if(s.held)s.floor+=time*s.vy;else s.lift+=time*s.vy;
   // The old spin carries the striking patch up to contact. The new
   // angular velocity acts only over the remaining flight.
   if(axis)advanceRotation(s,time);
   dt-=time;elapsed+=time;
   s.vx+=j*x*s.invMass;s.vz+=j*z*s.invMass;
   if(rockY)s.vy+=j*y*s.invMass;
   if(axis)torque(s,axis,j);
   if(!freeY&&y>0)this.pores?.press(a.x,a.z,.5*b.shape.w,j*y/this.dt);
   if(!inv)continue;
   const dx=-j*x*inv,dy=freeY?-j*y*inv:0,dz=-j*z*inv;
   if(b.site)pushBedBody(this.props,b,dx,dy,dz);
   else pushAnimal(a,dx,dy,dz);
   if(a.recoil)this.sim.hasRecoil=true;
   // The new velocity only applies after the instant of impact.
   b.dx-=elapsed*dx;b.dy-=elapsed*dy;b.dz-=elapsed*dz;
   // A second projectile can meet it outside its original search cells.
   // Preserve the translated origin even if the first projectile rebounds.
   b.reach+=Math.max(0,this.dt-elapsed)*Math.max(Math.abs(dx),Math.abs(dz));
   (this.moved??=new Map()).set(b.site??a,b);
  }
  return dt;
 }
}
