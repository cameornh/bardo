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
const E=0,N=1,W=2,S=3,D=4,Y=5,Q=6,V=8,H=10,U=12,T=14,M=16,WEIGHT=17,R=18;
// Two positive face conductances, diagonal, net inflow, alternating
// pressure iterates and total requested share of the donor column.
const K=19,A=21,F=22,P=23,OUT=25;
// The pressure step reads one frozen set of heads and loads, including
// arrivals from falls. Integer casts below address slots, never water data.
const BED=26,LEVEL=27,DU=28,DW=29,LOAD=30,FLAGS=31,row=32;
const RESOLVED=1,KICK=2,LIQUID=4,SCREEN=8,PERTURBED=16;
const offset=[E,W,N,S];
// Scratch records for the active faces only, in the original sweep order.
const SOURCE=0,SIDE=1,LEFT=2,RIGHT=3,FLUX=4,RESPONSE=5,BLOCK=6,INERTIAL=7,width=8;
const SCREENED=2;
const theta=.5,maxOut=.6;
// The slowest uniform error contracts by at least .75/A per pass at
// diagonal A. Keep pass count proportional to A above the usual six.
// Four wet faces at the highest rate give A = 1 + 4 * (rate - .5).
// Bound work for exceptional depths and long timesteps.
const basePasses=6,passesPerDiagonal=.8,maxPasses=96;
const maxRate=.5+(maxPasses/passesPerDiagonal-1)/4;
const maxTravel=sqrt(maxRate);

function relax(v,k,read){
 const w=v[k+W]|0,s=v[k+S]|0;
 const q=v[k+K]*v[(v[k+E]|0)+read]+v[k+K+1]*v[(v[k+N]|0)+read]+
  v[w+K]*v[w+read]+v[s+K+1]*v[s+read];
 const p=v[k+read];
 return p+v[k+WEIGHT]*(v[k+F]+q-v[k+A]*p);
}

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
  v[k+BED]=c.bed;v[k+LEVEL]=c.datum;
  v[k+DU]=c.du;v[k+DW]=c.dw;v[k+LOAD]=c.pressure||0;
  v[k+FLAGS]=(c.finite||c.isolated?RESOLVED:0)|(c.du||c.dw?KICK:0)|
   (c.fluid?LIQUID:0)|(c.spans?SCREEN:0)|(c.diff||c.pressure?PERTURBED:0);
 }
 // The packed grid already knows which positive faces we own. Only
 // moving or perturbed columns at an open edge need the full boundary
 // walk in map order. A quiet column can still receive from a neighbour.
 tryInterior(c,k){
  const v=this.data,e=v[k+E]|0,n=v[k+N]|0,d=v[k+D];
  c.tx=v[k+T];c.tz=v[k+T+1];
  c.qx=v[k+Q];c.qz=v[k+Q+1];
  const active=(v[k+FLAGS]&(RESOLVED|KICK|PERTURBED))||c.tx||c.tz||c.qx||c.qz;
  if(active&&(!e||!n||!v[k+W]||!v[k+S]))return false;
  if(e&&(d||v[e+D]))this.propose(k,0);
  if(n&&(d||v[n+D]))this.propose(k,2);
  return true;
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
   const e=v[k+E]|0,n=v[k+N]|0,w=v[k+W]|0,s=v[k+S]|0;
   const strain=strainRate(v[e+V]-v[w+V],0,v[n+V+1]-v[s+V+1],0,0,v[e+V+1]-v[w+V+1]+v[n+V]-v[s+V]);
   v[k+M]=min(.1,(viscosity+eddyViscosity(CELL,strain*.5/CELL))*t/CELL);
   // No shared water when the higher bed is above the lower waterline.
   for(let a=0;a<2;a++){
    const i=v[k+a]|0,b=v[i+D],dy=v[i+Y]-y;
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
   for(let a=0;a<2;a++){
    const h=v[k+H+a];
    if(!h)continue;
    const b=1-a;
    const i=v[k+a]|0,j=v[k+b]|0,p=v[k+a+2]|0,s=v[k+b+2]|0;
    const u=v[k+U+a],q=v[k+Q+a],m=.5*(v[k+M]+v[i+M]);
    let increment=0;
    if(v[i+H+a]){
     const transfer=flux(.5*(q+v[i+Q+a]),.5*(h+v[i+H+a]),u,v[i+U+a],
      v[p+U+a],v[(v[i+a]|0)+U+a],v[i+M],t);
     increment-=transfer;v[i+T+a]+=transfer;
    }else increment-=q*m;
    if(v[j+H+a]&&v[k+H+b]&&v[i+H+b]){
     const corner=.5*m+.25*(v[j+M]+v[(v[j+a]|0)+M]);
     const transfer=flux(.5*(v[k+Q+b]+v[i+Q+b]),.5*(h+v[j+H+a]),u,v[j+U+a],
      v[s+U+a],v[(v[j+b]|0)+U+a],corner,t);
     increment-=transfer;v[j+T+a]+=transfer;
    }else increment-=q*m;
    // Stationary wall shear acts on both sides of the dual cell.
    if(!v[p+H+a])increment-=q*m;
    if(!v[s+H+a]||!v[s+H+b]||!v[v[s+a]+H+b])increment-=q*m;
    v[k+T+a]+=increment;
   }
  }
  // Apply bed drag before the shared pressure update.
  for(let k=row;k<end;k+=row){
   if(v[k+D]<=.0003)continue;
   for(let a=0;a<2;a++){
    const h=v[k+H+a];
    if(!h)continue;
    const i=v[k+a]|0,b=1-a,u=v[k+U+a];
    const transverse=.25*(v[k+U+b]+v[i+U+b]+v[(v[k+b+2]|0)+U+b]+v[(v[i+b+2]|0)+U+b]);
    const nu=.5*(v[k+M]+v[i+M])*CELL/t;
    const drag=.5*(v[k+R]+v[i+R])+(3*nu/h+.004*sqrt(u*u+transverse*transverse))/h;
    v[k+T+a]=t*(v[k+Q+a]+v[k+T+a])*exp(-dt*drag);
   }
  }
 }
 // Stage a single signed transfer, in column metres. Interior pressure
 // acts on the connected water. A free edge instead has a fixed exterior
 // head and the outgoing characteristic. A dry step has no pressure link.
 propose(k,f,outside){
  const v=this.data,a=offset[f],i=v[k+a]|0,t=this.ratio;
  const flags=v[k+FLAGS]|v[i+FLAGS],moving=v[k+T]||v[k+T+1]||v[k+Q]||v[k+Q+1];
  if(!(flags&(RESOLVED|KICK|PERTURBED))&&!moving)return;
  const bed=i?v[i+BED]:outside.bed,level=i?v[i+LEVEL]:outside.level;
  const head=i?v[i+Y]:bed+max(0,level-bed),sill=max(bed,v[k+BED]);
  const left=max(0,v[k+Y]-sill),right=max(0,head-sill);
  if(!left&&!right)return;
  const finite=flags&RESOLVED;
  const dynamic=i&&(finite||(flags&(KICK|LIQUID))||moving);
  // Subtract native flow only on the open sea. External loads change
  // head, never volume. A neighbouring impact enters this face once.
  const from=finite?left:left-max(0,v[k+LEVEL]-sill);
  const to=finite?right:right-max(0,level-sill);
  const gradient=from-to+(v[k+LOAD]-v[i+LOAD]);
  let kick=0;
  if(flags&KICK){
   const d=f<2?DU:DW;
   const velocity=(f%2?-1:1)*(v[k+d]+v[i+d]);
   kick=.5*t*velocity*(velocity>0?left:right);
  }
  const h=dynamic?v[k+H+a]:0;
  // Keep the existing 12 mm regularisation of the thin-film signal
  // speed. It provides no head, momentum or additional water.
  const rate=h?min(maxRate,9.81*t*t*h):min(maxTravel,t*sqrt(9.81*max(.012,left,right)));
  const flux=(dynamic?v[k+T+a]:0)+rate*gradient+kick;
  const screened=dynamic&&(flags&SCREEN);
  const blocked=screened?obstructed(this.slots[k/row].column.spans,this.slots[i/row].column.spans,sill,flux>0?v[k+Y]:head):0;
  // Damp compression using the current predicted level change. Reusing
  // old interior discharges omits the reservoir flux and can brake a
  // steady through-current. C is gravity wave travel in cells per step.
  // Keep the same long-wave damping of .3 C, at least midpoint pressure
  // (.5 C²), and weight the new head more beyond one cell per step.
  const coefficient=h?max(.3*sqrt(rate),theta*rate,rate-.5):(!i&&left&&!this.slots[k/row].column.lee ? theta*rate : 0);
  const conductance=coefficient*(1-blocked);
  if(coefficient){
   const flow=flux*(1-blocked);
   v[k+F]-=flow;v[k+A]+=conductance;
   if(i){v[k+K+a]=conductance;v[i+F]+=flow;v[i+A]+=conductance;}
  }else if(dynamic){
   // Include the predicted spill on each side already above the sill.
   // An airborne sheet cannot pressurise the lower pool before landing.
   const transfer=max(-right,min(left,flux))*(1-blocked);
   if(left)v[k+F]-=transfer;
   if(right)v[i+F]+=transfer;
  }
  const r=this.faces,n=this.count;
  r[n+SOURCE]=k;r[n+SIDE]=f;r[n+LEFT]=left;r[n+RIGHT]=right;
  r[n+FLUX]=flux;r[n+RESPONSE]=coefficient;r[n+BLOCK]=blocked;r[n+INERTIAL]=screened?SCREENED:dynamic?1:0;
  this.count+=width;
 }
 sweep(){
  const v=this.data,end=this.end;
  // For a change p in water level the face transfers F + K*(pL-pR).
  // Balance each column against the same flux on its neighbour. Damped
  // Jacobi is independent of insertion order. Each sweep reads one buffer
  // and writes the other. The final transfer stays paired even with an
  // approximate pressure, when the donor limit binds, or over a dry lip.
  // Neighbour corrections are exactly zero on the first sweep.
  let deep=this.deep,n=0,active=false;
  for(let k=row;k<end;k+=row){
   const diagonal=v[k+A];
   if(diagonal===1)continue;
   // A row with diagonal A has off-diagonal sum at most A-1.
   // A full Jacobi step is fastest for weak coupling. Limit the
   // sign reversal of an alternating error to half its amplitude.
   const weight=v[k+WEIGHT]=min(1/diagonal,1.5/(2*diagonal-1));
   v[k+P+1]=weight*v[k+F];
   if(v[k+F])active=true;
   if(diagonal*passesPerDiagonal>basePasses){
    if(!deep||deep.length<this.slots.length)this.deep=deep=new Int32Array(v.length/row);
    deep[n++]=k;
   }
  }
  // Both buffers start at zero. With no net inflow the solution is exact.
  if(!active)return;
  for(let pass=1;pass<basePasses;pass++){
   const read=P+(pass&1),write=P+1-(pass&1);
   for(let k=row;k<end;k+=row)if(v[k+A]!==1)v[k+write]=relax(v,k,read);
  }
  // Give strongly coupled rows more sweeps, keeping finished
  // neighbours fixed. Publish each pass together so insertion
  // order cannot steer the correction.
  for(let pass=basePasses+1;n;pass++){
   for(let j=0;j<n;j++){
    const k=deep[j];
    v[k+P+1]=relax(v,k,P);
   }
   let next=0;
   for(let j=0;j<n;j++){
    const k=deep[j];
    v[k+P]=v[k+P+1];
    if(pass<v[k+A]*passesPerDiagonal)deep[next++]=k;
   }
   n=next;
  }
 }
 solve(){
  this.sweep();
  const v=this.data,r=this.faces;
  for(let n=0;n<this.count;n+=width){
   const k=r[n+SOURCE]|0,f=r[n+SIDE]|0,i=v[k+offset[f]]|0,left=r[n+LEFT],right=r[n+RIGHT];
   const flux=max(-right,min(left,r[n+FLUX]+r[n+RESPONSE]*(v[k+P]-v[i+P])));
   // The pressure correction may reverse a current. Check the screen
   // against the waterline on the side that actually supplies the flow.
   let blocked=r[n+BLOCK];
   if(r[n+INERTIAL]===SCREENED&&(flux>0)!==(r[n+FLUX]>0)){
    const links=this.slots[(k/row)|0],c=links.column,b=links[f];
    blocked=obstructed(c.spans,b.spans,max(c.bed,b.bed),flux>0?c.head:b.head);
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
   const k=r[n+SOURCE]|0,f=r[n+SIDE]|0,links=this.slots[(k/row)|0],c=links.column,b=links[f];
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
   // Two wet sides above their common sill rule out a free fall.
   if(b&&r[n+LEFT]&&r[n+RIGHT])pool.pair(c,b,f,flux);
   else exchanged=pool.transfer(dt,runoff,exchanged,c,b,f,flux);
  }
  return exchanged;
 }
}
