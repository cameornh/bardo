import {DX,DT,CAPACITY,SEDIMENT_UNITS,clamp,smooth} from './model.js';

// CPU mirror of the two GPU passes. One signed transfer per face avoids
// double counting at wet/dry boundaries, when a heap moves, and during edits.
const N=DT/DX;
function face(f,k,l,axis){
 const {soil:s,water:w,flux:q,edit:e,solid}=f;
 const a=s[k]+e[k>>2],b=s[l]+e[l>>2],d=a+solid[k>>2],g=b+solid[l>>2];
 const h=w[k],v=w[l],delta=(d+h)-(g+v);
 const depth=clamp(Math.max(d+h,g+v)-Math.max(d,g),0,.64);
 // Dampen two-cell chatter at steep fronts with a compact velocity stencil.
 const c=k+axis+1,stride=4*f.nx;
 const mean=.25*(w[(k%stride?c-4:c)]+w[k%stride<stride-4?c+4:c]+
  w[k>=stride?c-stride:c]+w[k<w.length-stride?c+stride:c]);
 const old=w[c]+.085*(mean-w[c]);
 const flow=old*(depth/(depth+.00043))+9.81*N*depth*delta;
 const limit=Math.min(depth,(flow>0?h:v))*.245/N;
 q[k+axis]=clamp(flow,-limit,limit);
 const m=(s[k+1]+s[l+1])/(2*CAPACITY);
 const yieldSlope=.59+.77*smooth(.1,.72,m)-.91*smooth(.82,1,m);
 const slope=a-b;
 q[k+axis+2]=Math.sign(slope)*Math.max(0,Math.abs(slope)-DX*yieldSlope)*.115;
}
function transfer(f,k,l,flow){
 const {water:w}=f;
 const source=flow>0?k:l;
 return flow*w[source+3]/Math.max(w[source],.000001);
}
export function cpuStep(f,{rocks=[],sea=null,drain=1,press=null}={}){
 const {nx,nz,water:w,soil:s,flux:q,edit:e,history:hist}=f;
 const solid=f.solid??=new Float32Array(nx*nz);
 const sw=f.nextWater??=new Float32Array(w.length),ss=f.nextSoil??=new Float32Array(s.length);
 solid.fill(0);
 for(const r of rocks){
  const x=r.x/DX+nx/2-.5,z=r.z/DX+nz/2-.5,span=r.r/DX;
  for(let j=Math.max(0,Math.floor(z-span));j<=Math.min(nz-1,z+span);j++)
   for(let i=Math.max(0,Math.floor(x-span));i<=Math.min(nx-1,x+span);i++){
    const h=1-((i-x)**2+(j-z)**2)/(span*span);
    solid[j*nx+i]=Math.max(solid[j*nx+i],r.r*1.55*clamp(h*2));
   }
 }
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const k=4*(j*nx+i);
  if(i+1<nx)face(f,k,k+4,0);else q[k]=q[k+2]=0;
  if(j+1<nz)face(f,k,k+nx*4,1);else q[k+1]=q[k+3]=0;
 }
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const k=4*(j*nx+i),l=i?k-4:k,u=j?k-4*nx:k,r=i+1<nx?k+4:k,b=j+1<nz?k+nx*4:k;
  const L=i?q[l]:0,U=j?q[u+1]:0,R=q[k],B=q[k+1];
  const h=w[k],net=N*(L+U-R-B);
  let bed=s[k]+e[k>>2]+(i?q[l+2]:0)+(j?q[u+3]:0)-q[k+2]-q[k+3];
  let dep=Math.max(0,h+net);
  let load=Math.max(0,w[k+3]+N*(transfer(f,l,k,L)+transfer(f,u,k,U)-transfer(f,k,r,R)-transfer(f,k,b,B)));
  const exchange=sea!==null&&j<8?(Math.max(0,sea-bed)-dep)*(.24*(1-j/8)):0;
  dep+=exchange;
  // Drain above a fixed water table. Saturation and a compressed surface
  // limit infiltration. The missing water is booked to a deep reservoir.
  const permeability=1-clamp(hist[k]*18);
  const infil=Math.min(dep,Math.max(0,CAPACITY-s[k+1])*.006*drain*permeability);
  dep-=infil;
  const seep=.000008*smooth(-.08,.13,bed+dep)*smooth(.42,1,s[k+1]/CAPACITY)*permeability;
  const loss=Math.min(s[k+1]+infil,(seep+(dep<.0002 ? 0.0000012:0))*drain);
  const pore=s[k+1]+infil-loss;
  const speed=.5*Math.sqrt((L+R)**2+(U+B)**2)/Math.max(.002,h);
  const capacity=dep*.012*clamp((speed-.34)*1.6)**2;
  const desired=dep<.0006?-load:(capacity-load)*(capacity>load ? 0.019:.038);
  const pickup=Math.max(-Math.floor(load*SEDIMENT_UNITS),Math.round(desired*SEDIMENT_UNITS))/SEDIMENT_UNITS;
  const incoming=Math.max(0,L)+Math.max(0,U)+Math.max(0,-R)+Math.max(0,-B);
  const foamIn=Math.max(0,L)*s[l+2]+Math.max(0,U)*s[u+2]+Math.max(0,-R)*s[r+2]+Math.max(0,-B)*s[b+2];
  const old=s[k+2],carry=(old*Math.max(0,h+net-N*incoming)+N*foamIn)/Math.max(.00001,h+net);
  const foam=dep>.0006?carry:old;
  const front=(1-smooth(.008,.086,h))*smooth(.0002,.003,net);
  const agitation=smooth(.003,.019,net)*smooth(.03,.16,h);
  const impact=smooth(.2,.88,speed)*clamp((Math.abs(R-L)+Math.abs(B-U))/Math.max(.01,h));
  const source=clamp(.78*front+.20*agitation+.11*impact);
  sw[k]=dep;sw[k+1]=R;sw[k+2]=B;sw[k+3]=load+pickup;
  const loadDepth=solid[k>>2];
  let pressure=.021*loadDepth;
  if(press){
   const dx=(i+.5-nx/2)*DX-press.x,dz=(j+.5-nz/2)*DX-press.z;
   pressure+=.022*clamp(1-(dx*dx+dz*dz)/(press.r*press.r));
  }
  const pack=hist[k]+.038*Math.max(0,pressure-hist[k])-hist[k]*clamp(18*(Math.abs(e[k>>2])+Math.abs(pickup)));
  const edge=(1-smooth(.0001,.004,dep))*old*clamp(-net*350);
  hist[k+1]=Math.max(edge,hist[k+1]*(1-.015*smooth(.001,.025,dep)-.00008)*clamp(1-Math.abs(e[k>>2])*20));
  hist[k+2]+=exchange;hist[k+3]+=loss;
  ss[k]=bed-pickup+(hist[k]-pack);hist[k]=pack;ss[k+1]=pore;
  ss[k+2]=clamp(foam*(dep>.0006 ? 0.993:.984)+source*(1-foam));
  ss[k+3]=Math.max(smooth(.0004,.006,dep),s[k+3]*.997);
 }
 f.nextWater=w;f.nextSoil=s;f.water=sw;f.soil=ss;
 e.fill(0);f.dirty=false;
}
