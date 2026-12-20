// Extensive loads in kg. Binder and lubricant are fractions of the dry
// inventory, never additional mass. Evaporating water leaves them behind.
export const unit=x=>Math.max(0,Math.min(1,x));
export const fraction=(rate,dt)=>-Math.expm1(-rate*dt);
export const soluteKeys=['binder','lubricant','extractant'];
export function solutes(m,dry){
 const c={};
 for(const key of soluteKeys)c[key]=Math.max(0,dry)*(m[key]??0);
 return c;
}
export function dissolved(s){
 return s.solutes??=solutes(s.material,s.mass*(1-s.lost)-s.bulkWater);
}
export function addShare(to,from,share,keys=soluteKeys){
 for(const key of keys)if(from[key]!=null)to[key]=(to[key]??0)+from[key]*share;
 return to;
}

// A pigment molecule can retain colour, fade under heat, or lose its
// remaining colour in solution. These are trace states of the substrate.
const loads=['binder','carried','cured','solvent','pigment','faded','colourless','leached','leachedJ'];
export function shareTreatment(to,from,share){
 if(to)return addShare(to,from,share,loads);
 const copy={...from};
 for(const key of loads)if(from[key]!=null)copy[key]*=share;
 return copy;
}

export function cure(f,dry,dt){
 f.cured=Math.min(f.binder,f.cured??0);
 f.cured+=(f.binder-f.cured)*fraction(.014*dry,dt);
}

// One interface law for a wet bridge and for polymer left on a fibre.
// Surface loading is mass per nominal contact area. Drying sets retained
// polymer, while free water screens load on a re-wetted surface.
export function coverage(kg,area,loading){
 return area>0?unit(kg/(area*loading)):0;
}
export function shearCapacity(area,left,right=left){
 return area*Math.sqrt(Math.max(0,left)*Math.max(0,right));
}
// Older saved treatments store a fraction of the original fibre adhesion.
export const fibreShear=f=>f?.shearPa??(f?.bond??0)*240000;

// Parabolic contact of two locally rounded surfaces. Limit the estimate
// to the projected footprint of the smaller body for deep compression.
export function contactArea(r,depth,other=Infinity){
 const curvature=1/r+1/other;
 return Math.PI*Math.min(r*r,other*other,2*Math.max(0,depth)/curvature);
}
export function slipFactor(f){
 if(!f?.solvent||!f.lubricant)return 1;
 // Load sharing between bare asperities and hydrated boundary film.
 const covered=coverage(f.solvent,f.area,.003)*coverage(f.lubricant,f.area,.00032);
 return 1-covered*(1-f.fluidGrip);
}
