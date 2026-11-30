import {Box3, Matrix3, Matrix4, Ray, Vector3} from 'three';
import {acousticMaterial} from './sound-synthesis.js';

const EPS=.012, RANGE=65;
const axes=['x','y','z'];
const vec=(p)=>new Vector3().copy(p);
const probes=Array.from({length:16},(_,i)=>{
 const y=1-2*(i+.5)/16,r=Math.sqrt(1-y*y),a=i*2.3999632297;
 return new Vector3(r*Math.cos(a),y,r*Math.sin(a));
});

// All interval endpoints use distance along the world ray, even for scaled parts.
function interval(s,p,d){
 const q=axes.map((axis,i)=>p[axis]-s.position[i]),v=d.toArray(),r=s.size;
 if(s.shape==='box'){
  let enter=-Infinity,exit=Infinity;
  for(let i=0;i<3;i++){
   if(Math.abs(v[i])<1e-10){if(Math.abs(q[i])>r[i])return null;continue;}
   const a=(-r[i]-q[i])/v[i],b=(r[i]-q[i])/v[i];
   enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b));
  }
  return exit>enter?[enter,exit]:null;
 }
 function ellipsoid(y,rx,ry,rz){
  const x=q[0]/rx,z=q[2]/rz,oy=(q[1]-y)/ry,dx=v[0]/rx,dz=v[2]/rz,dy=v[1]/ry;
  const a=dx*dx+dy*dy+dz*dz,b=x*dx+oy*dy+z*dz,c=x*x+oy*oy+z*z-1;
  const disc=b*b-a*c;
  if(disc<=0||a<1e-18)return null;
  return [(-b-Math.sqrt(disc))/a,(-b+Math.sqrt(disc))/a];
 }
 if(s.shape==='sphere')return ellipsoid(0,...r);
 // A capsule is the union of its finite cylinder and two spherical caps.
 const spans=[ellipsoid(r[1],r[0],r[0],r[0]),ellipsoid(-r[1],r[0],r[0],r[0])].filter(Boolean);
 let cylinder=ellipsoid(0,r[0],Infinity,r[0]);
 if(!cylinder&&Math.hypot(v[0],v[2])<1e-10&&Math.hypot(q[0],q[2])<r[0])cylinder=[-Infinity,Infinity];
 if(cylinder){
  if(Math.abs(v[1])>1e-10){
   const a=(-r[1]-q[1])/v[1],b=(r[1]-q[1])/v[1];
   cylinder=[Math.max(cylinder[0],Math.min(a,b)),Math.min(cylinder[1],Math.max(a,b))];
  }else if(Math.abs(q[1])>r[1])cylinder=null;
  if(cylinder&&cylinder[1]>cylinder[0])spans.push(cylinder);
 }
 return spans.length?[Math.min(...spans.map(s=>s[0])),Math.max(...spans.map(s=>s[1]))]:null;
}

function normalAt(stamp,point){
 const n=point.clone().sub(new Vector3(...stamp.position)),r=stamp.size;
 if(stamp.shape==='box'){
  const k=axes.reduce((best,k,i)=>Math.abs(n[k])/r[i]>Math.abs(n[axes[best]])/r[best]?i:best,0);
  const sign=Math.sign(n[axes[k]]);return n.set(0,0,0).setComponent(k,sign);
 }
 if(stamp.shape==='capsule')n.y-=Math.max(-r[1],Math.min(r[1],n.y));
 else n.divide(new Vector3(r[0]**2,r[1]**2,r[2]**2));
 return n.normalize();
}

export function authoredProxy(stamps,matrix,materials){
 const box=new Box3();
 for(const s of stamps){
  if(s.mode!=='add')continue;
  const c=new Vector3(...s.position),r=s.shape==='capsule'?new Vector3(s.size[0],s.size[1]+s.size[0],s.size[0]):new Vector3(...s.size);
  box.expandByPoint(c.clone().sub(r));box.expandByPoint(c.add(r));
 }
 return {matrix:matrix.clone(),box:box.applyMatrix4(matrix),inverse:matrix.clone().invert(),normal:new Matrix3().getNormalMatrix(matrix),stamps,materials};
}

function authoredHit(o,origin,direction,limit){
 const ray=new Ray(origin,direction),entry=new Vector3();
 if(!o.box.containsPoint(origin)&&(!ray.intersectBox(o.box,entry)||entry.distanceToSquared(origin)>limit*limit))return null;
 const p=origin.clone().applyMatrix4(o.inverse),d=origin.clone().add(direction).applyMatrix4(o.inverse).sub(p);
 // Ordered CSG on a line preserves through-holes without meshing the sculpt.
 let spans=[];
 for(const s of o.stamps){
  if(s.mode==='paint')continue;
  const ab=interval(s,p,d);if(!ab||ab[1]<0||ab[0]>limit)continue;
  const [a,b]=ab,next=[];
  for(const seg of spans){
   if(seg.b<=a||seg.a>=b){next.push(seg);continue;}
   if(seg.a<a)next.push({...seg,b:a});
   if(seg.b>b)next.push({...seg,a:b,face:s});
  }
  if(s.mode==='add')next.push({a,b,face:s,material:o.materials.get(s.materialId)});
  spans=next;
 }
 const first=spans.filter(seg=>seg.b>EPS).sort((a,b)=>a.a-b.a)[0];
 if(!first)return null;
 const t=Math.max(0,first.a),end=Math.min(limit,first.b);
 if(t>=end)return null;
 const n=normalAt(first.face,p.addScaledVector(d,t)).applyNormalMatrix(o.normal);
 if(n.dot(direction)>0)n.negate();
 return {t,end,n,material:first.material};
}

export class AcousticScene{
 constructor(){this.cache=new WeakMap();this.objects=[];this.probes=[];this.floorNormal=new Vector3(0,1,0);this.floorPoint=new Vector3();}
 sync(view,physics){
  this.physics=physics;
  const ear=view.camera.position,bed=physics?.sandTerrain??view.sand;
  const height=(x,z)=>bed?.height(x,z)??physics?.cuts?.offset(x,z)??0;
  const h=height(ear.x,ear.z),surface=view.sea?.height(ear.x,ear.z);
  const overWater=surface!==undefined&&(!bed||surface>h);
  this.underwater=overWater&&ear.y<surface;
  const waterPlane=overWater&&!this.underwater;
  this.floorPoint.set(ear.x,waterPlane?surface:(!bed&&view.sea?-40:h),ear.z);
  this.floorNormal.set(waterPlane?0:h-height(ear.x+1,ear.z),1,waterPlane?0:h-height(ear.x,ear.z+1)).normalize();
  this.ground=waterPlane?view.waterMaterial:view.groundSurface;
  this.objects.length=0;
  if(!physics){
   if(this.palette!==view.library.materials||this.bakeRevision!==view.shadowRevision){
    this.palette=view.library.materials;this.bakeRevision=view.shadowRevision;
    this.materials=new Map(this.palette.map(m=>[m.id,m]));this.cache=new WeakMap();
   }
   for(const group of view.groups.values()){
    const asset=view.library.assets.find(a=>a.id===group.userData.assetId);
    if(!asset||!group.visible)continue;
    for(const part of group.children){
     const sculpt=asset.parts.find(p=>p.id===part.userData.partId);
     if(!part.visible||!sculpt)continue;
     let proxy=this.cache.get(part);
     if(!proxy||!proxy.matrix.equals(part.matrixWorld)||proxy.stamps!==sculpt.stamps||proxy.count!==sculpt.stamps.length){
      proxy=authoredProxy(sculpt.stamps,part.matrixWorld,this.materials);proxy.count=sculpt.stamps.length;
      this.cache.set(part,proxy);
     }
     proxy.distance=proxy.box.distanceToPoint(ear);
     if(proxy.distance<RANGE)this.objects.push(proxy);
    }
   }
   this.objects.sort((a,b)=>a.distance-b.distance);this.objects.length=Math.min(48,this.objects.length);
  }
  this.traceRoom(ear);
 }
 hit(origin,dir,limit){
  let hit=null;
  const denom=dir.dot(this.floorNormal);
  if(denom<-.00001){
   const t=this.floorPoint.clone().sub(origin).dot(this.floorNormal)/denom;
   if(t>EPS&&t<limit)hit={t,end:limit,n:this.floorNormal,material:this.ground,floor:true};
  }
  const sim=this.physics;
  if(sim?.world){
   const ray=new sim.R.Ray(origin,dir);
   const found=sim.world.castRayAndGetNormal(ray,hit?.t??limit,true,undefined,undefined,sim.flatFloor);
   if(found){
    const t=found.timeOfImpact,inside=origin.clone().addScaledVector(dir,t+.001);
    const exit=found.collider.castRay(new sim.R.Ray(inside,dir),limit-t,false);
    hit={t,end:exit<0?limit:Math.min(limit,t+.001+exit),n:vec(found.normal),material:found.collider.soundMaterial??sim.groundMaterial};
   }
  }else for(const proxy of this.objects){
   const h=authoredHit(proxy,origin,dir,limit);
   if(h&&(!hit||h.t<hit.t))hit=h;
  }
  return hit;
 }
 transmission(from,to){
  const dir=to.clone().sub(from),length=dir.length();if(length<2*EPS)return 1;
  dir.divideScalar(length);let transmission=1;
  for(let t=EPS,layers=0;t<length-EPS&&layers<4;layers++){
   const h=this.hit(from.clone().addScaledVector(dir,t),dir,length-t-EPS);
   if(!h)break;
   const solid=Math.max(.002,h.end-h.t);
   const density=h.material?.density??1700;
   transmission*=1/(1+Math.sqrt(Math.min(15000,density)*solid)*.3);
   t+=h.end+EPS;
  }
  return transmission;
 }
 traceRoom(listener){
  this.probes=[];let open=0;
  for(const direction of probes){
   let origin=listener.clone(),dir=direction.clone(),length=0,reflect=1,highs=1;
   for(let bounce=0;bounce<2;bounce++){
    const hit=this.hit(origin,dir,RANGE-length);
    if(!hit){if(!bounce&&direction.y>0)open++;break;}
    if(hit.t<EPS||hit.n.lengthSq()<.1)break;
    const point=origin.clone().addScaledVector(dir,hit.t);
    const response=acousticMaterial(hit.material);
    length+=hit.t;reflect*=response.reflect;highs*=1-response.damping;
    // A plane has one specular return. Sampling it as several diffuse sources
    // gives even a contact on an empty floor an artificial reverb tail.
    if(bounce||!hit.floor)this.probes.push({point,n:hit.n,length,reflect,highs,first:direction});
    dir.reflect(hit.n);origin=point.clone().addScaledVector(hit.n,EPS*2);
   }
  }
  this.exposure=open/(probes.length/2);
 }
 paths(listener,source){
  const direct=listener.distanceTo(source),transmission=this.transmission(listener,source);
  const candidates=[];
  const n=this.floorNormal,earHeight=listener.clone().sub(this.floorPoint).dot(n),sourceHeight=source.clone().sub(this.floorPoint).dot(n);
  if(earHeight>EPS&&sourceHeight>EPS){
   const image=source.clone().addScaledVector(n,-2*sourceHeight);
   const total=listener.distanceTo(image);
   // A coincident floor return belongs to the direct attack.
   if(total<RANGE&&total-direct>.12){
    const point=listener.clone().lerp(image,earHeight/(earHeight+sourceHeight));
    const start=point.clone().addScaledVector(n,EPS*2),surface=acousticMaterial(this.ground);
    const strength=surface.reflect*this.transmission(listener,start)/(1+.16*total);
    candidates.push({p:{point,n,first:image.sub(listener).normalize(),highs:1-surface.damping},total,strength});
   }
  }
  for(const p of this.probes){
   const toward=source.clone().sub(p.point),length=toward.length();if(length<EPS)continue;
   const cosine=toward.dot(p.n)/length;if(cosine<=0)continue;
   const total=p.length+length;
   const strength=p.reflect*Math.sqrt(cosine)/(1+.16*total);
   candidates.push({p,total,strength});
  }
  candidates.sort((a,b)=>b.strength-a.strength);
  const echoes=[];
  for(const c of candidates.slice(0,7)){
   if(echoes.some(e=>Math.abs(e.length-c.total)<.75&&e.direction.dot(c.p.first)>.76))continue;
   const start=c.p.point.clone().addScaledVector(c.p.n,EPS*2);
   const gain=c.strength*this.transmission(start,source);
   if(gain>.014)echoes.push({length:c.total,gain,direction:c.p.first,cutoff:650+9500*c.p.highs});
   if(echoes.length===3)break;
  }
  return {direct,transmission,echoes,speed:this.underwater?1480:343};
 }
}
