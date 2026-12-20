import {spend} from './cutting.js';
import {Triangle,Vector3} from 'three';
import {createFabricBody,fabricTopology} from '../../fabric-mesh.js';
import {addCreases} from '../../xpbd-materials.js';

const V=()=>new Vector3();
const at=(array,i)=>V().fromArray(array,3*i);
const key=(a,b)=>a<b?a+','+b:b+','+a;

// Clip the line through the face to the finite swept blade. A stroke may
// start or stop inside a single triangle without reaching any mesh edge.
function trace(points,normal,quad){
 const d=points.map(p=>normal.dot(p.clone().sub(quad[0])));
 if(Math.min(...d)>=0||Math.max(...d)<=0)return;
 const ends=[];
 for(let i=0;i<3;i++){
  const j=(i+1)%3;
  if((d[i]>0)===(d[j]>0))continue;
  const t=Math.max(.0001,Math.min(.9999,d[i]/(d[i]-d[j])));
  ends.push({i,j,t,p:points[i].clone().lerp(points[j],t)});
 }
 const [a,b]=ends;
 let lo=0,hi=1;
 for(let k=0;k<4;k++){
  const u=quad[k],v=quad[(k+1)%4],n=normal.clone().cross(v.clone().sub(u));
  const x=n.dot(a.p.clone().sub(u)),y=n.dot(b.p.clone().sub(u));
  if(x<0&&y<0)return;
  if(x<0)lo=Math.max(lo,x/(x-y));
  if(y<0)hi=Math.min(hi,x/(x-y));
 }
 const length=(hi-lo)*a.p.distanceTo(b.p);
 if(length<.0004)return;
 if(lo>.0001)a.tip=a.p.clone().lerp(b.p,lo);
 if(hi<.9999)b.tip=a.p.clone().lerp(b.p,hi);
 return {a,b,length};
}

function rebuild(world,body,mesh,triangles,arrays,parents){
 const pins=[];
 body.pinned.forEach((p,i)=>{if(p)pins.push(i);});
 const material=body.cutMaterial,broken=body.broken;
 const folds=new Map(body.folds?.map(f=>[key(...f.ids),f.rest]));
 // Reinstall crease callbacks on the existing identity held by the hands.
 const descriptor={positions:arrays.rest,triangles,pins,material:{...material,yieldAngle:undefined},
  initialPositions:arrays.positions,initialVelocities:arrays.velocities};
 Object.assign(body,createFabricBody(descriptor));
 if(material.yieldAngle!==undefined){
  const {edges}=fabricTopology(arrays.rest,triangles,material.density);
  delete body.begin;delete body.solve;
  addCreases(body,edges,material);
  for(const fold of body.folds)fold.rest=folds.get(key(...fold.ids))??fold.rest;
 }
 body.broken=broken+1;body.contactSleeping=false;
 mesh.triangles=triangles;
 const surface=world.contacts.surfaces.get(body);
 mesh.parents=parents;
 world.contacts.add(body,triangles,mesh.enabled?i=>mesh.enabled(parents[i]):null,surface?.spheres);
 mesh.onCut?.(triangles,parents);
}

export function cutSheet(world,body,sweeps){
 const mesh=body.cutMesh,material=body.cutMaterial;
 for(const sweep of sweeps){
  if(sweep.work<=0||sweep.budget?.left===0)continue;
  const {old,e,stroke}=sweep,quad=[old.a,old.b,e.b,e.a];
  const normal=old.b.clone().sub(old.a).cross(stroke).normalize();
  if(!normal.lengthSq())continue;
  const {triangles}=mesh,changes=new Map();
  let cost=0;
  for(let i=0;i<triangles.length;i+=3){
   if(mesh.enabled&&!mesh.enabled(mesh.parents?.[i/3]??i/3))continue;
   const ids=triangles.slice(i,i+3),points=ids.map(j=>at(body.positions,j));
   const line=trace(points,normal,quad);
   if(!line)continue;
   cost+=line.length*(material.thickness??.00065)*(material.cutEnergy??1800);
   changes.set(i,{ids,points,...line});
  }
  if(!changes.size||cost>Math.min(sweep.work,sweep.budget?.left??Infinity))continue;
  if(spend(sweep,cost,sweep.e.a.clone().lerp(sweep.e.b,.5),true)<cost)continue;
  const arrays={rest:[...body.rest],positions:[...body.positions],velocities:[...body.velocities]};
  const output=[],parents=[],crossings=new Map();
  const vertex=(ids,weights)=>{
   const id=arrays.rest.length/3;
   for(const source of Object.values(arrays)){
    const p=V();
    ids.forEach((index,i)=>p.addScaledVector(at(source,index),weights[i]));
    source.push(...p.toArray());
   }
   return id;
  };
  for(let index=0;index<triangles.length;index+=3){
   const source=mesh.parents?.[index/3]??index/3;
   const hit=changes.get(index);
   if(!hit){parents.push(source);output.push(...triangles.slice(index,index+3));continue;}
   const {ids,points,a,b}=hit,face=new Triangle(...points);
   const tip=p=>vertex(ids,face.getBarycoord(p,V()).toArray());
   function rim(end,side){
    const i=ids[end.i],j=ids[end.j],k=key(i,j)+'/'+side;
    if(!crossings.has(k))crossings.set(k,vertex([i,j],[1-end.t,end.t]));
    return crossings.get(k);
   }
   const side=i=>normal.dot(points[i].clone().sub(old.a))>0;
   if(!a.tip&&!b.tip){
    // Clip in winding order. Share nodes across neighboring faces but
    // give opposite lips of the incision independent masses and motion.
    for(const positive of [true,false]){
     const polygon=[];
     for(let i=0;i<3;i++){
      if(side(i)===positive)polygon.push(ids[i]);
      for(const end of [a,b])if(end.i===i)polygon.push(rim(end,positive));
     }
     for(let j=2;j<polygon.length;j++)output.push(polygon[0],polygon[j-1],polygon[j]);
    }
   }else if(!a.tip||!b.tip){
    const end=a.tip?b:a,k=tip(a.tip??b.tip),{i,j}=end,h=(j+1)%3;
    output.push(ids[i],rim(end,side(i)),k,rim(end,side(j)),ids[j],k,ids[j],ids[h],k,ids[h],ids[i],k);
   }else{
    // Enclosed slit. Insert both shared tips, then bisect the common
    // edge with a pair of independent midpoints.
    const m=tip(a.tip),n=tip(b.tip),k=(b.j+1)%3;
    const l=vertex([m,n],[.5,.5]),r=vertex([m,n],[.5,.5]);
    const i=ids[b.i],j=ids[b.j];
    output.push(i,j,n,j,m,r,j,r,n,i,n,l,i,l,m,j,ids[k],m,ids[k],i,m);
   }
   while(parents.length<output.length/3)parents.push(source);
  }
  rebuild(world,body,mesh,output,arrays,parents);
  return true;
 }
 return false;
}
