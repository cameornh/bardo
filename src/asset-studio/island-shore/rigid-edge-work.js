// Sample just the live, cuttable rigid records around the Rapier step.
// Do not hold manifold references beyond contactPair, or edit the world
// until the contact, support and joint solvers have finished reading it.
import {Line3,Quaternion,Vector3} from 'three';
import {hullEdges,poseEdges} from './hull-edges.js';
import {balance,motion,payFrom,settle} from './work-balance.js';
import {cutSolid} from './solid-cut.js';

const vec=p=>new Vector3().copy(p);
const planar=s=>s.faces||s.type==='box';
const edgeBody=r=>r.cutFactory&&r.field?.shapes?.some(planar);

function snapshot(b){
 const v=vec(b.linvel()),w=vec(b.angvel());
 const m=b.effectiveAngularInertia();
 const spin=w.x*(m.m11*w.x+m.m12*w.y+m.m13*w.z)+w.y*(m.m12*w.x+m.m22*w.y+m.m23*w.z)
  +w.z*(m.m13*w.x+m.m23*w.y+m.m33*w.z);
 return {v,w,kinetic:.5*(v.lengthSq()*b.mass()+spin)};
}
export function beforeRigidEdges(sim){
 let found=false;
 for(const r of sim.bodies.values())if(edgeBody(r)){found=true;break;}
 if(!found)return;
 const records=new Map(),active=[];
 for(const r of sim.bodies.values()){
  if(!r.cutFactory||!r.field?.shapes)continue;
  const body=r.body,entry={r,body,planar:edgeBody(r)};
  records.set(body.handle,entry);
  if(body.isDynamic()&&!body.isSleeping()){
   entry.pre=snapshot(body);
   entry.pre.rotation=new Quaternion().copy(body.rotation());
   active.push(entry);
  }
 }
 return {records,active};
}

// The manifold describes contact at the start of the step. Transform
// the local material points back before measuring approach, and carry
// its normal forward to test the present ridges against the same load.
function turn(entry){
 return entry.turn??=entry.pre?new Quaternion().copy(entry.body.rotation())
  .multiply(entry.pre.rotation.clone().invert()):new Quaternion();
}
function prior(entry,p){
 const s=entry.pre;
 if(!s)return new Vector3();
 const arm=p.clone().sub(entry.body.worldCom()).applyQuaternion(turn(entry).clone().invert());
 return arm.cross(s.w).negate().add(s.v);
}
function own(shore,a,b){
 const solved=shore.solvedEdges??=new WeakMap();
 if(!solved.has(a))solved.set(a,new WeakSet());
 solved.get(a).add(b);
}

// Only a load at an exposed ridge can open a notch. A broad face touching
// one side of the bar can't transfer its entire impulse to a remote edge.
function blade(entry,point,n){
 if(!entry.planar)return;
 const {body,r}=entry;
 const edges=entry.edges??=poseEdges(hullEdges(r.field.shapes,r.scale),{p:body.translation(),q:body.rotation()});
 const line=new Line3(),p=new Vector3();
 let best;
 for(const e of edges){
  const alignment=e.normal.dot(n);
  // A reaction parallel to either face normal is a face load. Rapier
  // often places the support points at the corners of a flat footprint.
  const limit=Math.sin(.5*e.angle);
  if(alignment<=limit+1e-6)continue;
  line.set(e.a,e.b).closestPointToPoint(point,true,p);
  if(p.distanceToSquared(point)>1e-6)continue;
  const fraction=e.sharp*(alignment**2-limit**2)/(1-limit**2);
  if(!best||fraction>best.fraction)best={entry,e,fraction};
 }
 return best;
}
function contact(pair,n,pa,pb,j){
 const {a,b}=pair;
 pair.point??=pa.clone().lerp(pb,.5);
 const v=prior(a,pa).sub(prior(b,pb)).dot(n);
 const end=vec(a.body.velocityAtPoint(pa)).sub(b.body.velocityAtPoint(pb)).dot(n);
 const loss=.5*j*(v+end);
 if(v>0)pair.closing=true;
 pair.impulse+=j;
 pair.loss+=loss;
 if(!(v>0&&loss>0))return;
 const first=blade(a,pa,n.clone().applyQuaternion(turn(a)));
 const second=blade(b,pb,n.clone().negate().applyQuaternion(turn(b)));
 const tool=first&&(!second||first.fraction>second.fraction)?first:second;
 if(!tool)return;
 const reverse=tool.entry===b;
 let hit=pair.hits.get(tool.e);
 if(!hit){
  hit={...tool,paid:0,speed:0,point:reverse?pa:pb,offset:reverse?pa.clone().sub(pb):pb.clone().sub(pa),
       n:n.clone().multiplyScalar(reverse?-1:1).applyQuaternion(turn(reverse?a:b))};
  pair.hits.set(tool.e,hit);
 }
 hit.paid+=loss*tool.fraction;
 hit.speed=Math.max(hit.speed,v);
}

// Connected dynamic contacts share a kinetic bound. In particular two
// simultaneous stops cannot both spend the incident body's entire energy.
// Immovable supports never connect unrelated collisions.
function root(e){
 while(e.parent)e=e.parent;
 return e;
}
function join(a,b){
 if(!a.body.isDynamic()||!b.body.isDynamic())return;
 const left=root(a),right=root(b);
 if(left!==right)right.parent=left;
}

export function rigidContacts(sim,step){
 if(!step||step.records.size<2)return;
 const {records,active}=step,pairs=[];
 for(const a of active){
  const body=a.body;
  for(let i=0;i<body.numColliders();i++){
   const c=body.collider(i);
   sim.world.contactPairsWith(c,d=>{
    const b=records.get(d.parent()?.handle);
    if(!b||a===b||b.pre&&body.handle>b.body.handle||!a.planar&&!b.planar)return;
    let pair;
    sim.world.contactPair(c,d,(m,flip)=>{
     const n=vec(m.normal()).multiplyScalar(flip?-1:1);
     for(let k=0;k<m.numContacts();k++){
      const j=m.contactImpulse(k);
      if(!(j>0))continue;
      if(!pair){
       own(sim.shore,a.r,b.r);own(sim.shore,b.r,a.r);
       join(a,b);
       pair={a,b,impulse:0,loss:0,hits:new Map()};
       pairs.push(pair);
      }
      const x=m.localContactPoint1(k),y=m.localContactPoint2(k);
      if(!x||!y)continue;
      const pa=vec(flip?y:x).applyQuaternion(c.rotation()).add(c.translation());
      const pb=vec(flip?x:y).applyQuaternion(d.rotation()).add(d.translation());
      contact(pair,n,pa,pb,j);
     }
    });
   });
  }
 }
 if(!pairs.length)return;
 for(const pair of pairs){
  const g=root(pair.a);
  g.loss=(g.loss??0)+Math.max(0,pair.loss);
  for(const e of [pair.a,pair.b]){
   if(e.counted||!e.body.isDynamic())continue;
   e.counted=true;
   g.before=(g.before??0)+(e.pre?.kinetic??0);
   g.after=(g.after??0)+snapshot(e.body).kinetic;
  }
 }
 // Make the same finite work available before the section test. A
 // contact in static equilibrium can bear weight with zero impact work.
 for(const pair of pairs){
  const {a,b,impulse,loss,point}=pair,g=root(a);
  if(!pair.closing)continue;
  const share=g.loss>0?Math.max(0,loss)/g.loss:0,before=share*g.before;
  pair.available=Math.max(0,Math.min(loss,share*(g.before-g.after)));
  const book=pair.book=motion(balance('rigid',a.r,b.r,point),impulse,before,before-pair.available);
  for(const end of [a,b])(end.credits??=[]).push(book);
 }
 return pairs;
}

export function resolveRigidEdges(sim,pairs,dt){
 for(const {a,b,loss,hits,book,available} of pairs??[]){
  if(!book)continue;
  for(const hit of hits.values()){
   const {e,entry,point,offset,n}=hit;
   if(a.r.body!==a.body||b.r.body!==b.body||!book.remaining)break;
   const receiver=entry===a?b:a;
   book.point=point;
   // Rapier stopped the blade at the surface. Reconstruct its incident
   // stroke in receiver coordinates, bounded by the normal travel in dt.
   // This is only a geometric probe. It cannot supply a second impulse.
   const stroke=n.clone().multiplyScalar(hit.speed*dt);
   const shift=t=>({...e,a:e.a.clone().add(offset).addScaledVector(stroke,t),
                           b:e.b.clone().add(offset).addScaledVector(stroke,t) });
   const work=Math.min(book.remaining,hit.paid*available/loss);
   const sweep={e:shift(.5),old:shift(-.5),stroke,span:stroke.length(),work,balance:book,
    pay:(_,p,amount,all)=>payFrom(book,amount,all)};
   cutSolid(sim,receiver.r,[sweep]);
  }
  settle(sim.shore,book);
 }
}
