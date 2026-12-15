import {Triangle,Vector3} from 'three';

// The contact solver handles moving layers. In a tight wad, several simultaneous
// contact projections can still leave an edge through a face at the end of a step.
// Backtrack only the involved nodes, using the previous accepted configuration.
export function sheetContactGuard(body,indices){
 const p=body.positions,vertices=Array.from({length:body.count},()=>new Vector3());
 const faces=[];
 for(let i=0;i<indices.length;i+=3){
  const ids=indices.slice(i,i+3);
  faces.push({ids,tri:new Triangle(...ids.map(j=>vertices[j])),n:new Vector3(),lo:new Vector3(),hi:new Vector3()});
 }
 const pairs=[];
 for(let i=0;i<faces.length;i++)for(let j=0;j<i;j++){
  const a=faces[i],b=faces[j];
  if(a.ids.filter(id=>b.ids.includes(id)).length<2)pairs.push(a,b);
 }
 const q=new Vector3(),bary=new Vector3(),mask=new Uint8Array(body.count);
 function pierces(tri,other){
  const {a,b,c}=tri.tri,N=other.n,offset=other.plane;
  const da=a.dot(N)-offset,db=b.dot(N)-offset,dc=c.dot(N)-offset;
  if(Math.min(da,db,dc)>-1e-9||Math.max(da,db,dc)<1e-9)return false;
  function edge(x,y,dx,dy){
   if(dx*dy>=0)return false;
   q.lerpVectors(x,y,dx/(dx-dy));
   return other.tri.getBarycoord(q,bary)&&Math.min(bary.x,bary.y,bary.z)>1e-7;
  }
  return edge(a,b,da,db)||edge(b,c,db,dc)||edge(c,a,dc,da);
 }
 function intersections(){
  for(let i=0;i<vertices.length;i++)vertices[i].fromArray(p,3*i);
  for(const f of faces){
   const {a,b,c}=f.tri;f.tri.getNormal(f.n);f.plane=f.n.dot(a);
   f.lo.copy(a).min(b).min(c);f.hi.copy(a).max(b).max(c);
  }
  mask.fill(0);let count=0;
  for(let i=0;i<pairs.length;i+=2){
   const a=pairs[i],b=pairs[i+1];
   if(a.hi.x<b.lo.x||a.lo.x>b.hi.x||a.hi.z<b.lo.z||a.lo.z>b.hi.z||a.hi.y<b.lo.y||a.lo.y>b.hi.y)continue;
   if(!pierces(a,b)&&!pierces(b,a))continue;
   for(const id of a.ids)mask[id]=1;
   for(const id of b.ids)mask[id]=1;
   count++;
  }
  return count;
 }
 const shift=new Vector3(),before=new Vector3(),now=new Vector3();
 function centroid(out){
  out.set(0,0,0);
  let mass=0;
  for(let i=0;i<body.count;i++){
   const m=body.mass[i],k=i*3;mass+=m;
   out.x+=m*p[k];out.y+=m*p[k+1];out.z+=m*p[k+2];
  }
  return out.divideScalar(mass);
 }
 function correct(floor,skin){
  if(!intersections())return;
  centroid(before);
  shift.set(0,0,0);
  let mass=0;
  for(let i=0;i<body.count;i++){
   const k=3*i,m=body.mass[i];mass+=m;
   shift.x+=(p[k]-body.previous[k])*m;shift.y+=(p[k+1]-body.previous[k+1])*m;shift.z+=(p[k+2]-body.previous[k+2])*m;
  }
  shift.divideScalar(mass);
  for(let i=0;i<p.length;i+=3){
   const bed=floor?.(body.previous[i]+shift.x,body.previous[i+2]+shift.z)??0;
   shift.y=Math.max(shift.y,bed+skin-body.previous[i+1]);
  }
  let repaired=false;
  for(let pass=0;pass<12;pass++){
   for(let i=0;i<mask.length;i++)if(mask[i]){
    for(let j=0;j<3;j++){const k=3*i+j;p[k]=.5*(body.previous[k]+shift.getComponent(j)+p[k]);}
   }
   if(!intersections()){repaired=true;break;}
  }
  if(!repaired){
   for(let k=0;k<p.length;k++)p[k]=body.previous[k]+shift.getComponent(k%3);
   if(intersections())p.set(body.previous);
  }
  // Undo only the net displacement introduced by self-contact backtracking.
  // Internal layer corrections cannot carry a freely falling sheet through the air.
  const delta=before.sub(centroid(now));
  for(let k=0;k<p.length;k+=3){
   const bed=floor?.(p[k]+delta.x,p[k+2]+delta.z)??0;
   delta.y=Math.max(delta.y,bed+skin-p[k+1]);
  }
  for(let k=0;k<p.length;k+=3){p[k]+=delta.x;p[k+1]+=delta.y;p[k+2]+=delta.z;}
 }
 return {correct,intersections};
}
