// Only numeric geometry crosses the decision-worker boundary. Keep separate
// convex pieces so a doorway or the inside of a shell remains empty.
const shapes=new WeakMap(),snapshots=new WeakMap(),fields=new WeakMap();
const binSize=4,bin=x=>Math.floor(x/binSize),key=(i,j)=>i*1048576+j;
let version=0;

function geometry(c){
 if(shapes.has(c))return shapes.get(c);
 const s=c.shape;
 let g;
 if(s.halfExtents){
  const {x,y,z}=s.halfExtents;
  g={box:[x,y,z]};
 }else if(s.radius!=null){
  g={radius:s.radius,half:s.halfHeight??0};
 }else{
  // Rapier provides the triangulated hull even when the source was a
  // point cloud. Orient planes away from the vertex centroid.
  const v=c.vertices(),idx=c.indices();
  if(!v?.length||!idx?.length)return;
  const planes=[];
  let u=0,w=0,t=0;
  for(let i=0;i<v.length;i+=3){u+=v[i];w+=v[i+1];t+=v[i+2];}
  u*=3/v.length;w*=3/v.length;t*=3/v.length;
  for(let i=0;i<idx.length;i+=3){
   const a=idx[i]*3,b=idx[i+1]*3,d=idx[i+2]*3;
   const x=v[a],y=v[a+1],z=v[a+2];
   const ux=v[b]-x,uy=v[b+1]-y,uz=v[b+2]-z,vx=v[d]-x,vy=v[d+1]-y,vz=v[d+2]-z;
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
   const n=Math.hypot(nx,ny,nz);
   if(n<1e-12)continue;
   const scale=(nx*(x-u)+ny*(y-w)+nz*(z-t)<0?-1:1)/n;
   planes.push(nx*scale,ny*scale,nz*scale,(nx*x+ny*y+nz*z)*scale);
  }
  if(!planes.length)return;
  g={planes:new Float32Array(planes),vertices:v};
 }
 shapes.set(c,g);
 return g;
}

function pose(c,previous,id){
 const p=c.translation(),q=c.rotation(),g=geometry(c);
 if(!g)return;
 const {x,y,z}=q;
 const handle=c.handle,friction=c.friction?.()??.65;
 if(previous?.g===g&&previous.id===id&&previous.handle===handle&&previous.friction===friction&&p.x===previous.x&&p.y===previous.y&&p.z===previous.z&&
    previous.qx===x&&previous.qy===y&&previous.qz===z&&previous.qw===q.w)return previous;
 const w=q.w;
 const axes=[1-2*(y*y+z*z),2*(x*y+z*w),2*(x*z-y*w),
  2*(x*y-z*w),1-2*(x*x+z*z),2*(y*z+x*w),
  2*(x*z+y*w),2*(y*z-x*w),1-2*(x*x+y*y)];
 function extent(i){
  const a=axes[i],b=axes[i+3],c=axes[i+6];
  if(g.box)return Math.abs(a)*g.box[0]+Math.abs(b)*g.box[1]+Math.abs(c)*g.box[2];
  if(!g.planes)return g.radius+g.half*Math.abs(b);
  let max=0;
  const v=g.vertices;
  for(let j=0;j<v.length;j+=3)max=Math.max(max,Math.abs(a*v[j]+b*v[j+1]+c*v[j+2]));
  return max;
 }
 return {id,handle,friction,x:p.x,y:p.y,z:p.z,qx:x,qy:y,qz:z,qw:w,g,axes,hx:extent(0),hy:extent(1),hz:extent(2)};
}

export function rigidSnapshot(physics){
 if(!physics?.bodies?.size)return null;
 const prev=snapshots.get(physics);
 let next,n=0;
 for(const [key,r] of physics.bodies){
  if(r.isPlant||r.asset?.fauna||!r.colliders)continue;
  for(const c of r.colliders){
   if(!c.translation||!c.rotation||c.isSensor?.()||c.isEnabled?.()===false)continue;
   const old=prev?.parts[n],part=pose(c,old,typeof key==='string'||typeof key==='number'?key:undefined);
   if(!part)continue;
   if(!next&&part!==old)next=prev?prev.parts.slice(0,n):[];
   next?.push(part);n++;
  }
 }
 if(!n){snapshots.delete(physics);return null;}
 if(!next&&n===prev?.parts.length)return prev;
 const frame={version:++version,parts:next??prev.parts.slice(0,n)};
 snapshots.set(physics,frame);
 return frame;
}

const root=land=>land._baseLandForSand??land;
export function barriers(land){return fields.get(root(land));}

export function setBarriers(land,frame,sand){
 const base=root(land),old=fields.get(base);
 if(!frame&&!sand?.islands?.length){if(old)fields.delete(base);return;}
 if(old&&old.version===frame?.version&&old.sandVersion===sand?.version)return old;
 const field=barrierIndex(frame?.parts,sand);
 field.version=frame?.version;field.sandVersion=sand?.version;
 fields.set(base,field);
 return field;
}

// Short-lived animal poses can share the search cells without invalidating
// or publishing the stationary frame of rigid bodies on every tick.
export function barrierIndex(parts,sand){
 const bins=new Map();
 let minX=Infinity,maxX=-Infinity,minZ=Infinity,maxZ=-Infinity;
 function insert(p){
  minX=Math.min(minX,p.x-p.hx);maxX=Math.max(maxX,p.x+p.hx);
  minZ=Math.min(minZ,p.z-p.hz);maxZ=Math.max(maxZ,p.z+p.hz);
  for(let i=bin(p.x-p.hx);i<=bin(p.x+p.hx);i++)for(let j=bin(p.z-p.hz);j<=bin(p.z+p.hz);j++){
   const k=key(i,j),list=bins.get(k);
   if(list)list.push(p);else bins.set(k,[p]);
  }
 }
 for(const p of parts??[])insert(p);
 // Resting sand packets supply solid volumes, including suspended arches.
 for(const island of sand?.islands??[])for(const p of island.packets){
  const r=p.radius;
  insert({...p.position,hx:r,hy:r,hz:r,g:{radius:r,half:0}});
 }
 return {bins,minX,maxX,minZ,maxZ};
}

export function bindBarriers(land,physics){
 const frame=physics?.barriers!==undefined?physics.barriers:rigidSnapshot(physics);
 setBarriers(land,frame,physics?.sandTerrain?.shoreBed);
 return frame;
}

// Segment vs a dilated box or hull in local coordinates. A capsule uses
// the closest distance between the sweep and the collider's central segment.
export function hits(p,x,y,z,dx,dy,dz,r,separating){
 if(p.gap){
  const length=Math.hypot(dx,dy,dz),n=Math.max(1,Math.ceil(length/p.pitch));
  let gap=p.gap(x,y,z,r);
  if(gap<=0&&(!separating||!length))return true;
  for(let i=1;i<=n;i++){
   const t=i/n,d=p.gap(x+t*dx,y+t*dy,z+t*dz,r);
   if(d<Math.min(0,gap))return true;
   gap=d;
  }
  return false;
 }
 const a=p.axes,g=p.g;
 x-=p.x;y-=p.y;z-=p.z;
 if(!a){
  // The same handful can release an animal and sand with overlapping
  // margins. Allow an escape only if the entire sweep moves outward.
  const radial=x*dx+y*dy+z*dz;
  if(separating&&radial>=0&&(dx||dy||dz))return false;
  const t=Math.max(0,Math.min(1,-radial/(dx*dx+dy*dy+dz*dz||1)));
  return (x+dx*t)**2+(y+dy*t)**2+(z+dz*t)**2<(g.radius+r)**2;
 }
 const u=x*a[0]+y*a[1]+z*a[2],v=x*a[3]+y*a[4]+z*a[5],w=x*a[6]+y*a[7]+z*a[8];
 const du=dx*a[0]+dy*a[1]+dz*a[2],dv=dx*a[3]+dy*a[4]+dz*a[5],dw=dx*a[6]+dy*a[7]+dz*a[8];
 if(g.radius!=null){
  const horiz=du*du+dw*dw;
  let t=Math.max(0,Math.min(1,-(u*du+w*dw)/(horiz||1)));
  const h=v+dv*t;
  if(Math.abs(h)>g.half){
   const end=v-Math.sign(h)*g.half;
   t=Math.max(0,Math.min(1,-(u*du+end*dv+w*dw)/(horiz+dv*dv||1)));
  }
  return (u+t*du)**2+Math.max(0,Math.abs(v+t*dv)-g.half)**2+(w+t*dw)**2<(g.radius+r)**2;
 }
 let lo=0,hi=1;
 if(g.box){
  for(let i=0;i<3;i++){
   const q=i===0?u:i===1?v:w,d=i===0?du:i===1?dv:dw,h=g.box[i]+r;
   if(Math.abs(d)<1e-10){if(Math.abs(q)>=h)return false;continue;}
   const t0=(-h-q)/d,t1=(h-q)/d;
   lo=Math.max(lo,Math.min(t0,t1));hi=Math.min(hi,Math.max(t0,t1));
   if(lo>hi)return false;
  }
 }else return clipsHull(g.planes,u,v,w,du,dv,dw,r);
 return hi>1e-7&&lo<=1;
}

// Clip in metres in the frame of the normalized face planes. A natural
// cut stone uses the very same dilation and edge convention as a rigid hull.
export function clipsHull(f,u,v,w,du,dv,dw,r){
 let lo=0,hi=1;
 for(let i=0;i<f.length;i+=4){
  const d=f[i]*du+f[i+1]*dv+f[i+2]*dw;
  const gap=f[i+3]+r-f[i]*u-f[i+1]*v-f[i+2]*w;
  if(Math.abs(d)<1e-10){if(gap<0)return false;continue;}
  if(d>0)hi=Math.min(hi,gap/d);else lo=Math.max(lo,gap/d);
  if(lo>hi)return false;
 }
 return hi>1e-7&&lo<=1;
}

export function blocked(field,x,y,z,u,v,w,r,separating=false){
 if(!field||Math.min(x,u)>field.maxX+r||Math.max(x,u)<field.minX-r||
    Math.min(z,w)>field.maxZ+r||Math.max(z,w)<field.minZ-r)return false;
 const x0=Math.min(x,u)-r,x1=Math.max(x,u)+r,z0=Math.min(z,w)-r,z1=Math.max(z,w)+r;
 const y0=Math.min(y,v)-r,y1=Math.max(y,v)+r;
 for(let i=bin(x0);i<=bin(x1);i++)for(let j=bin(z0);j<=bin(z1);j++){
  const list=field.bins.get(key(i,j));
  if(!list)continue;
  for(const p of list){
   if(p.x+p.hx<x0||p.x-p.hx>x1||p.y+p.hy<y0||p.y-p.hy>y1||p.z+p.hz<z0||p.z-p.hz>z1)continue;
   if(hits(p,x,y,z,u-x,v-y,w-z,r,separating))return true;
  }
 }
 return false;
}

// Local roof candidates only. The narrow phase still sweeps the true
// rotated hulls, capsules and sand grains, never their bounding boxes.
export function nearbyBarriers(field,x,z,r){
 const out=new Set();
 if(field&&x+r>=field.minX&&x-r<=field.maxX&&z+r>=field.minZ&&z-r<=field.maxZ)
  for(let i=bin(x-r);i<=bin(x+r);i++)for(let j=bin(z-r);j<=bin(z+r);j++){
   for(const p of field.bins.get(key(i,j))??[]){
    if(Math.abs(x-p.x)<=r+p.hx&&Math.abs(z-p.z)<=r+p.hz)out.add(p);
   }
  }
 return out;
}
