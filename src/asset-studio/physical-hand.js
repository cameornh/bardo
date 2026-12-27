import {nearbyFragments,restingHit} from './island-shore/fragment-journal.js';
import {Line3,Quaternion,Sphere,Triangle,Vector3} from 'three';
import {stepTilt,turnPatch,dampSwing} from './island-shore/hand-tilt.js';
import {latchLoads,swingLoads,swingAnimals} from './island-shore/carried-load.js';
import {fluidMaterial} from './physics-data.js';
import {driveStiffness,driveDamping,reaction} from './island-shore/grip-reaction.js';
import {recordLoad} from './fracture.js';
import {nearestRegion} from './fracture-grid.js';

export const handForce=825;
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
const solidGrabCollider=collider=>!fluidMaterial(collider.soundMaterial);
export function fixtureDepth(sim,ray,limit,pixelAngle=0,ignoreFluids=false){
 if(!sim)return limit;
 const rigid=sim.R&&sim.world.castRay(new sim.R.Ray(ray.origin,ray.direction),limit,true,
  undefined,undefined,undefined,undefined,ignoreFluids?solidGrabCollider:undefined);
 if(rigid)limit=Math.min(limit,rigid.timeOfImpact);
 if(sim.stand?.fragmentTiles?.size&&Number.isFinite(limit)){
  for(const site of nearbyFragments(sim.stand,ray.at(limit*.5,new Vector3()),limit*.5))
   for(const batch of sim.stand.parked.get(site.id).batches)for(const r of batch.bodies)
    limit=restingHit(r,ray,limit)?.distance??limit;
 }
 for(const rod of sim.paintedHinges.rodWorld?.rods??[]){
  for(const [i,e] of rod.edges.entries()){
   const miss=ray.distanceSqToSegment(rod.p[i],rod.p[i+1],rayPoint,closest),distance=rayPoint.distanceTo(ray.origin);
   const aperture=e.r+(rod.pickMargin??0)+Math.min(.035,pixelAngle*distance);
   if(miss<=aperture*aperture)limit=Math.min(limit,distance);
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
  if(d>radius)return;
  const rod=!!body.edges,inv=ids.reduce((sum,id,i)=>sum+w[i]**2*(rod?body.w[id]:body.inverseMass[id]),0);
  const movable=inv>0,prior=matches.get(body);
  if(prior&&(prior.movable&&!movable||prior.movable===movable&&d>=prior.distance))return;
  matches.set(body,{body,ids,w,rod,movable,mass:inv?1/inv:ids.reduce((sum,id,i)=>sum+w[i]*body.mass[id],0),offset:p.clone().sub(center),distance:d});
 }
 for(const rod of sim.paintedHinges.rodWorld?.rods??[]){
  for(const [i,e] of rod.edges.entries()){
   line.set(rod.p[i],rod.p[i+1]);
   let t=line.closestPointToPointParameter(center,true);
   // If the sphere surrounds a mount, attach to the free section it encloses.
   if(!rod.w[i]&&t<.35&&line.at(.35,closest).distanceTo(center)<=radius)t=.35;
   if(!rod.w[i+1]&&t>.65&&line.at(.65,closest).distanceTo(center)<=radius)t=.65;
   line.at(t,closest);save(rod,[i,i+1],[1-t,t],closest,center.distanceTo(closest)-e.r-(rod.pickMargin??0));
  }
  const p=rod.p.at(-1);save(rod,[rod.p.length-1],[1],p,center.distanceTo(p)-rod.endRadius);
 }
 // A squeeze can put several distinct layers inside the hand. Couple the
 // nodes actually enclosed by the sphere so the grab lifts all those folds.
 const layers=new Map();
 faces(sim,(body,ids)=>{
  tri.closestPointToPoint(center,closest);
  if(body.packedLinks!==undefined&&closest.distanceToSquared(center)<=radius**2){
   let nodes=layers.get(body);
   if(!nodes)layers.set(body,nodes=new Set());
   ids.forEach(id=>{if(body.inverseMass[id]>0)nodes.add(id);});
  }
  if(closest.distanceToSquared(center)<=radius**2&&tri.getBarycoord(closest,weights))
   save(body,ids,weights.toArray(),closest,closest.distanceTo(center));
 });
 for(const [body,nodes] of layers){
  if(nodes.size<=3)continue;
  const s=matches.get(body);s.ids=[...nodes];
  s.mass=s.ids.reduce((m,id)=>m+body.mass[id],0);s.w=s.ids.map(id=>body.mass[id]/s.mass);
  s.offset.set(0,0,0);
  s.ids.forEach((id,i)=>s.offset.addScaledVector(closest.fromArray(body.positions,3*id),s.w[i]));
  s.offset.sub(center);
 }
 return [...matches.values()];
}

export function softGrip(sim,center,radius,focused=false){
 const soft=focused?[]:deformableSites(sim,center,radius);
 sim.sphereGrip={target:center.clone(),items:[],packets:[],soft,bounded:true,mass:soft.reduce((m,s)=>m+s.mass,0)};
 return soft.length;
}

export function physicalGrip(sim,center,radius,hit,focused=false){
 sim.stand?.around(center,radius);
 if(hit?.reedSite)sim.stand?.activate(hit.reedSite);
 if(sim.shore&&sim.stand)sim.world.propagateModifiedBodyPositionsToColliders();
 softGrip(sim,center,radius,focused);
 const grip=sim.sphereGrip;
 if(sim.shore){grip.forceLimit=2*handForce;grip.radius=radius;}
 if(focused)return 0;
 const records=new Map();
 for(const r of [...sim.bodies.values(),...(sim.stand?.records.values()??[])])records.set(r.body.handle,r);
 const chunks=new Map([...sim.chunks.values()].map(c=>[c.body.handle,c]));
 for(const g of sim.matter?.parts.values()??[])for(const p of g.packets){
  if(center.distanceToSquared(p.body?.translation()??p.position)>(radius+p.radius)**2)continue;
  p.island?.restore?.();p.body.wakeUp();p.resting=false;p.quiet=0;p.sphereHeld=true;grip.packets.push(p);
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
  // A visible needle spray or leaf can be well outside its stem capsule.
  // Use only the material point actually enclosed by the selection.
  if(sim.shore&&hit?.reedSite&&record?.instance?.id===hit.reedSite.id&&record.part.id===hit.partId&&
     (!record.sawn||hit.bodyKey===record.key||hit.mark&&sim.paintedHinges.parts.get(record.sawn.root.key)?.some(h=>h.mark.id===hit.mark.id&&h.owner===record))&&
     hit.point?.distanceToSquared(center)<=radius**2)point=hit.point.clone();
  if(!point)return;
  const local=point.clone().sub(body.translation()).applyQuaternion(new Quaternion().copy(body.rotation()).invert());
  const chunk=chunks.get(body.handle);if(chunk)chunk.sphereHeld=true;
  const region=record?.structure?nearestRegion(record.structure.grid,local.clone().divide(record.scale).toArray(),record.regions):null;
  const mass=body.isFixed()?Math.max(3.1,record?.regionMass??0):body.mass();
  grip.items.push({body,record,region,local,offset:point.sub(center),chunk,mass});
 });
 sim.sphereGrip=grip;grip.mass=grip.items.concat(grip.soft).reduce((s,x)=>s+x.mass,0);
 bindHeldGrains(sim,grip.packets);
 return grip.items.length+grip.soft.length;
}
// A handful of already-loose sand can be too heavy for the hand spring.
// Internal joints retain its relative grain positions without lifting its COM.
export function bindHeldGrains(sim,packets){
 const g=sim.sphereGrip;
 if(!g?.bounded||packets.length<2)return;
 const grains=packets.filter(p=>p.material?.phase==='granular'&&p.body?.isValid());
 if(grains.length<2)return;
 const root=grains.reduce((a,b)=>a.body.mass()>b.body.mass()?a:b).body;
 const origin=root.translation(),inverse=new Quaternion().copy(root.rotation()).invert();
 for(const {body} of grains){
  if(body===root)continue;
  const offset=new Vector3().copy(body.translation()).sub(origin).applyQuaternion(inverse);
  // Loose parcels already lock rotation. Only their relative position needs a constraint.
  const joint=sim.world.createImpulseJoint(sim.R.JointData.spherical(offset,zero),root,body,true);
  joint.setContactsEnabled(false);(g.grainJoints??=[]).push(joint);
 }
}
export function gripAcceleration(grip){
 return grip?.bounded?Math.min(grip.forceLimit?540:270,(grip.forceLimit??handForce)/Math.max(.001,grip.mass)):180;
}
function pull(grip,offset,pos,velocity,gravity,dt,stiffness=driveStiffness,damping=driveDamping,limit=gripAcceleration(grip)){
 return force.copy(grip.target).add(offset).sub(pos).multiplyScalar(stiffness).addScaledVector(velocity,-damping)
  .sub(gravity).multiplyScalar(1/(1+damping*dt+stiffness*dt*dt)).clampLength(0,limit);
}
// Reconstruct the original selection center from the material points, including
// rotation about a body's local anchor. The positional error measures resistance
// even at a fixed joint, where the body's velocity alone carries no information.
const measured=new Vector3(),anchor=new Vector3(),average=new Vector3();
export function gripDisplayCenter(sim,target,radius,out){
 const g=sim?.sphereGrip;
 out.copy(target);if(!g?.bounded)return out;
 let total=0;
 average.set(0,0,0);
 function sample(point,offset,mass){
  average.addScaledVector(measured.copy(point).sub(offset),mass);total+=mass;
 }
 for(const i of g.items)if(i.body.isValid()){
  sample(anchor.copy(i.local).applyQuaternion(i.body.rotation()).add(i.body.translation()),i.offset,i.mass);
 }
 for(const s of g.soft){
  anchor.set(0,0,0);
  for(let j=0;j<s.ids.length;j++)anchor.addScaledVector(s.rod?s.body.p[s.ids[j]]:closest.fromArray(s.body.positions,s.ids[j]*3),s.w[j]);
  sample(anchor,s.offset,s.mass);
 }
 const chunk=sim.heldChunk;
 if(chunk){
  anchor.copy(chunk.body.translation());
  if(chunk.anchor&&!g.appliedTilt){
   anchor.add(closest.copy(chunk.anchor).applyQuaternion(chunk.body.rotation())).sub(chunk.anchor);
  }
  sample(anchor,chunk.offset,chunk.body.mass());
 }
 for(const p of sim.heldDeposit?.packets??[])sample(p.body.translation(),p.gripOffset,p.body.mass());
 if(g.carrier)sample(g.carrier.position,zero,Math.max(.001,g.mass-total));
 if(total){
  average.divideScalar(total);
  const lag=target.distanceTo(average),span=Math.max(.06,radius*.6);
  out.lerp(average,.92*lag/(span+lag));
 }
 return out;
}
const zero=new Vector3();
export function advancePhysicalGrip(sim,dt){
 const g=sim.sphereGrip,batch=sim.beachHands?.batch;
 if(sim.shore)latchLoads(sim,g);
 if(g.tilt!=null)stepTilt(sim,g,dt);
 if(sim.shore)swingLoads(sim,g,dt);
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
  const velocity=b.velocityAtPoint(site);
  pull(g,item.offset,site,velocity,sim.world.gravity,dt);
  item.resist?.(force,velocity,dt);
  force.multiplyScalar(item.mass);
  if(sim.shore)reaction(item,site,force);
  recordLoad(item.record,force,site,null,item.region);
  if(b.isDynamic()){
   const apply=(at,f)=>{
    if(sim.shore&&!g.appliedTilt&&!g.parcels?.has(b))dampSwing(b,at,g,dt);
    b.applyImpulseAtPoint(f.multiplyScalar(dt),at,true);
   };
   if(batch){
    const at=site.clone(),f=force.clone();
    batch.impulses.push(()=>apply(at,f));
   }else apply(site,force);
  }
 }
 for(const s of g.soft){
  if(s.rod?!sim.paintedHinges.rodWorld?.rods.has(s.body):!sim.fabrics?.objects.has(s.body)){
   if(sim.shore)s.reaction=null;
   continue;
  }
  if(g.rotation&&(!sim.shore||g.appliedTilt))turnPatch(s,g,dt);
  if(s.rod){
   const grip=s.constraint??={index:s.ids[0],t:s.w[1]??0,compliance:.008,target:new Vector3(),lambda:new Vector3()};
   grip.hz=sim.paintedHinges.rodWorld.hz;
   grip.target.copy(g.target).add(s.offset);grip.maxForce=(g.forceLimit??handForce)*s.mass/g.mass;
   s.slot=sim.beachHands?.index===1?'otherHandGrip':'handGrip';
   s.body[s.slot]=grip;continue;
  }
  site.set(0,0,0);speed.set(0,0,0);
  s.ids.forEach((id,i)=>{
   site.addScaledVector(closest.fromArray(s.body.positions,3*id),s.w[i]);
   speed.addScaledVector(closest.fromArray(s.body.velocities,3*id),s.w[i]);
  });
  // A light sheet can accelerate quickly under the same force.
  // Integrate the attachment spring implicitly and share the Newton budget.
  const stiffness=Math.min(9000,155+18/Math.max(.001,s.mass));
  pull(g,s.offset,site,speed,sim.world.gravity,dt,stiffness,2*Math.sqrt(stiffness),(g.forceLimit??handForce)/g.mass).multiplyScalar(s.mass*dt);
  if(sim.shore)reaction(s,site,speed.copy(force).divideScalar(dt));
  const apply=j=>s.ids.forEach((id,i)=>{
   closest.fromArray(s.body.velocities,3*id).addScaledVector(j,s.w[i]*s.body.inverseMass[id]).toArray(s.body.velocities,3*id);
  });
  if(batch){
   const j=force.clone();
   batch.impulses.push(()=>apply(j));
  }else apply(force);
 }
 if(g.carrier){
  const c=g.carrier;
  if(sim.shore){c.mobile=true;c.limit=gripAcceleration(g);}
  // Gravity is an external acceleration, outside the implicit spring.
  // Compensate it at rest within the same force limit as any other load.
  pull(g,zero,c.position,c.velocity,sim.shore?zero:sim.world.gravity,dt);
  if(sim.shore)force.sub(sim.world.gravity).clampLength(0,gripAcceleration(g));
  g.struggle?.(force,c,dt);
  if(sim.shore)swingAnimals(sim,g,dt);
  g.strandForce?.(force,c,dt);
  c.velocity.addScaledVector(force,dt).addScaledVector(sim.world.gravity,dt);
  if(batch){
   batch.carriers.push({slot:sim.beachHands.index,predict:()=>predictCarrier(c,dt),move:()=>c.move(c.position,c.velocity)});
  }else{
   predictCarrier(c,dt);
   c.move(c.position,c.velocity);
  }
 }
}

function predictCarrier(c,dt){
  c.position.addScaledVector(c.velocity,dt);
  const floor=c.floor?.(c.position);
  if(c.position.y<floor){
   c.position.y=floor;
   const lateral=Math.hypot(c.velocity.x,c.velocity.z);
   const slip=Math.max(0,1-.6*Math.max(0,-c.velocity.y)/Math.max(lateral,1e-8));
   c.velocity.y=Math.max(0,c.velocity.y);c.velocity.x*=slip;c.velocity.z*=slip;
  }
}
