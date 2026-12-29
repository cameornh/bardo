import {Vector3,BufferAttribute,BufferGeometry} from 'three';
import {boundaryVolume,trimBoundary} from './section-boundary.js';
import {BoundaryQueries,lineOpenings,piercings} from './stone-openings.js';
import {carve,stockSize} from './procession.js';

// The procedural description is small enough for a saved stone. Hold the
// sampled sections only while the tile or a surviving fragment owns them.
const solids=new WeakMap(),queries=new WeakMap();
export function rememberSections(desc,loft){solids.set(desc,loft);}
export function cachedSections(desc){return solids.get(desc);}
function boundary(desc,planes){
 const key=planes??desc;
 if(!queries.has(key))queries.set(key,new BoundaryQueries(loftGeometry(desc,1,planes??[])));
 return queries.get(key);
}
export function sections(desc){
 desc=desc.blank??desc;
 let loft=solids.get(desc);
 if(!loft){loft=carve(desc);solids.set(desc,loft);}
 return loft;
}

const tau=Math.PI*2;
// Integrate the two triangular faces of each strip against its extrusion
// to the axis. Uses the same diagonal and units as the display boundary.
const volumes=new WeakMap();
export function loftVolume(desc,planes){
 if(planes&&(desc.blank||planes.some(f=>f[4]))){
  if(!volumes.has(planes))volumes.set(planes,boundaryVolume(loftGeometry(desc,1,planes)));
  return volumes.get(planes);
 }
 const loft=sections(desc);
 if(loft.volume)return loft.volume;
 if(piercings(desc).length)return loft.volume=boundaryVolume(loftGeometry(desc));
 const {around:n,rows:m,radii:r}=loft;
 let sum=0;
 for(let j=0;j<m;j++)for(let i=0;i<n;i++){
  const l=j*n+i,k=j*n+(i+1)%n;
  sum+=r[l]*r[k]+r[l+n]*r[k+n]+r[k]*r[l+n];
 }
 return loft.volume=sum*Math.sin(tau/n)/(3*m);
}

function sample(loft,u,v){
 const {around:n,rows:m,radii:r}=loft;
 const x=(u%n+n)%n,i=Math.floor(x),y=Math.max(0,Math.min(m,v)),j=Math.min(m-1,Math.floor(y));
 const a=j*n+i,b=j*n+(i+1)%n,s=x-i,t=y-j;
 return s+t<=1?r[a]*(1-s-t)+r[b]*s+r[a+n]*t:r[b+n]*(s+t-1)+r[b]*(1-t)+r[a+n]*(1-s);
}
export function radiusAt(desc,x,y,z){
 const loft=sections(desc);
 return sample(loft,Math.atan2(y,x)*loft.around/tau,(z+1)*loft.rows*.5);
}

// Narrow phase for contacts in a course's unit covariance frame. Intersect
// only the cells crossed by the ray in the annulus. Each cell has two real
// triangles. A tangent can cross a ridge and leave the solid in one cell.
export function hitLoft(desc,ray,lo,hi,out,planes){
 if(piercings(desc.blank??desc).length)return boundary(desc,planes).hit(ray,out);
 if(desc.blank){
  const local=ray.clone();
  local.origin.multiply(desc.scale).add(desc.offset);
  local.direction.multiply(desc.scale);
  const len=local.direction.length();
  local.direction.divideScalar(len);
  const hit=hitLoft(desc.blank,local,lo*len,hi*len,out);
  if(hit)out.sub(desc.offset).divide(desc.scale);
  return hit;
 }
 const {around:n,rows:m,radii:r}=sections(desc),step=tau/n;
 const v=ray.direction,origin=ray.origin;
 // The first entry may be a fresh plane or an end ring. Start inside
 // the blank when the eye lies in a recess. The first exit then wins.
 let t=Math.max(lo,0);
 ray.at(t,out);
 if(lo>=0&&Math.hypot(out.x,out.y)<=radiusAt(desc,out.x,out.y,out.z)+1e-7)return out;
 // A ray starting in the uncut central core can pass through the
 // cylindrical axis where azimuth is undefined. Jump to the outward
 // intersection with the core before traversing the relief.
 const speed=v.x*v.x+v.y*v.y;
 if(lo<0&&origin.x**2+origin.y**2<.36&&speed>1e-14){
  const along=origin.x*v.x+origin.y*v.y;
  const exit=(Math.sqrt(along*along+speed*(.36-origin.x**2-origin.y**2))-along)/speed;
  if(exit>=hi)return ray.at(hi,out);
  ray.at(t=exit,out);
 }
 const a=new Vector3(),b=new Vector3(),c=new Vector3(),d=new Vector3(),q=new Vector3();
 const vertex=(p,i,j)=>{
  const theta=i*step,k=r[j*n+(i+n)%n];
  p.set(k*Math.cos(theta),k*Math.sin(theta),2*j/m-1);
 };
 const cross=origin.x*v.y-origin.y*v.x;
 let i=Math.floor(Math.atan2(out.y+v.y*1e-9,out.x+v.x*1e-9)/step);
 let j=Math.min(m-1,Math.max(0,Math.floor((out.z+v.z*1e-9+1)*m*.5)));
 for(let k=0;k<n+m&&j>=0&&j<m&&t<=hi;k++){
  vertex(a,i,j);vertex(b,i+1,j);vertex(c,i,j+1);vertex(d,i+1,j+1);
  let dist=Infinity;
  if(ray.intersectTriangle(a,b,c,false,q))dist=q.sub(origin).dot(v);
  if(ray.intersectTriangle(c,b,d,false,q))dist=Math.min(dist,q.sub(origin).dot(v));
  if(dist>=t-1e-7&&dist<=hi+1e-7)return ray.at(dist,out);
  const az=cross>0?b:a;
  const den=v.x*az.y-v.y*az.x;
  let angular=Math.abs(den)>1e-13?(origin.y*az.x-origin.x*az.y)/den:Infinity;
  if(angular<=t||Math.abs(cross)<1e-12)angular=Infinity;
  const vertical=v.z===0?Infinity:((v.z>0?c.z:a.z)-origin.z)/v.z;
  t=Math.min(angular,vertical);
  if(t===angular)i+=Math.sign(cross);
  if(t===vertical)j+=Math.sign(v.z);
 }
 ray.at(hi,out);
 return Math.hypot(out.x,out.y)<=radiusAt(desc,out.x,out.y,out.z)+1e-7?out:null;
}

// Resolve a contact patch on a turned course. The outer hull supplies
// the broad phase. Probe the local portion of the ellipsoid, so a broad
// object bridges grooves that a smaller one can reach into.
export function radialContact(desc,x,y,z,rx,rz,direction,planes,aspect=1){
 if(piercings(desc.blank??desc).length)return boundary(desc,planes).depth(new Vector3(x,y,z),Math.max(rx,1e-7),Math.max(rz,1e-7),direction,aspect);
 const loft=sections(desc),d=Math.hypot(x,y);
 if(Math.abs(z)>=1||d+rx<.6)return 1+rx-d;
 const f=Math.atan2(y,x)*loft.around/tau,j=(z+1)*loft.rows*.5;
 let depth=-Infinity;
 for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
  const du=a*.46,dv=b*.46;
  if(du*du+dv*dv>=1)continue;
  const h=z+rz*dv;
  if(Math.abs(h)>1)continue;
  const i=f+du*rx*loft.around/(tau*Math.max(.6,d));
  const r=sample(loft,i,j+dv*rz*loft.rows*.5);
  depth=Math.max(depth,r+rx*Math.sqrt(1-du*du-dv*dv)-d);
 }
 return depth;
}

// Build the clipping surface, including both end faces, in the unit frame
// of the Gaussian. Coarser displays reuse a subset of those same sections.
// A transient far outline keeps the piercings open during the worker
// pass. Physics always calls sections(), including before its reply.
const blanks=new Map();
function outline(type){
 if(!blanks.has(type)){
  const [around,rows]=stockSize(type),radii=new Float32Array(around*(rows+1));
  radii.fill(type==='story'?.826:.947);
  radii.fill(.991,0,around);radii.fill(.991,around*rows);
  blanks.set(type,{around,rows,radii});
 }
 return blanks.get(type);
}
export function loftGeometry(desc,stride=1,planes=[],draft=false){
 return surface(desc,stride,planes,draft?outline(desc.type):sections(desc),1);
}

// Run the tools on a coarser bench without forcing a full carving or
// consulting display state. The openings still use original stock units.
export function sampledLoft(desc,planes=[],shaded=true){
 const stock=desc.blank??desc;
 const pitch=stockSize(stock.type)[0]/96;
 // Cut faces interpolate all attributes. Uncut acoustic boundaries
 // only need positions and winding, even down inside a throat.
 return surface(desc,1,planes,carve(stock,pitch),pitch,shaded||planes.some(f=>f[4]));
}
function surface(desc,stride,planes,{around:w,rows:h,radii:r},pitch,shaded=true){
 const n=w/stride,m=h/stride,size=n*(m+1),cap=size+2*n;
 let pos=new Float32Array(3*(cap+2)),normal=shaded?new Float32Array(pos.length):null;
 let light=shaded?new Float32Array(cap+2):null;
 let index=new (cap+2<65536?Uint16Array:Uint32Array)(6*size);
 const spacing=tau/w;
 let k=0;
 for(let i=0;i<n;i++){
  const angle=i*tau/n,x=Math.cos(angle),y=Math.sin(angle);
  for(let j=0;j<=m;j++){
   const u=i*stride,v=j*stride,id=j*n+i,idx=v*w+u;
   const s=r[idx],p=3*id;
   pos[p]=x*s;pos[p+1]=y*s;pos[p+2]=2*j/m-1;
   if(j<m){
    const q=j*n+(i+1)%n;
    index[k++]=id;index[k++]=q;index[k++]=id+n;
    index[k++]=id+n;index[k++]=q;index[k++]=q+n;
   }
   if(!shaded)continue;
   const left=v*w+(u+w-stride)%w,right=v*w+(u+stride)%w;
   const below=Math.max(0,v-stride)*w+u,above=Math.min(h,v+stride)*w+u;
   const du=(r[left]-r[right])/(2*stride*spacing*s),dv=(r[below]-r[above])*h/(j===0||j===m?2*stride:4*stride);
   const unit=1/Math.sqrt(1+du*du+dv*dv);
   normal[p]=(x-y*du)*unit;normal[p+1]=(y+x*du)*unit;normal[p+2]=dv*unit;
   // Estimate ambient access from opposing horizons in the stone.
   // A planar slope leaves the two horizons balanced.
   let cover=0;
   for(let d=2;d<26;d*=3){
    const neighbours=r[v*w+(u+w-d)%w]+r[v*w+(u+d)%w]+r[Math.max(0,v-d)*w+u]+r[Math.min(h,v+d)*w+u];
    cover+=Math.max(0,Math.min(1,(neighbours-4*s)/(d*spacing*4)));
   }
   light[id]=Math.exp(-.53*cover);
  }
  for(let side=0;side<2;side++){
   const a=size+side*n+i,b=size+side*n+(i+1)%n;
   const source=(side*m*n+i)*3;
   pos.set(pos.subarray(source,source+3),a*3);
   pos[(cap+side)*3+2]=2*side-1;
   if(shaded){
    normal[a*3+2]=normal[(cap+side)*3+2]=2*side-1;
    light[a]=light[cap+side]=1;
   }
   index[k++]=cap+side;index[k++]=side?a:b;index[k++]=side?b:a;
  }
 }
 if(piercings(desc.blank??desc).length){
  ({pos,normal,access:light,index}=lineOpenings(desc.blank??desc,w*pitch,h*pitch,stride*pitch,pos,normal,light,index));
 }
 if(desc.blank){
  const {scale:s,offset:o}=desc;
  for(let i=0;i<pos.length;i+=3){
   pos[i]=(pos[i]-o.x)/s.x;pos[i+1]=(pos[i+1]-o.y)/s.y;pos[i+2]=(pos[i+2]-o.z)/s.z;
   if(shaded){normal[i]*=s.x;normal[i+1]*=s.y;normal[i+2]*=s.z;}
  }
 }
 let g=new BufferGeometry();
 g.setAttribute('position',new BufferAttribute(pos,3));
 if(shaded){
  g.setAttribute('normal',new BufferAttribute(normal,3));
  g.setAttribute('access',new BufferAttribute(light,1));
 }
 g.setIndex(new BufferAttribute(index,1));
 for(const f of planes)if(f[4])g=trimBoundary(g,f);
 return g;
}
