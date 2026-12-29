// Narrow phase for an oblate swash body against stock, a line or any
// rigid collider. Resolve a single deepest patch, even on a compound.
import {Vector3,Quaternion} from 'three';
import {orientation} from './held-pose.js';
import {pointEndpoint} from './contact-point.js';
import {finishOf,mixFinish,queryShape,recordImpact,worldFrame} from './mixed-contact.js';
import {contactArea} from '../surface-film.js';
import {gels,gripFactor} from './gels.js';
import {impact} from './work-balance.js';

const V=()=>new Vector3(),center=V(),base=V(),dir=V(),delta=V(),normal=V(),point=V(),probe=V(),speedAt=V();
const tangent=V(),axes=[new Vector3(1,0,0),new Vector3(0,1,0),new Vector3(0,0,1)];
const rot=new Quaternion();
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));

function patch(surface,st,s,t){
 const native=surface.native,halfHeight=.5*(s.bearingHeight??s.thickness);
 center.set(s.px,s.floor+s.lift+halfHeight,s.pz);
 if(!native)center.addScaledVector(delta.set(surface.sx,surface.sy,surface.sz),1-t);
 let depth=0,link,friction,radius=Infinity;
 function spine(origin,axis,length,r,mu,rod,i){
  if(!(r>0))return;
  const u=clamp(delta.subVectors(center,origin).dot(axis),0,length);
  delta.addScaledVector(axis,-u);
  const width=s.radius+r,height=halfHeight+r;
  const ratio=(width/height)**2;
  const gap=width**2-delta.x**2-delta.z**2-ratio*delta.y**2;
  if(gap<=0)return;
  if(!s.lift&&st.supported&&Math.abs(delta.y)<.78*height)delta.y=0;
  else delta.y*=ratio;
  const d=delta.length();
  if(d<1e-10)delta.set(1,0,0);
  else delta.divideScalar(d);
  const distance=gap/(d+Math.sqrt(d*d+gap*(1+delta.y**2*(ratio-1))));
  if(distance<=depth)return;
  depth=distance;radius=r;normal.copy(delta);friction=mu;
  point.copy(origin).addScaledVector(axis,u).addScaledVector(normal,r);
  link=rod?{rod,edge:rod.edges[i],weights:[[i,1-u/length],[i+1,u/length]]}:null;
 }
 if(native){
  const b=surface;
  b.pos.lerpVectors(b.start,b.end,t);b.q.slerpQuaternions(b.startQ,b.endQ,t);
  worldFrame(b);
  for(const part of b.parts){
   if(!part.shape){spine(part.base,part.dir,part.length,part.r,part.friction);continue;}
   const hit=queryShape(b,part,center,Math.max(s.radius,halfHeight));
   if(!hit)continue;
   const n=hit.normal1;
   const support=Math.sqrt((1-n.y*n.y)*s.radius**2+n.y*n.y*halfHeight**2);
   const d=support-Math.max(s.radius,halfHeight)-hit.distance;
   if(d>depth){depth=d;radius=Infinity;normal.copy(n);point.copy(hit.point1);friction=part.friction;}
  }
  // Evaluate torque on today's body at the same material point.
  point.sub(b.pos).applyQuaternion(rot.copy(b.q).invert());
  speedAt.copy(point).applyQuaternion(b.startQ).add(b.start);
  point.applyQuaternion(b.endQ).add(b.end);
  speedAt.subVectors(point,speedAt);
  b.pos.copy(b.end);b.q.copy(b.endQ);worldFrame(b);
 }else if(st.line){
  const {rod}=st.line;
  for(let i=0;i<rod.edges.length;i++){
   if(rod.edges[i].cut)continue;
   dir.subVectors(rod.p[i+1],rod.p[i]);
   const length=dir.length();
   if(length>1e-9)spine(rod.p[i],dir.divideScalar(length),length,rod.edges[i].r,rod.friction,rod,i);
  }
 }else if(st.bodyState?.spines){
  for(const part of st.bodyState.spines)spine(part.base,part.dir,part.length,part.r??part.radius);
 }else if(st.g.shaft){
  const a=st.g.shaft;
  base.set(st.g.x+st.dx,st.g.baseH+st.dy,st.g.z+st.dz);
  dir.fromArray(a.axis).applyQuaternion(orientation(st));
  spine(base,dir,a.length,a.r*(st.tile.ellipsoids[st.g.indices[0]].remaining??1));
 }else for(const i of st.g.indices){
  const e=st.tile.ellipsoids[i];
  if(e.spent||e.polyp)continue;
  dir.set(e.ax,e.ay,e.az);
  base.set(e.cx,e.cy,e.cz).sub(dir);
  const half=dir.length();
  if(half)spine(base,dir.divideScalar(half),2*half,Math.hypot(e.nx,e.ny,e.nz));
 }
 if(!depth)return;
 if(!native)center.set(s.px,s.floor+s.lift+halfHeight,s.pz);
 return {depth,link,friction,radius};
}

// Equal and opposite impulses, evaluated about both COMs. Only the
// velocity solve can fund another process. Separation is a split impulse.
export function solveSurface(system,surface,st,s,t,dt,trace){
 const hit=patch(surface,st,s,t);
 if(!hit)return;
 if(trace)trace.surfaceHits++;
 const {shore}=system,{body}=surface,owner=surface.native??st;
 const {link}=hit;
 const w=s.held?0:s.invMass;
 const u=body?body.isDynamic()?body.invMass():0:st.held||st.embedded||st.locked||st.g.fixed?0:
  link?link.weights.reduce((w,[i,f])=>w+f*f*link.rod.w[i],0):1/st.g.mass;
 const {x:nx,y:ny,z:nz}=normal;
 const uy=ny<0||!st.supported?u:0,wy=ny>0||s.lift?w:0;
 const inv=(w+u)*(nx*nx+nz*nz)+(uy+wy)*ny*ny;
 const velocity=n=>(surface.sx*n.x+surface.sy*n.y+surface.sz*n.z)/dt;
 const a=n=>body&&!body.isDynamic()?{speed:speedAt.dot(n)/dt,inverse:0,push(){}}:
  pointEndpoint(owner,point,n,body?0:velocity(n),link);
 const b=n=>pointEndpoint(s,point,n,s.vx*n.x+s.vy*n.y+s.vz*n.z);
 const A=a(normal),B=b(normal),k=A.inverse+B.inverse;
 const speed=A.speed-B.speed;
 const j=k>0?(1+(gels[s.gel]?.rebound??.1))*Math.max(0,speed)/k:0;
 const book=s.faceted?recordImpact(system.impacts,s,link?.edge??owner,point,speed,j,k):null;
 if(j>0){
  A.push(-j);B.push(j);
  for(let i=0;i<3;i++)tangent.setComponent(i,a(axes[i]).speed-b(axes[i]).speed);
  tangent.addScaledVector(normal,-tangent.dot(normal));
  const slip=tangent.length();
  if(slip>1e-9){
   tangent.divideScalar(slip);
   const l=a(tangent),r=b(tangent),kt=l.inverse+r.inverse;
   const mu=mixFinish(hit.friction??finishOf(shore.props,st),
    s.friction??shore.sim?.materialWorld?.palette?.get(s.stone??s.material)?.friction??.64);
   const jt=kt>0?Math.min(mu*gripFactor(s)*gripFactor(owner)*j,slip/kt):0;
   l.push(-jt);r.push(jt);
   if(book&&jt){
    impact(book,slip,jt,kt);book.impulse-=jt;
    book.frictionImpulse=(book.frictionImpulse??0)+jt;
   }
  }
 }
 if(s.gel)shore.stones.motion.gels.touch(s,owner,point,link,contactArea(s.radius,hit.depth,hit.radius),normal);
 if(!(inv>.02*(w+u)))return;
 const correction=Math.min(.12,hit.depth)/inv;
 if(w){
  s.px+=correction*nx*w;s.pz+=correction*nz*w;s.lift=Math.max(0,s.lift+correction*ny*wy);s.awake=true;
 }
 if(!u)return;
 if(body){
  const shift=probe.copy(normal).multiplyScalar(-correction).multiply(body.effectiveInvMass());
  surface.end.add(shift);
  body.setTranslation(shift.add(body.translation()),true);
  surface.pos.copy(surface.end);worldFrame(surface);
 }else{
  if(st.sleeping&&st.wood)system.wake(surface);
  st.sleeping=false;st.restTime=0;
  if(link){
   for(const [i,f] of link.weights)link.rod.p[i].addScaledVector(normal,-correction*link.rod.w[i]*f);
  }else{
   delta.set(-correction*nx*u,-correction*ny*uy,-correction*nz*u);
   st.dx+=delta.x;st.dz+=delta.z;st.dy+=delta.y;
   if(st.bodyState){
    st.bodyState.pos.add(delta);
    for(const part of st.bodyState.spines)part.base.add(delta);
   }
   shore.props._applyGroupTransform(st);
   surface.x=st.g.x+st.dx;surface.z=st.g.z+st.dz;surface.y=st.g.baseH+st.dy;
  }
  shore.props.signature=undefined;
 }
}
