import {Line3,Vector3} from 'three';
import {axes,mineralSection,MIN_VOLUME} from './rock-shape.js';
import {mineralEdges} from './cutting.js';
import {section,separationEnergy} from './section-mechanics.js';

function failure(partition,normal,point,force,work,material){
 const face=section([partition.points],normal);
 if(!face)return;
 const cost=face.area*separationEnergy(material);
 if(cost>work)return;
 const moment=point.clone().sub(face.origin).cross(force);
 if(face.tension(force,moment)>material.tensileStrength)return {partition,energy:work-cost,cost,normal};
}

// Resolve the same failure criterion across the section between two
// opposed grips. The force acts along the load line, so eccentric pulls
// include bending. Excess force held constant adds no work over time.
export function spanFailure(row,rotation,center,a,b,force,work,material){
 if(!material?.tensileStrength||work<=0)return;
 const n=b.clone().sub(a).normalize();
 if(!n.lengthSq())return;
 const frame=axes(row).map(v=>v.applyQuaternion(rotation));
 const d=a.clone().lerp(b,.5).sub(center).dot(n);
 const part=mineralSection(row,frame,n,d,MIN_VOLUME);
 if(part)return failure(part,n,b.clone().sub(center),force,work,material);
}

// Only a resisted stroke transfers work. The lateral kinetic component
// bends the lip, the in-plane component was already charged to the target.
// Probe the smallest resolvable ligament first. Each accepted split must
// pass both a peak tensile stress and a fracture work test.
export function edgeFailure(row,rotation,center,sweep,material){
 if(!sweep.spent||!material?.tensileStrength)return;
 const {e,stroke,spent}=sweep,n=e.normal;
 const line=e.b.clone().sub(e.a),length=line.length();
 const side=line.normalize().cross(n).normalize();
 const slip=stroke.dot(side);
 if(Math.abs(slip)<1e-7)return;
 const advance=Math.max(0,stroke.dot(n)),shear=.65*stroke.dot(line);
 const path2=advance**2+shear**2;
 if(!path2)return;
 const work=Math.min(spent*slip**2/path2,sweep.budget?.remaining??Infinity);
 const force=side.multiplyScalar(-work/slip).addScaledVector(n,-spent*advance/path2);
 const point=e.a.clone().lerp(e.b,.5);
 const failed=loadedLip(row,rotation,center,e,point,force,work,material);
 if(failed&&sweep.pay){
  const lateral=line.cross(n).normalize().multiplyScalar(Math.sign(slip));
  if(sweep.pay(sweep,point,work,true,lateral)<work)return;
  // This second charge drives the lip, not the receiving notch.
  const book=sweep.balance;
  if(book){book.separation-=work;book.remaining+=work;failed.book=book;}
 }
 return failed;
}

// A contact impulse can break the same lip while the tool is stationary.
export function contactFailure(row,rotation,center,point,force,work,material){
 if(!material?.tensileStrength||!row?.planes||work<=0)return;
 const line=new Line3(),p=new Vector3();
 let best,dist=Infinity;
 for(const e of mineralEdges(row,rotation,center)){
  line.set(e.a,e.b).closestPointToPoint(point,true,p);
  const d=p.distanceToSquared(point);
  if(d>=dist||d>Math.min(.008,.2*line.distance())**2)continue;
  dist=d;best={e,p:p.clone()};
 }
 if(best)return loadedLip(row,rotation,center,best.e,best.p,force,work,material);
}
function loadedLip(row,rotation,center,e,point,force,work,material){
 const tip=point.clone().sub(center),length=e.a.distanceTo(e.b),n=e.normal;
 const mid=e.a.clone().lerp(e.b,.5).sub(center);
 const frame=axes(row).map(v=>v.applyQuaternion(rotation));
 for(let depth=.0005;depth<Math.min(.016,length*.5);depth*=2){
  // Small surface flakes can resolve below the bulk knapping grain.
  const partition=mineralSection(row,frame,n,mid.dot(n)-depth,Math.PI/6*.004**3);
  if(!partition||partition.b.volume>=partition.a.volume)continue;
  const failed=failure(partition,n,tip,force,work,material);
  if(failed)return failed;
 }
}
