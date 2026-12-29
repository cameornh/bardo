// Pressure is held over a rigid step. Estimate it at mid-stroke from
// the gas stiffness and the mobility of the walls. The rigid solver
// still decides the actual stroke, including any guides and contacts.
import {Quaternion,Vector3} from 'three';
import {rigidMobility} from './rod-rigid-contact.js';

function angular(m,v){
 return new Vector3(m.m11*v.x+m.m12*v.y+m.m13*v.z,
  m.m12*v.x+m.m22*v.y+m.m23*v.z,m.m13*v.x+m.m23*v.y+m.m33*v.z);
}

export function pressureForces(pockets,dt,gravity){
 const walls=new Map(),rows=new Map();
 const half=.5*dt;
 for(const p of pockets){
  const loads=new Map();
  for(const {record,point,normal,area} of p.g.faces){
   const b=record.body;
   if(!b.isDynamic())continue;
   let body=walls.get(b);
   if(!body){
    const {inverse,inertia,com}=rigidMobility(b);
    const accel=new Vector3().copy(b.userForce()).addScaledVector(gravity,b.mass()*b.gravityScale()).multiply(inverse);
    const spin=angular(inertia,b.userTorque());
    body={inverse,inertia,com,v:accel.multiplyScalar(half).add(b.linvel()),w:spin.multiplyScalar(half).add(b.angvel())};
    walls.set(b,body);
   }
   // Sum before applying inverse mass. Opposing faces of the same
   // part may cancel completely, or leave a pure couple.
   if(!loads.has(body))loads.set(body,{force:new Vector3(),torque:new Vector3()});
   const l=loads.get(body);
   l.force.addScaledVector(normal,area);
   l.torque.addScaledVector(point.clone().sub(body.com).cross(normal),area);
  }
  if(!loads.size)continue;
  let mobility=0;
  for(const [body,l] of loads){
   l.v=l.force.clone().multiply(body.inverse).multiplyScalar(half);
   l.w=angular(body.inertia,l.torque).multiplyScalar(half);
   mobility+=l.force.dot(l.v)+l.torque.dot(l.w);
  }
  const k=half*(1+p.gasConstant/p.capacity())*p.pressure/(p.V+p.voidVolume);
  rows.set(p,{loads,k,diagonal:1+k*mobility,pressure:p.ambient});
 }
 // Solve Pmid = P0 - gamma P0/V * dt/2 * dV/dt. A shared plate
 // contributes to the volume rates of both chambers with opposite signs.
 for(let sweep=0;sweep<8;sweep++){
  let error=0;
  for(const [p,row] of rows){
   let rate=0;
   for(const [b,l] of row.loads)rate+=l.force.dot(b.v)+l.torque.dot(b.w);
   const change=Math.max(-row.pressure,(p.pressure-row.pressure-row.k*rate)/row.diagonal);
   row.pressure+=change;
   error=Math.max(error,Math.abs(change));
   for(const [b,l] of row.loads){
    b.v.addScaledVector(l.v,change);b.w.addScaledVector(l.w,change);
   }
  }
  if(error<.001)break;
 }
 return rows;
}

// Charge the gas for that same pressure acting over the actual motion
// before splitting or merging gas. Only the remaining volume change
// (e.g. an inserted divider) goes through the adiabatic integral.
export function settleMotion(p,budget){
 if(p.loaded==null)return;
 const pressure=p.loaded;
 p.loaded=null;
 let volume=0;
 for(const {record,normal,point,area} of p.g.faces){
  const body=record.body;
  if(!body.isValid()||!body.isDynamic())continue;
  const old=p.g.grid.bodies.get(body);
  const turn=new Quaternion().copy(body.rotation()).multiply(new Quaternion().copy(old.q).invert()).normalize();
  const delta=point.clone().sub(old.p).applyQuaternion(turn).add(body.translation()).sub(point);
  // Mid-rotation normal cancels the radial chord of rigid rotation.
  const mean=normal.clone().applyQuaternion(turn).add(normal).multiplyScalar(.5);
  volume+=area*delta.dot(mean);
 }
 // The geometry cache can survive several motions smaller than its
 // clearance tolerance. Price each increment at its own pressure.
 const swept=volume;
 volume-=p.swept;
 if(!volume)return;
 const work=pressure*volume,C=p.capacity();
 // A discontinuous edit can sweep more than the old gas volume or
 // all of its energy. Resolve such changes from the new void instead.
 if(p.V+volume<=0||work>=C*p.T)return;
 p.T-=work/C;
 p.swept=swept;
 p.update();
 budget.workJ+=work;
 budget.ambientWorkJ+=p.ambient*volume;
 budget.boundaryJ+=(pressure-p.ambient)*volume;
}
