import {Box3,Vector3,Triangle} from 'three';

// A beam through a hollow solid needs every crossing. Build a spatial
// index over the triangle centres without reordering the source mesh.
// Each missed box skips a whole subtree, including for rays in a bore.
export class BoundaryChords{
 constructor(mesh){
  const p=this.p=mesh.attributes.position.array,t=this.t=mesh.index.array;
  const ids=this.ids=new Uint32Array(t.length/3),centres=new Float32Array(t.length);
  for(let j=0;j<t.length;j+=3){
   ids[j/3]=j;
   for(let a=0;a<3;a++)centres[j+a]=(p[3*t[j]+a]+p[3*t[j+1]+a]+p[3*t[j+2]+a])/3;
  }
  const nodes=this.nodes=[],point=new Vector3();
  function build(start,end){
   const box=new Box3(),node={box,start,end,next:0};
   nodes.push(node);
   if(end-start<=12){
    for(let i=start;i<end;i++)for(let j=ids[i];j<ids[i]+3;j++)
     box.expandByPoint(point.fromArray(p,3*t[j]));
   }else{
    for(let i=start;i<end;i++)box.expandByPoint(point.fromArray(centres,ids[i]));
    const {x,y,z}=box.getSize(point),a=x>=y&&x>=z?0:y>=z?1:2;
    const mid=box.getCenter(point).getComponent(a);
    let cut=start;
    for(let i=start;i<end;i++)if(centres[ids[i]+a]<mid){
     const left=ids[cut];ids[cut++]=ids[i];ids[i]=left;
    }
    if(cut===start||cut===end)cut=(start+end)>>1;
    box.copy(build(start,cut)).union(build(cut,end));
    node.end=start; // only leaves contain triangles
   }
   node.next=nodes.length;
   return box;
  }
  build(0,ids.length);
 }
 // A bore or an undercut can interrupt the material several times.
 // Read the winding of all crossings, including an exit beyond the
 // segment (both endpoints can lie inside). Keep the input ray units.
 intervals(ray,limit){
  const tri=new Triangle(),q=new Vector3(),crossings=[],spans=[];
  const dir=ray.direction,dd=dir.lengthSq(),epsilon=1e-8/Math.sqrt(dd);
  const {p,t,ids,nodes}=this;
  for(let k=0;k<nodes.length;){
   const {box,start,end,next}=nodes[k++];
   if(!ray.intersectsBox(box)){k=next;continue;}
   for(let i=start;i<end;i++){
    const j=ids[i];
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
