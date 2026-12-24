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
  left:address(i-(1-axis),j-axis),right:address(i,j),weight:0},lo,hi);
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
  const {cells,sea}=pool,flow=this.flow??=new Map();
  const drift=c=>{
   let v=flow.get(c.k);
   if(!v){v=sea.flow?.(c.x,c.z)??{x:c.vx,z:c.vz};flow.set(c.k,v);}
   return v;
  };
  // Modes travelling more than eight boxes per tick are below the
  // transport time resolution. Mix those out without stalling calmer water.
  const limit=8*S/dt;
  while(dt>0&&this.rows.size){
   let speed=0;
   for(const r of this.rows.values()){
    const a=cells.get(r.left),b=cells.get(r.right);
    if(!a||!b||a.d<film||b.d<film){this.rows.delete(r.id);continue;}
    const u=drift(a),v=a===b?u:drift(b);
    r.vx=.5*(u.x+v.x);r.vz=.5*(u.z+v.z);
    const s=abs(r.vx)+abs(r.vz);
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
  const nextCache=this.spare??=new Map(),next=new Map();
  function send(r,i,j,w){
   if(!w)return;
   const id=index(i,j,r.l,r.axis);
   let p=next.get(id);
   if(!p){
    const a=cells.get(address(i-(1-r.axis),j-r.axis)),b=cells.get(address(i,j));
    if(!a||!b)return;
    const lo=max(r.l*S,a.bed,b.bed),hi=min((r.l+2)*S,a.bed+a.d,b.bed+b.d);
    if(hi-lo<film)return;
    // Reuse faces from the same address two steps ago.
    p=nextCache.get(id);
    if(p){
     p.a=p.b=p.c=p.weight=0;
     if(p.lo!==lo||p.hi!==hi)geometry(p,lo,hi);
    }else p=face(i,j,r.l,r.axis,lo,hi);
    next.set(id,p);
   }
   const overlap=min(p.hi,r.hi)-max(p.lo,r.lo);
   if(overlap<=0)return;
   const f=w*overlap/max(p.hi-p.lo,r.hi-r.lo);
   p.weight+=w;p.a+=r.a*f;p.b+=r.b*f;p.c+=r.c*f;
  }
  for(const r of this.rows.values()){
   const x=r.vx*dt/S,z=r.vz*dt/S;
   const k=PI/(r.hi-r.lo),d=-viscosity*dt,rate=3/(S*S);
   r.a*=exp(d*(rate+k*k));r.b*=exp(d*(rate+4*k*k));r.c*=exp(d*(rate+9*k*k));
   send(r,r.i,r.j,max(0,1-abs(x)-abs(z)));
   if(x)send(r,r.i+Math.sign(x),r.j,abs(x));
   if(z)send(r,r.i,r.j+Math.sign(z),abs(z));
  }
  for(const p of next.values()){
   // Converging streams can sum to more than unit interpolation weight.
   // Bound their modal energy by the weighted incoming energy.
   if(p.weight>1){
    const f=1/sqrt(p.weight);
    p.a*=f;p.b*=f;p.c*=f;
   }
   if(abs(p.a)*p.g1+abs(p.b)*p.g2+abs(p.c)*p.g3<.0001)next.delete(p.id);
  }
  this.spare=next.size?this.rows:null;this.rows=next;
 }
}
