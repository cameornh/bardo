// World metres, seconds, and equivalent thicknesses of water and dry sand.
// Grid rows increase inland (+Z). A face belongs to its west or seaward cell.
export const DX=.04, DT=.01, CAPACITY=.024;
// A change of 2^-24 m is exactly representable on the sub-metre beach.
// Debit and credit identical increments even when suspended load is tiny.
export const SEDIMENT_UNITS=2**24;
export const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
export const mix=(a,b,f)=>a+(b-a)*f;
export function smooth(a,b,v){const t=clamp((v-a)/(b-a));return t*t*(3-2*t);}
export function random(seed=217){
 return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
export function field(nx=320,nz=240){
 const n=nx*nz,rgba=()=>new Float32Array(n*4);
 // Layers = deeper pore water, compressed foam and surface heading X/Z.
 // Soil = bed, pore water, foam, sheen. Water = depth, east and inland
 // discharges, suspended solids. History = compaction, wash line, net
 // offshore exchange, drainage + evaporation. Compaction lowers the bed
 // without exporting any grains.
 return {nx,nz,w:nx*DX,d:nz*DX,soil:rgba(),water:rgba(),history:rgba(),layers:rgba(),barrier:new Float32Array(n),entrained:new Float32Array(n),flux:rgba(),impact:rgba(),diagonal:new Float32Array(2*n),moisture:new Float32Array(n),edit:new Float32Array(n)};
}
export const px=(f,i)=>(i+.5-f.nx/2)*DX;
export const pz=(f,j)=>(j+.5-f.nz/2)*DX;
export function sample(f,data,x,z,channel=0){
 const u=clamp(x/DX+f.nx/2-.5,0,f.nx-1.0001),v=clamp(z/DX+f.nz/2-.5,0,f.nz-1.0001);
 const i=u|0,j=v|0,k=4*(i+j*f.nx)+channel,l=k+4*f.nx;
 return mix(mix(data[k],data[k+4],u-i),mix(data[l],data[l+4],u-i),v-j);
}
export const strand=x=>.25*Math.sin(1.63*x+.7)+.1*Math.sin(3.7*x)+.04*Math.cos(x*8.1)+.04*Math.sin(13*x);
// Nonperiodic, smooth swash contours. The grain sorting bands and relief
// share the same meandering shore but have different run-up histories.
function terrainNoise(x,z){
 const i=Math.floor(x),j=Math.floor(z),u=smooth(0,1,x-i),v=smooth(0,1,z-j);
 const point=(a,b)=>{
  let q=Math.imul(a,374761393)+Math.imul(b,668265263);
  q=Math.imul(q^(q>>>13),1274126177);
  return ((q^(q>>>16))>>>0)/4294967296-.5;
 };
 return mix(mix(point(i,j),point(i+1,j),u),mix(point(i,j+1),point(i+1,j+1),u),v);
}
export function profile(x,z){
 const r=z-strand(x)*.65;
 const wind=terrainNoise(x*.94,z*.72),ripples=terrainNoise(x*2.36,r*6+wind*2.8);
 return .093*r+.015*Math.sin(x*2+z*2.7)+.008*Math.cos(5*z-2.3*x)+.004*Math.cos(x*8+z*11)
  +.013*Math.cos(4*r+.8*Math.sin(x*3))+(.022*wind+.009*ripples+.003*terrainNoise(x*3,r*11+2*ripples))*smooth(1.32,2.42,z);
}
export function makeRocks(){
 return [[-1.48,.12,.53],[1.38,-.66,.425],[.7,1.33,.225],[-3.69,-.87,.34],[2.92,.34,.27]].map(([x,z,r],id)=>
  ({id,x,z,r,vx:0,vz:0,rotation:[0,0,0,1],coats:[],load:0,wet:0}));
}
export function seed(f){
 const rng=random(),{nx,nz,soil,water}=f;
 for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){
  const k=4*(i+j*nx),x=px(f,i),z=pz(f,j),bed=profile(x,z),r=z-strand(x);
  const front=.52+.2*Math.sin(2.9*x+1.2)+.12*Math.cos(5*x)-.1*Math.sin(8*x);
  const h=Math.max(0, (.048+.033*Math.cos(2.1*z+.3*x)-.044*Math.cos(1.22*z-1.15)+.011*Math.sin(4*x+z))-bed);
  const oldWash=1-smooth(1.37,1.94,r+.12*Math.sin(4*x+z*2)+rng()*.05);
  // Prior run-up changes moisture. New mineral sorting comes only from
  // moving water and grains, never a pre-painted dark contour.
  const wet=1-smooth(.73,1.34,r+.17*Math.cos(x*3)+.06*Math.cos(z*6+x*7)+rng()*.035);
  const film=1-smooth(.58,.64,r+.08*Math.cos(x*6-z)+rng()*.04);
  soil[k]=bed;
  soil[k+1]=CAPACITY*clamp(.07+.22*oldWash+.31*wet+.17*film+.085*rng()+.17*terrainNoise(x*1.24,z*1.72)+.34*smooth(0,.025,h));
  soil[k+2]=clamp((1-smooth(.06,.153,h))*smooth(0,.02,h)*.81+
   (.14+rng()*.2)*Math.exp(-8*(r-front)**2));
  soil[k+3]=Math.max(film,smooth(0,.009,h));
  water[k]=h;water[k+2]=h*.24;
 }
 return f;
}

// Integrate a clipped hemisphere in every intersected cell. Normalize to the
// requested inventory, even at an edge. Subdivide footprints smaller than a palm.
export function stamp(f,x,z,r,volume,liquid=0){
 const {nx,nz,edit}=f,u=x/DX+nx/2,v=z/DX+nz/2,s=r/DX;
 const a=Math.max(0,Math.floor(u-s)),b=Math.min(nx,Math.ceil(u+s));
 const c=Math.max(0,Math.floor(v-s)),d=Math.min(nz,Math.ceil(v+s));
 const n=Math.max(2,Math.ceil(9/s)),weights=[],rr=s*s;
 let total=0;
 for(let j=c;j<d;j++)for(let i=a;i<b;i++){
  let w=0;
  for(let q=0;q<n;q++)for(let p=0;p<n;p++){
   const xx=i+(p+.5)/n-u,zz=j+(q+.5)/n-v;
   w+=Math.sqrt(Math.max(0,rr-xx*xx-zz*zz));
  }
  if(w>0){weights.push(i+nx*j,w);total+=w;}
 }
 if(!total)return 0;
 const k=volume/(DX*DX*total);
 for(let i=0;i<weights.length;i+=2){
  edit[weights[i]]+=weights[i+1]*k;
  if(liquid)f.moisture[weights[i]]+=liquid*weights[i+1]/(DX*DX*total);
 }
 if(liquid)f.moistureDirty=true;
 f.dirty=true;return volume;
}
export function scoop(f,x,z,r){
 return -stamp(f,x,z,r,-2*Math.PI*r**3/3);
}
export function seaLevel(t,amplitude,pulse=-100){
 return amplitude*(.77*Math.sin(1.18*t)+.26*Math.sin(1.83*t+.9)+.17*Math.sin(2.66*t+2))+
  .23*Math.exp(-((t-pulse-.68)**2)/.19);
}
export function budget(f){
 let sand=0,free=0,pore=0,silt=0,exchange=0,loss=0;
 for(let k=0;k<f.soil.length;k+=4){
  sand+=f.soil[k]+f.history[k];pore+=f.soil[k+1]+f.layers[k];free+=f.water[k];silt+=f.water[k+3];
  exchange+=f.history[k+2];loss+=f.history[k+3];
 }
 const a=DX*DX;
 return {solids:(sand+silt)*a,liquid:(free+pore)*a,free:free*a,pore:pore*a,silt:silt*a,
  exchange:exchange*a,loss:loss*a};
}
