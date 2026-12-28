// Joint planes in the local covariance frame. A plane stores n·p <= d
// and a fresh-face bit. No mesh is needed until a physical cut is made.
import {Ray,Vector3} from 'three';
import {hitLoft,loftVolume} from './carved-solid.js';

export const MIN_DIAMETER=.032;
export const MIN_VOLUME=Math.PI/6*MIN_DIAMETER**3;
const vec=(x,y,z)=>new Vector3(x,y,z);
const normal=f=>vec(f[0],f[1],f[2]);
export const axes=e=>['a','b','n'].map(k=>vec(e[k+'x'],e[k+'y'],e[k+'z']));
export const determinant=frame=>Math.abs(frame[0].dot(frame[1].clone().cross(frame[2])));
export function jointPlanes(e){
 let seed=(Math.imul(Math.round(e.cx*1000),73856093)^Math.imul(Math.round(e.cz*1000),19349663))>>>0;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const skew=()=>random()-.5;
 const planes=[];
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2+.63*skew(),x=Math.cos(a),y=Math.sin(a);
  // Steep joints, diagonal terminations and uneven bevels.
  planes.push([x,y,.48*skew(),.79+.27*random()]);
  planes.push([x-y,x+y,.55*skew(),1.02+.74*random()]);
  planes.push([x,y,1+.53*skew(),1.10+.81*random()]);
  planes.push([x,y,-1+.43*skew(),1.20+.69*random()]);
 }
 planes.push([.24*skew(),.24*skew(),1,.91+.14*random()],[.15*skew(),.15*skew(),-1,.93]);
 return planes;
}

function trim(faces,plane){
 const n=normal(plane),d=plane[3],cap=[],keep=[];
 for(const face of faces){
  const points=[];
  let a=face.points.at(-1),da=n.dot(a)-d;
  for(const b of face.points){
   const db=n.dot(b)-d;
   if((da>0)!==(db>0)){
    const p=a.clone().lerp(b,da/(da-db));
    points.push(p);
    if(cap.every(q=>q.distanceToSquared(p)>1e-18))cap.push(p);
   }
   if(db<=0)points.push(b);
   a=b;da=db;
  }
  if(points.length>=3)keep.push({plane:face.plane,points});
 }
 if(cap.length>=3){
  const mid=cap.reduce((p,q)=>p.add(q),vec()).divideScalar(cap.length);
  const u=cap[0].clone().sub(mid).normalize(),v=n.clone().normalize().cross(u);
  const angle=p=>Math.atan2(v.dot(p)-v.dot(mid),u.dot(p)-u.dot(mid));
  keep.push({plane,points:cap.sort((a,b)=>angle(a)-angle(b))});
 }
 return keep;
}
function polyhedron(planes){
 let faces=[];
 for(let j=0;j<3;j++)for(const sign of [-1,1]){
  const points=[];
  for(const [u,v] of [[-2,-2],[2,-2],[2,2],[-2,2]]){
   points.push(vec().setComponent(j,2*sign).setComponent((j+1)%3,u).setComponent((j+2)%3,v));
  }
  faces.push({points});
 }
 for(const f of planes)faces=trim(faces,f);
 return faces;
}
function measure(faces){
 const points=faces.flatMap(f=>f.points),center=vec();
 const mid=points.reduce((p,q)=>p.add(q),vec()).divideScalar(points.length||1);
 let volume=0;
 // Tetrahedra referenced to a point inside the convex cell, so winding
 // and the sign of the covariance determinant do not affect mass.
 for(const {points:[a,...rest]} of faces){
  const x=a.clone().sub(mid);
  for(let j=1;j<rest.length;j++){
   const b=rest[j-1],c=rest[j];
   const w=Math.abs(x.dot(b.clone().sub(mid).cross(c.clone().sub(mid))))/6;
   center.addScaledVector(a,w).addScaledVector(b,w).addScaledVector(c,w).addScaledVector(mid,w);
   volume+=w;
  }
 }
 center.divideScalar(4*volume||1);
 return {center,volume,points,planes:faces.map(f=>f.plane).filter(Boolean)};
}
// Retain the exterior of a convex volume subtracted from a joint.
// Each successive half-space trims only the unclassified interior.
// Refit each surviving fragment, preserving the common material frame.
export function subtractCavity(e,planes){
 const frame=axes(e),out=[],det=determinant(frame);
 let inside=polyhedron(e.planes);
 for(const plane of planes){
  const part=measure(trim(inside,plane.map(x=>-x)));
  if(part.volume*det>MIN_VOLUME){
   const center=vec(e.cx,e.cy,e.cz);
   for(let j=0;j<3;j++)center.addScaledVector(frame[j],part.center.getComponent(j));
   const row=piece(e,part,frame,center);
   out.push(row);
  }
  inside=trim(inside,plane);
  if(!inside.length)break;
 }
 return out;
}
export function solidVolume(e){
 if(e.carving)return loftVolume(e.carving,e.planes)*determinant(axes(e));
 return measure(polyhedron(e.planes??jointPlanes(e))).volume*determinant(axes(e));
}
// A fresh arris is the finite overlap of two surviving facets. Measure
// the included angle in metres, not in the stretched covariance frame.
export function cuttingEdges(e){
 if(!e.planes?.length)return [];
 const frame=axes(e),faces=facePlanes(e),edges=[];
 const metric=p=>vec().addScaledVector(frame[0],p.x).addScaledVector(frame[1],p.y).addScaledVector(frame[2],p.z);
 for(const {plane,points} of polyhedron(e.planes)){
  if(!plane)continue;
  const i=e.planes.indexOf(plane),n=faces[i].n;
  for(let k=0;k<points.length;k++){
   const a=points[k],b=points[(k+1)%points.length],u=metric(a),v=metric(b);
   if(u.distanceToSquared(v)<.002**2)continue;
   const j=faces.findIndex(({n,d},j)=>j!==i&&Math.abs(n.dot(u)-d)<1e-7&&Math.abs(n.dot(v)-d)<1e-7);
   if(j<0||j<i)continue;
   const other=faces[j].n,angle=Math.acos(Math.max(-1,Math.min(1,-n.dot(other))));
   if(angle>1.96)continue;
   edges.push({a,b,i,j,angle});
  }
 }
 return edges;
}

// Piece bounds and the candidate fracture plane are still convex. Debit
// only the stone inside that plane which survived the original carving.
function carvedSplit(e,whole,a,b){
 if(!e.carving)return;
 whole.volume=loftVolume(e.carving,e.planes);
 b.volume=Math.min(whole.volume,loftVolume(e.carving,b.planes));
 a.volume=whole.volume-b.volume;
}
export function cutCell(e,direction,point,maxVolume=Infinity,glance){
 const faces=polyhedron(e.planes??jointPlanes(e)),whole=measure(faces),frame=axes(e);
 const det=determinant(frame);
 if(whole.volume*det<2*MIN_VOLUME||maxVolume<MIN_VOLUME)return;
 // Split the broadest surviving extent. Grazing shelf strikes remove a
 // wedge through the contact, never a copy of a decorative surface grain.
 const bounds=n=>{
  const a=whole.points.map(p=>p.dot(n));
  return [Math.min(...a),Math.max(...a)];
 };
 let n;
 if(glance){
  // An oblique strike runs a shallow fracture in from the struck rim.
  // Reversing the tangential impulse selects the opposite bevel.
  n=direction.clone().addScaledVector(glance,-.78);
 }else if(point){
  n=direction.clone().multiplyScalar(.76).addScaledVector(point,.52);
  n.x+=point.x>=0?.37:-.37;n.y+=point.y>=0?.25:-.25;
 }else{
  const spans=frame.map((v,j)=>{
   const [lo,hi]=bounds(vec().setComponent(j,1));
   return (hi-lo)*v.length()*(1+.28*Math.abs(direction.getComponent(j)));
  });
  const j=spans.indexOf(Math.max(...spans));
  n=direction.clone().multiplyScalar(.31).setComponent(j,direction.getComponent(j)<0?-1:1);
  n.setComponent((j+1)%3,n.getComponent((j+1)%3)+.17);
  n.setComponent((j+2)%3,n.getComponent((j+2)%3)-.13);
 }
 n.normalize();
 const [low,high]=bounds(n);
 let d=glance?low+.726*(high-low):point?Math.max(low+.62*(high-low),Math.min(n.dot(point)-.10*(high-low),low+.80*(high-low)))
            :whole.center.dot(n)+.047*(high-low);
 // Small end pieces can still cleave if a more central cut fits two grains.
 let lo=low,hi=high;
 for(let k=0;k<18;k++){
  const b=measure(trim(faces,[-n.x,-n.y,-n.z,-d,1]));
  // A light blow must not lever out an entire ledge. Move the cut
  // toward the exposed corner until the flake fits the available work.
  if(b.volume*det>maxVolume){
   lo=d;d=(lo+hi)/2;continue;
  }
  const a=measure(trim(faces,[n.x,n.y,n.z,d,1]));
  if(a.volume*det>=MIN_VOLUME&&b.volume*det>=MIN_VOLUME){
   carvedSplit(e,whole,a,b);
   if(Math.min(a.volume,b.volume)*det<MIN_VOLUME)return;
   const points=trim(faces,[n.x,n.y,n.z,d,1]).at(-1).points;
   const metric=p=>vec().addScaledVector(frame[0],p.x).addScaledVector(frame[1],p.y).addScaledVector(frame[2],p.z);
   const [first,...rim]=points.map(metric);
   let area=0;
   for(let i=1;i<rim.length;i++)area+=.5*rim[i].clone().sub(first).cross(rim[i-1].clone().sub(first)).length();
   return {a,b,whole,area,ratio:b.volume/(a.volume+b.volume)};
  }
  if(a.volume<b.volume)lo=d;else hi=d;
  d=(lo+hi)/2;
 }
}

// Re-centre the clipped solid with its original orientation, preserving
// all prior cuts. Refit the covariance to bound long slivers tightly.
export function piece(e,cell,frame,center){
 const extent=vec();
 for(const p of cell.points)extent.max(vec(Math.abs(p.x-cell.center.x),Math.abs(p.y-cell.center.y),Math.abs(p.z-cell.center.z)));
 const row={cx:center.x,cy:center.y,cz:center.z,shoreStone:true,r:e.r,g:e.g,b:e.b,rough:.88,maxRange:e.maxRange,boundR:0};
 // Translate the mineral coordinates by the same amount as the refit.
 // Bedding and shell fragments should continue through a split.
 row.mineralOrigin=frame.map((v,i)=>(e.mineralOrigin?.[i]??0)+v.length()*cell.center.getComponent(i));
 const keys=['a','b','n'];
 for(let i=0;i<3;i++){
  const v=frame[i].clone().multiplyScalar(extent.getComponent(i));
  row[keys[i]+'x']=v.x;row[keys[i]+'y']=v.y;row[keys[i]+'z']=v.z;
  row.boundR+=v.length();
 }
 row.planes=cell.planes.map(p=>[p[0]*extent.x,p[1]*extent.y,p[2]*extent.z,p[3]-normal(p).dot(cell.center),p[4]??0]);
 if(e.carving){
  const old=e.carving;
  const offset=cell.center.clone(),scale=extent.clone();
  if(old.blank){offset.multiply(old.scale).add(old.offset);scale.multiply(old.scale);}
  row.carving={blank:old.blank??old,offset,scale};
  row.bedding=e.bedding;
 }
 row.deposit=[row.ay,row.by,row.ny,-2.38];
 return row;
}

export function facePlanes(e){
 const [a,b,c]=axes(e);
 const inv=[b.clone().cross(c),c.clone().cross(a),a.clone().cross(b)];
 const det=inv[0].dot(a);
 for(const v of inv)v.divideScalar(det);
 return e.planes.map(([x,y,z,d])=>{
  const n=vec().addScaledVector(inv[0],x).addScaledVector(inv[1],y).addScaledVector(inv[2],z);
  const l=n.length();
  return {n:n.divideScalar(l),d:d/l};
 });
}
const verticalTolerance=1e-7;
// Eliminate height from pairs of bounding planes. A positive combination
// of two inequalities still bounds the entire solid. Using only the most
// upward and downward facing partners gives a cheap conservative outline.
// The exact vertical interval is still required inside it.
export function rockFootprint(faces){
 let top,bottom;
 for(const f of faces){
  if(f.n.y>(top?.n.y??verticalTolerance))top=f;
  if(f.n.y<(bottom?.n.y??-verticalTolerance))bottom=f;
 }
 const bounds=[];
 for(const {n,d} of faces){
  if(Math.abs(n.y)<=verticalTolerance){bounds.push({x:n.x,z:n.z,d});continue;}
  const other=n.y>0?bottom:top;
  if(!other)continue;
  const a=Math.abs(other.n.y),b=Math.abs(n.y);
  bounds.push({x:a*n.x+b*other.n.x,z:a*n.z+b*other.n.z,d:a*d+b*other.d});
 }
 return bounds;
}
export function rockTop(e,faces=facePlanes(e)){
 return {height(x,z,underside=false){
  const dx=x-e.cx,dz=z-e.cz;
  let low=-Infinity,high=Infinity;
  // Each plane can only shorten the vertical interval. The cap and
  // base are usually last, so start there and stop on a disjoint pair.
  for(let i=faces.length-1;i>=0;i--){
   const {n,d}=faces[i],r=d-n.x*dx-n.z*dz;
   if(n.y>verticalTolerance)high=Math.min(high,r/n.y);
   else if(n.y< -verticalTolerance)low=Math.max(low,r/n.y);
   else if(r<0)return -Infinity;
   if(low>high)return -Infinity;
  }
  return high>=low?e.cy+(underside?low:high):-Infinity;
 }};
}

// Trace an inward survey from beyond the clipping planes, even when
// the origin of a cut stone is no longer inside the surviving material.
export function projectSurface(e,direction,out){
 const frame=axes(e);
 const v=new Vector3(...frame.map(axis=>direction.dot(axis)/axis.lengthSq())).normalize();
 const ray=new Ray(v.clone().multiplyScalar(3),v.negate());
 const p=hitCell(ray,e.planes,new Vector3(),e.carving);
 if(!p)return null;
 return out.set(0,0,0).addScaledVector(frame[0],p.x).addScaledVector(frame[1],p.y).addScaledVector(frame[2],p.z);
}

// Clip a picking ray in the same material frame as the fragment shader.
export function hitCell(ray,planes,point,carving){
 let lo=-Infinity,hi=Infinity;
 for(const [x,y,z,d] of planes){
  const q=ray.origin,v=ray.direction,side=d-x*q.x-y*q.y-z*q.z,dir=x*v.x+y*v.y+z*v.z;
  if(Math.abs(dir)<1e-9){if(side<0)return null;continue;}
  if(dir>0)hi=Math.min(hi,side/dir);else lo=Math.max(lo,side/dir);
  if(lo>hi||hi<0)return null;
 }
 return carving?hitLoft(carving,ray,lo,hi,point,planes):ray.at(lo<0?hi:lo,point);
}

// Clip in the current (possibly sheared) covariance frame. The contact
// supplies a metric plane and receives the exact rim for stress integration.
export function mineralSection(e,frame,n,d,minVolume){
 const aPlane=[...frame.map(v=>n.dot(v)),d,1];
 const faces=polyhedron(e.planes??jointPlanes(e)),left=trim(faces,aPlane);
 const rim=left.find(f=>f.plane===aPlane);
 if(!rim)return;
 const a=measure(left),b=measure(trim(faces,[...aPlane.slice(0,4).map(x=>-x),1]));
 const det=determinant(frame),whole=measure(faces);
 carvedSplit(e,whole,a,b);
 if(Math.min(a.volume,b.volume)*det<minVolume)return;
 const points=rim.points.map(p=>vec().addScaledVector(frame[0],p.x).addScaledVector(frame[1],p.y).addScaledVector(frame[2],p.z));
 return {a,b,whole,ratio:b.volume/(a.volume+b.volume),points};
}
