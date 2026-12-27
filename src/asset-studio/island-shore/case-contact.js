// Contact against finite patches of a hollow rigid body. The same three
// half axes that bound a patch for the bed define its support function.
// Do not convexify the union. The throat, spines and gaps are significant.
import {Vector3 as V} from 'three';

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

// Store the small physical copy only. A travelling case must never keep
// its birth tile, a grip or a generated view alive.
const cases=new WeakMap(),ra=new V(),rb=new V(),rn=new V();
const vector=(e,k)=>new V(e[k+'x'],e[k+'y'],e[k+'z']);
export function bindCase(s,g,rows,st){
 if(!rows.length)return;
 const origin=new V(g.x+(st?.dx??0),g.baseH+(st?.dy??0)+(g.seat??0),g.z+(st?.dz??0));
 const pivot=vector(rows[0],'c').sub(origin);
 const height=p=>p.y-s.slopeX*p.x-s.slopeZ*p.z;
 let rest=Infinity,reach=0;
 const parts=rows.map(e=>{
  const c=vector(e,'c').sub(origin).sub(pivot),a=vector(e,'a'),b=vector(e,'b'),n=vector(e,'n');
  rest=Math.min(rest,height(c)-Math.hypot(height(a),height(b),height(n)));
  reach=Math.max(reach,c.length()+Math.hypot(a.length(),b.length(),n.length()));
  return {c,a,b,n};
 });
 s.caseReach=reach+Math.hypot(pivot.x,pivot.z);
 const wash=st?.swashHeld;
 const carried=wash?(wash.dy??0)-(wash.bedRise??0)-(wash.lift??0):0;
 cases.set(s,{parts,pivot,height,rest,carried});
}
export function bindHandled(s,st){
 if(st.g.openings||st.g.whorl)bindCase(s,st.g,st.g.indices.map(i=>st.tile.ellipsoids[i]),st);
}

function bodyTree(s){
 const src=cases.get(s);
 if(!src){
  const h=.5*(s.bearingHeight??s.thickness);
  return patch(new V(0,h,0),new V(s.radius,0,0),new V(0,h,0),new V(0,0,s.radius));
 }
 const q=s.rotation,{height,pivot,parts,rest}=src;
 if(src.q?.equals(q)&&src.held===s.held)return src.tree;
 (src.q??=q.clone()).copy(q);src.held=s.held;
 let bottom=Infinity;
 for(const e of parts){
  const row=e.row??={c:new V()};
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
export function sweepPatches(A,B,delta,v,dt,accept){
 if(!A||!B)return;
 let best,limit=dt;
 function visit(a,b){
  const x=v.x*limit,y=v.y*limit,z=v.z*limit;
  if(a.x+delta.x+Math.min(0,x)>b.X||a.X+delta.x+Math.max(0,x)<b.x||
     a.y+delta.y+Math.min(0,y)>b.Y||a.Y+delta.y+Math.max(0,y)<b.y||
     a.z+delta.z+Math.min(0,z)>b.Z||a.Z+delta.z+Math.max(0,z)<b.z)return;
  if(a.left&&(!b.left||a.size>b.size)){visit(a.left,b);visit(a.right,b);return;}
  if(b.left){visit(a,b.left);visit(a,b.right);return;}
  let t=0;
  for(let k=0;k<24;k++){
   diff.subVectors(a.c,b.c).add(delta).addScaledVector(v,t);
   const gap=separation(a,b,diff,v),speed=normal.dot(v);
   if(gap<1e-7){
    if(accept&&!accept(normal,pa,t))return;
    if(t===limit&&best&&gap>=-best.depth)return;
    best={time:t,depth:Math.max(0,-gap),normal:normal.clone(),armA:pa.clone(),armB:pb.clone()};
    limit=t;return;
   }
   if(speed>=0||(t-=gap/speed)>limit)return;
  }
 }
 visit(A,B);
 return best;
}

function lever(s,arm){
 const center=cases.get(s)?.center;
 if(center)return arm.sub(center);
 arm.y-=.5*(s.bearingHeight??s.thickness);
 return arm;
}
export function sweepBody(s,target,delta,v,dt,accept){
 const hit=sweepPatches(bodyTree(s),target,delta,v,dt,accept&&((n,p,t)=>accept(n,lever(s,p.clone()),t)));
 if(hit)lever(s,hit.armA);
 return hit;
}
export function sweepCases(a,b,delta,v,dt,accept){
 const hit=sweepBody(a,bodyTree(b),delta,v,dt,accept);
 if(hit)lever(b,hit.armB);
 return hit;
}

// Same spherical moment approximation as the granular solver. Rotation
// is prescribed while in the hand. A free case can turn out of a snag.
export const inertia=s=>s.held?0:2.5*s.invMass/(s.radius*s.radius);
export const spinSpeed=(s,axis)=>s.held?0:s.wx*axis.x+s.wy*axis.y+s.wz*axis.z;
export function torque(s,axis,j){
 const f=inertia(s)*j;
 s.wx+=f*axis.x;s.wy+=f*axis.y;s.wz+=f*axis.z;
}

const axisA=new V(),axisB=new V(),velocity=new V(),offset=new V(),slip=new V(),spin=new V();
export function rememberStart(s){
 (s.contactStart??=new V()).set(s.px,s.floor+s.lift,s.pz);
}
function shift(s,n,f,vertical){
 s.px+=n.x*f;s.pz+=n.z*f;
 if(!vertical)return;
 if(s.held)s.floor+=n.y*f;
 else s.lift=Math.max(0,s.lift+n.y*f);
}
function kick(s,n,f,vertical){
 s.vx+=n.x*f;s.vz+=n.z*f;
 if(vertical)s.vy+=n.y*f;
}
export function collideCases(a,b,dt=0){
 // Use the actual path including any prior collision or bed correction.
 offset.set(a.px-b.px,a.floor+a.lift-b.floor-b.lift,a.pz-b.pz);
 if(dt&&a.contactStart&&b.contactStart){
  velocity.copy(offset);
  offset.subVectors(a.contactStart,b.contactStart);
  velocity.sub(offset).divideScalar(dt);
 }else{velocity.setScalar(0);dt=0;}
 const hit=sweepCases(a,b,offset,velocity,dt,(n,p,t)=>t>0||n.dot(velocity)<=0);
 if(!hit)return;
 const {normal:n,armA,armB,time,depth}=hit;
 const liftA=a.held||a.lift>0||n.y>0,liftB=b.held||b.lift>0||n.y<0;
 const ia=a.invMass,ib=b.invMass;
 const inverse=u=>ia*(liftA?1:1-u.y*u.y)+ib*(liftB?1:1-u.y*u.y);
 const weight=inverse(n);
 if(!(weight>0))return;
 const correction=(depth-velocity.dot(n)*(dt-time))/weight;
 if(correction>0){
  shift(a,n,ia*correction,liftA);shift(b,n,-ib*correction,liftB);
 }
 a.awake=b.awake=true;
 const relative=()=>{
  slip.set(a.vx-b.vx,(liftA?a.vy:0)-(liftB?b.vy:0),a.vz-b.vz);
  if(!a.held)slip.add(spin.set(a.wx,a.wy,a.wz).cross(armA));
  if(!b.held)slip.sub(spin.set(b.wx,b.wy,b.wz).cross(armB));
 };
 function impulse(u,speed,limit){
  axisA.crossVectors(armA,u);axisB.crossVectors(armB,u);
  const w=inverse(u)+axisA.lengthSq()*inertia(a)+axisB.lengthSq()*inertia(b);
  if(!(w>0))return 0;
  const j=Math.min(limit,speed/w);
  kick(a,u,ia*j,liftA);kick(b,u,-ib*j,liftB);
  torque(a,axisA,j);torque(b,axisB,-j);
  return j;
 }
 relative();
 const closing=-slip.dot(n);
 if(closing<=0)return;
 const j=impulse(n,closing,Infinity);
 relative();
 const speed=slip.addScaledVector(n,-slip.dot(n)).length();
 if(speed>0)impulse(slip.multiplyScalar(-1/speed),speed,.38*j);
}
