import {eddyViscosity,kinematic,strainRate} from './flow-stress.js';

// A local low-Mach flow volume. k owns the positive faces of cell k.
// Each component is transported on its own offset control volume. All
// three use the same pressure and fluxes, including transverse transport.
// An extent of one with closed sides reduces to a planar section.
const {min,max,abs,floor}=Math;
export class CurrentGrid{
 constructor(nx,ny,nz,spacing,material,{open=[true,true,true],mixing=true,faceBounds=false}={}){
  this.shape=[nx,ny,nz];this.h=spacing;
  // Opt the outdoor grids into two-sided sampling. Keep the original
  // time steps and boundary samples for the isolated experiments.
  this.faceBounds=faceBounds;
  this.rho=material.density;this.nu=kinematic(material);this.mixing=mixing;
  this.open=open;this.stride=[1,nx+2,(nx+2)*(ny+2)];
  const size=this.stride[2]*(nz+2);
  const field=()=>new Float64Array(size);
  this.p=field();this.div=field();this.relax=field();this.visc=field();
  this.solid=new Uint8Array(size);this.fluid=new Uint8Array(size);
  this.v=[field(),field(),field()];this.accel=[field(),field(),field()];
  this.prev=[field(),field(),field()];this.rhs=[field(),field(),field()];
  this.wind=[0,0,0];this.cells=[];this.order=[];this.sides=[];this.faces=[[],[],[]];
  this.configure(()=>false);
 }
 index(i,j,k){return i+1+(j+1)*this.stride[1]+(k+1)*this.stride[2];}
 configure(blocked,wind=this.wind,{translate=true,aperture}={}){
  const [nx,ny,nz]=this.shape;
  let changed=!this.ready||aperture!==this.aperture;
  this.aperture=aperture;
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const k=this.index(x,y,z),s=blocked(x,y,z)?1:0;
   if(this.solid[k]!==s)changed=true;
   this.solid[k]=s;this.fluid[k]=1-s;
  }
  for(let a=0;a<3;a++){
   if(Math.sign(this.wind[a])!==Math.sign(wind[a]))changed=true;
  }
  if(!changed&&this.wind.every((u,i)=>u===wind[i]))return;
  // A change of far-field velocity translates the whole reference frame.
  // Only the normal velocity at a wall is clamped.
  this.cells.length=this.order.length=this.sides.length=0;
  for(let a=0;a<3;a++){
   this.faces[a].length=0;
   const d=wind[a]-this.wind[a],v=this.v[a];
   if(d&&translate)for(let i=0;i<v.length;i++)v[i]+=d;
   this.wind[a]=wind[a];
  }
  this.p.fill(0);this.previousDt=0;
  const {stride:s,fluid:f,solid:b}=this;
  const odd=[];
  for(let z=0;z<nz;z++)for(let y=0;y<ny;y++)for(let x=0;x<nx;x++){
   const k=this.index(x,y,z);
   if(b[k]){
    for(let a=0;a<3;a++)this.v[a][k]=this.v[a][k-s[a]]=0;
    continue;
   }
   this.cells.push(k);
   let degree=0;
   for(let a=0;a<3;a++){
    const d=s[a];
    if(f[k+d])this.faces[a].push(k);
    for(let sign=-1;sign<=1;sign+=2){
     const n=k+sign*d;
     if(f[n]){degree++;continue;}
     if(b[n])continue;
     // Prescribed inflow, ambient pressure on exit, free slip on closed sides.
     const open=this.open[a]&&(!aperture||aperture(x,y,z,a,sign));
     const outlet=open&&wind[a]*sign>=0;
     if(outlet)degree++;
     const face=sign<0?k-d:k;
     // A change of wind speed already translated the outgoing motion.
     if(!this.faceBounds||!outlet||changed)this.v[a][face]=open?wind[a]:0;
     this.sides.push({a,k,n,face,sign,outlet,open});
    }
   }
   if(degree){
    this.relax[k]=1/degree;
    ((x+y+z)&1?odd:this.order).push(k);
   }
  }
  for(const k of odd)this.order.push(k);
  this.ready=true;
  this.project(32,true);
  this.p.fill(0);
 }
 project(sweeps,zeroPressure=false){
  const {p,div,relax,order,stride:[dx,dy,dz],v:[u,v,w]}=this;
  let solved=zeroPressure;
  for(let i=0;i<order.length;i++){
   const k=order[i];div[k]=u[k-dx]-u[k]+v[k-dy]-v[k]+w[k-dz]-w[k];
   if(div[k]!==0)solved=false;
  }
  // A fresh grid with exactly balanced faces already has the solution.
  // Keep the pressure iterations on warm starts and any nonzero flux.
  if(solved)return;
  // Pressure impulse divided by density and grid spacing. Solve the
  // Poisson equation in red/black order, with solid neighbours omitted.
  const omega=sweeps>=20?1.72:1.42;
  for(let it=0;it<sweeps;it++)for(let i=0;i<order.length;i++){
   const k=order[i];
   const sum=p[k-dx]+p[k+dx]+p[k-dy]+p[k+dy]+p[k-dz]+p[k+dz];
   p[k]+=omega*((sum+div[k])*relax[k]-p[k]);
  }
  for(let a=0;a<3;a++){
   const faces=this.faces[a],d=this.stride[a],speed=this.v[a];
   for(let i=0;i<faces.length;i++){
    const k=faces[i];speed[k]+=p[k]-p[k+d];
   }
  }
  for(const b of this.sides)if(b.outlet)this.v[b.a][b.face]+=b.sign*p[b.k];
 }
 boundary(predict,dt){
  for(const {a,k,n,face,sign,outlet} of this.sides){
   const d=this.stride[a];
   // Only extrapolate *outgoing* momentum. A roll crossing the edge
   // can draw fluid in. Copying an inward jet feeds it its own momentum
   // indefinitely. Incoming fluid belongs to the exterior reservoir.
   const normal=this.v[a];
   if(predict&&outlet&&this.fluid[k-sign*d]){
    const u=this.v[a][face-sign*d];
    if(this.faceBounds){
     // Convect the normal component one Courant fraction per step.
     // Copying the whole neighbour makes exchange faster at smaller dt.
     const v=normal[face],upwind=sign*v>0?u:this.wind[a];
     normal[face]+=min(1,abs(v)*dt/this.h)*(upwind-v);
    }else normal[face]=sign*u>0?u:this.wind[a];
   }
   for(let j=0;j<3;j++)if(j!==a){
    // A tangential face straddles two normal samples. Use the same
    // direction of transport here and in the dual volume flux.
    const incoming=sign*(normal[face]+(this.faceBounds?normal[face+this.stride[j]]:0))<0;
    const v=this.v[j];
    v[n]=incoming?2*this.wind[j]-v[k]:v[k];
   }
  }
 }
 viscosity(){
  if(!this.mixing)return this.nu;
  const {stride:[x,y,z],v:[u,v,w],visc,h,nu,cells}=this;
  let peak=nu;
  for(let i=0;i<cells.length;i++){
   const k=cells[i];
   const s=strainRate(u[k]-u[k-x],v[k]-v[k-y],w[k]-w[k-z],
    .5*(u[k+y]-u[k-y]+v[k+x]-v[k-x]),.5*(v[k+z]-v[k-z]+w[k+y]-w[k-y]),
    .5*(w[k+x]-w[k-x]+u[k+z]-u[k-z]));
   visc[k]=nu+eddyViscosity(h,s/h);
   peak=max(peak,visc[k]);
  }
  return peak;
 }
 transport(a){
  const {stride,v,solid,visc,nu,mixing,h}=this;
  const d=stride[a],u=v[a],out=this.rhs[a],faces=this.faces[a],force=this.accel[a];
  for(let i=0;i<faces.length;i++){
   const k=faces[i],c=u[k];
   let flux=0;
   for(let b=0;b<3;b++){
    if(this.shape[b]===1)continue;
    const t=stride[b],q=v[b];
    const plus=k+t,minus=k-t;
    // Average the two transporting velocities on the dual face. Reflect
    // tangential velocity at a no-slip wall, keeping normal flux zero.
    const wallP=a!==b&&(solid[plus]||solid[plus+d]);
    const wallM=a!==b&&(solid[minus]||solid[minus+d]);
    const r=wallP?-c:u[plus],l=wallM?-c:u[minus];
    const right=wallP?0:.5*(q[k]+q[k+d]),left=wallM?0:.5*(q[minus]+q[minus+d]);
    const vr=mixing?max(nu,.25*(visc[k]+visc[k+d]+visc[plus]+visc[plus+d])):nu;
    const vl=mixing?max(nu,.25*(visc[k]+visc[k+d]+visc[minus]+visc[minus+d])):nu;
    // Blend toward donor transport at high face Peclet number. Each
    // internal dual face contributes the identical opposite flux next door.
    const dr=max(vr/h,.055*abs(right)),dl=max(vl/h,.055*abs(left));
    flux+=.5*(left*(l+c)-right*(c+r))+dr*(r-c)+dl*(l-c);
   }
   out[k]=flux/h+.5*(force[k]+force[k+d]);
  }
 }
 advance(duration,sweeps=9,afterProjection){
  let steps=0;
  while(duration>1e-10){
   this.boundary();
   const {cells,v:[u,v,w],h}=this;
   let speed=0;
   // Bound both incoming and outgoing volume per cell. Their maximum
   // is half the absolute flux sum plus half the absolute imbalance.
   // This also bounds transport on the averaged momentum faces without
   // combining unrelated peaks on opposite sides of the cell.
   if(this.faceBounds){
    const [,y,z]=this.stride;
    for(let i=0;i<cells.length;i++){
     const k=cells[i];
     const l=u[k-1],r=u[k],b=v[k-y],t=v[k],f=w[k-z],a=w[k];
     speed=max(speed,.5*(abs(l)+abs(r)+abs(b)+abs(t)+abs(f)+abs(a)+abs((r-l)+(t-b)+(a-f))));
    }
   }else for(let i=0;i<cells.length;i++){
    const k=cells[i];speed=max(speed,abs(u[k])+abs(v[k])+abs(w[k]));
   }
   const rate=speed/h+6*this.viscosity()/(h*h);
   const dt=duration/Math.ceil(max(1,duration*rate/.46));
   for(let a=0;a<3;a++)this.transport(a);
   // Variable step Adams-Bashforth. Restart across extreme step changes.
   const r=this.previousDt&&dt<2*this.previousDt ? .5*dt/this.previousDt : 0;
   for(let a=0;a<3;a++){
    const faces=this.faces[a],v=this.v[a],f=this.rhs[a],old=this.prev[a];
    for(let i=0;i<faces.length;i++){
     const k=faces[i];v[k]+=dt*(f[k]+r*(f[k]-old[k]));
    }
   }
   this.previousDt=dt;
   const prev=this.prev;this.prev=this.rhs;this.rhs=prev;
   this.boundary(true,dt);this.project(sweeps);
   afterProjection?.(dt);
   duration-=dt;steps++;
  }
  return steps;
 }
 sample(x,y,z,out={}){
  const [nx,ny,nz]=this.shape;
  if(x<0||y<0||z<0||x>=nx||y>=ny||z>=nz)return;
  const [dx,dy,dz]=this.stride;
  const at=(q,X,Y,Z)=>{
   const i=floor(X),j=floor(Y),l=floor(Z),k=this.index(i,j,l);
   const a=X-i,b=Y-j,c=Z-l;
   const line=n=>q[n]+a*(q[n+dx]-q[n]);
   const lo=(1-b)*line(k)+b*line(k+dy);
   return (1-c)*lo+c*((1-b)*line(k+dz)+b*line(k+dy+dz));
  };
  out.x=at(this.v[0],x-1,y-.5,z-.5);
  out.y=at(this.v[1],x-.5,y-1,z-.5);
  out.z=at(this.v[2],x-.5,y-.5,z-1);
  return out;
 }
}
