// Short rigid stock and free cord. Only the cord's own links constrain
// length. The contents of a winding are discovered by contact each step.
import {settle} from './pore-stress.js';
import {slipFactor} from '../surface-film.js';
import {Vector3,Quaternion,Euler} from 'three';
import {StrandContacts} from '../../experiments/construction/strand-contact.js';
import {XpbdRod} from '../../xpbd-rod.js';
import {cutRod,shortenRow} from './cut-span.js';
import {splitUnderLoad} from './timber-load.js';
import {carriedMass,pointLimit,reaction,driveStiffness,driveDamping} from './grip-reaction.js';
import {detachPoint,orientation} from './held-pose.js';
import {contactIslands,rigidSurfaces,startRigid,predictRigid,commitRigid,projectRigid,
 inverseRigid,queryShape,mixFinish,finishOf,recordImpact} from './mixed-contact.js';

const v=()=>new Vector3(),Y=new Vector3(0,1,0),angles=new Euler(0,0,0,'YZX');
const pivot=st=>new Vector3(st.g.x+st.dx,st.g.baseH+st.dy,st.g.z+st.dz);
const delta=new Quaternion(),lever=v(),spin=v(),impulse=v(),tmp=v(),tangent=v(),normal=v();
const rotate=(b,change)=>{
 const a=change.length();
 if(a>1e-10)b.q.premultiply(delta.setFromAxisAngle(change.multiplyScalar(1/a),Math.min(.22,a))).normalize();
};

function makeBody(st){
 const {g,tile}=st,shaft=g.shaft;
 const axis=shaft?v().fromArray(shaft.axis):v(),q=orientation(st),o=new Vector3(g.x,g.baseH,g.z);
 const local=v(),points=[],logs=[];
 // Keep the rounded side samples behind the cut plane even on thick
 // stock where the radius exceeds the spacing between sections. The
 // rim samples below supply the missing flat end, including at a tilt.
 function sample(p,r,area){
  if(shaft?.cut&&p.lengthSq()<4*r*r)r=Math.min(r,Math.max(0,p.dot(axis)));
  points.push({p,r,area});
 }
 let total=0,second=0;
 for(const {idx,vals:e} of st.origEllipsoids){
  const row=tile.ellipsoids[idx];
  if(row.polyp||row.spent)continue;
  const p=new Vector3(e.cx,e.cy,e.cz).sub(o);
  const radialScale=row.radialScale??1;
  const r=Math.hypot(e.nx,e.ny,e.nz)/radialScale;
  const half=Math.hypot(e.ax,e.ay,e.az),width=Math.hypot(e.bx,e.by,e.bz)/radialScale;
  const w=g.rings?row.dryKg*(row.left??1):half*width*r;
  // Mean transverse inertia of the axial strips about their common
  // centre, including offsets when one side has burnt away.
  if(g.rings)second+=w*(p.lengthSq()+half*half/3+(width*width+r*r)/8);
  local.addScaledVector(p,w);total+=w;
  const d=new Vector3(e.ax,e.ay,e.az).multiplyScalar(.63);
  if(st.wood&&r>.002){
   const extent=new Vector3(e.ax,e.ay,e.az),length=extent.length();
   d.copy(extent);
   logs.push({offset:p.clone().sub(extent),axis:extent.normalize(),length:length*2,r,base:v(),dir:v()});
  }
  if(!g.shaft?.cut||row.section!==0){
   const area=r*d.length();
   sample(p.clone().add(d),r,area);sample(p.sub(d),r,area);
  }
 }
 const radius=shaft?shaft.r*(tile.ellipsoids[g.indices[0]].remaining??1):0;
 // A cut has a flat footprint. Using the end of an elongated display
 // splat puts the foot below the ground and balances it on one point.
 if(shaft?.cut){
  const u=axis.clone().cross(new Vector3(1,0,0)).normalize(),n=u.clone().cross(axis);
  for(let i=0;i<8;i++){
   const a=Math.PI*i/4;
   points.push({p:u.clone().multiplyScalar(radius*Math.cos(a)).addScaledVector(n,radius*Math.sin(a)),r:0});
  }
 }
 local.divideScalar(total||1);
 for(const a of points)a.p.sub(local);
 const pos=pivot(st).add(tmp.copy(local).applyQuaternion(q));
 return {st,pos,q,local,axis,points,fresh:true,prev:pos.clone(),before:q.clone(),base:v(),dir:v(),
  logs,radius,length:shaft?.length??0,
  inertia:g.rings?1/Math.max(1e-8,second/(total||1)-local.lengthSq()):1/(.086*g.r*g.r),
  vel:new Vector3(st.vx,st.vy,st.vz),omega:st.stockSpin??v(),mass:g.mass};
}

function frame(b){
 b.base.copy(b.local).negate().applyQuaternion(b.q).add(b.pos);
 b.dir.copy(b.axis).applyQuaternion(b.q);
 for(const log of b.logs){
  log.base.copy(log.offset).applyQuaternion(b.q).add(b.base);
  log.dir.copy(log.axis).applyQuaternion(b.q);
 }
}

function begin(b,dt,gravity,fraction){
 const {st,pos,q}=b;
 b.prev.copy(pos);b.before.copy(q);
 b.w=st.held||st.embedded||st.locked||st.g.fixed?0:1/b.mass;
 if(!b.w){
  if(b.driven){
   b.w=1/carriedMass(st);
   b.h=dt;b.left=1/fraction;
  }
  q.slerp(b.targetQ,fraction);
  pos.lerp(b.target,fraction);
  // Spread the measured acceleration over the fine steps. End at the
  // free hand velocity so a stationary stop cancels its full impulse.
  if(b.driven){
   if(b.steps>1)pos.addScaledVector(b.dv,-dt*(b.left-1)/(b.steps-1));
   // The carrier is already integrated. Advance only the difference
   // caused by contact, including the response of that same spring.
   // Without this the line gets a fresh jerk at every coarse update.
   const change=tmp.subVectors(b.aim,b.target).multiplyScalar(driveStiffness).addScaledVector(b.feedback,-driveDamping)
    .divideScalar(1+dt*(driveDamping+driveStiffness*dt));
   change.add(b.accel).clampLength(0,b.cap).sub(b.accel);
   b.response.addScaledVector(change,1/b.steps);
   b.feedback.addScaledVector(change,dt);
   pos.addScaledVector(b.feedback,dt);
   b.target.addScaledVector(b.feedback,dt);
  }
 }else{
  b.vel.y+=gravity*dt;pos.addScaledVector(b.vel,dt);
  rotate(b,tmp.copy(b.omega).multiplyScalar(dt));
 }
 frame(b);
}

// Directional inverse mass at the contact and its displacement since
// prediction. A rope particle has translation only. A free shaft can roll.
function mobility(b,p,n){
 if(!b||!b.w)return 0;
 if(!b.q||b.driven)return b.w;
 if(b.native)return inverseRigid(b,p,n);
 return b.w*(1+b.inertia*spin.crossVectors(lever.subVectors(p,b.pos),n).lengthSq());
}
function motion(b,p,out){
 if(!b)return out.setScalar(0);
 if(!b.q)return out.subVectors(b.pos,b.prev);
 delta.copy(b.before).multiply(delta2.copy(b.q).invert());
 return out.subVectors(p,b.pos).applyQuaternion(delta).add(b.prev).sub(p).negate();
}
const delta2=new Quaternion();
function project(b,p,j,split=false){
 if(!b?.w)return;
 if(b.native)return projectRigid(b,p,j,split);
 if(b.driven){
  // Swing and wrist rotation were advanced by the hand solver. Project
  // the carrier translation here. A collision changes its velocity for
  // the remaining substeps as well as the next hand prediction.
  b.pos.addScaledVector(j,b.w);
  b.target.addScaledVector(j,b.w);
  if(split)b.prev.addScaledVector(j,b.w);
  else b.feedback.addScaledVector(j,b.w/b.h);
  frame(b);
  return;
 }
 if(b.q){
  spin.crossVectors(lever.subVectors(p,b.pos),j).multiplyScalar(b.inertia*b.w);
  const angle=spin.length();
  rotate(b,spin);
  if(split&&angle>1e-10)b.before.premultiply(delta).normalize();
 }
 b.pos.addScaledVector(j,b.w);
 if(split)b.prev.addScaledVector(j,b.w);
 if(b.q)frame(b);
}
function support(st,other){
 if(st&&other&&!st.restingOn.includes(other))st.restingOn.push(other);
}
function contact(a,b,p,n,gap,mu,patch){
 if(b){
  support(a.st,b.st??b.body);support(b.st,a.st??a.body);
 }
 const w=mobility(a,p,n)+mobility(b,p,n);
 if(!(w>1e-12))return;
 motion(a,p,tangent);tangent.sub(motion(b,p,tmp));
 const closing=-n.dot(tangent);
 // Separate overlap present when importing motion or assembling new
 // pieces (including two sides of a cut) without imparting velocity.
 // An internal constraint can maintain compression at zero speed.
 if(b&&(b.native||(a.q&&(a.fresh||b.fresh)))){
  const depth=Math.max(0,-gap-Math.max(0,closing));
  if(depth>0){
   impulse.copy(n).multiplyScalar(depth/w);
   project(a,p,impulse,true);project(b,p,impulse.negate(),true);
   gap+=depth;
  }
 }
 if(b?.credits)recordImpact(b.credits,b.native,a.st.line?.rod??a.st,p,closing/b.h,
  Math.min(-gap,Math.max(0,closing))/(w*b.h),w);
 if(gap>=0)return;
 const load=-gap/w;
 impulse.copy(n).multiplyScalar(load);
 tangent.addScaledVector(n,-n.dot(tangent));
 const slip=tangent.length();
 if(slip>1e-10){
  tangent.divideScalar(slip);
  const wt=mobility(a,p,tangent)+mobility(b,p,tangent);
  mu*=Math.min(slipFactor(a.st?.g?.film),slipFactor((b?.native??b?.st?.g)?.film));
  if(wt>1e-12)impulse.addScaledVector(tangent,-Math.min(mu*load,slip/wt));
 }
 // Position multipliers have units kg m. Divide by h for the impulse,
 // then by the whole solve duration to recover the mean bearing force.
 if(patch){
  for(const aPoint of patch)if(aPoint.weight>0)bearing(a,aPoint.hit,impulse,aPoint.weight,true);
 }else if(a?.recordsLoads)bearing(a,p,impulse,1,!b);
 if(b?.recordsLoads)bearing(b,p,impulse,-1,false);
 project(a,p,impulse);project(b,p,impulse.negate());
}

// Merge iterations on the same contact patch. Preserve the couple about
// the first sample even as the contact slides over that patch.
function bearing(body,p,j,sign,ground){
 const loads=body.st.reactions,k=sign*body.forceScale;
 for(const sample of loads)if(ground===sample.ground&&p.distanceToSquared(sample.p)<1e-6){
  sample.f.addScaledVector(j,k);
  sample.torque.addScaledVector(lever.subVectors(p,sample.p).cross(j),k);
  return;
 }
 loads.push({p:p.clone(),f:j.clone().multiplyScalar(k),torque:v(),ground});
}

const hit=v(),rel=v(),point=v();
function against(a,b,p,r){
 for(const s of b.spines){
  const mu=mixFinish(a.friction,s.friction??b.friction);
  if(s.shape)onShape(a,b,p,r,mu,s);
  else onSpine(a,b,p,r,mu,s,s.r??s.radius);
 }
}
function onShape(a,b,p,r,mu,s,dir,length){
 const result=queryShape(b,s,p,r,dir,length);
 if(result)contact(a,b,hit.copy(result.point1),normal.copy(result.normal1),result.distance,mu);
}
function spineOffset(spine,d){
 return normal.copy(rel).addScaledVector(spine.dir,-Math.min(spine.length,Math.max(0,d)));
}
function onSpine(a,b,p,r,mu,spine,radius){
 const d=rel.subVectors(p,spine.base).dot(spine.dir);
 const limit=radius+r;
 if(d< -limit||d>spine.length+limit)return;
 const l2=spineOffset(spine,d).lengthSq();
 if(l2>=limit*limit||l2<1e-16)return;
 const l=Math.sqrt(l2);
 normal.multiplyScalar(1/l);
 contact(a,b,hit.copy(p).addScaledVector(normal,-r),normal,l-limit,mu);
}
// Closest points of the two finite spines. Retain endpoint support
// for nearly parallel cylinders, where the contact is a whole line.
function logContact(a,b){
 const reach=a.st.g.r+(b.reach??b.st.g.r)+.1;
 if(a.pos.distanceToSquared(b.pos)>reach*reach)return;
 for(const s of a.spines)for(const t of b.spines){
  const mu=mixFinish(a.friction,t.friction??b.friction);
  if(t.shape){
   onShape(a,b,s.base,s.r??s.radius,mu,t,s.dir,s.length);
   continue;
  }
  const dot=s.dir.dot(t.dir),den=1-dot*dot;
  if(den<.05){
   const lo=rel.subVectors(t.base,s.base).dot(s.dir),hi=lo+dot*t.length;
   const start=Math.max(0,Math.min(lo,hi)),end=Math.min(s.length,Math.max(lo,hi));
   if(end>start+1e-6){
    onSpine(a,b,point.copy(s.base).addScaledVector(s.dir,start),s.r??s.radius,mu,t,t.r??t.radius);
    onSpine(a,b,point.copy(s.base).addScaledVector(s.dir,end),s.r??s.radius,mu,t,t.r??t.radius);
    if(den<.0001)continue;
   }else if(den<.0001){
    onSpine(a,b,point.copy(s.base).addScaledVector(s.dir,Math.max(0,Math.min(s.length,start))),s.r??s.radius,mu,t,t.r??t.radius);
    continue;
   }
  }
  rel.subVectors(s.base,t.base);
  const along=rel.dot(s.dir),across=rel.dot(t.dir);
  let x=Math.max(0,Math.min(s.length,(dot*across-along)/den));
  const y=Math.max(0,Math.min(t.length,across+dot*x));
  x=Math.max(0,Math.min(s.length,dot*y-along));
  onSpine(a,b,point.copy(s.base).addScaledVector(s.dir,x),s.r??s.radius,mu,t,t.r??t.radius);
 }
}
// Resolve one stress increment per predicted sample, independent of the
// number of constraint passes. Remaining penetration belongs to the
// existing ground solver, including friction and bending reactions.
function stockBearing(b,floor,soil,dt){
 b.inSediment=false;b.wetFootprint=false;
 if(!b.w)return;
 let area=0;
 for(const a of b.points){
  a.embed=0;
  point.copy(a.p).applyQuaternion(b.q).add(b.pos);point.y-=a.r;
  a.depth=floor(point.x,point.z)-point.y;
  if(a.depth>0)area+=a.area??Math.PI*b.radius*b.radius/8;
 }
 if(!area)return;
 const stress=b.mass*soil.law.gravity/area;
 for(const a of b.points){
  if(!(a.depth>0))continue;
  const face=a.area??Math.PI*b.radius*b.radius/8;
  if(!(face>0))continue;
  point.copy(a.p).applyQuaternion(b.q).add(b.pos);point.y-=a.r;
  const {x,y,z}=point;
  const shift=motion(b,point,tmp),speed=-shift.y/dt,slip=Math.hypot(shift.x,shift.z);
  const r=Math.sqrt(face/Math.PI),height=2*(a.r||b.radius);
  const c=soil.load(a,x,z,y+a.depth,soil.sim.pondSea.height(x,z),r,stress,slip);
  if(!c)continue;
  b.wetFootprint=true;
  // Divide the available translational inertia by tributary footprint.
  // A symmetric pair must share the weight without a spurious rocking couple.
  const initial=Math.max(0,a.depth+shift.y),inv=b.w*area/face;
  const result=settle(c,r,height,initial,speed,inv,face,dt);
  a.embed=result.depth;
  // A withdrawing sample meets refill resistance. Buoyancy may lift it
  // through the mixture. Transfer these reactions at the sample, including
  // their torque. The unilateral ground projection handles downward load.
  const normalCorrection=speed<0||result.speed<0||b.driven?a.depth-a.embed:0;
  if(result.penetration>.0002)b.inSediment=true;
  const gain=result.drag/(1+result.drag);
  impulse.set(-shift.x*gain,normalCorrection,-shift.z*gain).divideScalar(Math.max(inv,mobility(b,point,Y)));
  if(impulse.lengthSq()>0){
   if(b.recordsLoads)bearing(b,point,impulse,1,true);
   project(b,point,impulse);
  }
  soil.displace(a,x,z,face,height,result.penetration);
 }
}
function ground(b,floor){
 if(!b.w||b.driven)return;
 let gap=0;
 for(const a of b.points){
  point.copy(a.p).applyQuaternion(b.q).add(b.pos);point.y-=a.r;
  const d=point.y-floor(point.x,point.z)+(a.embed||0);
  if(b.st.g.rings||b.wetFootprint){
   a.gap=d;
   (a.hit??=v()).copy(point);
  }
  if(d<gap){gap=d;hit.copy(point);}
 }
 if(gap<0){
  // Keep any initial overlap out of the reconstructed velocity. A bed
  // correction is not a bounce or a source of angular momentum.
  const depth=Math.min(-gap,Math.max(0,-gap+motion(b,hit,tmp).y));
  if(depth>0){b.pos.y+=depth;b.prev.y+=depth;frame(b);hit.y+=depth;}
  if(gap+depth>=0)return;
  if(b.st.g.rings||b.wetFootprint){
   // Distribute the pressure over the penetrating footprint. The area
   // times compression quadrature is one contact constraint. Apply its
   // resultant once at the centre of pressure and retain each reaction.
   let weight=0,compression=0;hit.setScalar(0);
   for(const a of b.points){
    a.hit.y+=depth;
    const d=Math.max(0,-a.gap-depth);
    a.weight=(a.area??Math.PI*b.radius*b.radius/8)*d;
    weight+=a.weight;compression+=a.weight*d;
    hit.addScaledVector(a.hit,a.weight);
   }
   if(weight>0){
    for(const a of b.points)a.weight/=weight;
    contact(b,null,hit.divideScalar(weight),Y,-compression/weight,.63,b.recordsLoads?b.points:null);
   }
  }else contact(b,null,hit,Y,gap+depth,.63);
 }
}

function finish(b,dt){
 const {st,pos,q}=b;
 b.vel.subVectors(pos,b.prev).divideScalar(dt).clampLength(0,12);
 delta.copy(q).multiply(delta2.copy(b.before).invert());
 b.omega.set(delta.x,delta.y,delta.z).multiplyScalar((delta.w<0?-2:2)/dt).clampLength(0,24);
 if(b.w&&!b.driven){
  b.vel.multiplyScalar(Math.exp(-.68*dt));b.omega.multiplyScalar(Math.exp(-2.8*dt));
  frame(b);
  angles.setFromQuaternion(q,'YZX');
  st.pitch=angles.x;st.yaw=angles.y;st.roll=angles.z;
  st.dx=b.base.x-st.g.x;st.dy=b.base.y-st.g.baseH;st.dz=b.base.z-st.g.z;
  st.vx=b.vel.x;st.vy=b.vel.y;st.vz=b.vel.z;
 }
}

function makeCord(st){
 const {points,radius,bend,twist}=st.g.cord;
 const rod=new XpbdRod({points,radius,bend,twist,lineDensity:270*Math.PI*radius**2,extensionLimit:.003,damping:4,friction:st.g.friction??.80});
 // The string limit uses only the axial links. Set stock also solves
 // for the relative orientation of adjacent material frames.
 rod.edges.forEach((e,i)=>{
  e.len/=1+(st.g.cord.strain??0);
  rod.arc[i+1]=rod.arc[i]+e.len;
  rod.tie(i,i+1,e.len,2e-8);
 });

 for(const {index,t} of st.g.cord.splits??[])cutRod(rod,index,t);
 if(st.savedCord?.length===rod.p.length)st.savedCord.forEach((p,i)=>rod.p[i].fromArray(p));

 if(st.reed?.frames.length===rod.edges.length){
  st.reed.frames.forEach((q,i)=>rod.edges[i].frame.fromArray(q));
  st.reed.velocity?.forEach((p,i)=>rod.vel[i].fromArray(p));
  st.reed.omega?.forEach((p,i)=>rod.edges[i].omega.fromArray(p));
 }
 return cordContacts(st,rod);
}
function cordContacts(st,rod){
 const {radius,bend}=st.g.cord;
 // Local chord bending over several segments resolves long, set curves
 // that a few sweeps of the frame solver alone leave very soft. For a
 // bent arc, linearize d(chord)/d(turn) at the manufactured rest shape.
 if(bend)for(let i=0;i<rod.edges.length;i++){
  const frame=new Quaternion(),p=v();
  let span=0;
  for(let j=i;j<Math.min(i+6,rod.edges.length);j++){
   const e=rod.edges[j];
   if(e.cut)break;
   if(j>i)frame.multiply(rod.joints[j-1].rest);
   p.add(new Vector3(0,0,e.len).applyQuaternion(frame));span+=e.len;
   if(j===i||span>22*radius)continue;
   const length=p.length();
   rod.tie(i,j+1,length,bend*span**3*Math.max(.001,(1-length/span)/6));
  }
 }
 const nodes=rod.p.map((pos,i)=>({st,pos,prev:rod.prev[i],w:rod.w[i]}));
 const contact=new StrandContacts(rod);
 const order=contact.boxes.map((box,index)=>({...box,index}));
 return {rod,nodes,radius,st,contact,order};
}

// Insert two real end particles. The intervening zero-material edge
// marks a topology break and owns neither a constraint nor any fuel.
export function refineCord(tile,{group,index,t}){
 const g=tile.groups[group],cord=g.cord,st=g.manual;
 const slot=g.indices[index],row=tile.ellipsoids[slot];
 const part=(row,a,b)=>shortenRow(row,a,b,.5/.73);
 const gap=tile.ellipsoids.push({...part(row,t,t),severed:true})-1;
 const tail=tile.ellipsoids.push(part(row,t,1))-1;
 tile.ellipsoids[slot]=part(row,0,t);
 g.indices.splice(index+1,0,gap,tail);
 const segment=g.sections.find(k=>k.id===row.section);
 segment.lobes.splice(segment.lobes.indexOf(slot)+1,0,tail);
 (cord.splits??=[]).push({index,t});
 cord.cuts=(cord.cuts??[]).map(i=>i>index?i+2:i);
 cord.cuts.push(index+1);
 if(!st)return;
 const prior=st.origEllipsoids[index].vals;
 st.origEllipsoids.splice(index,1,{idx:slot,vals:part(prior,0,t)},
  {idx:gap,vals:part(prior,t,t)},{idx:tail,vals:part(prior,t,1)});
 for(const h of st.handles??[])for(const grip of h.knuckles??[])if(grip.index>index)grip.index+=2;
}

export function cutCord(st,index,t,props,key,book){
 const rod=st.line.rod;
 if(st.g.cord.bend)rod.ties=rod.ties.filter(t=>t.b===t.a+1);
 const split={group:st.g.id,index,t:cutRod(rod,index,t,book)};
 refineCord(st.tile,split);
 st.line=cordContacts(st,rod);
 const edits=props.cuts.get(key)??[];
 edits.push({cordCut:split});props.cuts.set(key,edits);
 drawCord(st);
}

export function pinchCord(item,p,r){
 const {st}=item,c=st.line??=makeCord(st);
 let best=Infinity,near;
 item.knuckles=[];
 for(const [i,{pos}] of c.nodes.entries()){
  if(![i-1,i].some(j=>{
   const e=st.tile.ellipsoids[st.g.indices[j]];
   return e&&!e.spent&&!e.severed;
  }))continue;
  const d=pos.distanceTo(p),hold={index:i,lambda:v(),target:v(),offset:pos.clone().sub(p),compliance:.000075};
  if(d<best){best=d;near=hold;}
  if(d<=r)item.knuckles.push(hold);
 }
 if(r<=.03&&near)item.knuckles=[near];
 else if(!item.knuckles.length&&near)item.knuckles.push(near);
 item.at=p.clone();item.next=p.clone();
 item.swing=null;
}

function prepareCord(st){
 const c=st.line??=makeCord(st);
 c.grip=slipFactor(st.g.film);
 const {edges,mass}=c.rod;
 let piece=0;
 for(let i=0;i<c.nodes.length;i++){
  const node=c.nodes[i],e=edges[i],prev=edges[i-1];
  if(e){
   const row=st.tile.ellipsoids[st.g.indices[i]];
   const radius=!row||row.spent||row.severed?0:c.radius*(row.remaining??1);
   // The disappearing annulus leaves with its local velocity. Use
   // the same surviving cross section for inertia and contact.
   if(radius!==e.r&&e.r){
    e.mass*=(radius/e.r)**2;
    e.r=radius;
    e.iw=e.mass?1/(e.mass*(e.len*e.len/12+radius*radius/2)):0;
   }
   // The extension solve must stop at both cuts and burned gaps.
   if(!e.r){e.cut=true;piece++;}
   e.piece=piece;
  }
  node.radius=Math.max(e?.r??0,prev?.r??0);
  mass[i]=((e?.mass??0)+(prev?.mass??0))/2;
  // A freely hanging turn must carry only the weight of the line.
  // Limit mass contrast more strongly just at the driven contacts.
  c.rod.w[i]=node.w=node.radius?Math.min(2800,1/mass[i]):0;
  if(!node.radius)c.rod.vel[i].setScalar(0);
 }
 if(piece)c.rod.ties=c.rod.ties.filter(t=>{
  for(let i=t.a;i<t.b;i++)if(edges[i].cut)return false;
  return true;
 });
 for(const hand of st.handles??[]){
  // A wide grasp can still be bearing on the surviving fibres. Never
  // reattach a lost pinch to whatever material is now closest.
  if(piece)hand.knuckles=hand.knuckles.filter(k=>c.nodes[k.index].radius>0);
  if(!hand.knuckles.length){
   st.held=detachPoint(hand);
   const {grip}=hand,index=grip.points?.indexOf(hand);
   if(index>=0){
    grip.points.splice(index,1);
    if(grip.mass!=null)grip.mass=Math.max(.001,grip.mass-st.g.mass);
   }
   continue;
  }
  for(const {index} of hand.knuckles)c.rod.w[index]=c.nodes[index].w=Math.min(245,c.rod.w[index]);
 }
 return c;
}

function solveCord(c,bodies,dt,floor,iteration,probe){
 const {st,rod,nodes}=c;
 if(iteration<5)for(const h of st.handles??[]){
  for(const k of h.knuckles){
   tmp.copy(k.offset);
   if(h.baseline)tmp.applyQuaternion(h.baseline);
   if(h.grip.rotation)tmp.applyQuaternion(h.grip.rotation);
   if(!iteration)k.lambda.setScalar(0);
   k.target.copy(tmp.add(h.at));
   // Keep the drive point inside a small trust region of the previous
   // solved point so a fast drag cannot spear a tight crossing.
   const prev=rod.prev[k.index];
   k.target.sub(prev).clampLength(0,c.radius*.83).add(prev);
   k.maxForce=Math.min(46,pointLimit(h))/h.knuckles.length;
   rod.solveGrab(dt,k);
  }
 }
 // Set reeds carry curvature and twist along their own material frame.
 // No constraints join two different reeds. Crossings transmit contact only.
 if(st.g.cord.bend&&iteration<2)rod.solve(dt,!!iteration);
 rod.solveTies(dt);
 // Leave the last sweeps for tension and collision only. Projecting
 // length after contact can silently invert a tight over/under crossing.
 rod.limitExtension();if(iteration>=5)rod.limitExtension();
 probe?.(c,'length');
 for(let i=0;i<nodes.length;i++){
  const node=nodes[i],p=node.pos,radius=node.radius;
  if(!radius)continue;
  node.friction=rod.friction;
  for(const b of bodies)against(node,b,p,radius);
  const gap=p.y-radius-floor(p.x,p.z);
  if(gap<0)contact(node,null,p,Y,gap,.68);
 }
 probe?.(c,'bearing');
 // Sweep finite segments, including the gaps between the particles.
 // Insertion sort follows the previous order for slowly moving loops.
 const boxes=c.order;
 for(let i=0;i<boxes.length;i++){
  const box=boxes[i],j=box.index,a=rod.p[j],b=rod.p[j+1],r=rod.edges[j].r;
  box.min.copy(a).min(b).min(rod.prev[j]).min(rod.prev[j+1]).addScalar(-r);
  box.max.copy(a).max(b).max(rod.prev[j]).max(rod.prev[j+1]).addScalar(r);
  let k=i;
  while(k&&boxes[k-1].min.x>box.min.x){boxes[k]=boxes[k-1];k--;}
  boxes[k]=box;
 }
 crossStrands(c,c);
}

// The same swept contact handles both folded strands and two free
// lengths. Only neighbours on the same centreline share an arc metric.
function crossStrands(left,right){
 const self=left===right,{rod,order}=left,{rod:other,order:boxes}=right;
 const before=left.contact.count;
 const dry=self?rod.friction:mixFinish(rod.friction,other.friction);
 const mu=dry*Math.min(left.grip,right.grip);
 let start=0;
 for(let i=0;i<order.length;i++){
  const a=order[i],m=a.index;
  if(!rod.edges[m].r)continue;
  if(!self)while(start<boxes.length&&boxes[start].max.x<a.min.x)start++;
  for(let j=self?i+1:start;j<boxes.length;j++){
   const b=boxes[j],n=b.index;
   if(b.min.x>a.max.x)break;
   if(b.max.x<a.min.x||!other.edges[n].r||a.max.y<b.min.y||b.max.y<a.min.y||a.max.z<b.min.z||b.max.z<a.min.z)continue;
   if(self){
    const lo=Math.min(m,n),hi=Math.max(m,n);
    const near=rod.arc[hi]-rod.arc[lo+1]<=rod.edges[m].r+rod.edges[n].r;
    if(near&&rod.edges[m].piece===rod.edges[n].piece)continue;
    left.contact.pair(rod,hi,lo,rod,mu,near);
   }else left.contact.pair(rod,m,n,other,mu);
  }
 }
 if(!self&&left.contact.count!==before){
  support(left.st,right.st);
  support(right.st,left.st);
 }
}

// A contact projection can put extension back into its two neighbouring
// spans. Continue the coupled solve when this residual is appreciable.
function needsRelaxation({rod}){
 const limit=1+rod.extensionLimit+.01;
 for(let i=0;i<rod.edges.length;i++){
  const e=rod.edges[i];
  if(!e.cut&&rod.p[i].distanceToSquared(rod.p[i+1])>(e.len*limit)**2)return true;
 }
 return false;
}

export function drawCord(st){
 const c=st.line??=makeCord(st),{tile,g}=st,mean=v();
 let count=0;
 for(let i=0;i<c.rod.edges.length;i++){
  const a=c.rod.p[i],b=c.rod.p[i+1],e=tile.ellipsoids[g.indices[i]];
  if(e.spent||e.severed)continue;
  const dir=point.subVectors(b,a);
  mean.add(a);count++;
  e.cx=(a.x+b.x)*.5;e.cy=(a.y+b.y)*.5;e.cz=(a.z+b.z)*.5;
  const length=g.cord.bend?.5+.68*c.radius/Math.max(c.radius,dir.length()):.73;
  e.ax=dir.x*length;e.ay=dir.y*length;e.az=dir.z*length;
  if(dir.lengthSq()<1e-14)continue;
  dir.normalize();
  normal.crossVectors(dir,Math.abs(dir.y)>.96?tmp.set(1,0,0):Y).normalize().multiplyScalar(c.radius*(g.cord.bend?1:.78)*(e.remaining??1));
  tangent.crossVectors(dir,normal);
  e.bx=normal.x;e.by=normal.y;e.bz=normal.z;e.nx=tangent.x;e.ny=tangent.y;e.nz=tangent.z;
  e.boundR=Math.hypot(e.ax,e.ay,e.az)+2*c.radius;
 }
 if(!count)return;
 mean.divideScalar(count);
 let reach=0;
 // On restore and immediately after a cut the solver hasn't assigned
 // node radii yet. Take bounds from surviving spans in the saved pose.
 for(let i=0;i<c.rod.edges.length;i++){
  const e=tile.ellipsoids[g.indices[i]];
  if(e.spent||e.severed)continue;
  reach=Math.max(reach,mean.distanceToSquared(c.rod.p[i]),mean.distanceToSquared(c.rod.p[i+1]));
 }
 g.r=Math.sqrt(reach)+c.radius;
 st.dx=mean.x-g.x;st.dy=mean.y-g.baseH;st.dz=mean.z-g.z;
 for(const k of g.sections){
  const e=tile.ellipsoids[k.lobes[Math.floor(k.lobes.length/2)]];
  Object.assign(tile.items[k.index],{x:e.cx,y:e.cy,z:e.cz});
 }
}

function bedSampler(land,sand){
 // Cache a local grid of heights for the solver iterations only. Sample
 // edited sand in world coordinates, including underneath the distal ends.
 const cache=new Map(),read=(i,j)=>{
  const key=i+j*16777216;
  let h=cache.get(key);
  if(h===undefined){
   const x=i*.08,z=j*.08;
   h=sand?.height?.(x,z)??land.height(x,z)+(sand?.offset(x,z)??0);
   cache.set(key,h);
  }
  return h;
 };
 return (x,z)=>{
  const u=x/.08,v=z/.08,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  return (1-b)*((1-a)*read(i,j)+a*read(i+1,j))+b*((1-a)*read(i,j+1)+a*read(i+1,j+1));
 };
}

// Resolve approach along each local contact normal. Distant ends of a
// swinging pole can be moving much faster than the winding on its shaft.
const surfaceVelocity=v(),angularVelocity=v();
function approachRate(cords,b,dt){
 frame(b);
 if(b.st.held||b.st.embedded||b.st.locked||b.st.g.fixed){
  surfaceVelocity.subVectors(b.target,b.pos).divideScalar(dt);
  delta.copy(b.targetQ).multiply(delta2.copy(b.q).invert());
  angularVelocity.set(delta.x,delta.y,delta.z).multiplyScalar((delta.w<0?-2:2)/dt);
 }else{
  surfaceVelocity.copy(b.vel);
  angularVelocity.copy(b.omega);
 }
 let rate=0;
 for(const {nodes,rod} of cords)for(let i=0;i<nodes.length;i++){
  const {pos,radius}=nodes[i];
  if(!radius)continue;
  for(const spine of b.spines){
   const d=rel.subVectors(pos,spine.base).dot(spine.dir);
   const distance=spineOffset(spine,d).length();
   if(distance<1e-10)continue;
   normal.divideScalar(distance);
   const speed=tmp.crossVectors(angularVelocity,lever.subVectors(pos,b.pos))
    .add(surfaceVelocity).sub(rod.vel[i]).dot(normal);
   // Time for the strand centre to reach the solid. An existing
   // overlap is dealt with by projection and cannot shorten the clock.
   const gap=distance-radius-(spine.r??spine.radius);
   if(speed>0)rate=Math.max(rate,speed/(radius+Math.max(0,gap)));
  }
 }
 return rate;
}

// CCD finds the hit, but a single contact correction can push a short
// link through its opposite endpoint. Resolve fast motion in smaller
// increments. Keep one clock for both participants, grips and reactions.
function cordSteps(cords,bodies,steps,dt){
 if(!cords.length)return steps;
 let rate=0;
 for(const b of bodies)rate=Math.max(rate,approachRate(cords,b,dt));
 for(const {rod} of cords){
  for(let i=0;i<rod.edges.length;i++){
   const e=rod.edges[i];
   if(e.cut)continue;
   const a=rod.vel[i],b=rod.vel[i+1];
   // Closing ends, or a leading end stopped against a surface. Pure
   // transverse translation cannot reverse the axial order.
   const axis=tmp.subVectors(rod.p[i+1],rod.p[i]).normalize();
   const left=a.dot(axis),right=b.dot(axis);
   rate=Math.max(rate,(Math.max(0,left)+Math.max(0,-right))/e.len);
  }
 }
 // Bound work on very short offcuts. This is a prediction at entry,
 // not a guarantee for impacts arising midway through the interval.
 let factor=1;
 while(factor<8&&factor*steps<dt*rate)factor*=2;
 return steps*factor;
}

export function solveStock(props,dt,land,sand,extraPasses=0,resolution){
 if(!(dt>0&&Number.isFinite(dt)))return false;
 const rigids=rigidSurfaces(props,dt),shore=props.view?.activePhysics?.shore;
 if(shore){
  shore.rigidSurfaces=rigids;
  shore.mixedImpacts??=new Map();
 }
 const islands=contactIslands(props,dt,rigids);
 if(!islands.length)return false;
 const floor=bedSampler(land,sand);
 for(const {stock,external} of islands)solveIsland(props,dt,floor,shore,stock,external,extraPasses,resolution);
 return true;
}
function solveIsland(props,dt,floor,shore,active,external,extraPasses,resolution){
 const bodies=[],cords=[];
 for(const st of active){
  st.sleeping=false;st.restingOn=[];
  if(st.g.cord){cords.push(prepareCord(st));continue;}
  const radius=(st.g.shaft?.r??0)*(st.tile.ellipsoids[st.g.indices[0]].remaining??1);
  if(st.wood)st.stockStep=true;
  if(shore&&st.g.rings)(shore.hotTimber??=new Set()).add(st);
  if(!st.bodyState||st.bodyState.radius!==radius||Math.abs(st.bodyState.mass-st.g.mass)>(st.g.rings?0:.015*st.bodyState.mass)){
   const old=st.bodyState;
   st.bodyState=makeBody(st);
   st.stockSpin=null;
   if(old)st.bodyState.omega.copy(old.omega);
  }
  const b=st.bodyState;
  // A prescribed trajectory has no carrier to integrate. Only return
  // impulses when all its supports have a live velocity integration.
  b.driven=!!(st.held&&!st.locked&&!st.embedded&&!st.g.fixed&&st.handles?.size);
  if(b.driven)for(const h of st.handles)if(!h.grip.carrier?.mobile)b.driven=false;
  b.recordsLoads=st.g.rings||b.driven;
  if(b.recordsLoads)st.reactions=[];
  if(st.wood&&!st.held){
   b.q.copy(orientation(st));
   b.pos.copy(pivot(st)).add(tmp.copy(b.local).applyQuaternion(b.q));
   b.vel.set(st.vx,st.vy,st.vz);
  }
  if(st.held||st.embedded||st.locked||st.g.fixed){
   b.targetQ=orientation(st);b.target=pivot(st).add(tmp.copy(b.local).applyQuaternion(b.targetQ));
   if(b.driven){
    (b.aim??=v()).copy(b.target);
    (b.feedback??=v()).setScalar(0);
    (b.dv??=v()).setScalar(0);
    (b.accel??=v()).setScalar(0);b.cap=0;
    (b.response??=v()).setScalar(0);
    for(const item of st.handles)if(item.driveTime){
     b.cap+=item.grip.carrier.limit;
     if(item.reaction&&item.pointImpulse){
      item.reaction.f.copy(item.pointImpulse).divideScalar(item.driveTime);
      item.pointImpulse.setScalar(0);
      b.accel.addScaledVector(item.reaction.f,1/b.mass);
     }
     const c=item.grip.carrier;
     b.dv.add(c.velocity).addScaledVector(tmp.subVectors(item.start,c.position),1/item.driveTime);
     item.driveTime=0;
    }
    b.dv.divideScalar(st.handles.size);
   }
  }
  b.friction=finishOf(props,st);
  b.spines??=b.logs.length?b.logs:[b];
  bodies.push(b);
 }
 // At centimetre gauge, a 120 Hz step still sweeps less than one
 // diameter at ordinary hand speed. Shortening links refine it below.
 const coarse=cords.length&&cords.every(c=>c.st.g.cord.bend&&c.radius>=.007);
 const hz=coarse?120:cords.length?(bodies.some(b=>b.st.held)||cords.some(c=>c.st.held)?360:240):120;
 // A coarse caller can request more than 32 ticks. The winding and
 // its supports must still integrate the entire prescribed motion.
 const ticks=Math.max(1,Math.ceil(dt*hz-1e-6));
 const base=cords.length?ticks:Math.min(32,ticks);
 const steps=(resolution?.fixed?base:cordSteps(cords,bodies,base,dt))*(resolution?.subdivide??1);
 const h=cords.length?dt/steps:Math.min(1/hz,dt/steps);
 const gravity=props.view.activePhysics?.world?.gravity?.y??-9.81;
 // Native pairs already have a contact manifold. Visit each other
 // unordered pair once per iteration, independent of insertion order.
 const surfaces=bodies.concat(external),pairs=[];
 for(let i=0;i<bodies.length;i++)for(let j=i+1;j<surfaces.length;j++)pairs.push(bodies[i],surfaces[j]);
 for(const b of external){
  startRigid(b,steps*h,steps);
  b.spines=b.parts;b.credits=shore?.mixedImpacts;
 }
 for(const b of bodies)if(b.recordsLoads){b.forceScale=1/(steps*h*h);b.steps=steps;}
 for(const {st} of cords)for(const hand of st.handles??[])reaction(hand,hand.at,tmp.setScalar(0));
 for(let step=steps;step>0;step--){
  for(const b of bodies){
   begin(b,h,gravity,1/step);
   if(shore?.soil)stockBearing(b,floor,shore.soil,h);
  }
  for(const b of external)predictRigid(b,h);
  for(const c of cords){
   for(const hand of c.st.handles??[]){
    // Bound the distance a pin can sweep in one substep. Tight cinches
    // can lag behind a fast mouse while tension spreads along the cord.
    hand.at.add(tmp.subVectors(hand.next,hand.at).multiplyScalar(1/step).clampLength(0,c.radius*.88));
   }
   c.rod.begin(h,gravity);
  }
  const passes=coarse?5+extraPasses:cords.length?7+extraPasses:6;
  for(let k=0;k<passes;k++){
   for(let i=0;i<pairs.length;i+=2){
    const a=pairs[i],b=pairs[i+1];
    if(a.w||b.w)logContact(a,b);
   }
   if(k%2)for(const b of bodies)ground(b,floor);
   for(const c of cords)solveCord(c,surfaces,h,floor,k,resolution?.probe);
   for(let i=0;i<cords.length;i++)for(let j=0;j<i;j++)crossStrands(cords[j],cords[i]);
   if(k>=6&&k+1<passes&&!cords.some(needsRelaxation))break;
  }
  for(const b of bodies){finish(b,h);b.fresh=false;}
  for(const c of cords){
   // XPBD stores a position multiplier for each sampled material point.
   // Sum the final multipliers once per substep, never per iteration.
   for(const hand of c.st.handles??[]){
    const {p,f}=hand.reaction;
    p.copy(hand.at);
    for(const k of hand.knuckles)f.addScaledVector(k.lambda,1/(steps*h*h));
   }
   c.rod.finish(h);
   resolution?.sample?.(c,h);
  }
 }
 for(const b of external)commitRigid(b);
 let calm=true;
 for(const b of bodies){
  if(b.inSediment||b.st.held||b.vel.lengthSq()>.001||b.omega.lengthSq()>.018)calm=false;
  if(b.driven){
   for(const h of b.st.handles)if(h.reaction){
    const f=h.reaction.f;
    f.addScaledVector(b.response,b.mass/b.st.handles.size).clampLength(0,pointLimit(h));
   }
   const shift=tmp.subVectors(b.target,b.aim);
   if(shift.lengthSq()>1e-18||b.feedback.lengthSq()>1e-18){
    const st=b.st;
    st.dx+=shift.x;st.dy+=shift.y;st.dz+=shift.z;
    st.vx+=b.feedback.x;st.vy+=b.feedback.y;st.vz+=b.feedback.z;
    for(const {grip} of st.handles){
     grip.carrier.position.add(shift);grip.carrier.velocity.add(b.feedback);
    }
    props._applyGroupTransform(st);
   }
   // Resolve mixed contact loads while these multipliers still belong
   // to this pose, including on a cold, unsectioned length of stock.
   if(b.st.wood&&(b.st.reactions.length||b.st.span)&&splitUnderLoad(props.view.activePhysics,props,b.st))continue;
  }else if(!b.st.held)props._applyGroupTransform(b.st);
 }
 for(const c of cords){
  if(c.st.held||c.rod.vel.some(v=>v.lengthSq()>.012))calm=false;
  drawCord(c.st);
 }
 for(const st of active){
  if(st.g.manual!==st)continue;
  st.restTime=calm?(st.restTime??0)+dt:0;
  if(st.restTime>.36){
   if(st.bodyState)shore?.soil?.watch(st.bodyState);
   st.sleeping=true;st.vx=st.vy=st.vz=0;st.bodyState=null;
  }
  props._savePose(st);
 }
}
