import {Vector3} from 'three';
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

// Avoid double-counting coincident caps. Keep the intact pieces of a
// compound convex decomposition exactly as they were on a near miss.
function split(s,n,d,tag){
 const faces=solidFaces(s);
 let lo=Infinity,hi=-Infinity;
 for(const f of faces)for(const p of f.points){
  const t=n.dot(p)-d;
  lo=Math.min(lo,t);hi=Math.max(hi,t);
 }
 if(!faces.length)return;
 const whole=()=>s.faces?s:{...hullShape(faces,s.materialId),grainAxis:grainAxis(s)};
 if(hi<1e-6)return [whole(),null];
 if(lo> -1e-6)return [null,whole()];
 const parts=[1,-1].map(sign=>{
  const clipped=clip(faces,n.clone().multiplyScalar(sign),d*sign,tag);
  const h=hullShape(clipped,s.materialId);
  h.grainAxis=grainAxis(s);
  return h;
 });
 if(parts.some(h=>!(h.volume>1e-11)||Math.min(...h.half)<1e-6))
  return parts[0].volume>parts[1].volume?[whole(),null]:[null,whole()];
 return parts;
}
function faceArea(points){
 const [a,...rim]=points;
 let area=0;
 for(let i=1;i<rim.length;i++)area+=.5*rim[i].clone().sub(a).cross(rim[i-1].clone().sub(a)).length();
 return area;
}

export function clipSolid(shapes,n,d,scale){
 const halves=[[],[]],patches=[];
 let area=0;
 for(const s of shapes){
  const pair=split(s,n,d,'slice');
  if(!pair)return;
  const [a,b]=pair;
  if(a)halves[0].push(a);
  if(b)halves[1].push(b);
  if(!a||!b)continue;
  const points=a.faces.at(-1).points.map(p=>p.clone().multiply(scale));
  const size=faceArea(points);
  patches.push({points,size,shape:s});
  area+=size;
 }
 if(area>1e-8&&halves.every(h=>h.length))return {halves,area,patches};
}

// Subtract a finite convex volume. Each failed half-space exits into
// the host. Only the intersection leaves with the chip. Price only new
// surfaces on that chip, never the host's internal decomposition faces.
export function excavate(shapes,planes,scale){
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
   host.push(shape.faces?shape:{...hullShape(solidFaces(shape),shape.materialId),grainAxis:grainAxis(shape)});
   continue;
  }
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
