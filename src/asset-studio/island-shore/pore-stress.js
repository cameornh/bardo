// SI units. A drained, frictional skeleton and a fluid share one column.
// Sand density on a material is dry BULK density, not grain density.
import {flowPath} from '../tidal-landforms.js';

const clamp=x=>Math.min(1,Math.max(0,x));
const waterViscosity=.001,compressibility=2.2e-5; // Pa s, 1/Pa (skeleton)
export function sedimentLaw(material,fluidDensity=1000,gravity=9.81){
 const n=Math.max(.12,Math.min(.7,material.porosity??.4)),mu=material.friction??.6;
 const grain=(material.density??1600)/(1-n);
 const permeability=Math.max(1e-14,material.permeability??2e-10);
 // Bearing factor for a cohesionless footing. Use the same friction
 // angle for sliding and for the passive wedge underneath a footprint.
 const Nq=Math.exp(Math.PI*mu)*(Math.hypot(1,mu)+mu)**2;
 return {grain,fluidDensity,gravity,n,mu,Nq,cohesion:Math.max(0,material.cohesion??0),
  permeability,diffusivity:permeability/(waterViscosity*compressibility)};
}

export function columnStress(law,depth,bed,head,surface,excess=0){
 const {grain,gravity,fluidDensity:water}=law;
 const path=flowPath(depth);
 // Newly deposited grains have extra void space. A thin veneer is
 // restrained by the substrate. A saturated submerged bed can be firm.
 const loose=depth/(depth+.075);
 const n=Math.min(.64,law.n+.072*loose);
 const saturated=clamp(1-(bed-Math.max(head,surface))/.055);
 const density=grain*(1-n)+water*n;
 const submergedWeight=Math.max(1,(density-water)*gravity);
 const confinement=submergedWeight*path;
 const staticPressure=water*gravity*(head-Math.max(surface,bed));
 const fraction=clamp(saturated*(staticPressure+excess)/confinement);
 const gradient=staticPressure/(water*gravity*path);
 const critical=(density-water)/water;
 const tau=path*path/(Math.PI**2*law.diffusivity);
 // Compaction expels pore water. A dense packing dilates on shearing.
 const contract=Math.max(-1,Math.min(1,(n-.415)/.055))*saturated**3;
 return {depth,bed,surface,gradient,critical,confinement,saturated,density,tau,contract,
  fraction,excess,effective:Math.max(0,confinement-saturated*(staticPressure+excess)),
  weight:submergedWeight,law};
}

// A shallow mat bridges the surface, with little effect below its roots.
export const binding=(c,depth)=>c.law.cohesion+2100*(c.roots??0)*Math.exp(-depth/.14);

// Footing approximation. Depth is penetration from the unheaved top.
// Water already counted by an exterior buoyancy solve has to be deducted.
export function resistance(column,radius,height,depth,waterCredit=0){
 const {law,weight,density,saturated,fraction}=column;
 const {mu,Nq,gravity,fluidDensity}=law;
 const embedded=Math.min(height,depth);
 const submerged=Math.max(0,embedded-waterCredit);
 const buoyancy=gravity*(fluidDensity*submerged*saturated+(density-fluidDensity)*fraction*embedded);
 const overburden=weight*(radius+.52*depth);
 // Apparent cohesion of a fibrous mat is separate from effective stress.
 // The shear bulb widens below the footprint and outgrows shallow roots.
 const cohesion=binding(column,depth);
 const bearing=cohesion*(Nq-1)/Math.max(.01,mu)+Nq*overburden*(1-fraction);
 const side=2*embedded/Math.max(.004,radius);
 const shear=cohesion+.5*mu*weight*depth*(1-fraction);
 // A moving contact must move slurry aside. Withdrawal must also refill
 // the void through the surrounding grains (Darcy loss, Pa per m/s).
 const seal=saturated*clamp(embedded/radius);
 const refill=waterViscosity*radius/law.permeability*.019*seal;
 const drag=density*Math.sqrt(gravity*radius)*(1.6+side*.48);
 return {buoyancy,bearing,slide:shear*side,drag,refill};
}

// Implicit vertical impulse. A yield interval around zero velocity prevents
// continuing creep on a drained bed. Speeds and depth are positive down.
// No force is applied toward the bed. The lower stratum is impenetrable.
export function settle(column,radius,height,depth,freeSpeed,invMass,area,dt,waterCredit=0){
 const f=resistance(column,radius,height,depth,waterCredit);
 const k=area*invMass*dt;
 const driven=freeSpeed-k*f.buoyancy;
 const v=driven>0?Math.max(0,driven-k*(f.bearing+f.slide))/(1+k*f.drag)
  :Math.min(0,driven+k*f.slide)/(1+k*(f.drag+f.refill));
 const next=Math.max(0,Math.min(depth+v*dt,column.depth));
 const speed=next>=column.depth&&v>0?0:v;
 return {depth:next,speed,impulse:(freeSpeed-speed)/invMass,drag:k*f.drag*clamp(next/radius)};
}
