// Linear active layer. One e-fold of exchange replaces one mobile thickness.
// The balance at each node is incoming hops minus exports. Integrating the
// coefficients of the directional fluxes is equivalent to integrating their
// divergence everywhere, including where no survey has ever been requested.
export const SECTORS=8;
const TAU=2*Math.PI,DEPTH=.085;
const directions=Array.from({length:SECTORS},(_,i)=>[Math.cos(i*TAU/SECTORS),Math.sin(i*TAU/SECTORS)]);
export const direction=i=>directions[i];
export const layerDepth=DEPTH;

// Immutable published states can be shared by many queued ecology ticks.
export function stillBed(){
 return {version:0,dose:0,weights:new Float64Array(SECTORS),losses:[]};
}
export class WindHistory{
 constructor(){
  this.state=stillBed();
  this.pending=this.state.weights.slice();
  this.time=0;this.swept=0;this.travel=0;
 }
 // Remember the flux at the instant an obstacle changes. Earlier deposits
 // decay at the same rate as their neighbours, even across a page edge.
 shelter(site,remaining){
  const {x,z}=site,s=this.state;
  if(s.losses.some(r=>r.x===x&&r.z===z&&r.remaining<=remaining))return;
  this.state={...s,losses:[...s.losses,{x,z,remaining,dose:s.dose+this.swept,weights:this.pending.slice()}]};
 }
 advance(dt,wx,wz,excess,onImpact){
  if(!(dt>0&&excess>0))return false;
  // The transport scale matches WindSand.transfer. Resolve gusts *before*
  // the slow bed update so a reversal never erases a previous interval.
  const dose=Math.min(.16,.0022*excess)*dt/DEPTH;
  const angle=(Math.atan2(wz,wx)/TAU+1)*SECTORS;
  const i=Math.floor(angle),f=angle-i;
  const decay=Math.exp(-dose),gain=-Math.expm1(-dose)*1.35*excess/(4+excess);
  for(let k=0;k<SECTORS;k++)this.pending[k]*=decay;
  this.pending[i%SECTORS]+=gain*(1-f);
  this.pending[(i+1)%SECTORS]+=gain*f;
  this.time+=dt;this.swept+=dose;this.travel+=dose*DEPTH;
  const impact=this.travel>=.035;
  while(this.travel>=.035){
   onImpact(wx,wz);this.travel-=.035;
  }
  if(!impact&&this.time<.5-1e-9&&this.swept<.1)return false;
  const s=this.state;
  this.state={version:s.version+1,dose:s.dose+this.swept,weights:this.pending.slice(),losses:s.losses};
  this.time=0;this.swept=0;
  return true;
 }
}

// A release affects the short wake and one hop beyond it. Combine older
// changes once their transported share is below a micron.
export function responseSites(state,x0,z0,span){
 const nearby=[],settled=new Map();
 for(const r of state.losses){
  if(r.dose>state.dose||r.x<x0-5||r.x>x0+span+5||r.z<z0-5||r.z>z0+span+5)continue;
  if(state.dose-r.dose>13)settled.set(r.x+','+r.z,r);
  else nearby.push(r);
 }
 return {settled,nearby};
}

// The ripple field is a representative periodic fetch. Integrate impacts
// in its *original* coordinates so changing wind does not rotate the bed.
// Distribute each splash over four receivers at both flight lengths.
export function rippleStep(h,n,step,wx,wz,relief=true){
 const next=h.slice(),mask=n-1;
 const tap=(i,j)=>(i&mask)+(j&mask)*n;
 const hops=[];
 for(const [d,part] of [[2,.56],[3,.44]]){
  const x=wx*d,z=wz*d,a=Math.floor(x),b=Math.floor(z),u=x-a,v=z-b;
  for(let j=0;j<2;j++)for(let i=0;i<2;i++){
   const weight=part*(i?u:1-u)*(j?v:1-v);
   if(weight>0)hops.push({x:a+i,z:b+j,weight,long:d===3});
  }
 }
 const cx=.12+.05*wz*wz,cz=.12+.05*wx*wx;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=i+j*n,e=tap(i+1,j),s=tap(i,j+1);
  const slope=(wx*(h[e]-h[tap(i-1,j)])+wz*(h[s]-h[tap(i,j-1)]))/(2*step);
  const incidence=Math.tanh(21*slope);
  const splash=.00105*incidence;
  // A grain kicked from a high shoulder travels farther before hitting
  // the bed again. Split the same load between the two hop lengths.
  // On concave ground short flights dominate, breaking the uniform pitch.
  const curvature=4*h[k]-h[e]-h[tap(i-1,j)]-h[s]-h[tap(i,j-1)];
  const fraction=relief ? .44+.28*Math.tanh(3*curvature/step) : .44;
  const x=cx*(h[k]-h[e]),z=cz*(h[k]-h[s]);
  next[k]-=x+z+splash;next[e]+=x;next[s]+=z;
  for(let l=0;l<hops.length;l++){
   const r=hops[l];
   next[tap(i+r.x,j+r.z)]+=r.weight*splash*(r.long?fraction/.44:(1-fraction)/.56);
  }
 }
 return next;
}
