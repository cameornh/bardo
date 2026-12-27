import {available,forEachAnimal} from '../wildlife-presence.js';
import {Vector3} from 'three';
import {dimensions,animalMass} from '../wildlife-anatomy.js';
import {envelope} from '../wildlife-envelope.js';

// Grain thickness controls displaced volume. A hollow object can stand
// much taller. Measure the outside support in its release pose separately.
export function bearingHeight(st){
 let top=0;
 for(const i of st.g.indices??[]){
  const e=st.tile.ellipsoids?.[i];
  if(!e||e.spent)continue;
  top=Math.max(top,e.cy+Math.hypot(e.ay,e.by,e.ny)-st.g.baseH-st.dy-(st.g.seat??0));
 }
 return Math.min(2*st.g.grain.length,Math.max(top,st.g.grain.thickness));
}

// Build the contact ellipsoids only for animals in the swept neighbourhood
// of a loose body in flight. Includes articulated limbs and occupied houses.
export function animalSurfaces(s,props,dt){
 const sim=props?.view?.garden?.fauna?.sim;
 if(!sim?.agents)return;
 const reach=s.radius+dt*s.speed;
 let out;
 forEachAnimal(sim.sectorRecords?sim:{agents:sim.agents,sectorRecords:[]},a=>{
  if(!available(a,sim.ecology))return;
  const extent=2*Math.max(a.hermit?.home?.len??0,a.len??a.size??.1);
  if(Math.abs(a.x-s.px)>reach+extent||Math.abs(a.z-s.pz)>reach+extent||
    a.y+extent<s.floor+s.lift-dt*(Math.abs(s.vy)+10*dt))return;
  const shape=dimensions(a),mass=animalMass(a,shape);
  if(!(mass>0))return;
  (out??=[]).push({a,mass,sim,parts:envelope(a,shape,props.land)});
 });
 return out;
}

const d=new Vector3(),n=new Vector3(),normal=new Vector3();
// Contact along the radial normal of the animal expanded by the loose
// body's horizontal and vertical radii. This approximates the Minkowski
// sum, keeping each gap between limbs instead of filling a bounding box.
export function resolveAnimalContact(s,contacts){
 const r=s.radius,h=(s.bearingHeight??s.thickness)*.5;
 for(const {a,mass,parts,sim} of contacts){
  let depth=0;
  for(const e of parts){
   d.set(s.px,s.floor+s.lift+h,s.pz).sub(e.center);
   if(d.lengthSq()>(Math.max(e.l,e.h,e.w)+Math.max(r,h))**2)continue;
   const span=u=>Math.sqrt(r*r+(h*h-r*r)*u.y*u.y);
   const x=d.dot(e.x)/(e.l+span(e.x)),y=d.dot(e.y)/(e.h+span(e.y)),z=d.dot(e.z)/(e.w+span(e.z));
   const t=x*x+y*y+z*z;
   if(t>=1||t<1e-12)continue;
   n.copy(e.x).multiplyScalar(x/(e.l+span(e.x))).addScaledVector(e.y,y/(e.h+span(e.y))).addScaledVector(e.z,z/(e.w+span(e.z)));
   const distance=(Math.sqrt(t)-t)/n.length();
   if(distance>depth){depth=distance;normal.copy(n).normalize();}
  }
  if(!depth)continue;
  const {x,y,z}=normal;
  s.px+=depth*x;s.pz+=depth*z;s.lift+=depth*y;
  // A planted body transmits the downward load to its support. Tangential
  // momentum goes to its locomotion state. Vertical momentum is free in water.
  const supported=a.stride?.contacts>0||a.y<=Math.max(s.floor,a.bed??-Infinity)+.6*(a.height??0)+.005;
  const freeY=!supported||y<0;
  const closing=(s.vx-(a.vx??0))*x+(s.vy-(freeY?a.vy??0:0))*y+(s.vz-(a.vz??0))*z;
  if(!(closing<0))continue;
  const impulse=-closing/(s.invMass+(freeY?1:x*x+z*z)/mass);
  s.vx+=impulse*s.invMass*x;s.vy+=impulse*s.invMass*y;s.vz+=impulse*s.invMass*z;
  sim.beforeWorldEdit?.('loose body contact');
  a.vx=(a.vx??0)-impulse*x/mass;a.vz=(a.vz??0)-impulse*z/mass;
  if(freeY)a.vy=(a.vy??0)-impulse*y/mass;
 }
}
