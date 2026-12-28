// Boundary between the native rigid step and the shoreline substeps. Never
// insert a second collider into either world. A material point is attached
// in the body's COM frame, including for an off-centre compound collider.
import {Vector3,Quaternion,Matrix3} from 'three';
import {inverseAt,rigidMobility} from '../rod-rigid-contact.js';
import {balance,impact} from './work-balance.js';

const V=()=>new Vector3(),up=new Vector3(0,1,0);
const tmp=V(),turn=V(),axis=V(),dq=new Quaternion(),rotation=new Quaternion();
export const mixFinish=(a,b)=>Math.sqrt(a*b);
export function finishOf(props,st){
 const id=st.tile.items?.[st.g.itemIndices?.[0]]?.materialId;
 return st.g.friction??props.view?.activePhysics?.materialWorld?.palette?.get?.(id)?.friction
  ??props.view?.library?.materials?.find(m=>m.id===id)?.friction??.64;
}

function describe(R,body){
 const parts=[],colliders=[],inv=new Quaternion().copy(body.rotation()).invert(),com=body.worldCom();
 let reach=0;
 for(let i=0;i<body.numColliders();i++){
  const c=body.collider(i);
  const live=!c.isSensor()&&c.isEnabled();
  colliders.push({c,live,shape:c.shape});
  if(!live)continue;
  const offset=V().copy(c.translation()).sub(com).applyQuaternion(inv);
  const q=new Quaternion().copy(c.rotation()).premultiply(inv),type=c.shapeType();
  const part={offset,q,base:V(),dir:V(),collider:c};
  if(type===R.ShapeType.Capsule||type===R.ShapeType.Ball){
   const half=type===R.ShapeType.Capsule?c.halfHeight():0;
   part.axis=up.clone().applyQuaternion(q);
   part.length=2*half;part.r=c.radius();
   part.bound=half+part.r;
   reach=Math.max(reach,offset.length()+part.bound);
   offset.addScaledVector(part.axis,-half);
  }else{
   part.shape=c.shape;part.rotation=new Quaternion();
   if(type===R.ShapeType.Cuboid)part.bound=V().copy(c.halfExtents()).length();
   else{
    const points=c.vertices();
    part.bound=0;
    for(let j=0;j<points?.length;j+=3)part.bound=Math.max(part.bound,tmp.fromArray(points,j).length());
    if(!part.bound)continue;
   }
   reach=Math.max(reach,offset.length()+part.bound);
  }
  parts.push(part);
 }
 return {parts,reach,colliders,mass:body.mass(),com:V().copy(body.localCom())};
}

export function worldFrame(b){
 for(const s of b.parts){
  s.base.copy(s.offset).applyQuaternion(b.q).add(b.pos);
  if(s.shape)s.rotation.multiplyQuaternions(b.q,s.q);
  else s.dir.copy(s.axis).applyQuaternion(b.q);
 }
}

// Intersect the actual hull, never its broad phase sphere. For round
// primitives both solvers can use the same analytic segment query.
export function queryShape(b,s,p,r,dir,length=0){
 const mid=tmp.copy(p);
 if(length)mid.addScaledVector(dir,length*.5);
 if(mid.distanceToSquared(s.base)>(s.bound+r+length*.5)**2)return;
 const probe=length?b.capsule:b.ball;
 probe.radius=r;
 if(length){probe.halfHeight=length*.5;rotation.setFromUnitVectors(up,dir);}
 else rotation.identity();
 const hit=s.shape.contactShape(s.base,s.rotation,probe,mid,rotation,0);
 return hit?.distance<0?hit:null;
}

function rigid(sim,r,key,dt,history){
 const body=r.body;
 if(!body?.numColliders||!body.isValid()||!body.isEnabled())return;
 let b=history.get(body);
 if(!b||b.native!==r||b.colliders.length!==body.numColliders()||b.mass!==body.mass()||
    b.colliders.some(({c,live,shape})=>!c.isValid()||live!==(!c.isSensor()&&c.isEnabled())||shape!==c.shape)||!b.com.equals(body.localCom())){
  b={...describe(sim.R,body),native:r,key,body,pos:V(),q:new Quaternion(),prev:V(),before:new Quaternion(),
   vel:V(),omega:V(),end:V(),endQ:new Quaternion(),ball:new sim.R.Ball(1),capsule:new sim.R.Capsule(1,1)};
  history.set(body,b);
 }
 if(!b.parts.length){history.delete(body);return;}
 b.start??=V();b.startQ??=new Quaternion();
 if(b.fresh){b.start.copy(b.end);b.startQ.copy(b.endQ);}
 else{
  b.start.copy(body.worldCom()).addScaledVector(body.linvel(),-dt);
  b.startQ.copy(body.rotation()).normalize();
 }
 b.end.copy(body.worldCom());b.endQ.copy(body.rotation()).normalize();
 b.touched=false;
 b.pos.copy(b.end);b.q.copy(b.endQ);
 b.w=body.isDynamic()?body.invMass():0;
 b.travel=b.start.distanceTo(b.end)+b.reach*b.startQ.angleTo(b.endQ);
 b.moving=!b.fresh||b.travel>1e-6||!!b.w&&!body.isSleeping();
 b.fresh=true;
 for(const s of b.parts)s.friction=s.collider.friction();
 worldFrame(b);
 return b;
}

export function rigidSurfaces(props,dt){
 const sim=props.view?.activePhysics,out=[];
 if(!sim?.R||!props.view.islandShore)return out;
 const history=props.rigidHistory??=new WeakMap(),seen=new Set();
 for(const records of [sim.bodies,sim.chunks])for(const [key,r] of records??[]){
  if(seen.has(r.body))continue;
  seen.add(r.body);
  const b=rigid(sim,r,String(key),dt,history);
  if(b)out.push(b);
 }
 return out.sort((a,b)=>a.key.localeCompare(b.key));
}

// Rapier has already stepped. Replay just its measured sweep. A projection
// adds an impulse to the remaining path, never a second gravity or drag step.
export function startRigid(b,dt,steps){
 b.pos.copy(b.start);b.q.copy(b.startQ);
 b.vel.subVectors(b.end,b.start).divideScalar(dt);
 dq.copy(b.endQ).multiply(rotation.copy(b.startQ).invert()).normalize();
 if(dq.w<0)dq.set(-dq.x,-dq.y,-dq.z,-dq.w);
 b.omega.set(dq.x,dq.y,dq.z);
 const sin=b.omega.length();
 if(sin)b.omega.multiplyScalar(2*Math.atan2(sin,dq.w)/(sin*dt));
 // Under gravity the average sweep speed differs from the final
 // speed. Reconstruct a linear ramp with exactly the measured integral
 // and final velocity, so a supported body carries no hidden fall speed.
 b.ramp=V();
 if(b.w&&steps>1){
  b.ramp.copy(b.body.linvel()).sub(b.vel);
  b.vel.sub(b.ramp);b.ramp.multiplyScalar(2/(steps-1));
 }
 b.dv=V();b.dw=V();
 if(!b.w)return;
 b.mobility=rigidMobility(b.body);
 b.mobility.com=b.pos;
 const m=b.mobility.inertia;
 b.tensor=new Matrix3().set(m.m11,m.m12,m.m13,m.m12,m.m22,m.m23,m.m13,m.m23,m.m33);
}
export function predictRigid(b,h){
 b.prev.copy(b.pos);b.before.copy(b.q);b.h=h;
 b.pos.addScaledVector(b.vel,h).addScaledVector(b.dv,h);
 b.vel.add(b.ramp);
 axis.addVectors(b.omega,b.dw);
 const a=axis.length();
 if(a)b.q.premultiply(dq.setFromAxisAngle(axis.divideScalar(a),a*h)).normalize();
 worldFrame(b);
}
export function inverseRigid(b,p,n){return inverseAt(b.mobility,p,n);}
export function projectRigid(b,p,j,split=false){
 b.touched=true;
 turn.subVectors(p,b.pos).cross(j).applyMatrix3(b.tensor);
 tmp.copy(j).multiply(b.mobility.inverse);
 b.pos.add(tmp);
 if(split){b.prev.add(tmp);}
 else{b.dv.addScaledVector(tmp,1/b.h);b.dw.addScaledVector(turn,1/b.h);}
 const a=turn.length();
 if(a){
  dq.setFromAxisAngle(turn.divideScalar(a),a);
  b.q.premultiply(dq).normalize();
  if(split)b.before.premultiply(dq).normalize();
 }
 worldFrame(b);
}
export function commitRigid(b){
 const {body}=b;
 if(!b.touched){b.pos.copy(b.end);b.q.copy(b.endQ);worldFrame(b);return;}
 body.setRotation(b.q,true);
 body.setTranslation(tmp.copy(b.com).applyQuaternion(b.q).negate().add(b.pos),true);
 body.setLinvel(tmp.copy(body.linvel()).add(b.dv),true);
 body.setAngvel(tmp.copy(body.angvel()).add(b.dw),true);
 b.end.copy(b.pos);b.endQ.copy(b.q);
}

export function recordImpact(credits,source,target,p,v,j,k){
 let row=credits.get(source);
 if(!row)credits.set(source,row=new Map());
 let book=row.get(target);
 if(!book)row.set(target,book=balance('contact',target,source,p.clone()));
 if(v>0&&j>0)impact(book,v,j,k);
 return book;
}

// Discover a connected neighbourhood from swept bounds. A support is
// remembered for wake-up only. It supplies no collision or attachment.
export function contactIslands(props,dt,rigids){
 const active=new Set(),queue=[],current=new Set(),links=new Map();
 const shore=props.view?.activePhysics?.shore,index=shore?.timber;
 for(const b of rigids){
  current.add(b.body);
  if(b.moving)queue.push({pos:b.end,r:b.reach+b.travel,source:b});
 }
 function add(st,travel=0){
  if(active.has(st))return;
  active.add(st);
  const {g}=st;
  queue.push({pos:new Vector3(g.x+st.dx,g.baseH+st.dy,g.z+st.dz),r:g.r+travel,source:st});
 }
 for(const st of props.dynamicGroups.values()){
  st.stockStep=false;
  if(st.g.spent||!(st.g.cord||st.g.shaft||st.wood))continue;
  const removed=st.validateContacts||st.restingOn?.some(s=>!current.has(s)&&(!s.g||s.g.spent||props.dynamicGroups.get(s.key)!==s));
  if(st.held||!st.sleeping||removed||shore?.soil?.unstable(st)){
   add(st,dt*Math.hypot(st.vx,st.vy,st.vz));
   if(removed){st.sleeping=false;st.validateContacts=false;}
  }
 }
 if(!queue.length)return [];
 // Use the simulation's physical residency index when available. The
 // camera may never have rendered the source tile of a moved object.
 const nearby=new Map();
 if(index&&shore.trackShore){
  for(const {pos,r} of queue)shore.trackShore(pos.x,pos.z,r+2);
  for(const [id,o] of index.logs)if(!props.dynamicGroups.has(id))nearby.set(id,o);
 }else{
  for(const [key,tile] of props.tiles)for(const g of tile.groups){
   if(g.spent||!(g.mass>1e-6)||!(g.cord||g.shaft||g.timber)||g.manual)continue;
   const id=key+':'+g.id,pose=props.settledEdits?.get(id);
   nearby.set(id,{key,tile,g,r:g.r,x:g.x+(pose?.dx??0),y:g.baseH+(pose?.dy??0),z:g.z+(pose?.dz??0)});
  }
 }
 for(const st of props.dynamicGroups.values()){
  const g=st.g;
  if(active.has(st)||g.spent||!(st.wood||g.cord||g.shaft))continue;
  nearby.set(st.key,{st,r:g.r,x:g.x+st.dx,y:g.baseH+st.dy,z:g.z+st.dz});
 }
 function join(a,b){
  if(!links.has(a))links.set(a,new Set());
  if(!links.has(b))links.set(b,new Set());
  links.get(a).add(b);links.get(b).add(a);
 }
 for(const {pos:p,r,source} of queue){
  if(!source.native){
   for(const b of rigids)if(p.distanceToSquared(b.end)<(r+b.reach+b.travel+.04)**2)join(source,b);
   for(const st of active)if(source!==st){
    const {g}=st;
    if((p.x-g.x-st.dx)**2+(p.y-g.baseH-st.dy)**2+(p.z-g.z-st.dz)**2<(r+g.r+.04)**2)join(source,st);
   }
  }
  for(const [id,o] of nearby){
   if((p.x-o.x)**2+(p.y-o.y)**2+(p.z-o.z)**2>(r+o.r+.04)**2)continue;
   nearby.delete(id);
   const next=o.st??(o.g?props._activateGroup(o.key,o.tile,o.g):index.wake(o));
   if(!next)continue;
   add(next);join(source,next);
  }
 }
 // Independent components sleep independently. A distant, busy winding
 // cannot change the timestep, settling or work of another stack.
 const islands=[],seen=new Set();
 for(const seed of active){
  if(seen.has(seed))continue;
  if(!links.has(seed)&&!seed.g.rings&&!seed.g.shaft&&!seed.g.cord&&!shore?.soil?.beneath(seed)){
   seed.bodyState=null;seed.restingOn=null;
   if(seed.reactions)seed.reactions.length=0;
   // No contact solve consumed this interval. A future collision must
   // not average the load over all the time spent travelling freely.
   for(const h of seed.handles??[]){
    h.driveTime=0;h.pointImpulse?.setScalar(0);
   }
   continue;
  }
  const pending=[seed],stock=[],external=[];
  seen.add(seed);
  for(const entry of pending){
   (entry.native?external:stock).push(entry);
   for(const next of links.get(entry)??[])if(!seen.has(next)){seen.add(next);pending.push(next);}
  }
  stock.sort((a,b)=>a.g.id-b.g.id||a.key.localeCompare(b.key));
  external.sort((a,b)=>a.key.localeCompare(b.key));
  islands.push({stock,external});
 }
 return islands;
}
