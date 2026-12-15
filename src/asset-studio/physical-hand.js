import {Line3,Quaternion,Sphere,Triangle,Vector3} from 'three';
import {recordLoad} from './fracture.js';
import {nearestRegion} from './fracture-grid.js';

export const handForce=275;
const site=new Vector3(),speed=new Vector3(),force=new Vector3(),closest=new Vector3(),rayPoint=new Vector3();
const line=new Line3(),tri=new Triangle(),weights=new Vector3(),ball=new Sphere();
function faces(sim,visit){
 for(const [body,surface] of sim.fabrics?.contacts.surfaces??[]){
  for(const [i,{triangle}] of surface.faces.entries()){
   if(surface.faceEnabled&&!surface.faceEnabled(i))continue;
   const ids=triangle.ids;
   tri.a.fromArray(body.positions,3*ids[0]);tri.b.fromArray(body.positions,3*ids[1]);tri.c.fromArray(body.positions,3*ids[2]);
   visit(body,ids);
  }
 }
}
export function fixtureDepth(sim,ray,limit){
 if(!sim)return limit;
 const cast=new sim.R.Ray(ray.origin,ray.direction);
 const rigid=sim.world.castRay(cast,limit,true);
 if(rigid)limit=Math.min(limit,rigid.timeOfImpact);
 for(const rod of sim.paintedHinges.rodWorld?.rods??[]){
  for(const [i,e] of rod.edges.entries()){
   if(ray.distanceSqToSegment(rod.p[i],rod.p[i+1],rayPoint,closest)<=e.r**2)limit=Math.min(limit,rayPoint.distanceTo(ray.origin));
  }
  ball.center.copy(rod.p.at(-1));ball.radius=rod.endRadius;
  if(ray.intersectSphere(ball,closest))limit=Math.min(limit,closest.distanceTo(ray.origin));
 }
 faces(sim,()=>{if(ray.intersectTriangle(tri.a,tri.b,tri.c,false,closest))limit=Math.min(limit,closest.distanceTo(ray.origin));});
 return limit;
}

// Keep one attachment per connected rod or sheet. Barycentric weights transfer
// the hand impulse to the material point on a face or along a rod segment.
function deformableSites(sim,center,radius){
 const matches=new Map();
 function save(body,ids,w,p,d){
  if(d>radius||d>=(matches.get(body)?.distance??Infinity))return;
  const rod=!!body.edges,inv=ids.reduce((sum,id,i)=>sum+w[i]**2*(rod?body.w[id]:body.inverseMass[id]),0);
  if(inv)matches.set(body,{body,ids,w,rod,mass:1/inv,offset:p.clone().sub(center),distance:d});
 }
 for(const rod of sim.paintedHinges.rodWorld?.rods??[]){
  for(const [i,e] of rod.edges.entries()){
   line.set(rod.p[i],rod.p[i+1]);
   const t=line.closestPointToPointParameter(center,true);
   line.at(t,closest);save(rod,[i,i+1],[1-t,t],closest,center.distanceTo(closest)-e.r);
  }
  const p=rod.p.at(-1);save(rod,[rod.p.length-1],[1],p,center.distanceTo(p)-rod.endRadius);
 }
 faces(sim,(body,ids)=>{
  tri.closestPointToPoint(center,closest);
  if(closest.distanceToSquared(center)<=radius**2&&tri.getBarycoord(closest,weights))
   save(body,ids,weights.toArray(),closest,closest.distanceTo(center));
 });
 return [...matches.values()];
}

export function physicalGrip(sim,center,radius,hit){
 sim.stand?.around(center,radius);
 if(hit?.reedSite)sim.stand?.activate(hit.reedSite);
 const grip={target:center.clone(),items:[],packets:[],soft:deformableSites(sim,center,radius),bounded:true};
 const records=new Map();
 for(const r of [...sim.bodies.values(),...(sim.stand?.records.values()??[])])records.set(r.body.handle,r);
 const chunks=new Map([...sim.chunks.values()].map(c=>[c.body.handle,c]));
 for(const g of sim.matter?.parts.values()??[])for(const p of g.packets){
  if(center.distanceToSquared(p.body?.translation()??p.position)>(radius+p.radius)**2)continue;
  p.island?.restore?.();p.sphereHeld=true;grip.packets.push(p);
 }
 sim.world.forEachRigidBody(body=>{
  const record=records.get(body.handle);
  if(body.handle===sim.ground?.handle)return;
  let d=Infinity,point=null;
  for(let i=0;i<body.numColliders();i++){
   const collider=body.collider(i);if(collider.isSensor()||collider.bedSamples||collider===sim.flatFloor)continue;
   const projection=collider.projectPoint(center,true);if(!projection)continue;
   const ds=center.distanceToSquared(projection.point);
   if(ds<=radius**2&&ds<d){d=ds;point=new Vector3().copy(projection.point);}
  }
  if(!point)return;
  const local=point.clone().sub(body.translation()).applyQuaternion(new Quaternion().copy(body.rotation()).invert());
  const chunk=chunks.get(body.handle);if(chunk)chunk.sphereHeld=true;
  const region=record?.structure?nearestRegion(record.structure.grid,local.clone().divide(record.scale).toArray(),record.regions):null;
  const mass=body.isFixed()?Math.max(3.1,record?.regionMass??0):body.mass();
  grip.items.push({body,record,region,local,offset:point.sub(center),chunk,mass});
 });
 sim.sphereGrip=grip;grip.mass=grip.items.concat(grip.soft).reduce((s,x)=>s+x.mass,0);
 return grip.items.length+grip.soft.length;
}
export function gripAcceleration(grip){
 return grip?.bounded?Math.min(90,handForce/Math.max(.001,grip.mass)):180;
}
function pull(grip,offset,pos,velocity,gravity,dt){
 return force.copy(grip.target).add(offset).sub(pos).multiplyScalar(155).addScaledVector(velocity,-23)
  .sub(gravity).multiplyScalar(1/(1+23*dt+155*dt*dt)).clampLength(0,gripAcceleration(grip));
}
const zero=new Vector3();
export function advancePhysicalGrip(sim,dt){
 const g=sim.sphereGrip;
 for(const item of g.items){
  if(item.region!=null){
   const owner=item.record.structure.owners[item.region];
   if(owner&&owner.body!==item.body){
    g.mass-=item.mass;item.record=owner;item.body=owner.body;
    item.mass=owner.body.isFixed()?Math.max(3.1,owner.regionMass):owner.body.mass();g.mass+=item.mass;
   }
  }
  const b=item.body;if(!b.isValid())continue;
  site.copy(item.local).applyQuaternion(b.rotation()).add(b.translation());
  pull(g,item.offset,site,b.velocityAtPoint(site),sim.world.gravity,dt).multiplyScalar(item.mass);
  recordLoad(item.record,force,site,null,item.region);
  if(b.isDynamic())b.applyImpulseAtPoint(force.multiplyScalar(dt),site,true);
 }
 for(const s of g.soft){
  if(s.rod?!sim.paintedHinges.rodWorld?.rods.has(s.body):!sim.fabrics?.objects.has(s.body))continue;
  site.set(0,0,0);speed.set(0,0,0);
  s.ids.forEach((id,i)=>{
   site.addScaledVector(s.rod?s.body.p[id]:closest.fromArray(s.body.positions,3*id),s.w[i]);
   speed.addScaledVector(s.rod?s.body.vel[id]:closest.fromArray(s.body.velocities,3*id),s.w[i]);
  });
  pull(g,s.offset,site,speed,sim.world.gravity,dt).multiplyScalar(s.mass*dt);
  s.ids.forEach((id,i)=>{
   if(s.rod)s.body.vel[id].addScaledVector(force,s.w[i]*s.body.w[id]);
   else closest.fromArray(s.body.velocities,3*id).addScaledVector(force,s.w[i]*s.body.inverseMass[id]).toArray(s.body.velocities,3*id);
  });
 }
 if(g.carrier){
  const c=g.carrier;
  c.velocity.addScaledVector(pull(g,zero,c.position,c.velocity,sim.world.gravity,dt),dt).addScaledVector(sim.world.gravity,dt);
  c.position.addScaledVector(c.velocity,dt);
  const floor=c.floor?.(c.position);
  if(c.position.y<floor){
   c.position.y=floor;
   const lateral=Math.hypot(c.velocity.x,c.velocity.z);
   const slip=Math.max(0,1-.6*Math.max(0,-c.velocity.y)/Math.max(lateral,1e-8));
   c.velocity.y=Math.max(0,c.velocity.y);c.velocity.x*=slip;c.velocity.z*=slip;
  }
  c.move(c.position,c.velocity);
 }
}
