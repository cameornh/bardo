// Exposed ridges of an actual planar solid. A collision tessellation of
// a smooth primitive has no sharp edges. Internal faces in a compound
// solid may hide just part of a ridge.
import {solidFaces} from './hull-section.js';
import {edgeSharpness} from './cutting.js';

const cache=new WeakMap();
const eps=1e-7;

function outside(a,b,faces,intervals){
 let lo=0,hi=1;
 for(const {normal,points} of faces){
  const d=normal.dot(points[0])+eps;
  const x=normal.dot(a)-d,y=normal.dot(b)-d;
  if(x>0&&y>0)return intervals;
  if(x>0)lo=Math.max(lo,x/(x-y));
  if(y>0)hi=Math.min(hi,x/(x-y));
  if(hi<=lo)return intervals;
 }
 const result=[];
 for(const [s,t] of intervals){
  if(lo>s)result.push([s,Math.min(t,lo)]);
  if(hi<t)result.push([Math.max(s,hi),t]);
 }
 return result;
}

export function hullEdges(shapes,scale){
 const memo=cache.get(shapes);
 if(memo?.scale.equals(scale))return memo.edges;
 const edges=[];
 const cells=shapes.map(shape=>shape.faces||shape.type==='box'?solidFaces(shape):null);
 for(const [k,faces] of cells.entries()){
  if(!faces)continue;
  const normals=faces.map(f=>f.normal.clone().divide(scale).normalize());
  for(const [i,{points}] of faces.entries())for(let m=0;m<points.length;m++){
   const a=points[m],b=points[(m+1)%points.length];
   const j=faces.findIndex(({normal,points},j)=>{
    if(j<=i)return false;
    const d=normal.dot(points[0]);
    return Math.abs(normal.dot(a)-d)<eps&&Math.abs(normal.dot(b)-d)<eps;
   });
   if(j<0)continue;
   const angle=Math.acos(Math.max(-1,Math.min(1,-normals[i].dot(normals[j]))));
   const sharp=edgeSharpness(angle);
   if(!sharp)continue;
   const normal=normals[i].clone().add(normals[j]).normalize();
   let intervals=[[0,1]];
   for(let l=0;l<cells.length&&intervals.length;l++){
    if(l===k)continue;
    // An enclosing smooth solid occludes a ridge too.
    const other=cells[l]??solidFaces(shapes[l]);
    if(other.length)intervals=outside(a,b,other,intervals);
   }
   for(const [s,t] of intervals){
    const from=a.clone().lerp(b,s).multiply(scale),to=a.clone().lerp(b,t).multiply(scale);
    if(from.distanceToSquared(to)>=.002**2)edges.push({a:from,b:to,normal,angle,sharp});
   }
  }
 }
 cache.set(shapes,{scale:scale.clone(),edges});
 return edges;
}

export function poseEdges(edges,{p,q}){
 return edges.map(e=>({...e,a:e.a.clone().applyQuaternion(q).add(p),b:e.b.clone().applyQuaternion(q).add(p),
  normal:e.normal.clone().applyQuaternion(q)}));
}
