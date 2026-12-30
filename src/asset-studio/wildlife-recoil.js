import {forEachAnimal} from './wildlife-presence.js';
import {animalMass,dimensions} from './wildlife-anatomy.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {fluidImpulse} from './animal-water.js';

// One translational impulse. The articulated walkers, fliers, swimmers
// and flexible chains already integrate momentum at their joints. Other
// controllers prescribe a velocity every decision. Split off the external
// part for those axes only, so steering cannot redistribute it for free.
export function pushAnimal(a,x,y,z){
 a.vx=(a.vx??0)+x;
 a.vy=(a.vy??0)+y;
 a.vz=(a.vz??0)+z;
 for(const tail of [a.stride?.tail,a.stride?.other]){
  if(tail)for(const p of tail.nodes){p.vx+=x;p.vy+=y;p.vz+=z;}
 }
 if(a.spine?.body){
  // A common translation changes the centre-of-mass velocity without
  // stretching the muscles. The next chain step resolves local friction.
  for(const p of a.spine.body.nodes){
   p.vx+=x;p.vy+=y;p.vz+=z;
  }
  return;
 }
 if(a.hinge)a.alarm=1;
 if(a.shellBody||a.oars||a.motor||a.mantle||a.stride?.feet||a.bipedRig?.motion)return;
 if(a.walk)x=z=0;
 if(a.baseId!=null)y=0; // Freed shell has a settling solver.
 if(!x&&!y&&!z)return;
 const v=a.recoil??={vx:0,vy:0,vz:0};
 v.vx+=x;v.vy+=y;v.vz+=z;
}

export function separateRecoil(sim){
 let active;
 forEachAnimal(sim,a=>{
  const v=a.recoil;
  if(!v)return;
  if(a.carried||a.alive===false){delete a.recoil;return;}
  a.vx-=v.vx;a.vy-=v.vy;a.vz-=v.vz;
  (active??=[]).push({a,v,y:a.y});
 });
 sim.hasRecoil=!!active;
 return active;
}

function shiftLimbs(a,x,y,z){
 for(const list of [a.crabRig?.legs,a.crabRig?.claws,a.bipedRig?.legs]){
  if(!list)continue;
  for(const part of list)for(const name of ['hip','knee','foot','start','target','sh','el','tip']){
   if(part[name+'X']==null)continue;
   part[name+'X']+=x;part[name+'Y']+=y;part[name+'Z']+=z;
  }
 }
}

// Integrate slip relative to the animal's own motion. Drag acts on
// projected area; a finite water column gets its opposite impulse.
// The shoreline takes sliding friction and the normal landing load.
export function advanceRecoil(active,ctx,dt){
 const {land,sea,seaLevel}=ctx;
 const solids=barriers(land);
 for(const {a,v,y} of active){
  if(a.alive===false||a.carried||a.recoil!==v)continue;
  const shape=dimensions(a),m=animalMass(a,shape);
  const r=.45*Math.min(shape.w,shape.h);
  const floor=floorBelow(land,a.x,a.z,a.y);
  const level=sea?.height?.(a.x,a.z)??seaLevel;
  const immersed=level>floor&&y<level;
  const column=immersed?ctx.exchange?.point(a.x,y,a.z,level,floor):null;
  const supported=!v.lift&&y<=floor+.64*shape.h+.002&&v.vy<=0;
  const speed=Math.hypot(v.vx,v.vy,v.vz);
  const area=speed?Math.PI*.25*Math.hypot(v.vx*shape.w*shape.h,v.vy*shape.l*shape.w,v.vz*shape.l*shape.h)/speed:0;
  const drag=.5*(immersed?1025:1.2)*area*speed*dt/m;
  const gain=drag/(1+drag);
  const u=v.vx,w=v.vz,before=v.vy;
  const change=fluidImpulse(v,m,column,-gain*u,-gain*before,-gain*w,gain);
  // Integrate quadratic drag along the path. A short stopping distance
  // in dense water must not become half a tick of unbraked travel.
  const f=drag<1e-4?.5:(1-Math.log1p(drag)/drag)/gain;
  let dx=(u+f*change.dx)*dt,dz=(w+f*change.dz)*dt;
  let dy=(before+f*change.dy)*dt;
  if(supported){
   const friction=land.frictionAt?.(a.x,a.z)??.61;
   const loss=friction*9.81*dt*(immersed?.15:1);
   const ratio=loss/Math.max(1e-12,Math.hypot(v.vx,v.vz));
   const k=Math.max(0,1-ratio),travel=ratio>1?.5/ratio:.5*(1+k);
   dx*=travel;dz*=travel;
   v.vx*=k;v.vz*=k;v.vy=0;
  }else if(!immersed&&(v.vy||v.lift)){
   dy-=.5*9.81*dt*dt;v.vy-=9.81*dt;
  }
  const x=a.x+dx,z=a.z+dz,bed=floorBelow(land,x,z,a.y);
  // Preserve a lifted body's altitude across controllers that reset
  // their origin to the substrate. Do not lift a partly buried animal.
  let height=a.y;
  if(v.vy||v.lift){
   height=y+dy;
   if(height<=bed+r){height=bed+r;v.vy=0;}
   v.lift=!immersed&&height>bed+r;
  }else if(supported)height+=bed-floor;
  if(blocked(solids,a.x,a.y,a.z,x,height,z,r,true)){
   delete a.recoil;
   continue;
  }
  shiftLimbs(a,dx,height-a.y,dz);
  a.x=x;a.y=height;a.z=z;
  if(!v.lift&&Math.hypot(v.vx,v.vy,v.vz)<.001){delete a.recoil;continue;}
  a.vx=(a.vx??0)+v.vx;a.vy=(a.vy??0)+v.vy;a.vz=(a.vz??0)+v.vz;
 }
}
