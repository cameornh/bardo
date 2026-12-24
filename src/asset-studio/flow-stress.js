// Local mixing-length closure. Resolve rotation by transporting momentum,
// dissipate unresolved shear. Strain is sqrt(2 S:S), or the part measurable
// by the available stencil. delta is a physical spacing, never screen LOD.
export function eddyViscosity(delta,strain){
 return (.12*delta)**2*strain;
}
export function kinematic(material){
 return Math.max(0,material.viscosity??0)/material.density;
}
export function strainRate(xx,yy,zz,xy,yz,zx){
 return Math.sqrt(2*(xx*xx+yy*yy+zz*zz)+xy*xy+yz*yz+zx*zx);
}

// Relax only line-of-centres strain over the separation of two material
// samples. A central impulse preserves angular momentum. In particular
// the strain of rigid rotation is zero even for a very viscous fluid.
export function viscousImpulse(nu,spacing,relativeNormal,inverseMass,dt){
 if(!(inverseMass>0&&spacing>0))return 0;
 return -Math.expm1(-2*nu*dt/(spacing*spacing))*relativeNormal/inverseMass;
}
