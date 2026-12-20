// Sparse, world-aligned optical film. A block packages work, not water.
// Its four faces read the *same time level* in neighbouring blocks.
// Every remap carries the old slot as well as the new neighbours.
export const HZ=12, METRES=4, N=32, M=11, COLS=8;
export const WIDTH=COLS*N, STRIDE=M*COLS;
export const offsets=[[-1,0],[1,0],[0,-1],[0,1]];
export const key=(i,j)=>i+1048576*j;
export const origin=slot=>(slot%COLS)*N+Math.floor(slot/COLS)*N*WIDTH;
export const height=rows=>rows*(N+1);
export const forcingHeight=rows=>rows*(M+1);
export const descriptor=slot=>4*(slot%COLS*M+Math.floor(slot/COLS)*STRIDE*(M+1));
const hash=(x,z)=>(Math.imul(x,73856093)^Math.imul(z,19349663))>>>0;
const table=h=>descriptor(h>>3)+4*(2+(h&7));
export function rowsFor(count){
 return 2**Math.ceil(Math.log2(Math.max(1,Math.ceil(count/COLS))));
}
// The directory travels in the same texture as the history, so the beach
// does not need a further sampler. Linear probing compares both coordinates.
export function link(pages,data,rows){
 const index=new Map(),buckets=rows*COLS*8;
 for(let j=0;j<rows;j++)data.fill(0,descriptor(j*COLS),descriptor(j*COLS)+4*STRIDE);
 pages.forEach((p,k)=>{if(p.active!==false)index.set(key(p.x,p.z),k);});
 pages.forEach((p,k)=>{
  const a=descriptor(k);
  data[a]=p.old??-1;
  data[a+1]=p.active===false?-1:1;
  data[a+2]=p.elapsed??1;
  let mask=0;
  for(let i=0;i<4;i++){
   const [dx,dz]=offsets[i];
   const neighbour=index.get(key(p.x+dx,p.z+dz))??-1;
   data[a+4+i]=neighbour;
   if(neighbour>=0)mask|=1<<i;
  }
  for(let i=0;i<4;i++)
   if(index.has(key(p.x+(i&1?1:-1),p.z+(i&2?1:-1))))mask|=16<<i;
  let h=hash(p.x,p.z)%buckets;
  while(data[table(h)+2])h=(h+1)%buckets;
  data.set([p.x,p.z,k+1,mask],table(h));
 });
}

// Same size-independent address calculation for sand, water and shadows.
export const runupGLSL=`
uniform highp sampler2D runupField;
ivec2 runupAddress(ivec2 cell){
 int rows=textureSize(runupField,0).y/${N+1}, count=rows*${COLS*8};
 uint hashKey=(uint(cell.x)*73856093u)^(uint(cell.y)*19349663u);
 int h=int(hashKey%uint(count));
 for(int s=0;s<count;s++){
  vec4 entry=texelFetch(runupField,ivec2(h%${WIDTH},rows*${N}+h/${WIDTH}),0);
  if(entry.z<.5)break;
  if(all(equal(ivec2(entry.xy),cell)))return ivec2(entry.zw)-ivec2(1,0);
  h=(h+1)%count;
 }
 return ivec2(-1,0);
}
vec4 runupTap(ivec2 cell,ivec2 a,ivec2 xy){
 ivec2 delta=ivec2(lessThan(xy,ivec2(0)))*-1+ivec2(greaterThanEqual(xy,ivec2(${N})));
 if(any(notEqual(delta,ivec2(0))))a=runupAddress(cell+delta);
 if(a.x<0)return vec4(0.);
 return texelFetch(runupField,ivec2(a.x%${COLS},a.x/${COLS})*${N}+xy-delta*${N},0);
}
vec4 runup(vec2 p){
 vec2 uv=p/${METRES}.;
 ivec2 cell=ivec2(floor(uv)),a=runupAddress(cell);
 if(a.x<0)return vec4(0.);
 vec2 t=fract(uv)*${N}.;
 // Euclidean distance to the nearest missing face or diagonal. A hard
 // cutoff on an L-shaped region would expose the block corners.
 vec2 d=min(t,${N}.-t);
 int x=int(t.x>${N/2}.),z=int(t.y>${N/2}.);
 float edge=(a.y&(16<<(x+2*z)))==0?length(d):12.;
 if((a.y&(1<<x))==0)edge=min(edge,d.x);
 if((a.y&(4<<z))==0)edge=min(edge,d.y);
 vec2 v=t-.5,f=fract(v);
 ivec2 i=ivec2(floor(v));
 vec4 lo=mix(runupTap(cell,a,i),runupTap(cell,a,i+ivec2(1,0)),f.x);
 vec4 hi=mix(runupTap(cell,a,i+ivec2(0,1)),runupTap(cell,a,i+ivec2(1)),f.x);
 return mix(lo,hi,f.y)*smoothstep(0.,7.,edge);
}
`;
