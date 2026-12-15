import {DX,DT,CAPACITY,SEDIMENT_UNITS,clamp,smooth} from './model.js';

// CPU mirror of the two GPU passes. One signed transfer per face avoids
// double counting at wet/dry boundaries, when a heap moves, and during edits.
const N=DT/DX;
function freeDepth(f,k){return Math.max(0,f.water[k]+f.impact[k+3]);}
function face(f,k,l,axis){
 const {soil:s,water:w,flux:q,edit:e,solid}=f;
 const a=s[k]+e[k>>2],b=s[l]+e[l>>2],d=a+solid[k>>2],g=b+solid[l>>2];
 const h=freeDepth(f,k),v=freeDepth(f,l),delta=(d+h)-(g+v);
 const depth=clamp(Math.max(d+h,g+v)-Math.max(d,g),0,.64);
 // Dampen two-cell chatter at steep fronts with a compact velocity stencil.
 const c=k+axis+1,stride=4*f.nx;
 const mean=.25*(w[(k%stride?c-4:c)]+w[k%stride<stride-4?c+4:c]+
  w[k>=stride?c-stride:c]+w[k<w.length-stride?c+stride:c]);
 const old=w[c]+.085*(mean-w[c]);
 const kick=f.impact;
 const impulse=.5*(kick[k+axis]+kick[l+axis])+kick[k+2]-kick[l+2];
 const flow=(old+impulse)*(depth/(depth+.00043))+9.81*N*depth*delta;
 const limit=Math.min(depth,(flow>0?h:v))*.245/N;
 q[k+axis]=clamp(flow,-limit,limit);
 const m=(s[k+1]+s[l+1])/(2*CAPACITY);
 const yieldSlope=.59+.77*smooth(.1,.72,m)-.91*smooth(.82,1,m);
 const slope=a-b;
 q[k+axis+2]=Math.sign(slope)*Math.max(0,Math.abs(slope)-DX*yieldSlope)*.088;
}
// Diagonal edges use their real run and half the axial diffusivity.
function diagonal(f,k,l){
 const {soil:s,edit:e}=f;
 const m=(s[k+1]+s[l+1])/(2*CAPACITY);
 const yieldSlope=.59+.77*smooth(.1,.72,m)-.91*smooth(.82,1,m);
 const slope=s[k]+e[k>>2]-(s[l]+e[l>>2]);
 return Math.sign(slope)*Math.max(0,Math.abs(slope)-Math.SQRT2*DX*yieldSlope)*.044;
}
function transfer(f,k,l,flow){
 const {water:w}=f;
 const source=flow>0?k:l;
 return flow*w[source+3]/Math.max(freeDepth(f,source),.000001);
}
export function cpuStep(f,{rocks=[],sea=null,drain=1,press=null}={}){
 const {nx,nz,water:w,soil:s,flux:q,edit:e,diagonal:d,history:hist}=f;
 const solid=f.solid??=new Float32Array(nx*nz);
 const sw=f.nextWater??=new Float32Array(w.length),ss=f.nextSoil??=new Float32Array(s.length);
 const near=f.near??=new Float32Array(nx*nz);
 solid.set(f.barrier);near.fill(0);
 const layers=f.layers,sl=f.nextLayers??=new Float32Array(w.length);
 for(const r of rocks){
  const x=r.x/DX+nx/2-.5,z=r.z/DX+nz/2-.5,radius=(r.hydraulicRadius??r.r)/DX,span=1.24*radius;
  if(radius<=0)continue;
  for(let j=Math.max(0,Math.floor(z-span));j<=Math.min(nz-1,z+span);j++)
   for(let i=Math.max(0,Math.floor(x-span));i<=Math.min(nx-1,x+span);i++){
    const d2=((i-x)**2+(j-z)**2)/(radius*radius);
    const h=1-d2/.81;
    near[j*nx+i]=Math.max(near[j*nx+i],1-smooth(.81,1.52,d2));
    solid[j*nx+i]=Math.max(solid[j*nx+i],radius*DX*1.55*clamp(h*2));
   }
 }
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const k=4*(j*nx+i);
  d[k/2]=j+1<nz&&i+1<nx?diagonal(f,k,k+4*nx+4):0;
  d[k/2+1]=j+1<nz&&i?diagonal(f,k,k+4*nx-4):0;
  if(i+1<nx)face(f,k,k+4,0);else q[k]=q[k+2]=0;
  if(j+1<nz)face(f,k,k+nx*4,1);else q[k+1]=q[k+3]=0;
 }
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const k=4*(j*nx+i),l=i?k-4:k,u=j?k-4*nx:k,r=i+1<nx?k+4:k,b=j+1<nz?k+nx*4:k;
  const L=i?q[l]:0,U=j?q[u+1]:0,R=q[k],B=q[k+1];
  const h=freeDepth(f,k),net=N*(L+U-R-B);
  let bed=s[k]+e[k>>2]+(i?q[l+2]:0)+(j?q[u+3]:0)-q[k+2]-q[k+3];
  bed+=(j&&i?d[u/2-2]:0)+(j&&i+1<nx?d[u/2+3]:0)-d[k/2]-d[k/2+1];
  let dep=Math.max(0,h+net);
  let load=Math.max(0,w[k+3]+f.entrained[k>>2]+N*(transfer(f,l,k,L)+transfer(f,u,k,U)-transfer(f,k,r,R)-transfer(f,k,b,B)));
  const exchange=sea!==null&&j<8?(Math.max(0,sea-bed)-dep)*(.24*(1-j/8)):0;
  dep+=exchange;
  // Drain above a fixed water table. Saturation and a compressed surface
  // limit infiltration. The missing water is booked to a deep reservoir.
  const held=Math.max(0,s[k+1]+f.moisture[k>>2]);
  const buried=f.moisture[k>>2]>0?Math.min(held,s[k+1]*clamp(Math.max(0,e[k>>2])*.30/CAPACITY)):0;
  let stored=Math.min(CAPACITY,held-buried),deep=layers[k]+held-stored;
  const wick=Math.min(deep,(CAPACITY-stored)*.003);
  stored+=wick;deep-=wick;
  const percolation=Math.min(deep,.000009*drain);
  sl[k]=deep-percolation;
  const permeability=1-clamp(hist[k]*18);
  const infil=Math.min(dep,Math.max(0,CAPACITY-stored)*.006*drain*permeability);
  dep-=infil;
  const seep=.000008*smooth(-.08,.13,bed+dep)*smooth(.42,1,stored/CAPACITY)*permeability;
  const loss=Math.min(stored+infil,(seep+(dep<.0002 ? 0.0000012:0))*drain);
  const pore=stored+infil-loss;
  const speed=.5*Math.sqrt((L+R)**2+(U+B)**2)/Math.max(.002,h);
  const capacity=dep*.012*clamp((speed-.34)*1.6)**2;
  const desired=dep<.0006?-load:(capacity-load)*(capacity>load ? 0.019:.038);
  const pickup=Math.max(-Math.floor(load*SEDIMENT_UNITS),Math.round(desired*SEDIMENT_UNITS))/SEDIMENT_UNITS;
  const incoming=Math.max(0,L)+Math.max(0,U)+Math.max(0,-R)+Math.max(0,-B);
  const foamIn=Math.max(0,L)*s[l+2]+Math.max(0,U)*s[u+2]+Math.max(0,-R)*s[r+2]+Math.max(0,-B)*s[b+2];
  const old=s[k+2],carry=(old*Math.max(0,h+net-N*incoming)+N*foamIn)/Math.max(.00001,h+net);
  const foam=dep>.0006?carry:old;
  // Two fronts striking each other can have zero net velocity but
  // entrain more air than either front alone. Use signed face arrivals.
  const meeting=Math.max(0,Math.min(L,-R))+Math.max(0,Math.min(U,-B));
  const collision=smooth(.01,.26,meeting/Math.max(.004,h));
  const vx=.5*(L+R)/Math.max(.003,h),vz=.5*(U+B)/Math.max(.003,h),den=Math.max(.18,Math.hypot(vx,vz));
  const hx=vx/den,hz=vz/den;
  for(let c=1;c<4;c++){
   sl[k+c]=(Math.max(0,h+net-N*incoming)*layers[k+c]+N*(Math.max(0,L)*layers[l+c]+
    Math.max(0,U)*layers[u+c]+Math.max(0,-R)*layers[r+c]+Math.max(0,-B)*layers[b+c]))/Math.max(.00001,h+net);
  }
  const folding=smooth(.06,.58,Math.hypot(sl[k+2],sl[k+3])-sl[k+2]*hx-sl[k+3]*hz);
  const compress=smooth(.012,.16,net/Math.max(.003,h))*smooth(.11,.55,foam);
  const joining=Math.max(collision,compress*folding);
  const ridge=Math.max(layers[k+1]*.967,sl[k+1]*.989);
  sl[k+1]=clamp(ridge+joining*(1-ridge)*.83)*smooth(.0001,.0012,dep);
  sl[k+2]=(sl[k+2]*.78+.22*hx)*clamp(foam+.35);
  sl[k+3]=(sl[k+3]*.78+.22*hz)*clamp(foam+.35);
  const wall=near[k>>2],splash=smooth(.0002,.008,f.impact[k+2]);
  const front=(1-smooth(.004,.048,h))*smooth(.00004,.0012,net);
  const agitation=smooth(.003,.019,net)*smooth(.03,.16,h);
  const impact=smooth(.2,.88,speed)*clamp((Math.abs(R-L)+Math.abs(B-U))/Math.max(.01,h));
  const source=clamp(.88*front+.14*agitation+.065*impact+.42*joining+.17*wall*smooth(.065,.57,speed)+.8*splash);
  sw[k]=dep;sw[k+1]=R;sw[k+2]=B;sw[k+3]=load+pickup;
  const loadDepth=solid[k>>2];
  let pressure=.021*loadDepth;
  if(press){
   const dx=(i+.5-nx/2)*DX-press.x,dz=(j+.5-nz/2)*DX-press.z;
   pressure+=.022*clamp(1-(dx*dx+dz*dz)/(press.r*press.r));
  }
  const pack=hist[k]+.038*Math.max(0,pressure-hist[k])-hist[k]*clamp(18*(Math.abs(e[k>>2])+Math.abs(pickup)));
  const retreat=clamp(-net*1700)*(1-smooth(.00015,.003,dep));
  const edge=retreat*clamp(load*5200+old*.14);
  hist[k+1]=Math.max(edge,hist[k+1]*(1-.024*smooth(.001,.018,dep)-.000026)*clamp(1-Math.abs(e[k>>2])*20));
  hist[k+2]+=exchange;hist[k+3]+=loss+percolation;
  ss[k]=bed-pickup+(hist[k]-pack);hist[k]=pack;ss[k+1]=pore;
  ss[k+2]=clamp(foam*(dep>.0006 ? 0.990:.967)+source*(1-foam));
  ss[k+3]=Math.max(smooth(.0004,.006,dep),s[k+3]*.997);
 }
 f.nextLayers=layers;f.layers=sl;
 f.nextWater=w;f.nextSoil=s;f.water=sw;f.soil=ss;
 e.fill(0);f.dirty=false;
 if(f.entrainedDirty){f.entrained.fill(0);f.entrainedDirty=false;}
 if(f.impactDirty){f.impact.fill(0);f.impactDirty=false;}
 if(f.moistureDirty){f.moisture.fill(0);f.moistureDirty=false;}
}
