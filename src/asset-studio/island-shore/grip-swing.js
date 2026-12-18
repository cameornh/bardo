import {Quaternion,Vector3} from 'three';
import {overlapsLobe,posedLobe,propClearance} from './prop-contact.js';
import {solidBed} from './structure.js';

const arm=new Vector3(),v=new Vector3(),contact=new Vector3();
const volume=e=>Math.hypot(e.ax,e.ay,e.az)*Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz);

// A physical pendulum through the grip and the centre of mass. Inertia
// is per unit mass, about that grip. A balanced hold has no gravity torque.
export function gripSwing(offset,moment){
 const horizontal=Math.hypot(offset.x,offset.z);
 if(horizontal<1e-6)return null;
 const axis=new Vector3(offset.z,0,-offset.x).normalize();
 const down=Math.atan2(horizontal,-offset.y);
 const inertia=moment(axis);
 return {axis,down,lever:offset.length()/Math.max(.0001,inertia),angle:0,speed:0,dt:0,rot:new Quaternion()};
}

// Measure the real lobes once at latch, including after a cut or hand-off.
// A wide scoop has a separate pivot on each object it touches. This keeps
// several small shells from all converging on the centre of the sphere.
export function propSwing(item,point){
 const {st,rest,local}=item;
 const lobes=st.g.indices.filter(i=>!st.tile.ellipsoids[i].spent).map(i=>posedLobe(st.tile.ellipsoids[i],0,{}));
 let total=0,dist=Infinity;
 const pivot=point.clone(),com=new Vector3();
 for(const e of lobes){
  const w=volume(e);
  com.addScaledVector(v.set(e.cx,e.cy,e.cz).sub(point),w);
  total+=w;
  if(!st.wood&&dist&&overlapsLobe(e,point,item.radius,item.size,v)&&v.distanceToSquared(point)<dist){
   dist=v.distanceToSquared(point);pivot.copy(v);
  }
 }
 if(!total)return null;
 // A sphere enclosing a length of stock braces it at multiple points.
 // A pinch at one end still lets it swing around that contact.
 if(st.g.shaft){
  const {axis,length,r}=st.g.shaft;
  const along=new Vector3(...axis);
  const mid=local.dot(along);
  const span=Math.sqrt(Math.max(0,item.radius**2-local.lengthSq()+mid*mid));
  if(Math.min(length,mid+span)-Math.max(0,mid-span)>4*r)return null;
 }
 const offset=pivot.clone().sub(point);
 // Project the parallel-axis term and the solid ellipsoid's own moment
 // onto the swing axis. Both inertia and gravity torque scale with mass.
 const swing=gripSwing(com.divideScalar(total).sub(offset),axis=>{
  const radial2=vec=>vec.lengthSq()-vec.dot(axis)**2;
  let inertia=0;
  for(const e of lobes){
   const r2=radial2(v.set(e.cx,e.cy,e.cz).sub(pivot));
   const shape=radial2(v.set(e.ax,e.ay,e.az))+radial2(v.set(e.bx,e.by,e.bz))+radial2(v.set(e.nx,e.ny,e.nz));
   inertia+=volume(e)*(r2+shape/5);
  }
  return inertia/total;
 });
 if(!swing)return null;
 swing.rot.copy(rest);
 swing.offset=offset;
 swing.local=offset.clone().applyQuaternion(rest.clone().invert()).add(local);
 return swing;
}

// A single unconstrained grip is a physical pendulum in the vertical
// plane through the centre of mass. A second grip or wrist turn braces it.
export function stepSwing(s,gravityY,dt){
 const k=-gravityY*s.lever;
 const damping=1.12*Math.sqrt(Math.abs(k));
 const steps=Math.max(1,Math.ceil(dt*Math.sqrt(Math.abs(k))*6)),h=dt/steps;
 for(let i=0;i<steps;i++){
  s.speed=(s.speed+h*k*Math.sin(s.down-s.angle))/(1+h*damping);
  s.angle+=h*s.speed;
 }
}

const site=new Vector3();
export function swingFloor(item,point,sim,place){
 const {st,swing:s,rest}=item;
 stepSwing(s,sim.world.gravity.y,s.dt);
 s.dt=0;
 site.copy(point).add(s.offset);
 const bed=(x,z)=>solidBed(sim.sandTerrain,x,z,sim.matter.groundHeight(sim,x,z));
 // Raising or lowering the hand can leave the far end sliding along
 // the bed. Rotate the lowest sample out of the sand about the grip
 // before asking the carrier to lift anything. Recheck on uneven ground.
 let gap=-Infinity,best=s.angle,low=-Infinity,high=Infinity;
 const pose=()=>place(s.rot.setFromAxisAngle(s.axis,s.angle).multiply(rest),site,s.local);
 for(let i=0;i<5;i++){
  pose();
  const clearance=propClearance(st,bed,0,0,0,contact);
  if(clearance>gap){gap=clearance;best=s.angle;}
  if(clearance>=-.00005||i===4)break;
  arm.copy(contact).sub(site);
  const slope=s.axis.z*arm.x-s.axis.x*arm.z;
  const radius=Math.hypot(slope,arm.y);
  if(radius<.001||arm.y-clearance>=radius)break;
  const turn=Math.asin((arm.y-clearance)/radius)-Math.atan2(arm.y,Math.abs(slope));
  const correction=(slope>0?1:-1)*Math.min(.35,turn);
  if(s.speed*correction<0)s.speed=0;
  // Contacts on opposite sides of the grip can demand incompatible
  // angles. Bracket them and let the hand carry the remaining error.
  if(slope>0)low=s.angle;else high=s.angle;
  const next=s.angle+correction;
  if(next===s.angle)break;
  s.angle=next>low&&next<high?next:(low+high)/2;
 }
 if(best!==s.angle){s.angle=best;pose();}
 s.posedY=point.y;
 // Tiny projection residuals must not cancel the hand's downward velocity.
 return gap<-.00005?point.y-gap:-Infinity;
}
