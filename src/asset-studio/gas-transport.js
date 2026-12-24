// Finite volumes of low-Mach gas. Each scalar is an extensive inventory
// (kg or J). Reuse the same limited volume fractions for every constituent,
// including sensible energy, so a uniform mixture stays uniform.
export const dryAir={density:1.2,viscosity:1.81e-5};
export function buoyancy(temperature,reference,gravity){
 // Isobaric density deficit. For mixtures, pass R_mix*T on both sides.
 return gravity*(temperature-reference)/Math.max(temperature,reference*.5);
}

export class GasTransport{
 constructor(grid,fields,inflow=[]){
  this.grid=grid;this.fields=fields;this.inflow=inflow;
  const field=()=>new Float64Array(grid.p.length);
  this.gain=field();this.out=field();
  this.plus=[field(),field(),field()];this.minus=[field(),field(),field()];
  this.net=new Float64Array(fields.length);
  this.afterProjection=dt=>this.transfer(dt);
 }
 advance(dt,sweeps){
  this.net.fill(0);
  return this.grid.advance(dt,sweeps,this.afterProjection);
 }
 transfer(dt){
  const {grid:g,plus,minus,gain,out}=this;
  const {stride,cells,h,visc}=g,step=dt/h;
  out.fill(0);
  for(let a=0;a<3;a++){
   const d=stride[a],v=g.v[a],faces=g.faces[a],p=plus[a],m=minus[a];
   for(let i=0;i<faces.length;i++){
    const k=faces[i],j=k+d;
    const nu=g.mixing ? .5*(visc[k]+visc[j]):g.nu;
    const mix=this.diffusivity==null?nu*step/(.72*h):(this.diffusivity+Math.max(0,nu-g.nu)/.72)*step/h;
    out[k]+=p[k]=mix+Math.max(0,v[k])*step;
    out[j]+=m[k]=mix+Math.max(0,-v[k])*step;
   }
  }
  for(const {a,k,face,sign} of g.sides)out[k]+=step*Math.max(0,sign*g.v[a][face]);
  for(let i=0;i<cells.length;i++){
   const k=cells[i];out[k]=1/Math.max(1,out[k]);
  }
  for(let l=0;l<this.fields.length;l++){
   const q=this.fields[l];
   gain.fill(0);
   for(let a=0;a<3;a++){
    const d=stride[a],p=plus[a],m=minus[a],faces=g.faces[a];
    for(let i=0;i<faces.length;i++){
     const k=faces[i],j=k+d,flux=p[k]*out[k]*q[k]-m[k]*out[j]*q[j];
     gain[k]-=flux;gain[j]+=flux;
    }
   }
   for(const {a,k,face,sign} of g.sides){
    const f=step*sign*g.v[a][face],flux=f*(f>0?q[k]*out[k]:(this.inflow[l]??0));
    gain[k]-=flux;this.net[l]-=flux;
    if(flux>0)this.onExit?.(k,l,flux,a,sign);
   }
   for(let i=0;i<cells.length;i++){
    const k=cells[i];q[k]+=gain[k];
   }
  }
 }
}
