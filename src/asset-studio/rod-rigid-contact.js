import {balance,motion} from './island-shore/work-balance.js';
import {Quaternion,Vector3} from 'three';

const vec=()=>new Vector3(),up=new Vector3(0,1,0);
const mid=vec(),half=vec(),axis=vec(),orientation=new Quaternion(),normal=vec(),relative=vec(),tangent=vec();
const extent=vec(),direction=vec();
const lever=vec(),cross=vec(),reaction=vec(),scratch=vec(),linear=vec(),spin=vec();

// Rapier returns a view of shared WASM scratch space for the tensor.
// Snapshot all six entries before the next native call can overwrite them.
export function rigidMobility(body){
  if(!body.isDynamic())return null;
  const com=body.worldCom(),inverse=body.effectiveInvMass();
  const {m11,m12,m13,m22,m23,m33}=body.effectiveWorldInvInertia();
  return {com,inverse,inertia:{m11,m12,m13,m22,m23,m33}};
}

// The scalar inverse mass at a contact includes rotation about the body's
// centre of mass. Rapier supplies the world-space tensor and locked axes.
export function inverseAt(mass,point,direction){
  if(!mass)return 0;
  lever.copy(point).sub(mass.com);
  cross.crossVectors(lever,direction);
  const m=mass.inertia,v=mass.inverse;
  return v.x*direction.x**2+v.y*direction.y**2+v.z*direction.z**2+
    cross.x*(m.m11*cross.x+m.m12*cross.y+m.m13*cross.z)+
    cross.y*(m.m12*cross.x+m.m22*cross.y+m.m23*cross.z)+
    cross.z*(m.m13*cross.x+m.m23*cross.y+m.m33*cross.z);
}

export class RodRigidContacts {
  constructor(sim){
    this.sim=sim;this.segment=new sim.R.Capsule(1,1);this.tip=new sim.R.Ball(1);
    this.candidates=new WeakMap();this.masses=new Map();this.count=0;this.impulse=0;
  }
  project(rod,dt,first=true){
    const {sim}=this;
    let candidates=this.candidates.get(rod);
    if(!candidates){candidates=[];this.candidates.set(rod,candidates);}
    if(first){
      mid.addVectors(rod.bounds.min,rod.bounds.max).multiplyScalar(.5);
      half.subVectors(rod.bounds.max,rod.bounds.min).multiplyScalar(.5).addScalar(.03);
      let count=0;
      this.masses.clear();
      sim.world.collidersWithAabbIntersectingAabb(mid,half,c=>{
        if(c.isSensor()||c.bedSamples||c===sim.flatFloor)return true;
        const entry=candidates[count]??={low:vec(),high:vec()};
        count++;
        entry.collider=c;entry.body=c.parent();
        // Impulses change velocities between projections. Geometry, centre
        // of mass and inverse inertia stay fixed until the next rigid step.
        const body=entry.body;
        if(body&&!this.masses.has(body)){
          // Leave the historical rod experiments on their recorded path.
          const mass=sim.shore?rigidMobility(body):body.isDynamic()?
            {com:body.worldCom(),inertia:body.effectiveWorldInvInertia(),inverse:body.effectiveInvMass()}:null;
          this.masses.set(body,mass);
        }
        entry.mass=this.masses.get(body);
        const type=c.shapeType(),types=sim.R.ShapeType;
        entry.bounded=type===types.Capsule||type===types.Ball||type===types.Cuboid;
        if(entry.bounded){
          if(type===types.Cuboid){
            // A bounding sphere stays conservative under arbitrary rotation.
            extent.setScalar(scratch.copy(c.halfExtents()).length());
          }else{
            extent.setScalar(c.radius());
            if(type===types.Capsule){
              direction.copy(up).applyQuaternion(c.rotation());
              extent.add(scratch.set(Math.abs(direction.x),Math.abs(direction.y),Math.abs(direction.z)).multiplyScalar(c.halfHeight()));
            }
          }
          const center=c.translation();
          entry.low.copy(center).sub(extent);entry.high.copy(center).add(extent);
        }
        return true;
      });
      candidates.length=count;
    }
    for(const entry of candidates){
      const {collider:c,bounded,low,high}=entry;
      for(let i=0;i<rod.edges.length;i++){
        if(rod.edges[i].cut)continue;
        const a=rod.p[i],b=rod.p[i+1];
        const radius=i===rod.edges.length-1?Math.max(rod.endRadius,rod.edges[i].r):rod.edges[i].r;
        if(bounded&&(Math.max(a.x,b.x)+radius<low.x||Math.min(a.x,b.x)-radius>high.x||
          Math.max(a.y,b.y)+radius<low.y||Math.min(a.y,b.y)-radius>high.y||
          Math.max(a.z,b.z)+radius<low.z||Math.min(a.z,b.z)-radius>high.z))continue;
        axis.subVectors(b,a);const length=axis.length();if(length<1e-8)continue;
        mid.addVectors(a,b).multiplyScalar(.5);orientation.setFromUnitVectors(up,axis.divideScalar(length));
        this.segment.halfHeight=length*.5;this.segment.radius=rod.edges[i].r;
        const hit=c.contactShape(this.segment,mid,orientation,0);
        if(hit)this.resolve(hit,entry,rod,i,null,dt);
        if(i===rod.edges.length-1&&rod.endRadius>rod.edges[i].r){
          this.tip.radius=rod.endRadius;
          const tip=c.contactShape(this.tip,b,orientation,0);
          if(tip)this.resolve(tip,entry,rod,i,1,dt);
        }
      }
    }
  }
  resolve(hit,{collider,body,mass},r,i,fraction,dt){
    if(hit.distance>=0)return;
    const a=r.p[i],b=r.p[i+1];
    axis.subVectors(b,a);
    const s=fraction??Math.min(1,Math.max(0,scratch.copy(hit.point2).sub(a).dot(axis)/Math.max(1e-14,axis.lengthSq())));
    if(r.mountBody!=null&&r.mountBody===body?.handle){
      const reach=1.5*r.edges[i].r,len=axis.length();
      if(i===0&&!r.w[0]&&s*len<reach)return;
      if(i===r.edges.length-1&&!r.w[i+1]&&(1-s)*len<reach)return;
    }
    const wa=r.w[i]*(1-s),wb=r.w[i+1]*s,wr=wa*(1-s)+wb*s;
    normal.copy(hit.normal1);
    const w=wr+inverseAt(mass,hit.point1,normal);if(w<1e-12)return;
    relative.subVectors(a,r.prev[i]).multiplyScalar((1-s)/dt)
      .addScaledVector(scratch.subVectors(b,r.prev[i+1]),s/dt);
    if(body)linear.copy(body.velocityAtPoint(hit.point1));else linear.set(0,0,0);
    // Positions already include the incoming rod velocity. Only predict the
    // rigid displacement between Rapier steps. A departing body releases contact.
    const impulse=Math.max(0,-hit.distance/dt+Math.min(0,linear.dot(normal)))/w;
    if(!impulse)return;
    relative.sub(linear);
    tangent.copy(relative).addScaledVector(normal,-relative.dot(normal));
    reaction.copy(normal).multiplyScalar(impulse);
    const speed=tangent.length();
    if(speed>1e-8){
      tangent.divideScalar(speed);
      const wt=wr+inverseAt(mass,hit.point1,tangent);
      if(wt>1e-12)reaction.addScaledVector(tangent,-Math.min(speed/wt,impulse*Math.sqrt(r.friction*collider.friction())));
    }
    const shore=this.sim.shore,source=body&&shore?.edgeBodies?.get(body.handle);
    if(source?.planar){
      const contacts=shore.rodImpacts??=new Map();
      if(!contacts.has(body))contacts.set(body,new Map());
      const pairs=contacts.get(body),edge=r.edges[i];
      if(!pairs.has(edge))pairs.set(edge,balance('rod',source.r,r,vec().copy(hit.point1)));
      // Integrate the actual combined friction and normal impulse. A
      // positional projection can add speed and must never pay for a cut.
      const j=reaction.length(),direction=scratch.copy(reaction).divideScalar(j);
      const k=wr+inverseAt(mass,hit.point1,direction);
      const speed=-relative.dot(direction);
      motion(pairs.get(edge),j,.5*speed**2/k,.5*(speed-j*k)**2/k);
    }
    a.addScaledVector(reaction,wa*dt);b.addScaledVector(reaction,wb*dt);
    if(mass)body.applyImpulseAtPoint(spin.copy(reaction).negate(),hit.point1,true);
    this.count++;this.impulse+=impulse;
  }
}
