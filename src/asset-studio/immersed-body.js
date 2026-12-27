import {fluidImpulse,pressure} from './animal-water.js';
import {immersed} from './mantle-motion.js';
import {floorBelow} from './wildlife-routes.js';
import {contactSpace,resolveTrunk} from './animal-support.js';

// Horizontal ellipsoid, SI half axes. The ecological ration is a fraction
// of a body, independent of the regional biomass represented by its owner.
export function carrionAxes(car){
 const k=.5*Math.cbrt(Math.max(1e-9,car.nutrition??1));
 return {l:k*(car.len||2*car.radius||.1),w:k*(car.width||.04),r:k*(car.height||.04)};
}
export const volume=({l,w,r})=>4*Math.PI/3*l*w*r;

// Projected area / volume = 3/4 times the reciprocal directional radius.
// Implicit quadratic drag stays dissipative as fragments shrink. Only
// pressure loads the static column. Drag and jet impulse accelerate it.
export function waterForces(a,axes,h,ctx){
 const {l,w,r}=axes,rho=a.densityKgM3||1060,mass=rho*volume(axes);
 const bed=floorBelow(ctx.land,a.x,a.z,a.y);
 const surface=ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel,wet=immersed(a.y,surface,r);
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z);
 const cell=wet?ctx.exchange?.point(a.x,Math.min(surface,a.y),a.z,surface,bed,flow):null;
 a.vx??=0;a.vy??=0;a.vz??=0;
 const buoyancy=9.81*h*wet*1000/rho;
 pressure(cell,mass*buoyancy);
 a.vy+=buoyancy-9.81*h;
 const dx=(cell?.u??flow?.x??0)-a.vx,dy=(cell?.v??flow?.y??0)-a.vy,dz=(cell?.w??flow?.z??0)-a.vz;
 const c=Math.cos(a.yaw||0),s=Math.sin(a.yaw||0);
 const rate=.75*.83*1000/rho*wet*Math.hypot((dx*c+dz*s)/l,(dz*c-dx*s)/w,dy/r);
 const k=rate*h/(1+rate*h);
 fluidImpulse(a,mass,cell,k*dx,k*dy,k*dz,k);
 return {mass,cell,wet,bed,flow,surface};
}

export function moveImmersed(a,r,h,mass,space){
 a.x+=a.vx*h;a.y+=a.vy*h;a.z+=a.vz*h;
 resolveTrunk(space,a,r,mass);
 const bed=a.bedY=floorBelow(space.land,a.x,a.z,a.y);
 if(a.y<bed+r){
  // Friction is limited by the normal impulse. Neutrally buoyant
  // bodies can skim the bottom instead of becoming stuck to it.
  const keep=Math.max(0,1+.42*Math.min(0,a.vy)/Math.max(1e-9,Math.hypot(a.vx,a.vz)));
  a.y=bed+r;a.vx*=keep;a.vz*=keep;a.vy=Math.max(0,a.vy);
 }
}

export function driftCarrion(a,dt,ctx){
 const axes=carrionAxes(a);
 const steps=Math.ceil(60*dt);
 for(let i=0;i<steps;i++){
  const h=dt/steps;
  const {mass}=waterForces(a,axes,h,ctx);
  const space=contactSpace(ctx,a,axes.l+Math.hypot(a.vx,a.vz)*h);
  moveImmersed(a,axes.r,h,mass,space);
  space.finish();
 }
 return immersed(a.y,ctx.sea?.height?.(a.x,a.z)??ctx.seaLevel,axes.r);
}
