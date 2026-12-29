import {Box3,Ray,Triangle,Vector3} from 'three';

// A mouth replaces a rectangle of the outer drum. Each ring is swept
// inward along the cutting axis. Increasing the section after the lip
// leaves an undercut. Opposed sweeps share the same throat vertices.
export function piercings(desc){
 const a=desc.angle;
 if(desc.type==='crown')return [
  {a,z:0,r:24,h:16,through:true},
  {a:a+.25,z:0,r:16,h:16},{a:a-.25,z:0,r:16,h:16}
 ];
 if(desc.register==='coil')return [{a:a+.203,z:-.5333,r:40,h:40,through:true}];
 if(desc.register==='armour')return [{a:a+.5,z:.1,r:24,h:24}];
 return [];
}

export function lineOpenings(desc,w,h,stride,pos,normal,access,index){
 const n=w/stride,m=h/stride,tau=Math.PI*2;
 const cuts=piercings(desc);
 if(!cuts.length)return {pos,normal,access,index};
 const removed=new Uint8Array(m*n);
 const xyz=[],ambient=[],faces=[];
 const base=pos.length/3;
 for(const spec of cuts){
  // Snap to the coarsest shared vertices to keep ports open at all LODs.
  const start=Math.round(spec.a*w/8)*8/stride,mid=Math.round((1+spec.z)*h/16)*8/stride;
  const u=spec.r/stride,v=spec.h/stride,angle=start*tau/n;
  const c=Math.cos(angle),s=Math.sin(angle);
  const vertex=(d,x,z,light)=>{
   xyz.push(d*c-x*s,d*s+x*c,z);
   return base+ambient.push(light)-1;
  };
  const cell=(i,j)=>((i%n+n)%n)+j*n;
  const connect=(p,q)=>{
   for(let i=0;i<p.length;i++){
    const j=(i+1)%p.length;
    faces.push(p[i],p[j],q[i],q[i],p[j],q[j]);
   }
  };
  const ring=[],coords=[];
  // Traverse the lower edge from left to right. Reverse the order at
  // the far mouth. Both mouths have identical cross-sectional indices.
  for(let i=-u;i<u;i++)coords.push([i,-v]);
  for(let j=-v;j<v;j++)coords.push([u,j]);
  for(let i=u;i>-u;i--)coords.push([i,v]);
  for(let j=v;j>-v;j--)coords.push([-u,j]);
  const section=coords.map(([i,j])=>{
   const a=Math.atan2(j/v,i/u);
   const scallop=1+.064*Math.cos(4*a);
   return [Math.sin(u*tau/n)*Math.cos(a)*scallop,2*v/m*Math.sin(a)*scallop];
  });
  const row=(d,f,l)=>section.map(([x,y])=>vertex(d,x*f,2*mid/m-1+y*f,l));
  if(spec.through)ring.push(...row(0,.655,.48));
  for(const sign of spec.through?[1,-1]:[1]){
   const cx=sign===1?start:start+n/2;
   for(let j=mid-v;j<mid+v;j++)for(let i=cx-u;i<cx+u;i++)removed[cell(i,j)]=1;
   let rim=coords.map(([i,j])=>cell(cx+i*sign,mid+j));
   const join=q=>{
    if(sign===1)connect(rim,q);else connect(q,rim);
    rim=q;
   };
   // Rounded reveal, projecting bead, inner return, hollow bell.
   for(const [d,f,l] of [[.827,.752,.82],[.904,.646,1],[.911,.558,1],[.855,.47,.89],
    [.768,.46,.75],[.701,.547,.61],[.644,.702,.48],[.566,.729,.49]]){
    join(row(sign*d,f,l));
   }
   if(spec.through)join(ring);
   else{
    join(row(.526,.571,.44));
    const center=vertex(.507,0,2*mid/m-1,.40);
    for(let j=0;j<rim.length;j++)faces.push(rim[j],rim[(j+1)%rim.length],center);
   }
  }
 }
 const size=base+ambient.length;
 const P=new Float32Array(size*3);
 P.set(pos);P.set(xyz,3*base);
 // Each column has m quads and two end triangles, in that order.
 let k=0;
 for(let i=0;i<n;i++)for(let j=0;j<=m;j++){
  if(j<m&&removed[j*n+i])continue;
  const q=6*(i*(m+1)+j);
  for(let r=0;r<6;r++)index[k++]=index[q+r];
 }
 const I=new (size>65535?Uint32Array:Uint16Array)(k+faces.length);
 I.set(index.subarray(0,k));I.set(faces,k);
 if(!normal)return {pos:P,index:I};
 const N=new Float32Array(size*3),A=new Float32Array(size);
 N.set(normal);A.set(access);A.set(ambient,base);
 const a=new Vector3(),b=new Vector3(),c=new Vector3();
 for(let i=0;i<faces.length;i+=3){
  a.fromArray(P,faces[i]*3);b.fromArray(P,faces[i+1]*3);c.fromArray(P,faces[i+2]*3);
  b.sub(a).cross(c.sub(a));
  for(let j=i;j<i+3;j++){
   const l=faces[j]*3;
   if(faces[j]<base)continue;
   N[l]+=b.x;N[l+1]+=b.y;N[l+2]+=b.z;
  }
 }
 for(let i=base;i<size;i++)a.fromArray(N,i*3).normalize().toArray(N,i*3);
 return {pos:P,normal:N,access:A,index:I};
}

// Multi-valued parts need both the outer and returning surfaces. Cull
// runs of adjacent triangles in the full resolution boundary. This
// index is built only on demand, independently of the draw stride.
export class BoundaryQueries {
 constructor(g){
  this.p=g.attributes.position.array;this.t=g.index.array;
  this.blocks=[];
  const q=new Vector3();
  for(let i=0;i<this.t.length;i+=384){
   const box=new Box3(),end=Math.min(this.t.length,i+384);
   for(let j=i;j<end;j++)box.expandByPoint(q.fromArray(this.p,3*this.t[j]));
   this.blocks.push({box,i,end});
  }
 }
 triangle(tri,j){
  const {p,t}=this;
  tri.a.fromArray(p,3*t[j]);tri.b.fromArray(p,3*t[j+1]);tri.c.fromArray(p,3*t[j+2]);
 }
 hit(ray,out,inside){
  const q=new Vector3(),tri=new Triangle();
  let best=Infinity;
  for(const {box,i,end} of this.blocks){
   if(!ray.intersectsBox(box))continue;
   for(let j=i;j<end;j+=3){
    this.triangle(tri,j);
    if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,q)){
     const d=q.distanceToSquared(ray.origin);
     if(d>=best)continue;
     out.copy(q);best=d;
     if(inside)inside.value=tri.getNormal(q).dot(ray.direction)>0;
    }
   }
  }
  return Number.isFinite(best)?out:null;
 }
 depth(p,rx,rz,direction,aspect){
  const tri=new Triangle(),q=new Vector3(),s=new Vector3(1/rx,1/rx,1/rz);
  const center=p.clone().multiply(s);
  const normal=new Vector3(),contact=new Vector3();
  let best=Infinity;
  for(const {box,i,end} of this.blocks){
   if(box.distanceToPoint(p)>Math.max(rx,rz)*Math.min(1,best))continue;
   for(let j=i;j<end;j+=3){
    this.triangle(tri,j);
    tri.a.multiply(s);tri.b.multiply(s);tri.c.multiply(s);
    tri.closestPointToPoint(center,q);
    const d=q.distanceTo(center);
    if(d>=best)continue;
    best=d;contact.subVectors(center,q);tri.getNormal(normal);
   }
  }
  if(best>1){
   // Only a deeply embedded probe needs an inside/outside test.
   const inside={};
   this.hit(new Ray(p,new Vector3(.829,.181,.531).normalize()),q,inside);
   if(!inside.value)return -Infinity;
   return rx;
  }
  const sign=contact.dot(normal)<0?-1:1;
  if(best>1e-9)normal.copy(contact).multiplyScalar(sign/best);
  normal.multiply(s);
  // Convert the gradient from probe space to the local unit frame
  // and then to the orthonormal course axes (r, r, h). The probe
  // thickness need not equal its diameter.
  normal.z*=aspect;
  const dist=(1-sign*best)/normal.length();
  if(direction)direction.copy(normal).normalize();
  return dist;
 }
}
