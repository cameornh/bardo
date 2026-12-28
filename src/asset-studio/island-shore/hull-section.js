import {area as faceArea,interfacePolygon,remnants} from './crack-topology.js';
import {Box3,Vector3} from 'three';
import {boxFaces,clip,hullShape} from '../fracture-cells.js';

const V=(...args)=>new Vector3(...args);
const cache=new WeakMap();
// Tessellate a curved primitive on first contact. Later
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

export function grainAxis(s){
 if(s.grainAxis!=null)return s.grainAxis;
 const size=s.half??[0,1,0];
 return size.indexOf(Math.max(...size));
}

// A body can have hundreds of convex cells. Their vertices stay in
// material coordinates while the body rolls. Clipping creates new face
// lists, which also gives each surviving piece its own bounds.
const boxes=new WeakMap(),wholeCells=new WeakMap();
export function cellBounds(faces){
 let box=boxes.get(faces);
 if(!box){
  box=new Box3();
  for(const f of faces)for(const p of f.points)box.expandByPoint(p);
  boxes.set(faces,box);
 }
 return box;
}
function asHull(s){
 if(s.faces&&s.volume)return s;
 const faces=solidFaces(s),axis=grainAxis(s);
 let h=wholeCells.get(s);
 if(!h||h.faces!==faces||h.materialId!==s.materialId||h.grainAxis!==axis){
  h=hullShape(faces,s.materialId);
  h.grainAxis=axis;
  wholeCells.set(s,h);
 }
 return h;
}

// Avoid double-counting coincident caps. Keep the intact pieces of a
// compound convex decomposition exactly as they were on a near miss.
function split(s,n,d,tag){
 const faces=solidFaces(s);
 if(!faces.length)return;
 const {min,max}=cellBounds(faces);
 // Reject only strict separation. A coincident cap, even one close to
 // the splitting tolerance, still uses the original vertex test.
 const x=n.x>=0,y=n.y>=0,z=n.z>=0;
 if(n.x*(x?max.x:min.x)+n.y*(y?max.y:min.y)+n.z*(z?max.z:min.z)-d < -1e-6)return [asHull(s),null];
 if(n.x*(x?min.x:max.x)+n.y*(y?min.y:max.y)+n.z*(z?min.z:max.z)-d > 1e-6)return [null,asHull(s)];
 let lo=Infinity,hi=-Infinity;
 for(const f of faces)for(const p of f.points){
  const t=n.dot(p)-d;
  lo=Math.min(lo,t);hi=Math.max(hi,t);
 }
 if(hi<1e-6)return [asHull(s),null];
 if(lo> -1e-6)return [null,asHull(s)];
 const parts=[1,-1].map(sign=>{
  const clipped=clip(faces,n.clone().multiplyScalar(sign),d*sign,tag);
  const h=hullShape(clipped,s.materialId);
  h.grainAxis=grainAxis(s);
  return h;
 });
 if(parts.some(h=>!(h.volume>1e-11)||Math.min(...h.half)<1e-6))
  return parts[0].volume>parts[1].volume?[asHull(s),null]:[null,asHull(s)];
 return parts;
}

export function clipSolid(shapes,n,d,scale){
 const halves=[[],[]],patches=[],caps=[[],[]],originals=new Map();
 let area=0;
 function patch(shape,lips,rim,pair){
  const points=rim.map(p=>p.clone().multiply(scale)),size=faceArea(points);
  if(size<1e-10)return;
  patches.push({points,size,shape,pair,lips});
  area+=size;
 }
 for(const s of shapes){
  const pair=split(s,n,d,'slice');
  if(!pair)return;
  const [a,b]=pair;
  originals.set(s,a&&b?asHull(s):a??b);
  if(a)halves[0].push(a);
  if(b)halves[1].push(b);
  if(a&&b){
   patch(s,[a.faces.at(-1),b.faces.at(-1)],a.faces.at(-1).points,pair);
  }else{
   // A later strike can coincide exactly with an internal decomposition
   // face. Charge its intact overlap once and exclude already open lips.
   for(const f of (a??b).faces)if(Math.abs(n.dot(f.normal))>1-1e-10&&Math.abs(n.dot(f.points[0])-d)<1e-7)
    caps[a?0:1].push({s,f});
  }
 }
 for(const a of caps[0])for(const b of caps[1]){
  const rim=interfacePolygon(a.f,b.f);
  if(rim)patch(a.s,[a.f,b.f],rim);
 }
 if(area>1e-8&&halves.every(h=>h.length))return {halves,area,patches,originals};
}

// Subtract a finite convex volume. Each failed half-space exits into
// the host. Only the intersection leaves with the chip. Price only new
// surfaces on that chip, never the host's internal decomposition faces.
export function excavate(shapes,planes,scale,front){
 const cells=[];
 const host=[],chip=[],tag={},patches=[];
 let area=0,volume=0;
 for(const shape of shapes){
  const outside=[];
  let inner=shape;
  for(const {n,d} of planes){
   const pair=split(inner,n,d,tag);
   if(!pair)return;
   inner=pair[0];
   if(pair[1])outside.push(pair[1]);
   if(!inner)break;
  }
  if(!inner){
   host.push(shape.faces?shape:asHull(shape));
   continue;
  }
  cells.push({outside,inner,shape});
 }
 // The swept wedge can extend over another surface behind a void.
 // Only remove material connected to the struck section.
 const keep=new Set();
 if(front&&cells.length>1){
  const seeds=new Set(cells.filter(c=>front.some(p=>p.shape===c.shape)).map(c=>c.inner));
  for(const group of remnants(cells.map(c=>c.inner)))if(group.some(h=>seeds.has(h)))for(const h of group)keep.add(h);
 }
 for(const {outside,inner,shape} of cells){
  if(front&&cells.length>1&&!keep.has(inner)){host.push(asHull(shape));continue;}
  for(const h of [...outside,inner])for(const f of h.faces)if(f.neighbor===tag){
   f.neighbor='slice';
   if(h!==inner)continue;
   const size=faceArea(f.points.map(p=>p.clone().multiply(scale)));
   patches.push({shape,size});area+=size;
  }
  volume+=inner.volume;
  host.push(...outside);chip.push(inner);
 }
 if(!host.length||!area)return;
 const side=p=>Number(planes.every(({n,d})=>n.dot(p.clone().divide(scale))<=d));
 return {halves:[host,chip],area,patches,volume:volume*scale.x*scale.y*scale.z,side};
}
