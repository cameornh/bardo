import {CELL,resolvedFraction} from './hydraulic-grid.js';
import {eddyViscosity,strainRate} from '../flow-stress.js';

const {min,max,abs,sqrt,exp}=Math;

// One control volume around each face. Transfer momentum with the
// average of the two water fluxes straddling its edge. The reconstructed
// velocity stays in the donor stencil and reverts to upwind at extrema.
function slope(a,b){
 if(a*b<=0)return 0;
 return a>0?min(.5*(a+b),1.5*min(a,b)):max(.5*(a+b),1.5*max(a,b));
}
function flux(q,h,u,v,left,right,mu,t){
 const f=q*t;
 const correction=.5*max(0,1-abs(f)/h);
 const value=f>0?u+correction*slope(u-left,v-u):v-correction*slope(v-u,right-v);
 return f*value-mu*h*(v-u);
}
// The two horizontal axes use the same stencil. Each row is a column,
// with an adjacent pair per axis (or one scalar). Index zero is a
// permanent, dry exterior. Topology work belongs to insertion/retirement.
const E=0,N=1,W=2,S=3,D=4,Y=5,Q=6,V=8,H=10,U=12,T=14,M=16,B=17,R=18,row=19;
const offset=[E,W,N,S];

export class FaceMomentum{
 data=new Float64Array(row*256);
 slots=[null];
 end=row;
 add(links,adjacent){
  const k=links.slot=this.end;
  this.slots.push(links);
  this.end+=row;
  if(this.end>this.data.length){
   const next=new Float64Array(this.data.length*2);
   next.set(this.data);this.data=next;
  }
  const v=this.data;
  for(let i=0;i<4;i++){
   const other=links[i]?.[adjacent]?.slot;
   if(other){v[k+offset[i]]=other;v[other+offset[i^1]]=k;}
  }
 }
 remove(links){
  const k=links.slot,v=this.data;
  for(const d of offset)if(v[k+d])v[v[k+d]+(d^2)]=0;
  // Keep the hot loops proportional to today's water, even after
  // retiring a much larger area. Only cached indices move.
  const last=this.slots.pop(),tail=this.end-=row;
  if(k!==tail){
   v.copyWithin(k,tail,tail+row);
   last.slot=k;this.slots[k/row]=last;
   for(const d of offset)if(v[k+d])v[v[k+d]+(d^2)]=k;
  }
  v.fill(0,tail,tail+row);
 }
 load(c,k){
  const v=this.data;
  v[k+D]=c.d;v[k+Y]=c.head;
  v[k+Q]=c.qx;v[k+Q+1]=c.qz;
  // Pending impulses enter with the pressure update only once.
  v[k+V]=c.vx-c.du;v[k+V+1]=c.vz-c.dw;
  v[k+R]=(1-resolvedFraction(c))*.0012/(CELL*CELL);
 }
 read(c,k){
  const v=this.data;
  c.tx=v[k+T];c.tz=v[k+T+1];
  c.qx=v[k+Q];c.qz=v[k+Q+1];
 }
 advance(dt,viscosity){
  const v=this.data,end=this.end,t=dt/CELL;
  for(let k=row;k<end;k+=row){
   v[k+T]=v[k+T+1]=0;
   const d=v[k+D],y=v[k+Y];
   if(d<=.0003){
    v[k+H]=v[k+H+1]=v[k+U]=v[k+U+1]=v[k+Q]=v[k+Q+1]=0;
    continue;
   }
   const e=v[k+E],n=v[k+N],w=v[k+W],s=v[k+S];
   const strain=strainRate(v[e+V]-v[w+V],0,v[n+V+1]-v[s+V+1],0,0,v[e+V+1]-v[w+V+1]+v[n+V]-v[s+V]);
   v[k+M]=min(.1,(viscosity+eddyViscosity(CELL,strain*.5/CELL))*t/CELL);
   // No shared water when the higher bed is above the lower waterline.
   for(let a=0;a<2;a++){
    const i=v[k+a],b=v[i+D],dy=v[i+Y]-y;
    const h=b>.0003&&dy<b&&dy> -d ? .5*(b+d) : 0;
    v[k+H+a]=h;
    if(!h)v[k+Q+a]=0;
    v[k+U+a]=h?v[k+Q+a]/h:0;
   }
  }
  // Equal and opposite increments across each interior edge. Normal
  // transport crosses one cell, transverse transport crosses a corner
  // shared by four. Use the same stress from either orientation.
  for(let k=row;k<end;k+=row){
   if(v[k+D]<=.0003)continue;
   v[k+B]=v[v[k+W]+Q]-v[k+Q]+v[v[k+S]+Q+1]-v[k+Q+1];
   for(let a=0;a<2;a++){
    const h=v[k+H+a];
    if(!h)continue;
    const b=1-a;
    const i=v[k+a],j=v[k+b],p=v[k+a+2],s=v[k+b+2];
    const u=v[k+U+a],q=v[k+Q+a],m=.5*(v[k+M]+v[i+M]);
    let increment=0;
    if(v[i+H+a]){
     const transfer=flux(.5*(q+v[i+Q+a]),.5*(h+v[i+H+a]),u,v[i+U+a],
      v[p+U+a],v[v[i+a]+U+a],v[i+M],t);
     increment-=transfer;v[i+T+a]+=transfer;
    }else increment-=q*m;
    if(v[j+H+a]&&v[k+H+b]&&v[i+H+b]){
     const corner=.5*m+.25*(v[j+M]+v[v[j+a]+M]);
     const transfer=flux(.5*(v[k+Q+b]+v[i+Q+b]),.5*(h+v[j+H+a]),u,v[j+U+a],
      v[s+U+a],v[v[j+b]+U+a],corner,t);
     increment-=transfer;v[j+T+a]+=transfer;
    }else increment-=q*m;
    // Stationary wall shear acts on both sides of the dual cell.
    if(!v[p+H+a])increment-=q*m;
    if(!v[s+H+a]||!v[s+H+b]||!v[v[s+a]+H+b])increment-=q*m;
    v[k+T+a]+=increment;
   }
  }
  // Dampen compression with the gradient of discharge divergence.
  // A circulating flow with no net accumulation is unaffected.
  // The gravity and bulk coefficients satisfy lambda + 2*bulk < 1/2
  // for the largest 2D Laplacian eigenvalue (8, in grid units).
  for(let k=row;k<end;k+=row){
   if(v[k+D]<=.0003)continue;
   for(let a=0;a<2;a++){
    const h=v[k+H+a];
    if(!h)continue;
    const i=v[k+a],b=1-a,u=v[k+U+a];
    const transverse=.25*(v[k+U+b]+v[i+U+b]+v[v[k+b+2]+U+b]+v[v[i+b+2]+U+b]);
    const nu=.5*(v[k+M]+v[i+M])*CELL/t;
    const drag=.5*(v[k+R]+v[i+R])+(3*nu/h+.004*sqrt(u*u+transverse*transverse))/h;
    const bulk=min(.1,.225*t*sqrt(9.81*h));
    v[k+T+a]=t*((v[k+Q+a]+v[k+T+a])*exp(-dt*drag)+bulk*(v[k+B]-v[i+B]));
   }
  }
 }
}
