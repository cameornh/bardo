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

// The deposit thickness is in loose-volume units, even after compaction.
// A thin veneer starts more tightly confined against the substrate.
const criticalPacking=.415;
const deposited=(law,h)=>Math.min(.64,law.n+.072*h/(h+.075));
export function packingLimit(law,h,active){
 return Math.min(h,active)*Math.max(0,deposited(law,h)-criticalPacking)/(1-criticalPacking);
}

// Only the part of a drained pulse above the mean effective pre-load
// works the grains. Tangent compliance falls with remaining void space.
// Integrating in pressure coordinates makes drainage subdivision neutral.
export function consolidate(column,active,before,after,drop){
 const h=Math.min(active,column.depth);
 const limit=packingLimit(column.law,column.depth,h);
 const drained=before-Math.max(after,.5*column.effective);
 if(!(drained>0&&limit>drop&&column.effective>0))return drop;
 return drop+(limit-drop)*-Math.expm1(-compressibility*drained*h/limit);
}

export function columnStress(law,depth,bed,head,surface,excess=0,drop=0,active=depth){
 const {grain,gravity,fluidDensity:water}=law;
 // Fixed grains per unit area. Settlement lowers the bearing datum,
 // never the stable base. Lost void volume drains to the open aquifer.
 const fresh=deposited(law,depth),skin=Math.min(depth,active);
 const solid=depth*(1-fresh);
 const surfacePorosity=drop?1-skin*(1-fresh)/(skin-drop):fresh;
 depth-=drop;bed-=drop;
 const n=drop?1-solid/depth:fresh;
 const path=flowPath(depth);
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
 const contract=Math.max(-1,Math.min(1,(n-criticalPacking)/.055))*saturated**3;
 return {depth,bed,drop,porosity:n,surfacePorosity,surface,gradient,critical,confinement,saturated,density,tau,contract,
  fraction,excess,effective:Math.max(0,confinement-saturated*(staticPressure+excess)),
  weight:submergedWeight,law};
}

// A shallow mat bridges the surface, with little effect below its roots.
export const binding=(c,depth)=>c.law.cohesion+2100*(c.roots??0)*Math.exp(-depth/.14);

// Footing approximation. Depth is penetration from the unheaved top.
// Water already counted by an exterior buoyancy solve has to be deducted.
export function resistance(column,radius,height,depth,waterCredit=0){
 depth=Math.max(0,depth-column.drop);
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
 const base=column.depth+column.drop;
 const next=Math.max(column.drop,Math.min(depth+v*dt,base));
 const speed=next>=base&&v>0?0:v;
 const penetration=next-column.drop;
 return {depth:next,penetration,speed,impulse:(freeSpeed-speed)/invMass,drag:k*f.drag*clamp(penetration/radius),
  driven,strength:f.bearing+f.slide,damping:f.drag};
}
