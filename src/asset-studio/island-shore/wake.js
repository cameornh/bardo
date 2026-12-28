import {eddyViscosity,strainRate} from '../flow-stress.js';
import {CELL,key,stride} from './hydraulic-grid.js';

// The column solver owns all net discharge and surface height. Each fine
// degree of freedom is a stream function spanning the two wet boxes at a
// vertical face. Its curl circulates water in x/y or z/y. The horizontal
// velocity integrates to zero in EACH box and the two vertical returns
// balance. Neither a pressure solve nor a second copy of the water is needed.
//
// psi(n) = A * tent(distance / S) * H/(n*pi) * sin(n*pi*(y-lo)/H)
// u = d(psi)/dy, v = -d(psi)/dx   (replace x,u with z,w on a z face).
// The normal component is continuous on every face including the ends.
// Overlap vertical windows by half so an arbitrary slice cannot act as a lid.
export const S=CELL/2;
const {floor,min,max,abs,sin,cos,sqrt,PI,exp}=Math;
const density=1000, film=.0125, viscosity=.0012;
// One exact integer spans the shoreline domain (±32 km horizontally,
// ±128 m in elevation). Send that address once for all three harmonics.
const index=(i,j,l,axis)=>key(i,j)*8192+2*l+axis;
const address=(i,j)=>key(floor((i+1)/2),floor((j+1)/2));
// The velocity bases at a face are mutually orthogonal. In either
// box integrate tent^2 over width and sin^2 or cos^2 over height.
// Up to four faces and two windows overlap. Lumping their masses by
// eight bounds the continuous kinetic energy by sum(q_n^2)/2.
function geometry(r,lo,hi){
 r.lo=lo;r.hi=hi;
 const d=hi-lo,aspect=r.aspect=d/(PI*S);
 const mass=8*density*S*S*d;
 r.g1=1/sqrt(mass*(1/3+aspect*aspect));
 r.g2=1/sqrt(mass*(1/3+aspect*aspect/4));
 r.g3=1/sqrt(mass*(1/3+aspect*aspect/9));
 return r;
}
function unpack(id,lo,hi){
 const k=Math.round(id/8192),j=Math.round(k/stride),axis=id&1;
 return face(k-j*stride,j,(id-k*8192-axis)/2,axis,lo,hi);
}
function face(i,j,l,axis,lo,hi){
 return geometry({i,j,l,axis,id:index(i,j,l,axis),a:0,b:0,c:0,
  vx:0,vy:0,vz:0,stretch:0,nu:viscosity,lowL:null,lowR:null,highL:null,highR:null,
  left:address(i-(1-axis),j-axis),right:address(i,j),weight:0},lo,hi);
}

// Per-substep lookup for the quadrature boxes and the receiving faces.
// Each donor visits at most four of either, so eight slots per donor
// keeps the table at most half full even if every visit is distinct.
// Slots contain 1-based indices in first-visit order. Compare the full
// address on collisions, including the height and the face orientation.
class WakeStencil {
 data=[];
 reset(donors){
  const n=2**Math.ceil(Math.log2(max(64,8*donors)));
  if(!this.slots||this.slots.length<n||this.slots.length>4*n){
   this.slots=new Uint32Array(n);
   if(this.data.length>n)this.data.length=n;
  }else this.slots.fill(0);
  this.size=0;
 }
 slot(i,j,l,axis,id){
  const {slots,data}=this,mask=slots.length-1;
  let k=(Math.imul(i,73856093)^Math.imul(j,19349663)^Math.imul(l,83492791)^axis)&mask;
  while(slots[k]&&data[slots[k]-1].id!==id)k=(k+1)&mask;
  return k;
 }
}

// Both interpolation and impulse spreading use these exact same weights.
// This makes the work of a load equal to its work in modal coordinates.
function tap(r,y,f,sign){
 const theta=PI*(y-r.lo)/(r.hi-r.lo),co=cos(theta),si=sin(theta);
 const v=sign*r.aspect*si,twice=2*co*co;
 return {r,x:f*r.g1*co,u:f*r.g2*(twice-1),s:f*r.g3*co*(2*twice-3),
  y:v*r.g1,v:v*r.g2*co,t:v*r.g3*(2*twice-1)/3};
}
function gather(taps,out){
 for(let i=0;i<taps.length;i++){
  const p=taps[i],r=p.r;
  const along=p.x*r.a+p.u*r.b+p.s*r.c;
  if(r.axis)out.z+=along;else out.x+=along;
  out.y+=p.y*r.a+p.v*r.b+p.t*r.c;
 }
 return out;
}
function stencil(field,x,y,z,column,top=column?.level){
 // At a waterline exactly on a layer boundary take the interior trace.
 // The other side is air. At a bed use the box directly above.
 const X=x/S,Z=z/S,i=floor(X),j=floor(Z),layer=y===top?Math.ceil(y/S)-1:floor(y/S);
 let list;
 for(let f=0;f<4;f++){
  const axis=f>>1,pos=f&1,a=i+(axis?0:pos),b=j+(axis?pos:0);
  const along=axis?Z-j:X-i;
  for(let l=layer-1;l<=layer;l++){
   const k=index(a,b,l,axis);
   const r=field.rows.get(k)??(column&&field.add(k,a,b,l,axis,column));
   if(!r||y<r.lo||y>r.hi)continue;
   (list??=[]).push(tap(r,y,pos?along:1-along,pos?-1:1));
  }
 }
 return list;
}

// A depth sample points to shared modes. A stroke on one side of a face
// is immediately visible to a second stroke on the other side.
class WetPoint {
 constructor(column,taps){
  this.column=column;this.taps=taps;
  // Upper bound on the eigenvalues of the point's inverse mass matrix.
  let inv=1/column.mass;
  for(const p of taps)inv+=p.x*p.x+p.u*p.u+p.s*p.s+p.y*p.y+p.v*p.v+p.t*p.t;
  this.inv=inv;
 }
 get u(){
  let u=this.column.u;
  for(const p of this.taps)if(!p.r.axis)u+=p.x*p.r.a+p.u*p.r.b+p.s*p.r.c;
  return u;
 }
 get w(){
  let w=this.column.w;
  for(const p of this.taps)if(p.r.axis)w+=p.x*p.r.a+p.u*p.r.b+p.s*p.r.c;
  return w;
 }
 get v(){
  let v=this.column.v;
  for(const p of this.taps)v+=p.y*p.r.a+p.v*p.r.b+p.t*p.r.c;
  return v;
 }
 scatter(x,y,z){
  for(const p of this.taps){
   const r=p.r,h=r.axis?z:x;
   r.a+=h*p.x+y*p.y;
   r.b+=h*p.u+y*p.v;
   r.c+=h*p.s+y*p.t;
  }
 }
}

// One sparse overlay per wildlife tick. Keep any still-unpublished
// changes separate from the packet returned to the main solver.
export class WakeStep {
 constructor(ctx,pending){
  this.ctx=ctx;this.rows=new Map();this.bounds=new Map();
  this.base=ctx.sea?.pools?.wake;
  if(pending)for(const p of pending)if(p.wake){
   (this.unpublished??=new WakeField()).receive(p.wake);
  }
 }
 extent(k,column){
  let e=this.bounds.get(k);
  if(e)return e;
  if(k===column.k)e=column;
  else{
   const {land,sea}=this.ctx;
   const j=Math.round(k/stride),x=(k-stride*j)*CELL,z=j*CELL;
   // On first contact both worker and local solve see the terrain
   // snapshot. Pool advancement additionally clips against solid shelves.
   const bed=land?.height?.(x,z)??column.bed;
   const level=sea?.height?.(x,z)??column.level;
   e={bed,level};
  }
  this.bounds.set(k,e);
  return e;
 }
 add(k,i,j,l,axis,column){
  const prior=this.base?.rows.get(k),extra=this.unpublished?.rows.get(k);
  const basis=prior??extra;
  let lo,hi;
  if(basis){lo=basis.lo;hi=basis.hi;}
  else{
   const a=this.extent(address(i-(1-axis),j-axis),column),b=this.extent(address(i,j),column);
   lo=max(l*S,a.bed,b.bed);hi=min((l+2)*S,a.level,b.level);
  }
  if(!(hi-lo>=film)){this.rows.set(k,false);return;}
  const r=face(i,j,l,axis,lo,hi);
  r.owner=column;
  r.a=r.a0=(prior?.a??0)+(extra?.a??0);
  r.b=r.b0=(prior?.b??0)+(extra?.b??0);
  r.c=r.c0=(prior?.c??0)+(extra?.c??0);
  this.rows.set(k,r);
  return r;
 }
 at(column,x,y,z){
  if(column.level-column.bed<film||!Number.isFinite(y))return column;
  const list=stencil(this,x,min(column.level,max(column.bed,y)),z,column);
  return list?new WetPoint(column,list):column;
 }
 finish(){
  for(const r of this.rows.values())if(r){
   const a=r.a-r.a0,b=r.b-r.b0,c=r.c-r.c0;
   if(a||b||c)(r.owner.wake??=[]).push(r.id,r.lo,r.hi,a,b,c);
  }
 }
}

// Rasterize one face into its two neighbours once per quadrature height.
// This is the transpose of visiting up to eight modes at every sample.
// The two boxes use the same midpoint except near the bed and surface.
function split(r,left,right,y){
 if(y<r.lo||y>r.hi)return;
 const theta=PI*(y-r.lo)/(r.hi-r.lo),co=cos(theta),si=sin(theta),twice=2*co*co;
 const a=r.g1*r.a,b=r.g2*r.b,c=r.g3*r.c;
 const h=.5*(co*a+(twice-1)*b+co*(2*twice-3)*c);
 const v=r.aspect*si*(a+co*b+(2*twice-1)*c/3);
 if(r.axis){left.z+=h;right.z+=h;}else{left.x+=h;right.x+=h;}
 left.y-=v;right.y+=v;
}

export class WakeField{
 constructor(){this.rows=new Map();}
 receive(data){
  for(let k=0;k<data.length;k+=6){
   const id=data[k];
   let r=this.rows.get(id);
   if(!r){
    r=unpack(id,data[k+1],data[k+2]);this.rows.set(id,r);
   }
   r.a+=data[k+3];r.b+=data[k+4];r.c+=data[k+5];
  }
 }
 snapshot(){
  const data=new Float64Array(this.rows.size*6);
  let k=0;
  for(const r of this.rows.values()){
   data[k++]=r.id;
   data[k++]=r.lo;data[k++]=r.hi;data[k++]=r.a;data[k++]=r.b;data[k++]=r.c;
  }
  return data;
 }
 sample(x,y,z,out={x:0,y:0,z:0},top){
  if(!this.rows.size)return out;
  const taps=stencil(this,x,y,z,undefined,top);
  return taps?gather(taps,out):out;
 }
 energy(){
  let sum=0;
  for(const r of this.rows.values())sum+=r.a*r.a+r.b*r.b+r.c*r.c;
  return .5*sum;
 }

 // Conservative donor transport. At Courant number one a roll translates
 // by exactly one box. Subcycle swift currents so a roll cannot jump a bank.
 advance(pool,dt){
  const {cells,sea}=pool;
  const samples=this.samples??=new WakeStencil(),cache=samples.data,flow=this.flow??=new Map();
  // Sample the two halves on BOTH sides of a face. Evaluating directly
  // on the seam would choose just one of the two vertical returns.
  const box=(i,j,l,c)=>{
   const id=index(i,j,l,0),slot=samples.slot(i,j,l,0,id);
   const found=samples.slots[slot];
   let u=found?cache[found-1]:null;
   if(!u){
    let mean=flow.get(c.k);
    if(!mean){
     mean=sea.flow?.(c.x,c.z)??{x:c.vx,y:0,z:c.vz};
     flow.set(c.k,mean);
    }
    const n=samples.size;
    u=cache[n]??={id,x:0,y:0,z:0,X:0,Y:0,Z:0,mean:null,velocity:null};
    u.id=id;u.mean=mean;u.x=u.y=u.z=0;
    u.X=(i+.5)*S;u.Z=(j+.5)*S;u.Y=(l+.5)*S;
    samples.slots[slot]=++samples.size;
   }
   return u;
  };
  // Modes travelling more than eight boxes per tick are below the
  // transport time resolution. Mix those out without stalling calmer water.
  const limit=8*S/dt;
  while(dt>0&&this.rows.size){
   samples.reset(this.rows.size);
   let speed=0;
   for(const r of this.rows.values()){
    const a=cells.get(r.left),b=cells.get(r.right);
    if(!a||!b||a.d<film||b.d<film){this.rows.delete(r.id);continue;}
    const {i,j,l,axis}=r,m=i-1+axis,n=j-axis;
    r.lowL=box(m,n,l,a);r.lowR=box(i,j,l,b);
    r.highL=box(m,n,l+1,a);r.highR=box(i,j,l+1,b);
    split(r,r.lowL,r.lowR,r.lowL.Y);
    split(r,r.highL,r.highR,r.highL.Y);
   }
   for(let i=0;i<samples.size;i++){
    const b=cache[i];
    b.velocity=sea.flow?.(b.X,b.Z,b.Y,b)??b.mean;
   }
   for(const r of this.rows.values()){
    const u=r.lowL.velocity,v=r.lowR.velocity,w=r.highL.velocity,t=r.highR.velocity;
    const low=(u.y??0)+(v.y??0),high=(w.y??0)+(t.y??0);
    r.vx=.25*(u.x+v.x+w.x+t.x);r.vz=.25*(u.z+v.z+w.z+t.z);
    r.vy=.25*(low+high);
    // Resolved normal and tangential strain. The cross term cancels
    // the shear from rigid rotation in the plane of this roll.
    const scale=.5/S;
    const sx=(w.x+t.x-u.x-v.x)*scale,sz=(w.z+t.z-u.z-v.z)*scale;
    const cross=((v.y??0)+(t.y??0)-(u.y??0)-(w.y??0))*scale;
    const normal=r.axis?(v.z+t.z-u.z-w.z)*scale:(v.x+t.x-u.x-w.x)*scale;
    r.stretch=(high-low)*scale;
    r.nu=viscosity+eddyViscosity(S,strainRate(normal,r.stretch,0,
     sx+(r.axis?0:cross),sz+(r.axis?cross:0),0));
    const s=abs(r.vx)+abs(r.vy)+abs(r.vz);
    if(!(s<=limit)){this.rows.delete(r.id);continue;}
    speed=max(speed,s);
   }
   const step=min(dt,S/speed);
   this.transport(cells,step);
   dt-=step;
  }
  flow.clear();
 }
 transport(cells,dt){
  // Alternate two buffers. No destination can overwrite a donor still
  // needed by this pass. Only surviving faces enter the published map.
  const dest=this.back??new WakeStencil();
  dest.reset(this.rows.size);
  const {data,slots}=dest;
  function send(r,i,j,l,w){
   if(!w)return;
   const id=index(i,j,l,r.axis),slot=dest.slot(i,j,l,r.axis,id);
   const found=slots[slot];
   let p=found?data[found-1]:null;
   if(!p){
    const left=address(i-(1-r.axis),j-r.axis),right=address(i,j);
    const a=cells.get(left),b=cells.get(right);
    if(!a||!b)return;
    const lo=max(l*S,a.bed,b.bed),hi=min((l+2)*S,a.bed+a.d,b.bed+b.d);
    if(hi-lo<film)return;
    p=data[dest.size];
    if(p){
     p.id=id;p.i=i;p.j=j;p.l=l;p.axis=r.axis;p.left=left;p.right=right;
     p.a=p.b=p.c=p.weight=0;
     if(p.lo!==lo||p.hi!==hi)geometry(p,lo,hi);
    }else p=data[dest.size]=face(i,j,l,r.axis,lo,hi);
    slots[slot]=++dest.size;
   }
   // Intersect the translated support, not the original layer.
   const dy=(l-r.l)*S;
   const overlap=min(p.hi,r.hi+dy)-max(p.lo,r.lo+dy);
   if(overlap<=0)return;
   const f=w*overlap/max(p.hi-p.lo,r.hi-r.lo);
   p.weight+=w;p.a+=r.a*f;p.b+=r.b*f;p.c+=r.c*f;
  }
  for(const r of this.rows.values()){
   const x=r.vx*dt/S,y=r.vy*dt/S,z=r.vz*dt/S;
   // Project -(y-H/2) dv/dy onto the first three cosines. The skew
   // part couples 1 and 3 by +/-5/4, with 2 decoupled by parity.
   // Rotate the mass-normalized pair so strain can redistribute energy
   // across scales without manufacturing it from a prescribed current.
   if(r.stretch){
    const a=r.a,c=r.c,angle=1.25*r.stretch*dt,co=cos(angle),si=sin(angle);
    r.a=co*a-si*c;r.c=si*a+co*c;
   }
   const k=PI/(r.hi-r.lo),d=-r.nu*dt,rate=3/(S*S);
   r.a*=exp(d*(rate+k*k));r.b*=exp(d*(rate+4*k*k));r.c*=exp(d*(rate+9*k*k));
   send(r,r.i,r.j,r.l,max(0,1-abs(x)-abs(y)-abs(z)));
   if(x)send(r,r.i+Math.sign(x),r.j,r.l,abs(x));
   if(y)send(r,r.i,r.j,r.l+Math.sign(y),abs(y));
   if(z)send(r,r.i,r.j+Math.sign(z),r.l,abs(z));
  }
  const next=this.spare??new Map();
  next.clear();
  for(let i=0;i<dest.size;i++){
   const p=data[i];
   // Converging streams can sum to more than unit interpolation weight.
   // Bound their modal energy by the weighted incoming energy.
   if(p.weight>1){
    const f=1/sqrt(p.weight);
    p.a*=f;p.b*=f;p.c*=f;
   }
   if(abs(p.a)*p.g1+abs(p.b)*p.g2+abs(p.c)*p.g3<.0001)continue;
   next.set(p.id,p);
  }
  this.back=next.size?this.front:null;
  this.front=next.size?dest:null;
  this.spare=next.size?this.rows:null;this.rows=next;
 }
}
