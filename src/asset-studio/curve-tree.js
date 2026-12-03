import {CatmullRomCurve3,Matrix4,Quaternion,Vector3} from 'three';
import {updateCurveSize} from './curve-stroke.js';

const vec=p=>new Vector3().fromArray(p);
const forward=new Vector3(1,0,0);
export const spline=points=>new CatmullRomCurve3(points.map(vec));
export function strokeFrame(m){
 const axis=vec(m.axis),up=vec(m.up);
 return new Matrix4().makeBasis(axis,up,axis.clone().cross(up)).setPosition(vec(m.root));
}

export function branch(parent,id,at,angle=0){
 const length=Math.min(3,spline(parent.points).getLength()*.48);
 const roll=angle*Math.PI/180;
 const points=[0,.3,.66,1].map(t=>{
  const reach=length*t*(1-.24*t);
  return [length*t*.55,reach*Math.sin(roll),reach*Math.cos(roll),1];
 });
 const m={...parent,id,parentCurve:parent.id,at,points,radius:Math.max(.001,parent.radius*.58*(1-parent.taper*at))};
 updateCurveSize(m);
 return m;
}

export function removeTree(marks,id){
 const removed=new Set([id]);
 return marks.filter(m=>{
  if(removed.has(m.parentCurve))removed.add(m.id);
  return !removed.has(m.id);
 });
}

// Store the parent parameter once. A branch stays on its original material
// point even when another section stretches, bends or separates.
export function bindCurves(rows){
 const parents=new Map();
 for(const row of rows){
  const m=row.mark;
  if(m.kind!=='curve')continue;
  row.children=[];
  if(m.parentCurve){
   row.parent=parents.get(m.parentCurve);
   if(!row.parent){row.hidden=true;continue;}
   row.parent.children.push(row);
   row.at=spline(row.parent.mark.points).getUtoTmapping(m.at);
  }
  parents.set(m.id,row);
  poseCurve(row,m.points);
 }
}
export function poseCurve(row,points){
 if(!row.parent){row.points=points;return;}
 const path=spline(row.parent.points),base=path.getPoint(row.at);
 const turn=new Quaternion().setFromUnitVectors(forward,path.getTangent(row.at));
 row.points=points.map(p=>[...vec(p).applyQuaternion(turn).add(base).toArray(),...p.slice(3)]);
}

export function placements(marks,id,matrix,start,count){
 const rows=marks.map(mark=>({mark}));
 bindCurves(rows);
 const row=rows.find(r=>r.mark.id===id);
 const frame=matrix.clone().multiply(strokeFrame(row.mark));
 const path=spline(row.points);
 // Measure spacing after the host's nonuniform transform.
 const distances=[0];
 let prev=path.getPoint(0).applyMatrix4(frame);
 for(let i=1;i<=256;i++){
  const p=path.getPoint(i/256).applyMatrix4(frame);
  distances.push(distances[i-1]+p.distanceTo(prev));prev=p;
 }
 return Array.from({length:count},(_,i)=>{
  const d=distances[256]*(start+(1-start)*i/Math.max(1,count-1));
  let j=1;while(j<256&&distances[j]<d)j++;
  const t=(j-1+(d-distances[j-1])/Math.max(1e-10,distances[j]-distances[j-1]))/256;
  return {point:path.getPoint(t).applyMatrix4(frame).toArray(),normal:path.getTangent(t).transformDirection(frame).toArray()};
 });
}
