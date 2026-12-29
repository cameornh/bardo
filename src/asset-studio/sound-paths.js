import {Box3, Matrix3, Matrix4, Ray, Vector3} from 'three';
import {acousticMedium,air,integrateMedia,layerTops,worldLayers} from './sound-media.js';
import {acousticMaterial} from './sound-synthesis.js';
import {shoreSolids,shoreIntersections} from './sound-props.js';
import {diffraction,combinedPath} from './sound-diffraction.js';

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

function authoredSpans(o,origin,direction,limit){
 const ray=new Ray(origin,direction),entry=new Vector3();
 if(!o.box.containsPoint(origin)&&(!ray.intersectBox(o.box,entry)||entry.distanceToSquared(origin)>limit*limit))return [];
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
 return spans;
}
function authoredHit(o,origin,direction,limit){
 const spans=authoredSpans(o,origin,direction,limit);
 const first=spans.filter(seg=>seg.b>EPS).sort((a,b)=>a.a-b.a)[0];
 if(!first)return null;
 const t=Math.max(0,first.a),end=Math.min(limit,first.b);
 if(t>=end)return null;
 const n=normalAt(first.face,origin.clone().addScaledVector(direction,t).applyMatrix4(o.inverse)).applyNormalMatrix(o.normal);
 if(n.dot(direction)>0)n.negate();
 return {t,end,n,material:first.material};
}

// Water's free surface sends a pressure pulse back with opposite polarity
// when approached from below. Other boundaries retain their material finish.
function boundaryResponse(face,incident,other){
 const finish=acousticMaterial(face);
 if(incident.phase!=='liquid'&&other.phase!=='liquid')return finish;
 const z1=incident.density*incident.speed,z2=other.density*other.speed;
 const reflection=(z2-z1)/(z2+z1);
 return {...finish,reflect:Math.abs(reflection)*.9,polarity:Math.sign(reflection)};
}

export class AcousticScene{
 constructor(live=false){
  this.live=live;this.shore=[];this.layers=[];this.profiles=new Map();this.floorEnabled=true;
  this.cache=new WeakMap();this.objects=[];this.probes=[];this.floorNormal=new Vector3(0,1,0);this.floorPoint=new Vector3();
 }
 sync(view,physics){
  this.physics=physics;
  const ear=view.camera.position;
  this.layers=worldLayers(view,physics);this.profiles.clear();
  const tops=layerTops(this.layers,ear.x,ear.z),east=layerTops(this.layers,ear.x+1,ear.z),north=layerTops(this.layers,ear.x,ear.z+1);
  const active=this.layers.map((_,i)=>i).filter(i=>i===0||tops[i]>tops[i-1]+.0001);
  const above=active.find(i=>tops[i]>ear.y),below=active.filter(i=>tops[i]<=ear.y).at(-1);
  this.underwater=this.layers[above]?.material?.phase==='liquid';
  const normal=i=>new Vector3(tops[i]-east[i],1,tops[i]-north[i]).normalize();
  this.floorEnabled=below!==undefined;
  const inside=this.profile(this.layers[above]?.material);
  if(this.floorEnabled){
   this.floorPoint.set(ear.x,tops[below],ear.z);this.floorNormal.copy(normal(below));this.ground=this.layers[below].material;
   this.floorResponse=boundaryResponse(this.ground,inside,this.profile(this.ground));
  }
  const nextLayer=above===undefined?undefined:active[active.indexOf(above)+1];
  this.ceiling=above===undefined?null:{point:new Vector3(ear.x,tops[above],ear.z),
   n:normal(above).negate(),material:this.layers[above].material,
   response:boundaryResponse(this.layers[above].material,inside,this.profile(this.layers[nextLayer]?.material))};
  this.objects.length=0;
  if(this.live)this.shore=shoreSolids(view,physics,ear,RANGE);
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
  if(this.floorEnabled&&denom<-.00001){
   const t=this.floorPoint.clone().sub(origin).dot(this.floorNormal)/denom;
   if(t>EPS&&t<limit)hit={t,end:limit,n:this.floorNormal,material:this.ground,response:this.floorResponse,floor:true};
  }
  if(this.ceiling&&dir.dot(this.ceiling.n)<-.00001){
   const t=this.ceiling.point.clone().sub(origin).dot(this.ceiling.n)/dir.dot(this.ceiling.n);
   if(t>EPS&&t<(hit?.t??limit))hit={t,end:t,n:this.ceiling.n,material:this.ceiling.material,response:this.ceiling.response,floor:true};
  }
  const sim=this.physics;
  if(sim?.world){
   const ray=new sim.R.Ray(origin,dir);
   const found=sim.world.castRayAndGetNormal(ray,hit?.t??limit,true,undefined,undefined,sim.flatFloor);
   if(found){
    hit={t:found.timeOfImpact,n:vec(found.normal),material:found.collider.soundMaterial??sim.groundMaterial};
   }
  }else for(const proxy of this.objects){
   const h=authoredHit(proxy,origin,dir,limit);
   if(h&&(!hit||h.t<hit.t))hit=h;
  }
  if(this.shore.length)hit=shoreIntersections(this.shore,origin,dir,hit?.t??limit)??hit;
  return hit;
 }
 profile(material){
  if(!material)return air;
  if(!this.profiles.has(material))this.profiles.set(material,acousticMedium(material));
  return this.profiles.get(material);
 }
 spans(from,to,emitters){
  const dir=to.clone().sub(from),length=dir.length(),spans=[];
  if(length>1e-7){
   dir.divideScalar(length);
   const sim=this.physics;
   if(sim?.world){
    // The reverse solid ray also gives the exit when either endpoint is inside.
    // Collect colliders before querying them to avoid nested world queries.
    const ray=new sim.R.Ray(from,dir),back=new sim.R.Ray(to,dir.clone().negate()),hits=[];
    sim.world.intersectionsWithRay(ray,length,true,h=>{hits.push(h);return true;},
     undefined,undefined,undefined,sim.ground);
    for(const h of hits){
     // A vibrating body radiates from its exposed skin. Its own contact-side
     // geometry must not filter the sound as a separate intervening wall.
     if(emitters?.includes(h.collider.parent()?.handle))continue;
     const exit=h.collider.castRay(back,length,true);
     if(exit>=0&&h.timeOfImpact<length-exit)
      spans.push({a:h.timeOfImpact,b:length-exit,material:h.collider.soundMaterial??sim.groundMaterial});
    }
   }else for(const o of this.objects){
    for(const span of authoredSpans(o,from,dir,length)){
     const a=Math.max(0,span.a),b=Math.min(length,span.b);
     if(b>a)spans.push({a,b,material:span.material});
    }
   }
   if(this.shore.length)shoreIntersections(this.shore,from,dir,length,spans);
   // Deterministic medium ownership for intersecting colliders, in either direction.
   spans.sort((a,b)=>(b.material?.density??0)-(a.material?.density??0));
  }
  return spans;
 }
 leg(from,to,emitters){
  return integrateMedia(from,to,this.layers,this.spans(from,to,emitters),mat=>this.profile(mat));
 }
 clearLeg(from,to,medium,emitters){
  const spans=this.spans(from,to,emitters);
  // Omit the bed and wave survey for a leg already blocked by a wall.
  if(spans.some(s=>s.b-s.a>1e-8&&s.material?.phase!=='gas'&&s.material?.phase!=='liquid'))return false;
  const survey={ridge:[]};
  integrateMedia(from,to,this.layers,spans,mat=>this.profile(mat),survey);
  return !survey.blocked&&!survey.mixed&&survey.fluid===medium;
 }
 // Search only primary paths. Reflection legs must not recursively diffract.
 transport(from,to,emitters){
  if(!this.live)return this.leg(from,to,emitters);
  const spans=this.spans(from,to,emitters),survey={ridge:[]};
  const route=integrateMedia(from,to,this.layers,spans,mat=>this.profile(mat),survey);
  route.bend=diffraction(this,from,to,route,survey,spans,emitters);
  return route;
 }
 continuous(from,to,emitters){
  return combinedPath(this.transport(from,to,emitters));
 }
 transmission(from,to){return this.transport(from,to).transmission;}
 traceRoom(listener){
  this.probes=[];let open=0;
  for(const direction of probes){
   let origin=listener.clone(),dir=direction.clone(),length=0,reflect=1,highs=1,polarity=1;const via=[];
   for(let bounce=0;bounce<2;bounce++){
    const hit=this.hit(origin,dir,RANGE-length);
    if(!hit){if(!bounce&&direction.y>0)open++;break;}
    if(hit.t<EPS||hit.n.lengthSq()<.1)break;
    const point=origin.clone().addScaledVector(dir,hit.t);
    const response=hit.response??acousticMaterial(hit.material);polarity*=response.polarity??1;
    length+=hit.t;reflect*=response.reflect;highs*=1-response.damping;
    // A plane has one specular return. Sampling it as several diffuse sources
    // gives even a contact on an empty floor an artificial reverb tail.
    via.push(point.clone().addScaledVector(hit.n,EPS*2));
    if(bounce||!hit.floor)this.probes.push({point,n:hit.n,length,reflect,highs,polarity,first:direction,via:via.slice()});
    dir.reflect(hit.n);origin=point.clone().addScaledVector(hit.n,EPS*2);
   }
  }
  this.exposure=open/(probes.length/2);
 }
 paths(listener,source,emitters){
  const route=this.transport(listener,source,emitters),direct=route.direct;
  const candidates=[];
  const planes=this.floorEnabled?[{point:this.floorPoint,n:this.floorNormal,material:this.ground,response:this.floorResponse}]:[];
  if(this.ceiling)planes.push(this.ceiling);
  for(const plane of planes){
   const n=plane.n,earHeight=listener.clone().sub(plane.point).dot(n),sourceHeight=source.clone().sub(plane.point).dot(n);
   if(earHeight<=EPS||sourceHeight<=EPS)continue;
   const image=source.clone().addScaledVector(n,-2*sourceHeight),total=listener.distanceTo(image);
   // A coincident floor return belongs to the direct attack.
   if(total>=RANGE||total-direct<=.12)continue;
   const point=listener.clone().lerp(image,earHeight/(earHeight+sourceHeight));
   const start=point.clone().addScaledVector(n,EPS*2),surface=plane.response??acousticMaterial(plane.material);
   const strength=surface.reflect/(1+.16*total);
   candidates.push({p:{point,n,via:[start],polarity:surface.polarity,first:image.sub(listener).normalize(),highs:1-surface.damping},total,strength});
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
   // Listener probes are shared until the next acoustic update. Only the
   // final leg to the emitter differs between sounds in the same interval.
   if(!c.p.prefix){
    let seconds=0,gain=1,cutoff=650+9500*c.p.highs,origin=listener;
    for(const point of c.p.via){
     const leg=this.leg(origin,point);
     seconds+=leg.seconds;gain*=leg.transmission;cutoff=Math.min(cutoff,leg.cutoff);origin=point;
    }
    c.p.prefix={seconds,gain,cutoff};
   }
   const prefix=c.p.prefix,last=this.leg(c.p.via.at(-1),source,emitters);
   const gain=c.strength*prefix.gain*last.transmission;
   if(gain>.014)echoes.push({length:c.total,seconds:prefix.seconds+last.seconds,gain,
    polarity:c.p.polarity??1,direction:c.p.first,cutoff:Math.min(prefix.cutoff,last.cutoff)});
   if(echoes.length===3)break;
  }
  return {...route,echoes};
 }
}
