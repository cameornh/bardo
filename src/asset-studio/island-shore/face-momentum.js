import {AREA,CELL,resolvedFraction} from './hydraulic-grid.js';
import {obstructed} from './submerged-branches.js';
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
const E=0,N=1,W=2,S=3,D=4,Y=5,Q=6,V=8,H=10,U=12,T=14,M=16,B=17,R=18;
// Two positive face conductances, diagonal, net inflow, alternating
// pressure iterates and total requested share of the donor column.
const K=19,A=21,F=22,P=23,OUT=25,row=26;
const offset=[E,W,N,S];
// Scratch records for the active faces only, in the original sweep order.
const SOURCE=0,SIDE=1,LEFT=2,RIGHT=3,FLUX=4,RESPONSE=5,BLOCK=6,INERTIAL=7,width=8;
const theta=.5,maxOut=.6,maxTravel=1.5;

export class FaceMomentum{
 data=new Float64Array(row*256);
 slots=[null];
 end=row;
 faces=new Float64Array(4*width*256);
 count=0;
 add(links,adjacent){
  const k=links.slot=this.end;
  this.slots.push(links);
  this.end+=row;
  if(this.end>this.data.length){
   const next=new Float64Array(this.data.length*2);
   next.set(this.data);this.data=next;
   this.faces=new Float64Array(4*width*next.length/row);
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
  v[k+K]=v[k+K+1]=v[k+F]=v[k+P]=v[k+P+1]=v[k+OUT]=0;
  v[k+A]=1;
 }
 read(c,k){
  const v=this.data;
  c.tx=v[k+T];c.tz=v[k+T+1];
  c.qx=v[k+Q];c.qz=v[k+Q+1];
 }
 advance(dt,viscosity){
  this.count=0;
  const v=this.data,end=this.end,t=dt/CELL;
  this.ratio=t;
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
    // Average the two depths *above the common sill*. The water below
    // a vertical step cannot carry horizontal momentum across that step.
    const h=b>.0003&&dy<b&&dy> -d ? .5*(b+d-abs(b-d-dy)) : 0;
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
  // The pressure solve below already diffuses compression by theta*C²
  // to first order, where C is gravity wave travel in cells per step.
  // Keep total diffusion proportional to C up to C=0.6. Beyond that
  // the pressure solve supplies all of the damping.
  for(let k=row;k<end;k+=row){
   if(v[k+D]<=.0003)continue;
   for(let a=0;a<2;a++){
    const h=v[k+H+a];
    if(!h)continue;
    const i=v[k+a],b=1-a,u=v[k+U+a];
    const transverse=.25*(v[k+U+b]+v[i+U+b]+v[v[k+b+2]+U+b]+v[v[i+b+2]+U+b]);
    const nu=.5*(v[k+M]+v[i+M])*CELL/t;
    const drag=.5*(v[k+R]+v[i+R])+(3*nu/h+.004*sqrt(u*u+transverse*transverse))/h;
    const wave=t*sqrt(9.81*h);
    const bulk=max(0,.30*wave-theta*wave*wave);
    v[k+T+a]=t*((v[k+Q+a]+v[k+T+a])*exp(-dt*drag)+bulk*(v[k+B]-v[i+B]));
   }
  }
 }
 // Stage a single signed transfer, in column metres. Interior pressure
 // acts on the connected water. A free edge instead has a fixed exterior
 // head and the outgoing characteristic. A dry step has no pressure link.
 propose(k,f,c,b,sill,head,dynamic,gradient,kick){
  const v=this.data,a=offset[f],i=v[k+a],t=this.ratio;
  const left=max(0,c.head-sill),right=max(0,head-sill);
  if(!left&&!right)return;
  const h=dynamic?v[k+H+a]:0;
  // Bound the stencil reach for the fixed iteration budget in deep water.
  // Keep the existing 12 mm regularisation of the thin-film signal
  // speed. It provides no head, momentum or additional water.
  const rate=h?min(maxTravel**2,9.81*t*t*h):min(maxTravel,t*sqrt(9.81*max(.012,left,right)));
  const flux=(dynamic?v[k+T+a]:0)+rate*gradient+kick;
  const blocked=dynamic&&(c.spans||b.spans)?obstructed(c.spans,b.spans,sill,flux>0?c.head:head):0;
  // Midpoint pressure does work against the mean of the old and new
  // heads. Below that weight, even a standing wave can gain energy.
  // Beyond one cell per step put more weight on the new level.
  const coefficient=h?max(theta*rate,rate-.5):(!b&&left&&!c.lee ? theta*rate : 0);
  const conductance=coefficient*(1-blocked);
  if(coefficient){
   const flow=flux*(1-blocked);
   v[k+F]-=flow;v[k+A]+=conductance;
   if(i){v[k+K+a]=conductance;v[i+F]+=flow;v[i+A]+=conductance;}
  }
  const r=this.faces,n=this.count;
  r[n+SOURCE]=k;r[n+SIDE]=f;r[n+LEFT]=left;r[n+RIGHT]=right;
  r[n+FLUX]=flux;r[n+RESPONSE]=coefficient;r[n+BLOCK]=blocked;r[n+INERTIAL]=dynamic;
  this.count+=width;
 }
 solve(){
  const v=this.data,end=this.end;
  // For a change p in water level the face transfers F + K*(pL-pR).
  // Balance each column against the same flux on its neighbour. Damped
  // Jacobi is independent of insertion order. Each sweep reads one buffer
  // and writes the other. The final transfer stays paired even with an
  // approximate pressure, when the donor limit binds, or over a dry lip.
  for(let pass=0;pass<6;pass++){
   const read=P+(pass&1),write=P+1-(pass&1);
   for(let k=row;k<end;k+=row){
    if(v[k+A]===1)continue;
    const w=v[k+W],s=v[k+S];
    const q=v[k+K]*v[v[k+E]+read]+v[k+K+1]*v[v[k+N]+read]+
     v[w+K]*v[w+read]+v[s+K+1]*v[s+read];
    v[k+write]=.8*(v[k+F]+q)/v[k+A]+.2*v[k+read];
   }
  }
  const r=this.faces;
  for(let n=0;n<this.count;n+=width){
   const k=r[n+SOURCE],f=r[n+SIDE],i=v[k+offset[f]],left=r[n+LEFT],right=r[n+RIGHT];
   const flux=max(-right,min(left,r[n+FLUX]+r[n+RESPONSE]*(v[k+P]-v[i+P])));
   // The pressure correction may reverse a current. Check the screen
   // against the waterline on the side that actually supplies the flow.
   let blocked=r[n+BLOCK];
   if(r[n+INERTIAL]&&(flux>0)!==(r[n+FLUX]>0)){
    const links=this.slots[k/row],c=links.column,b=links[f];
    if(c.spans||b.spans)blocked=obstructed(c.spans,b.spans,max(c.bed,b.bed),flux>0?c.head:b.head);
   }
   const reaction=flux*blocked,sent=flux-reaction;
   r[n+BLOCK]=reaction;
   r[n+FLUX]=sent;
   if(sent>0)v[k+OUT]+=sent/left;
   else if(i&&sent<0)v[i+OUT]-=sent/right;
  }
 }
 // Share a Courant budget among all outlets of each donor. Count only
 // water that can reach each outlet. A one-way current can use the whole
 // allowance and opposing faces cannot double spend it.
 apply(pool,dt,runoff,exchanged){
  const v=this.data,r=this.faces;
  for(let n=0;n<this.count;n+=width){
   const k=r[n+SOURCE],f=r[n+SIDE],links=this.slots[k/row],c=links.column,b=links[f];
   let flux=r[n+FLUX];
   const out=v[(flux>0?k:v[k+offset[f]])+OUT];
   if(out>maxOut)flux*=maxOut/out;
   if(r[n+INERTIAL]){
    const discharge=abs(flux)<1e-12?0:flux*CELL/dt;
    if(f===0)c.qx=discharge;else c.qz=discharge;
    if(r[n+BLOCK]){
     const impulse=r[n+BLOCK]*AREA*1000*CELL/dt;
     if(f===0)pool.bedImpulse.x+=impulse;else pool.bedImpulse.z+=impulse;
    }
   }
   if(abs(flux)<1e-12||!b&&c.lee&&flux<0)continue;
   exchanged=pool.transfer(dt,runoff,exchanged,c,b,f,flux);
  }
  return exchanged;
 }
}
