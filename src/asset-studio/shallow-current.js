import {eddyViscosity,kinematic,strainRate} from './flow-stress.js';

const {exp,min,max,abs}=Math;

// Depth-integrated velocity in mobile layers. Heights already transport
// enthalpy and material, so ride those exact transfers with both horizontal
// components of momentum. A bed has a single material and cell area, hence
// the common density*area factor cancels from every exchange below.
export function accelerateLayer(bed,cells,dt,dx,film,elevation,wind){
 const nu=kinematic(bed.material),gravity=-(bed.sim.world?.gravity?.y??-9.81);
 const a=wind.heading*Math.PI/180,u=wind.speed*Math.cos(a),w=wind.speed*Math.sin(a);
 const air=bed.sim.materialWorld?.air?.currents;
 for(const c of cells){
  const melt=c.thermal?.melt??1;
  c.height0=c.h;c.mobile=max(0,c.h-film)*melt;
  c.base=elevation(c.x,c.z);c.head=c.base+c.h;
  c.vx??=0;c.vz??=0;
  c.px=c.pz=0;c.du=c.dw=0;
  if(!c.mobile||!Number.isFinite(c.head)){c.vx=c.vz=0;continue;}
  // Viscous relaxation against the substrate in a shallow layer.
  const drag=exp(-3*nu*dt/(c.h*c.h))*melt;
  const v=air?.sample(c.x*dx,c.head,c.z*dx);
  const rx=(v?.x??u)-c.vx,rz=(v?.z??w)-c.vz;
  const shear=1.2*.0015*Math.sqrt(rx*rx+rz*rz)/(bed.material.density*c.h);
  const f=-Math.expm1(-shear*dt);
  c.vx=(c.vx+f*rx)*drag;c.vz=(c.vz+f*rz)*drag;
 }
 const scale=.5/dx;
 for(const c of cells){
  if(!c.mobile||!Number.isFinite(c.head))continue;
  const {x,z}=c;
  const e=bed.at(x+1,z),w=bed.at(x-1,z),n=bed.at(x,z+1),s=bed.at(x,z-1);
  // No gradient across a wall. A film against a cliff cannot borrow
  // potential energy from the top of the cliff.
  const head=p=>p?.mobile&&p.base<c.head&&c.base<p.head?p.head:c.head;
  const clamp=q=>max(-.45*dx/dt,min(.45*dx/dt,q));
  const g=gravity*dt*scale;
  c.du=clamp(g*(head(w)-head(e)));
  c.dw=clamp(g*(head(s)-head(n)));
  const ux=(e?.vx??c.vx)-(w?.vx??c.vx),uz=(n?.vx??c.vx)-(s?.vx??c.vx);
  const wx=(e?.vz??c.vz)-(w?.vz??c.vz),wz=(n?.vz??c.vz)-(s?.vz??c.vz);
  const strain=scale*strainRate(ux,0,wz,0,0,uz+wx);
  c.nu=nu+eddyViscosity(dx,strain);
 }
 // Symmetric shear impulse at each interior face. Even very viscous
 // layers can lose relative motion but cannot reverse it in one step.
 function diffuse(c,b){
  if(!b?.mobile||b.base>=c.head||c.base>=b.head)return;
  const m=min(c.mobile,b.mobile)*min(.24,.5*dt*(c.nu+b.nu)/(dx*dx));
  const x=m*(b.vx-c.vx),z=m*(b.vz-c.vz);
  c.px+=x;b.px-=x;c.pz+=z;b.pz-=z;
 }
 for(const c of cells)if(c.mobile&&Number.isFinite(c.head)){
  diffuse(c,bed.at(c.x+1,c.z));diffuse(c,bed.at(c.x,c.z+1));
 }
 for(const c of cells)if(c.mobile&&Number.isFinite(c.head)){
  c.vx+=c.du+c.px/c.h;c.vz+=c.dw+c.pz/c.h;
  c.px=c.h*c.vx;c.pz=c.h*c.vz;
 }
}
export function carryMomentum(c,b,depth){
 const x=c.vx*depth,z=c.vz*depth;
 c.px-=x;c.pz-=z;
 b.px=(b.px??0)+x;b.pz=(b.pz??0)+z;
}
export function finishLayer(nodes){
 for(const c of nodes){
  c.vx=c.h?(c.px??0)/c.h:0;c.vz=c.h?(c.pz??0)/c.h:0;
  c.du=c.dw=c.px=c.pz=0;
 }
}
