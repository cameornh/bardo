// Contact against finite patches of a hollow rigid body. The same three
// half axes that bound a patch for the bed define its support function.
// Do not convexify the union. The throat, spines and gaps are significant.
import {Vector3 as V,Quaternion} from 'three';
import {advanceRotation,balanceLoads,separate,spinSpeed} from './patch-load.js';
import {CELL,key} from './hydraulic-grid.js';
import {applyBearing,finishBearing,recordBearing} from './case-bearing.js';
export {inertia,spinSpeed,torque} from './patch-load.js';

const epsilon=1e-7;
const margin=s=>Math.max(epsilon,Math.min(5e-4,.02*s.thickness));

function patch(c,a,b,n,out={}){
 const xx=a.x*a.x+b.x*b.x+n.x*n.x,xy=a.x*a.y+b.x*b.y+n.x*n.y,xz=a.x*a.z+b.x*b.z+n.x*n.z;
 const yy=a.y*a.y+b.y*b.y+n.y*n.y,yz=a.y*a.z+b.y*b.z+n.y*n.z,zz=a.z*a.z+b.z*b.z+n.z*n.z;
 const r=Math.sqrt(xx),s=Math.sqrt(yy),t=Math.sqrt(zz);
 out.c=c;out.xx=xx;out.xy=xy;out.xz=xz;out.yy=yy;out.yz=yz;out.zz=zz;
 out.x=c.x-r;out.X=c.x+r;out.y=c.y-s;out.Y=c.y+s;out.z=c.z-t;out.Z=c.z+t;
 return out;
}
function tree(parts){
 if(parts.length===1)return parts[0];
 let x=Infinity,y=x,z=x,X=-x,Y=X,Z=X;
 for(const p of parts){
  x=Math.min(x,p.x);y=Math.min(y,p.y);z=Math.min(z,p.z);
  X=Math.max(X,p.X);Y=Math.max(Y,p.Y);Z=Math.max(Z,p.Z);
 }
 const k=X-x>Y-y?(X-x>Z-z?'x':'z'):(Y-y>Z-z?'y':'z');
 parts.sort((a,b)=>a.c[k]-b.c[k]);
 const mid=parts.length>>1;
 return {x,X,y,Y,z,Z,left:tree(parts.slice(0,mid)),right:tree(parts.slice(mid)),size:parts.length};
}
// Keep the partition under rotation. Refit the boxes in linear time
// without allocating new patch objects on every flight substep.
function refit(t){
 if(!t.left)return;
 const a=t.left,b=t.right;
 refit(a);refit(b);
 t.x=Math.min(a.x,b.x);t.X=Math.max(a.X,b.X);
 t.y=Math.min(a.y,b.y);t.Y=Math.max(a.Y,b.Y);
 t.z=Math.min(a.z,b.z);t.Z=Math.max(a.Z,b.Z);
}
export function envelopeTree(rows){
 if(rows.length)return tree(rows.map(p=>patch(p.center,p.x.clone().multiplyScalar(p.l),
  p.y.clone().multiplyScalar(p.h),p.z.clone().multiplyScalar(p.w))));
}

// A turning ellipsoid's support point has less leverage than its full
// radius. Its normal component is at least the inscribed radius. Bound
// the squared outer and inner radii by the row sums of the axes' Gram
// matrix (Gershgorin), then bound the tangential component by Pythagoras.
// In particular a sphere centred on the pivot cannot sweep out a gap.
function turnRadius(c,a,b,n){
 const x=a.lengthSq(),y=b.lengthSq(),z=n.lengthSq();
 const u=Math.abs(a.dot(b)),v=Math.abs(a.dot(n)),w=Math.abs(b.dot(n));
 const outer=Math.min(x+y+z,Math.max(x+u+v,y+u+w,z+v+w));
 const inner=Math.max(0,Math.min(x-u-v,y-u-w,z-v-w));
 return c.length()+Math.sqrt(outer-inner);
}

// Store the small physical copy only. A travelling case must never keep
// its birth tile, a grip or a generated view alive.
const cases=new WeakMap(),ra=new V(),rb=new V(),rn=new V();
const vector=(e,k)=>new V(e[k+'x'],e[k+'y'],e[k+'z']);
export function bindCase(s,g,rows,st){
 if(!rows.length)return;
 const origin=new V(g.x+(st?.dx??0),g.baseH+(st?.dy??0)+(g.seat??0),g.z+(st?.dz??0));
 const pivot=vector(rows[0],'c').sub(origin);
 const height=p=>p.y-s.slopeX*p.x-s.slopeZ*p.z;
 let rest=Infinity,reach=0,turnReach=0;
 const parts=rows.map(e=>{
  const c=vector(e,'c').sub(origin).sub(pivot),a=vector(e,'a'),b=vector(e,'b'),n=vector(e,'n');
  rest=Math.min(rest,height(c)-Math.hypot(height(a),height(b),height(n)));
  reach=Math.max(reach,c.length()+Math.hypot(a.length(),b.length(),n.length()));
  const radius=turnRadius(c,a,b,n);
  turnReach=Math.max(turnReach,radius);
  return {c,a,b,n,row:{c:new V(),turnRadius:radius}};
 });
 s.caseReach=reach+Math.hypot(pivot.x,pivot.z);
 const wash=st?.swashHeld;
 const carried=wash?(wash.dy??0)-(wash.bedRise??0)-(wash.lift??0):0;
 cases.set(s,{parts,pivot,height,rest,carried,turnReach,wide:parts.length>1&&2*turnReach>=CELL});
}
// A hollow vessel carries the mass of its walls and floor. Refit their
// surviving sections on the same moving body after material is lost.
export function bindWalls(s,g){
 if(g.spent){s.dormant=true;cases.delete(s);return;}
 s.invMass=1/g.mass;
 bindCase(s,g,g.walls,g.manual);
}
export function bindHandled(s,st){
 if(st.g.walls)bindWalls(s,st.g);
 else if(st.g.openings||st.g.whorl)bindCase(s,st.g,st.g.indices.map(i=>st.tile.ellipsoids[i]),st);
}

function bodyTree(s,q=s.rotation){
 const src=cases.get(s);
 if(!src){
  const h=.5*(s.bearingHeight??s.thickness);
  return patch(new V(0,h,0),new V(s.radius,0,0),new V(0,h,0),new V(0,0,s.radius));
 }
 const {height,pivot,parts,rest}=src;
 if(src.q?.equals(q)&&src.held===s.held)return src.tree;
 src.footprint=null;
 (src.q??=q.clone()).copy(q);src.held=s.held;
 let bottom=Infinity;
 for(const e of parts){
  const row=e.row;
  const p=row.c.copy(e.c).applyQuaternion(q);
  ra.copy(e.a).applyQuaternion(q);rb.copy(e.b).applyQuaternion(q);rn.copy(e.n).applyQuaternion(q);
  bottom=Math.min(bottom,height(p)-Math.hypot(height(ra),height(rb),height(rn)));
  patch(p.add(pivot),ra,rb,rn,row);
 }
 // Match the projection about the first material point in bedloadPose.
 const dy=s.held?src.carried:rest-bottom;
 (src.center??=new V()).set(pivot.x,pivot.y+dy,pivot.z);
 for(const {row} of parts){row.c.y+=dy;row.y+=dy;row.Y+=dy;}
 if(src.tree)refit(src.tree);else src.tree=tree(parts.map(e=>e.row));
 return src.tree;
}

function product(a,n,p){
 const {x,y,z}=n;
 p.set(a.xx*x+a.xy*y+a.xz*z,a.xy*x+a.yy*y+a.yz*z,a.xz*x+a.yz*y+a.zz*z);
 return Math.sqrt(Math.max(0,p.dot(n)));
}
const pa=new V(),pb=new V(),normal=new V(),diff=new V();

// Keep the bottom envelope, not the number of overlapping surface splats.
// Half-cell bins follow the pivot so that sliding across a grid line does
// not replace the entire footprint. Preserve the actual contact levers.
export function caseFootprint(s){
 const src=cases.get(s);
 if(!src?.wide||s.held)return;
 bodyTree(s);
 const sx=s.sx??s.slopeX,sz=s.sz??s.slopeZ;
 if(src.footprint?.sx===sx&&src.footprint?.sz===sz)return src.footprint;
 const ground=axis.set(-sx,1,-sz);
 const bottom=src.height(src.pivot)+src.rest;
 const bins=new Map(),step=CELL/2;
 for(const {row} of src.parts){
  const h=product(row,ground,pa);
  if(!(h>0))continue;
  const dx=row.c.x-pa.x/h,dz=row.c.z-pa.z/h;
  const id=key(Math.round((dx-src.pivot.x)/step),Math.round((dz-src.pivot.z)/step));
  const y=row.c.y-pa.y/h-bottom;
  const gap=y-sx*dx-sz*dz;
  // Horizontal projection of the patch ellipse, limited by the bin.
  const area=Math.min(step*step,Math.PI*Math.sqrt(Math.max(0,row.xx*row.zz-row.xz*row.xz)));
  let p=bins.get(id);
  if(!p)bins.set(id,p={id,gap:Infinity,area:0,arm:new V()});
  p.area=Math.max(p.area,area);
  if(p.gap<=gap)continue;
  p.gap=gap;p.dx=dx;p.dz=dz;p.y=y;
  p.arm.copy(row.c).sub(src.center).addScaledVector(pa,-1/h);
 }
 const points=Array.from(bins.values()).filter(p=>p.area>0);
 const total=points.reduce((sum,p)=>sum+p.area,0);
 if(!total)return;
 for(const p of points)p.area/=total;
 return src.footprint={points,height:src.center.y,sx,sz};
}
// Perram-Wertheim contact function. The optimum gives the common
// support normal of two uniformly scaled, just touching ellipsoids.
// Even away from contact, the two support planes bound safe advance.
function separation(a,b,d,v){
 let lo=0,hi=1,ha,hb;
 for(let i=0;i<19;i++){
  const t=(lo+hi)*.5,s=1-t;
  const xx=s*a.xx+t*b.xx,yy=s*a.yy+t*b.yy,zz=s*a.zz+t*b.zz;
  const xy=s*a.xy+t*b.xy,yz=s*a.yz+t*b.yz,xz=s*a.xz+t*b.xz;
  const u=xz*yz-xy*zz,w=xy*yz-xz*yy,f=xy*xz-xx*yz;
  normal.set((yy*zz-yz*yz)*d.x+u*d.y+w*d.z,
    u*d.x+(xx*zz-xz*xz)*d.y+f*d.z,w*d.x+f*d.y+(xx*yy-xy*xy)*d.z);
  if(!normal.lengthSq())normal.copy(v).negate();
  if(!normal.lengthSq())normal.set(0,1,0);
  normal.normalize();
  ha=product(a,normal,pa);hb=product(b,normal,pb);
  if(s*ha>t*hb)lo=t;else hi=t;
 }
 pa.multiplyScalar(-1/Math.max(1e-14,ha)).add(a.c);
 pb.multiplyScalar(1/Math.max(1e-14,hb)).add(b.c);
 return normal.dot(d)-ha-hb;
}

// Delta is first origin minus second origin. Cast the whole union
// through the interval, culling disjoint subtrees before solving lobes.
export function sweepPatches(A,B,delta,v,dt,accept,arc,manifold,band=epsilon){
 if(!A||!B)return;
 let best,limit=dt;
 function visit(a,b){
  // Once a closer separating plane limits the next advance, more
  // distant branches cannot shorten it. Revisit them at the next pose.
  const horizon=arc?Math.min(limit,arc.step):limit;
  const x=v.x*horizon,y=v.y*horizon,z=v.z*horizon;
  const pad=band+(arc?arc.pad*horizon:0);
  if(a.x+delta.x+Math.min(0,x)>b.X+pad||a.X+delta.x+Math.max(0,x)<b.x-pad||
     a.y+delta.y+Math.min(0,y)>b.Y+pad||a.Y+delta.y+Math.max(0,y)<b.y-pad||
     a.z+delta.z+Math.min(0,z)>b.Z+pad||a.Z+delta.z+Math.max(0,z)<b.z-pad)return;
  if(a.left&&(!b.left||a.size>b.size)){visit(a.left,b);visit(a.right,b);return;}
  if(b.left){visit(a,b.left);visit(a,b.right);return;}
  let t=0;
  for(let k=0;k<24;k++){
   diff.subVectors(a.c,b.c).add(delta).addScaledVector(v,t);
   const gap=separation(a,b,diff,v),speed=normal.dot(v);
   if(gap<epsilon||!t&&gap<band&&(v.lengthSq()-speed*speed)*dt*dt<=band*band){
    if(accept&&!accept(normal,pa,t,pb))return;
    const hit={time:t,depth:manifold?-gap:Math.max(0,-gap),normal:normal.clone(),armA:pa.clone(),armB:pb.clone()};
    if(manifold){
     if(t<limit)manifold.length=0;
     manifold.push(hit);
    }
    if(!best||t<limit||gap< -best.depth)best=hit;
    limit=t;return;
   }
   if(arc){
    const closing=(arc.A?.bound(normal,a)??0)+(arc.B?.bound(normal,b)??0)-speed;
    if(closing>0)arc.step=Math.min(arc.step,gap/closing);
    return;
   }
   if(speed>=0||(t-=gap/speed)>limit)return;
  }
 }
 visit(A,B);
 return best;
}

// Along a fixed separating normal, rotation changes the support by at
// most |omega cross n| times the patch turn radius. The projected
// bottom moves too. Bound it with the same law along the bed gradient.
class Turn{
 constructor(s,from,axis,rate,src){
  this.s=s;this.from=from;this.axis=axis;this.rate=rate;
  this.q=new Quaternion();
  this.speed=src.turnReach*rate;
  this.rise=this.speed*new V(-s.slopeX,1,-s.slopeZ).cross(axis).length();
 }
 pose(t){
  return this.q.setFromAxisAngle(this.axis,this.rate*t).multiply(this.from);
 }
 bound(n,part){
  const c=this.axis.dot(n);
  return this.rate*part.turnRadius*Math.sqrt(Math.max(0,1-c*c))+this.rise*Math.abs(n.y);
 }
}
function turn(s,dt,moved){
 const src=cases.get(s);
 if(!dt||!src||s.held)return;
 const q=s.rotation;
 if(moved&&src.start){
  const from=src.start;
  // Recover the integrated arc even if water drag changed the spin
  // during the step. Free rotation can also cover more than half a turn.
  const travel=s.angle-src.angle;
  if(!(travel>Math.PI)){
   if(q.equals(from))return;
   const d=q.clone().multiply(from.clone().conjugate());
   const axis=new V(d.x,d.y,d.z),length=axis.length();
   if(!length)return;
   return new Turn(s,from,axis.multiplyScalar((d.w<0?-1:1)/length),
    2*Math.atan2(length,Math.abs(d.w))/dt,src);
  }
 }
 const axis=new V(s.wx,s.wy,s.wz),rate=axis.length();
 if(rate)return new Turn(s,moved&&src.start?src.start:q,axis.multiplyScalar(1/rate),rate,src);
}

function pivotHeight(s){
 return cases.get(s)?.center.y??.5*(s.bearingHeight??s.thickness);
}
// A previously stationary case may start spinning at impact too.
function contactPose(s,turn,time){
 const src=cases.get(s);
 if(!src||s.held)return;
 return {s,time,q:turn?.q??src.start??s.rotation.clone(),rate:turn?.rate??0,height:src.center.y};
}
function lever(s,arm){
 const center=cases.get(s)?.center;
 if(center)return arm.sub(center);
 arm.y-=pivotHeight(s);
 return arm;
}

// A deep initial overlap can involve thousands of patch pairs. Keep the
// deepest point, then cover the spread of contact normals and moment arms.
// This bounds the load solve without changing the first crossing time.
function reduceContacts(points,a,b){
 if(points.length<=8)return;
 const ra=a.caseReach??a.radius,rb=b.caseReach??b.radius;
 let best=0;
 for(let i=1;i<points.length;i++)if(points[i].depth>points[best].depth)best=i;
 for(let i=0;i<8;i++){
  const p=points[best];
  points[best]=points[i];points[i]=p;
  let largest=0;
  for(let j=i+1;j<points.length;j++){
   const q=points[j];
   const distance=p.normal.distanceToSquared(q.normal)+p.armA.distanceToSquared(q.armA)/(ra*ra)
    +p.armB.distanceToSquared(q.armB)/(rb*rb);
   q.nearest=Math.min(q.nearest??Infinity,distance);
   if(q.nearest>largest){largest=q.nearest;best=j;}
  }
  if(!largest){points.length=i+1;return;}
 }
 points.length=8;
}

// A moving plane may cease to separate long before the two end poses
// overlap. Advance to the earliest lower bound across the whole union,
// refit there, and use the actual oriented patches to decide contact.
const at=new V();
function cast(a,b,target,delta,v,dt,accept,manifold){
 const A=turn(a,dt,!!manifold),B=b&&turn(b,dt,!!manifold);
 const fixedA=A?null:bodyTree(a),fixedB=B?null:b?bodyTree(b):target;
 const arc=A||B?{A,B,pad:(A?A.speed+A.rise:0)+(B?B.speed+B.rise:0)}:null;
 // Nearby resting patches can come to bear as lower layers take load.
 // Keep the signed gap and allow that much closing motion. Never expand
 // a fast sweep or bridge an opening with the support tolerance.
 const band=manifold&&dt?Math.min(margin(a),margin(b)):epsilon;
 const nearby=((A?.speed??0)+(B?.speed??0))*dt<=band?band:epsilon;
 let t=0;
 const filter=accept&&((n,p,u,q)=>accept(n,lever(a,p.clone()),t+u,b&&lever(b,q.clone())));
 for(let i=0;i<64;i++){
  const left=A?bodyTree(a,A.pose(t)):fixedA,right=B?bodyTree(b,B.pose(t)):fixedB;
  if(arc)arc.step=Infinity;
  const hit=sweepPatches(left,right,at.copy(delta).addScaledVector(v,t),v,dt-t,filter,arc,manifold,t?epsilon:nearby);
  if(hit){
   if(manifold)reduceContacts(manifold,a,b);
   const poseA=manifold&&dt&&contactPose(a,A,t+hit.time);
   const poseB=manifold&&dt&&contactPose(b,B,t+hit.time);
   for(const h of manifold??[hit]){
    h.time+=t;
    lever(a,h.armA);
    if(b)lever(b,h.armB);
    if(manifold){h.turnA=poseA;h.turnB=poseB;}
   }
   return hit;
  }
  if(!arc||arc.step>dt-t||!(arc.step>0))return;
  t+=arc.step;
 }
}
export function sweepBody(s,target,delta,v,dt,accept){
 return cast(s,null,target,delta,v,dt,accept);
}
export function sweepCases(a,b,delta,v,dt,accept){
 return cast(a,b,null,delta,v,dt,accept);
}

export function rememberStart(s){
 (s.contactStart??=new V()).set(s.px,s.floor+s.lift,s.pz);
 const src=cases.get(s);
 if(src&&!s.held){(src.start??=new Quaternion()).copy(s.rotation);src.angle=s.angle;}
}

const offset=new V(),velocity=new V(),axis=new V();
export const fittedPair=(a,b)=>(a.caseReach||b.caseReach)&&!a.gel&&!b.gel&&!a.matKey&&!b.matKey;
export function collideCases(a,b,dt=0,batch){
 // Use the actual path including any prior collision or bed correction.
 offset.set(a.px-b.px,a.floor+a.lift-b.floor-b.lift,a.pz-b.pz);
 if(dt&&a.contactStart&&b.contactStart){
  velocity.copy(offset);
  offset.subVectors(a.contactStart,b.contactStart);
  velocity.sub(offset).divideScalar(dt);
 }else{velocity.setScalar(0);dt=0;}
 const contacts=[];
 // An outgoing patch must not mask a later obstruction inside the case.
 const outward=Math.min(margin(a),margin(b));
 const accept=(n,p,t,q)=>t>0||dt*(n.dot(velocity)+spinSpeed(a,axis.crossVectors(p,n))
  -spinSpeed(b,axis.crossVectors(q,n)))<=outward;
 if(!cast(a,b,null,offset,velocity,dt,accept,contacts))return;
 for(const c of contacts){
  c.a=a;c.b=b;
  c.bias=!c.time&&dt?Math.max(0,-c.depth)/dt:0;
  c.anchor=offset.clone().addScaledVector(velocity,c.time).addScaledVector(c.normal,c.depth);
  if(batch)batch.push(c);
 }
 if(!batch)solveCases(contacts,dt);
}

const turnDelta=new Quaternion(),endArm=new V();
function follow(path,arm,anchor,sign){
 if(!path)return;
 // Project the material point at impact to its final position. Account
 // for the shift of the pivot as a different part comes to bear.
 const q=turnDelta.copy(path.q).conjugate().premultiply(path.s.rotation);
 endArm.copy(arm).applyQuaternion(q).sub(arm);
 endArm.y+=pivotHeight(path.s)-path.height;
 anchor.addScaledVector(endArm,sign);
}
// A load on one lip can rock a shell. Let the patches that actually
// reach the bed oppose that moment, using the same bottom projection
// as the moving geometry. Subcell cases share one vertical bed response.
const fixed={held:true,invMass:0,vx:0,vy:0,vz:0},up=new V(0,1,0),origin=new V();
function support(s,contacts,dt){
 const src=cases.get(s);
 if(s.held||s.lift>0)return;
 if(!src){
  contacts.push({a:s,b:fixed,armA:new V(0,-pivotHeight(s),0),armB:origin,normal:up,bed:true,bias:0});
  return;
 }
 bodyTree(s);
 const ground=axis.set(-s.slopeX,1,-s.slopeZ);
 const bottom=src.height(src.pivot)+src.rest;
 for(const {row} of src.parts){
  const h=product(row,ground,pa);
  const gap=src.height(row.c)-h-bottom;
  if(gap>(dt?margin(s):epsilon))continue;
  const armA=row.c.clone().sub(src.center).addScaledVector(pa,-1/Math.max(1e-14,h));
  contacts.push({a:s,b:fixed,armA,armB:origin,normal:up,bed:true,bias:dt?Math.max(0,gap)/dt:0});
 }
}

// Report the extra load transmitted through the stack once per water
// tick. The bed already handles the seated body's own weight and landing.
function bedReaction(contacts,first,dt,loads){
 for(let i=first;i<contacts.length;i++){
  const {a,armA,foot}=contacts[i];
  // A yielding patch may include the body's own vertical impulse.
  // Only the increment belongs to the load from its neighbours.
  const load=contacts[i].load*(foot?.own&&foot.j>0?Math.max(0,1-foot.own/foot.j):1);
  if(!load)continue;
  // Motion below the contact resolution cannot start a new flight
  // and generate another landing impulse on the next gravity step.
  if(dt&&Math.abs(a.vy)*dt<epsilon)a.vy=0;
  if(!loads)continue;
  const pivot=cases.get(a)?.pivot;
  let p=loads.get(a);
  if(!p)loads.set(a,p={x:0,z:0,j:0});
  p.x+=load*(a.px+(pivot?.x??0)+armA.x);
  p.z+=load*(a.pz+(pivot?.z??0)+armA.z);
  p.j+=load;
 }
}
export function solveCases(contacts,dt,loads,soil,pairs,bearings){
 if(!contacts.length&&!bearings?.size)return;
 const bodies=new Set(),count=contacts.length;
 for(const {a,b} of contacts){bodies.add(a);bodies.add(b);}
 let seats;
 for(const s of bodies){
  if(bearings?.has(s))continue;
  const first=contacts.length;
  support(s,contacts,dt);
  if(soil&&contacts.length>first){
   const foot=soil.footing(s,dt);
   if(!foot)continue;
   for(let i=first;i<contacts.length;i++)contacts[i].foot=foot;
   (seats??=new Map()).set(s,foot);
  }
 }
 const narrow=contacts.length;
 if(bearings)for(const [s,seat] of bearings)applyBearing(s,seat,contacts,fixed,up,origin);
 balanceLoads(contacts);
 contacts.length=narrow;
 bedReaction(contacts,count,dt,loads);
 let moved=false;
 if(seats)for(const [s,foot] of seats){
  soil.sink(s,foot);
  if(pairs&&s.embed>0)moved=true;
 }
 contacts.length=count;
 let turns;
 for(const c of contacts)for(const path of [c.turnA,c.turnB]){
  if(!path||!c.load)continue;
  const s=path.s;
  if(!path.rate&&!s.wx&&!s.wy&&!s.wz)continue;
  turns??=new Map();
  if(!turns.has(s)||turns.get(s).time>path.time)turns.set(s,path);
 }
 if(turns)for(const [s,path] of turns){
  const left=dt-path.time;
  s.rotation.copy(path.q);
  s.angle=(s.angle??path.rate*dt)-path.rate*left;
  advanceRotation(s,left);
 }
 if(bearings)for(const [s,seat] of bearings){
  recordBearing(s,seat,loads,bodies.has(s));
  finishBearing(s,seat,caseFootprint,turns?.has(s));
  if(bodies.has(s))moved=true;
 }
 if(!count)return;
 if(turns||moved){
  for(const s of bodies)if(cases.has(s))bodyTree(s);
  for(const c of contacts){
   follow(c.turnA,c.armA,c.anchor,-1);
   follow(c.turnB,c.armB,c.anchor,1);
  }
 }
 separate(contacts);
 // A new facet can come to bear after a turn. A shift of the bearing
 // surface can close a gap to another candidate in the same substep.
 // Refit for geometry only, with no second impact or bed reaction.
 if(!turns&&!moved)return;
 const end=[];
 for(let pass=0;pass<3;pass++){
  end.length=0;
  let previous;
  if(moved)for(let i=0;i<pairs.length;i+=2){
   const a=pairs[i],b=pairs[i+1];
   if(!(bodies.has(a)||bodies.has(b))||!fittedPair(a,b)||a.held&&b.held)continue;
   const count=end.length;
   collideCases(a,b,0,end);
   if(end.length>count){bodies.add(a);bodies.add(b);}
  }
  else for(const c of contacts){
   const {a,b}=c;
   if(previous?.a===a&&previous.b===b)continue;
   previous=c;
   if(turns.has(a)||turns.has(b))collideCases(a,b,0,end);
  }
  if(!end.some(c=>c.depth>epsilon))break;
  separate(end);
 }
}
