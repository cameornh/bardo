import {Vector3} from 'three';
import {axes,cuttingEdges,facePlanes} from './rock-shape.js';
import {separationEnergy} from './section-mechanics.js';

const clamp=x=>Math.max(0,Math.min(x,1));
// Plane arrays are retained in the fracture journal across tile eviction.
const ridges=new WeakMap();
export function spend(sweep,joules,point,allOrNothing=false){
 let used=Math.max(0,Math.min(sweep.work,sweep.budget?.left??Infinity,joules));
 if(allOrNothing&&used<joules)return 0;
 if(sweep.pay&&used)used=sweep.pay(sweep,point,used,allOrNothing);
 if(!used)return 0;
 sweep.work-=used;
 if(!sweep.budget)return used;
 sweep.budget.left-=used;
 sweep.budget.remaining-=used;
 sweep.spent=(sweep.spent??0)+used;
 return used;
}

export const edgeSharpness=angle=>angle>1.96?0:clamp((2.02-angle)/1.46)**2;

export function mineralEdges(e,rotation,center){
 if(!e?.planes)return [];
 let raw=ridges.get(e.planes);
 if(!raw){raw=cuttingEdges(e);ridges.set(e.planes,raw);}
 if(!raw.length)return [];
 const frame=axes(e).map(v=>v.applyQuaternion(rotation)),faces=facePlanes(e);
 const world=p=>center.clone().addScaledVector(frame[0],p.x).addScaledVector(frame[1],p.y).addScaledVector(frame[2],p.z);
 return raw.map(({a,b,i,j,angle})=>{
  const normal=faces[i].n.clone().add(faces[j].n).normalize().applyQuaternion(rotation);
  const sharp=edgeSharpness(angle);
  return {a:world(a),b:world(b),normal,sharp,angle};
 });
}

// Closest points of finite segments, including nearly parallel edges.
function near(a,b,c,d){
 const u=b.clone().sub(a),v=d.clone().sub(c),w=a.clone().sub(c);
 const A=u.lengthSq(),B=u.dot(v),C=v.lengthSq(),D=u.dot(w),E=v.dot(w);
 const det=A*C-B*B;
 let s=det>1e-15?clamp((B*E-C*D)/det):0;
 const t=clamp((B*s+E)/(C||1));
 s=clamp((B*t-D)/(A||1));
 const p=a.clone().addScaledVector(u,s),q=c.clone().addScaledVector(v,t);
 return {p,q,distance:p.distanceTo(q)};
}

export function sweepEdges(previous,current,mass,dt){
 const sweeps=[],budget={left:0,remaining:0};
 if(!previous||previous.length!==current.length)return sweeps;
 for(const [i,e] of current.entries()){
  const old=previous[i],da=e.a.clone().sub(old.a),db=e.b.clone().sub(old.b);
  const span=Math.max(da.length(),db.length());
  if(span<.0002||span>dt*22)continue; // reject teleports and rehydrated poses
  const stroke=da.add(db).multiplyScalar(.5);
  const advance=stroke.dot(e.normal);
  if(advance<-.0002)continue;
  const slice=Math.abs(stroke.dot(e.b.clone().sub(e.a).normalize()));
  const distance=Math.max(0,advance)+.65*slice;
  if(distance<.00015)continue;
  // Resolve kinetic work in the plane of the edge. The transverse
  // component remains available for bending the lip under reaction.
  const speed=Math.min(12,Math.hypot(Math.max(0,advance),.65*slice)/dt);
  const work=.5*mass*speed*speed*e.sharp;
  budget.left=Math.max(budget.left,work);
  budget.remaining=Math.max(budget.remaining,.5*mass*Math.min(12**2,stroke.lengthSq()/(dt*dt)));
  if(work>0)sweeps.push({old,e,span,stroke,work,budget});
 }
 return sweeps;
}

// Budget shared by all contacts of a swept tool. A stationary edge or
// spine-first push does no cutting work, regardless of overlap duration.
export function contactStroke(sweeps,a,b,r){
 let hit;
 for(const sweep of sweeps){
  const {old,e,span,stroke,work}=sweep;
  if(!work||sweep.budget?.left===0||e.a.distanceToSquared(a)>(r+span+e.a.distanceTo(e.b)+a.distanceTo(b))**2)continue;
  const count=Math.min(96,Math.ceil(span/Math.max(.002,r)));
  for(let i=0;i<=count;i++){
   const contact=near(old.a.clone().lerp(e.a,i/count),old.b.clone().lerp(e.b,i/count),a,b);
   if(contact.distance>r+.0006)continue;
   if(contact.q.clone().sub(contact.p).dot(e.normal)<-.25*r)continue;
   if(!hit||work>hit.sweep.work)hit={...contact,sweep,stroke};
   break;
  }
 }
 return hit;
}

export function scoreCut(hit,target,grain,r,material,remaining=1){
 const {stroke,sweep}=hit;
 const along=Math.abs(stroke.clone().normalize().dot(grain));
 const toughness=separationEnergy(material,along);
 const required=Math.max(.00012,Math.PI*r*r*toughness*Math.max(.05,remaining));
 // Localize a notch in material coordinates. Separated blows cannot
 // accumulate at the opposite end of the same log.
 const u=hit.u??0;
 const same=Math.abs(u-(target.kerfAt??u))<=Math.max(.012,1.6*r);
 const kerf=same?target.kerf??0:0;
 const spent=spend(sweep,required*(1-kerf),hit.q);
 if(!spent)return false;
 target.kerfAt=u;
 target.kerf=kerf+spent/required;
 if(target.kerf<.999999)return false;
 target.kerf=0;
 return true;
}
