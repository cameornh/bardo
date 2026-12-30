import {barriers,nearbyBarriers,hits} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';

// Animal impulses leave the worker in tick order. A removed or replaced
// support must not receive a stale contact, even if its slot was reused.
export function applyLoads(physics,loads,sea=physics?.pondSea){
 for(const load of loads??[]){
  if(load.water){sea?.pools?.fluidLoad(load);continue;}
  const {id,handle,at,impulse}=load;
  const record=physics?.bodies?.get(id),body=record?.body;
  if(!body?.isDynamic?.()||!record.colliders?.some(c=>c.handle===handle))continue;
  body.applyImpulseAtPoint(impulse,at,true);
 }
}

export function reaction(space,p,at,x,y,z){
 if(p?.impulse)return p.impulse(x,y,z);
 if(p?.id==null||!space.loads)return;
 space.loads.push({id:p.id,handle:p.handle,at:{x:at.x,y:at.y,z:at.z},impulse:{x,y,z}});
}

// Sample a single frame of support transforms for an entire locomotor tick.
// The dynamics solver can substep against this frame without rebuilding bins.
export function contactSpace(ctx,a,reach){
 const {land,physics}=ctx,field=barriers(land);
 const parts=field?[...nearbyBarriers(field,a.x,a.z,reach)]:[];
 if(ctx.shellField)for(const p of nearbyBarriers(ctx.shellField,a.x,a.z,reach))parts.push(p);
 const loads=physics&&(physics.animalLoads??[]);
 return {land,parts,loads,finish(){
  if(loads?.length&&!physics.animalLoads)applyLoads(physics,loads);
 }};
}

// Topmost surface reachable from above. The cast uses actual hulls, never
// the bounding box of a branch. An overhead roof is not a floor.
export function footing(space,x,z,ceiling){
 const {land,parts}=space;
 let y=space.perch?.floor?.(x,z)??floorBelow(land,x,z,ceiling),part;
 for(const p of parts){
  if(Math.abs(p.x-x)>p.hx||Math.abs(p.z-z)>p.hz||p.y+p.hy<=y||p.y-p.hy>=ceiling)continue;
  if(!hits(p,x,ceiling,z,0,y-ceiling,0,0)||hits(p,x,ceiling,z,0,0,0,0))continue;
  let lo=y,hi=Math.min(p.y+p.hy,ceiling);
  for(let i=0;i<11;i++){
   const mid=(lo+hi)*.5;
   if(hits(p,x,ceiling,z,0,mid-ceiling,0,0))lo=mid;
   else hi=mid;
  }
  y=hi;part=p;
 }
 if(space.perch&&!part){
  const top=space.perch.height(x,z,ceiling);
  if(top>y&&top<=ceiling)y=top;
 }
 const friction=part?.friction??land.frictionAt?.(x,z)??.74;
 return {y,part,friction};
}

export function anchor(part,q){
 if(!part?.axes||part.handle==null)return null;
 const m=part.axes,x=q.x-part.x,y=q.y-part.y,z=q.z-part.z;
 return {id:part.id,handle:part.handle,u:x*m[0]+y*m[1]+z*m[2],
  v:x*m[3]+y*m[4]+z*m[5],w:x*m[6]+y*m[7]+z*m[8]};
}

export function follow(parts,key){
 if(!key)return;
 const p=parts.find(p=>p.handle===key.handle&&p.id===key.id);
 if(!p)return;
 const {u,v,w}=key,m=p.axes;
 return {x:p.x+u*m[0]+v*m[3]+w*m[6],y:p.y+u*m[1]+v*m[4]+w*m[7],
  z:p.z+u*m[2]+v*m[5]+w*m[8],part:p};
}

// Resolve only the incoming normal speed. Tangential motion survives
// a glancing impact and the collider receives the opposite impulse.
export function resolveTrunk(space,a,r,mass){
 for(const part of space.parts){
  if(Math.abs(a.x-part.x)>part.hx+r||Math.abs(a.z-part.z)>part.hz+r||Math.abs(a.y-part.y)>part.hy+r)continue;
  const {gap,nx,ny,nz}=supportPlane(part,a.x,a.y,a.z,r);
  if(gap>=0)continue;
  const j=-Math.min(0,nx*a.vx+ny*a.vy+nz*a.vz);
  a.x-=gap*nx;a.y-=gap*ny;a.z-=gap*nz;
  a.vx+=j*nx;a.vy+=j*ny;a.vz+=j*nz;
  reaction(space,part,a,-j*mass*nx,-j*mass*ny,-j*mass*nz);
 }
}

// Nearest separating plane in a collider's own coordinates, with a
// spherical margin. Use the same half spaces and capsule as hits().
// A positive gap can close during a link solve, so keep near misses too.
export function supportPlane(p,x,y,z,r){
 if(p.gap){
  const gap=p.gap(x,y,z,r),h=.01*p.pitch;
  if(gap===Infinity)return {gap,nx:0,ny:1,nz:0};
  const d=(u,v)=>Number.isFinite(u-v)?u-v:Math.sign(u-v||0)*h;
  const dx=d(p.gap(x+h,y,z,r),p.gap(x-h,y,z,r));
  const dy=d(p.gap(x,y+h,z,r),p.gap(x,y-h,z,r));
  const dz=d(p.gap(x,y,z+h,r),p.gap(x,y,z-h,r));
  const n=Math.hypot(dx,dy,dz);
  return n?{gap,nx:dx/n,ny:dy/n,nz:dz/n}:{gap,nx:0,ny:1,nz:0};
 }
 const {axes:a,g}=p;
 x-=p.x;y-=p.y;z-=p.z;
 if(!a){
  const d=hypot3(x,y,z);
  return {nx:x/d,ny:y/d,nz:z/d,gap:d-r-g.radius};
 }
 let u=x*a[0]+y*a[1]+z*a[2],v=x*a[3]+y*a[4]+z*a[5],w=x*a[6]+y*a[7]+z*a[8];
 let l,m,n,gap;
 if(g.radius!=null){
  v-=Math.max(-g.half,Math.min(g.half,v));
  const d=hypot3(u,v,w);
  gap=d-g.radius;l=u/d;m=v/d;n=w/d;
 }else if(g.box){
  const du=Math.abs(u)-g.box[0],dv=Math.abs(v)-g.box[1],dw=Math.abs(w)-g.box[2];
  gap=Math.max(du,dv,dw);
  l=m=n=0;
  if(gap>0){
   gap=hypot3(Math.max(0,du),Math.max(0,dv),Math.max(0,dw));
   l=Math.sign(u)*Math.max(0,du)/gap;m=Math.sign(v)*Math.max(0,dv)/gap;n=Math.sign(w)*Math.max(0,dw)/gap;
  }else if(du===gap)l=u>=0?1:-1;
  else if(dv===gap)m=v>=0?1:-1;
  else n=w>=0?1:-1;
 }else{
  const f=g.planes;
  gap=-Infinity;
  for(let i=0;i<f.length;i+=4){
   const d=f[i]*u+f[i+1]*v+f[i+2]*w-f[i+3];
   if(d>gap){gap=d;l=f[i];m=f[i+1];n=f[i+2];}
  }
 }
 return {nx:l*a[0]+m*a[3]+n*a[6],ny:l*a[1]+m*a[4]+n*a[7],nz:l*a[2]+m*a[5]+n*a[8],gap:gap-r};
}
const hypot3=(x,y,z)=>Math.max(1e-10,Math.hypot(x,y,z));
