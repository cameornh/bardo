import {Box3,Vector3,Triangle} from 'three';
import {sampledLoft} from './carved-solid.js';

// Quantize triangle centres in the unit carving frame just for grouping.
// Interleaving four bits per coordinate puts each set of eight siblings
// together. Boxes enclose the full triangles, even across cell boundaries.
const spread=[0,1,8,9,64,65,72,73,512,513,520,521,576,577,584,585];
const cell=sum=>spread[Math.max(0,Math.min(15,Math.floor(8+sum*(8/3))))];

export class BoundaryChords{
 static sample({carving,planes}){
  return new BoundaryChords(sampledLoft(carving,planes,false));
 }
 static fromTransfer({p,t,next,nodes}){
  return Object.assign(Object.create(BoundaryChords.prototype),{p,t,next,nodes});
 }
 constructor(mesh){
  const p=this.p=mesh.attributes.position.array,t=this.t=mesh.index.array;
  // Chain the triangles in each cell in mesh order. The flattened
  // index can travel between threads without cloning a tree of objects.
  const heads=new Int32Array(4096).fill(-1),next=this.next=new Int32Array(t.length/3);
  for(let j=t.length-3;j>=0;j-=3){
   const a=3*t[j],b=3*t[j+1],c=3*t[j+2];
   const id=cell(p[a]+p[b]+p[c])|cell(p[a+1]+p[b+1]+p[c+1])<<1|cell(p[a+2]+p[b+2]+p[c+2])<<2;
   next[j/3]=heads[id];heads[id]=j;
  }
  // Each entry holds min/max, first triangle (-1 on a branch), and
  // the next offset to visit after a miss. Skip empty groups entirely.
  const nodes=new Float32Array(8*(4096+512+64+8+1));
  const point=new Vector3(),bounds=Array.from({length:5},()=>new Box3());
  let used=0;
  function build(first,count,depth){
   if(count===1&&heads[first]===-1)return;
   const k=used,box=bounds[depth].makeEmpty();
   used+=8;
   if(count===1){
    for(let j=heads[first];j>=0;j=next[j/3])for(let i=j;i<j+3;i++)box.expandByPoint(point.fromArray(p,3*t[i]));
   }else for(let i=first;i<first+count;i+=count/8){
    const child=build(i,count/8,depth+1);
    if(child)box.union(child);
   }
   if(box.isEmpty()){used=k;return;}
   box.min.toArray(nodes,k);box.max.toArray(nodes,k+3);
   nodes[k+6]=count===1?heads[first]:-1;nodes[k+7]=used;
   return box;
  }
  build(0,heads.length,0);
  this.nodes=nodes.slice(0,used);
 }
 // A bore or an undercut can interrupt the material several times.
 // Read the winding of all crossings, including an exit beyond the
 // segment (both endpoints can lie inside). Keep the input ray units.
 intervals(ray,limit){
  const tri=new Triangle(),q=new Vector3(),crossings=[],spans=[];
  const dir=ray.direction,dd=dir.lengthSq(),epsilon=1e-8/Math.sqrt(dd);
  const {p,t,nodes,next}=this,box=new Box3();
  for(let k=0;k<nodes.length;){
   box.min.fromArray(nodes,k);box.max.fromArray(nodes,k+3);
   if(!ray.intersectsBox(box)){k=nodes[k+7];continue;}
   const head=nodes[k+6];k+=8;
   for(let j=head;j>=0;j=next[j/3]){
    tri.a.fromArray(p,3*t[j]);tri.b.fromArray(p,3*t[j+1]);tri.c.fromArray(p,3*t[j+2]);
    if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,q))continue;
    const distance=q.sub(ray.origin).dot(dir)/dd;
    const n=tri.getNormal(new Vector3());
    crossings.push({t:distance,n,d:n.dot(dir)});
   }
  }
  crossings.sort((a,b)=>a.t-b.t);
  let entry;
  for(let i=0;i<crossings.length;){
   // Shared edges count once. Opposing orientations at a tangent
   // touch the boundary without switching between solid and fluid.
   const first=crossings[i++];
   let face=first,tangent=false;
   while(i<crossings.length&&crossings[i].t-first.t<=epsilon){
    const other=crossings[i++];
    if(other.d*face.d<0)tangent=true;
    if(Math.abs(other.d)>Math.abs(face.d))face=other;
   }
   if(tangent)continue;
   if(face.d<0){
    if(face.t>=limit)break;
    entry=face;
   }else{
    const a=entry?.t??0,b=Math.min(limit,face.t);
    if(b>a+epsilon)spans.push({a,b,n:entry?.n??face.n.negate()});
    if(b===limit)break;
    entry=undefined;
   }
  }
  return spans;
 }
}
