import {Vector3,Quaternion} from 'three';
import {boxFaces,clip,hullShape} from '../fracture-cells.js';
import {separatePlane} from '../fracture.js';
import {scoreCut} from './cutting.js';

const V=(...args)=>new Vector3(...args);
const cache=new WeakMap();
const notches=new WeakMap();

// A knapped flake can have several facets in contact in a single swing.
// Let each find a nearby compatible notch instead of erasing the preceding
// facet's progress. Keep the plane in material coordinates while it moves.
function notchAt(r,n,d,p,radius){
 let list=notches.get(r);
 if(!list){list=[];notches.set(r,list);}
 const index=list.findIndex(k=>Math.abs(k.n.dot(n))>.91&&Math.abs(k.n.dot(p)-k.d)<.25*radius+.004);
 if(index>=0){
  const [entry]=list.splice(index,1);list.unshift(entry);
  return entry;
 }
 const entry={n,d,kerf:0};
 if(list.length>=24)list.pop();
 list.unshift(entry);
 return entry;
}

// Only tessellate curved primitives on first edge contact. Subsequent
// strokes clip the actual surviving hull, including all earlier cut faces.
export function solidFaces(s){
 if(s.faces)return s.faces;
 if(cache.has(s))return cache.get(s);
 let faces=[];
 if(s.type==='box')faces=boxFaces(s);
 else if(s.type==='ball'||s.type==='capsule'){
  const c=V(...s.center),h=s.halfHeight??0;
  let prior;
  for(const sign of [-1,1])for(let j=0;j<=4;j++){
   if(!h&&sign>0&&!j)continue;
   const t=(sign<0?j-4:j)*Math.PI/8;
   const ring=Array.from({length:16},(_,i)=>{
    const a=i*Math.PI/8;
    return c.clone().add(V(Math.cos(a)*Math.cos(t)*s.radius,h*sign+s.radius*Math.sin(t),Math.sin(a)*Math.cos(t)*s.radius));
   });
   if(prior)for(let i=0;i<16;i++){
    const k=(i+1)%16,points=[prior[i],ring[i],ring[k],prior[k]];
    if(sign<0&&j===1)points.pop();
    if(sign>0&&j===4)points.splice(2,1);
    const normal=points[1].clone().sub(points[0]).cross(points[2].clone().sub(points[0])).normalize();
    faces.push({normal,points});
   }
   prior=ring;
  }
 }
 cache.set(s,faces);
 return faces;
}

// Intersect both finite triangles of the swept ridge with a convex solid.
// A near miss at a corner or a pass beyond an end spends no work.
function overlap(faces,tri){
 let polygon=tri;
 for(const {points,normal} of faces){
  let a=polygon.at(-1),d=normal.dot(points[0]),da=normal.dot(a)-d;
  const next=[];
  for(const b of polygon){
   const db=normal.dot(b)-d;
   if((da>0)!==(db>0))next.push(a.clone().lerp(b,da/(da-db)));
   if(db<=0)next.push(b);
   a=b;da=db;
  }
  if(next.length<3)return;
  polygon=next;
 }
 return polygon;
}

export function clipSolid(shapes,n,d,scale){
 const halves=[[],[]];
 let area=0;
 for(const s of shapes){
  const faces=solidFaces(s);
  if(!faces.length)return;
  for(const j of [0,1]){
   const sign=j?-1:1;
   const piece=clip(faces,n.clone().multiplyScalar(sign),sign*d,'slice');
   if(piece.length<4)continue;
   const hull=hullShape(piece,s.materialId);
   if(hull.volume<1e-11||Math.min(...hull.half)<1e-6)continue;
   halves[j].push(hull);
   const cap=piece.at(-1);
   if(j||cap.neighbor!=='slice'||faces.includes(cap))continue;
   // Older cut faces may survive. Only charge for this new surface.
   if(Math.abs(cap.normal.dot(n)-1)>1e-7||Math.abs(n.dot(cap.points[0])-d)>1e-7)continue;
   const [a,...rim]=cap.points;
   for(let i=1;i<rim.length;i++)area+=.5*rim[i].clone().sub(a).multiply(scale)
    .cross(rim[i-1].clone().sub(a).multiply(scale)).length();
  }
 }
 if(area>1e-8&&halves.every(h=>h.length))return {halves,area};
}

export function cutSolid(sim,r,sweeps){
 const shapes=r.field.shapes,rot=new Quaternion().copy(r.body.rotation()),inv=rot.clone().invert();
 const local=p=>p.clone().sub(r.body.translation()).applyQuaternion(inv).divide(r.scale);
 // Test the working edge before a low-work glancing facet of the same flake.
 for(const sweep of sweeps.length>1?sweeps.slice().sort((a,b)=>b.work-a.work):sweeps){
  if(!sweep.work||sweep.budget?.left===0)continue;
  const {old,e,stroke}=sweep;
  const edge=e.b.clone().sub(e.a);
  const normal=edge.clone().cross(stroke);
  if(normal.lengthSq()<1e-16)normal.crossVectors(edge,e.normal);
  if(normal.lengthSq()<1e-16)continue;
  const [a,b,c,f]=[old.a,old.b,e.b,e.a].map(local);
  for(const shape of shapes){
   const faces=solidFaces(shape);
   if(!faces.length)continue;
   const polygon=overlap(faces,[a,b,c])??overlap(faces,[a,c,f]);
   if(!polygon)continue;
   const point=polygon.reduce((p,x)=>p.add(x),V()).divideScalar(polygon.length);
   const n=normal.clone().applyQuaternion(inv).multiply(r.scale).normalize();
   let d=n.dot(point);
   // Keep foliage with the upper piece. A fixed object instead retains
   // its original support on the side containing the attachment.
   const anchor=r.cutAnchor.clone().divide(r.scale);
   if((n.dot(anchor)>d)!==!!(r.isPlant&&!r.body.isFixed())){n.negate();d=-d;}
   const partition=clipSolid(shapes,n,d,r.scale);
   if(!partition)continue;
   const material=sim.materialWorld.palette.get(shape.materialId);
   const size=shape.half??[0,1,0],long=size.indexOf(Math.max(...size));
   const grain=V().setComponent(long,1).applyQuaternion(rot);
   const radius=Math.sqrt(partition.area/Math.PI);
   const mark=notchAt(r,n,d,point,radius);
   const through=scoreCut({sweep,stroke},mark,grain,radius,material,r.materialStrength);
   r.kerf=Math.max(r.kerf??0,mark.kerf);
   if(!through)return false;
   const side=p=>Number(mark.n.dot(p.clone().divide(r.scale))>mark.d);
   const cut=mark.n===n?partition:clipSolid(shapes,mark.n,mark.d,r.scale);
   if(!cut)return false;
   notches.delete(r);
   separatePlane(sim,r,cut.halves,side);
   return true;
  }
 }
 return false;
}
