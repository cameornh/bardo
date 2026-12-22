import {BufferAttribute,BufferGeometry,Sphere,Vector3} from 'three';
import {triTable} from 'three/examples/jsm/objects/MarchingCubes.js';
import {SAND_ISO} from '../damp-sand-union.js';

// The field has at most 26³ nodes. An intersection is shared by up to
// four cubes. Identify it by the low endpoint and positive axis, so the
// normal, interpolated position and GPU vertex are each needed only once.
export class ParcelSurface{
 constructor(n){
  if(n<4||3*n**3>65535)throw RangeError('Parcel surface exceeds 16-bit edge indices');
  this.size=n;this.isolation=SAND_ISO;
  this.field=new Float32Array(n**3);
  this.indices=new Uint16Array(15*(n-3)**3);
  this.position=new Float32Array(9*n**3);
  this.normal=new Float32Array(9*n**3);
  this.edges=new Uint16Array(3*n**3);
  this.axes=[1,n,n*n];
  const corner=[0,1,1+n,n,n*n,n*n+1,n*n+1+n,n*n+n];
  this.offsets=[0,1,3,0,4,5,7,4,0,1,2,3].map((v,i)=>3*corner[v]+(i<8?i%2:2));
 }
 extract(){
  const {size:n,field:h,isolation:t,edges,indices,position,normal,offsets,axes}=this;
  const layer=n*n,delta=2/n,half=n*.5;
  edges.fill(0);
  let count=0,vertices=0;
  for(let z=1;z<n-2;z++)for(let y=1;y<n-2;y++){
   let q=z*layer+y*n;
   for(let x=1;x<n-2;x++){
    q++;
    const mask=(h[q]<t?1:0)|(h[q+1]<t?2:0)|(h[q+n+1]<t?4:0)|(h[q+n]<t?8:0)|
     (h[q+layer]<t?16:0)|(h[q+layer+1]<t?32:0)|(h[q+layer+n+1]<t?64:0)|(h[q+layer+n]<t?128:0);
    if(mask===0||mask===255)continue;
    for(let i=mask*16;triTable[i]!==-1;i++){
     const e=q*3+offsets[triTable[i]];
     let id=edges[e];
     if(!id){
      const a=Math.floor(e/3),axis=e-3*a,b=a+axes[axis],mu=(t-h[a])/(h[b]-h[a]);
      const off=3*vertices,iz=Math.floor(a/layer),iy=Math.floor((a-iz*layer)/n);
      position[off]=(a-iz*layer-iy*n-half)/half;
      position[off+1]=(iy-half)/half;
      position[off+2]=(iz-half)/half;
      const c=axis===0?a-iz*layer-iy*n:axis===1?iy:iz;
      position[off+axis]=(c-half)/half+mu*delta;
      for(let j=0;j<3;j++){
       const d=axes[j],v=Math.fround(h[a-d]-h[a+d]),w=Math.fround(h[b-d]-h[b+d]);
       normal[off+j]=v+(w-v)*mu;
      }
      edges[e]=id=++vertices;
     }
     indices[count++]=id-1;
    }
   }
  }
  this.vertices=vertices;this.count=count;
 }
 upload(mesh){
  this.extract();
  const {vertices,count}=this;
  let g=mesh.geometry;
  if(!g.index||g.index.count<count||g.attributes.position.count<vertices){
   g.dispose();
   g=mesh.geometry=new BufferGeometry();
   g.boundingSphere=new Sphere(new Vector3(),Math.sqrt(3));
   const capacity=384*Math.ceil(vertices/128);
   for(const name of ['position','normal'])g.setAttribute(name,new BufferAttribute(new Float32Array(capacity),3));
   g.setIndex(new BufferAttribute(new Uint16Array(768*Math.ceil(count/768)),1));
  }
  g.setDrawRange(0,count);
  if(!count)return;
  for(const name of ['position','normal']){
   const attr=g.attributes[name];
   attr.array.set(this[name].subarray(0,3*vertices));attr.needsUpdate=true;
  }
  g.index.array.set(this.indices.subarray(0,count));g.index.needsUpdate=true;
 }
}
