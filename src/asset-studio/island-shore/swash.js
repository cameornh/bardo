import * as T from 'three';

import {HZ,N,M,COLS,WIDTH,STRIDE,origin,descriptor,height,forcingHeight,rowsFor,link} from './film-grid.js';

export {HZ};
// Single-sheet reference dimensions for the original survey tests.
export const EXTENT=16, SIDE=128, SURVEY=41;
const clamp=x=>Math.min(1,Math.max(0,x));
// The coarser forcing texture contains bed and instantaneous water elevation.
// Interpolate explicitly so a float-renderable device needn't filter float textures.
export function advanceFilm(old,next,forcing,n=SIDE,m=SURVEY,dx=0,dz=0){
 if(dx||dz){
  // The old texel for this world point lies at (i + dx, j + dz).
  // Newly exposed rows are empty. Never wrap a wet front to the other side.
  const shifted=new Float32Array(old.length);
  if(Math.abs(dx)<n)for(let j=Math.max(0,-dz);j<Math.min(n,n-dz);j++){
   const first=4*((j+dz)*n+Math.max(0,dx));
   shifted.set(old.subarray(first,first+4*(n-Math.abs(dx))),4*(j*n+Math.max(0,-dx)));
  }
  old=shifted;
 }
 const bed=new Float32Array(n*n),depth=new Float32Array(n*n);
 interpolate(bed,depth,0,n,forcing,0,m,n,m);
 stencil(old,next,bed,depth,0,n,n);
}

function interpolate(bed,depth,offset,width,f,start,pitch,n,m,seed){
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=(i+.5)*(m-1)/n,y=(j+.5)*(m-1)/n,a=Math.floor(x),b=Math.floor(y),s=x-a,t=y-b;
  const p=start+4*(a+b*pitch),q=p+4*pitch,k=offset+i+j*width;
  bed[k]=((1-s)*f[p]+s*f[p+4])*(1-t)+((1-s)*f[q]+s*f[q+4])*t;
  depth[k]=((1-s)*f[p+1]+s*f[p+5])*(1-t)+((1-s)*f[q+1]+s*f[q+5])*t-bed[k];
  if(seed)for(let c=2;c<4;c++)seed[k*4+c-1]=((1-s)*f[p+c]+s*f[p+c+4])*(1-t)+((1-s)*f[q+c]+s*f[q+c+4])*t;
 }
}
function stencil(old,next,bed,depth,start,width,n,links){
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=start+i+width*j,p=4*k,h=depth[k],thick=old[p+3],head=bed[k]+Math.max(thick,h);
  let film=thick,froth=old[p+2],carry=0,convergence=0,prior=0,spread=0;
  for(let l=0;l<4;l++){
   const u=i+(l===0?-1:l===1?1:0),v=j+(l===2?-1:l===3?1:0);
   let r=start+u+v*width;
   if(u<0||u>=n||v<0||v>=n){
    if(!links||links[l]<0){prior=0;continue;}
    r=origin(links[l])+(u+n)%n+(v+n)%n*width;
   }
   const q=4*r,near=old[q+3],dh=bed[r]+Math.max(near,depth[r])-head;
   // Each face is visited at both ends with opposite signs. Even four
   // draining neighbours cannot remove more than the donor contains.
   const flux=Math.min(near*.22,Math.max(-thick*.22,dh*.16));
   film+=flux;
   const incoming=clamp(12*dh+18*flux);
   carry+=(old[q+2]-old[p+2])*(.035+.17*incoming);
   const arrived=incoming*old[q+2];
   if(l%2)convergence+=Math.min(prior,arrived);
   prior=arrived;
   spread=Math.max(spread,Math.abs(h-depth[r]));
  }
  const edge=clamp(1-Math.abs(h-.023)/.105);
  const surge=clamp((h-old[p])*9);
  film=h>0?Math.min(.016,h):Math.max(0,film*.971-.000033);
  const source=edge*(.38*surge+.09*clamp(spread*14))+.5*convergence;
  froth=clamp((froth+carry)*(h>0?.943:film>.0002?.89:.68)+source);
  const wet=clamp(Math.max(film,h)*420);
  next[p]=h;next[p+1]=old[p+1]*.997+wet*(1-old[p+1]*.997)*.56;
  next[p+2]=froth;next[p+3]=film;
 }
}

function texture(w,h){
 const t=new T.DataTexture(new Float32Array(w*h*4),w,h,T.RGBAFormat,T.FloatType);
 t.needsUpdate=true;return t;
}

// No slot is persistent. On growth, compaction or a new wet site, read
// the last state by its old address before writing the new dense atlas.
class Film{
 prepare(pages){
  const rows=rowsFor(pages.length);
  if(rows!==this.rows){
   this.rows=rows;this.forcing?.dispose();
   this.forcing=texture(STRIDE,forcingHeight(rows));
  }
  this.pages=pages;
  const data=this.forcing.image.data;
  link(pages,data,rows);
  return data;
 }
 dispose(){this.forcing?.dispose();}
}

export class CPUFilm extends Film{
 label='CPU reference';
 step(){
  const {pages,rows}=this,f=this.forcing.image.data;
  const size=height(rows),old=this.field?.image.data;
  if(size!==this.field?.image.height){
   this.field?.dispose();
   this.field=texture(WIDTH,size);
   this.previous=new Float32Array(WIDTH*size*4);
   this.bed=new Float32Array(WIDTH*size);
   this.depth=this.bed.slice();
  }
  const {bed,depth,previous}=this,out=this.field.image.data;
  for(let k=0;k<pages.length;k++){
   const d=descriptor(k),s=f[d],elapsed=f[d+2],start=origin(k),active=f[d+1]>0;
   const dt=elapsed-Number(active);
   const moisture=Math.pow(.997,dt),foam=Math.pow(.943,dt),film=Math.pow(.971,dt);
   for(let j=0;j<N;j++){
    const dst=4*(start+j*WIDTH),src=4*(origin(s)+j*WIDTH);
    if(s<0)previous.fill(0,dst,dst+4*N);
    else if(!dt)previous.set(old.subarray(src,src+4*N),dst);
    else for(let i=0;i<4*N;i+=4){
     previous[dst+i]=old[src+i];
     previous[dst+i+1]=old[src+i+1]*moisture;
     previous[dst+i+2]=old[src+i+2]*foam;
     previous[dst+i+3]=Math.max(0,(old[src+i+3]+.000033/.029)*film-.000033/.029);
    }
   }
   if(active)interpolate(bed,depth,start,WIDTH,f,d+4*STRIDE,STRIDE,N,M,s<0?previous:null);
  }
  for(let k=0;k<pages.length;k++){
   const d=descriptor(k),start=origin(k);
   if(f[d+1]>0)stencil(previous,out,bed,depth,start,WIDTH,N,f.subarray(d+4,d+8));
   else for(let j=0;j<N;j++){
    const p=4*(start+j*WIDTH);
    out.set(previous.subarray(p,p+4*N),p);
   }
  }
  for(let k=0;k<rows*COLS;k++){
   const a=descriptor(k)+8;
   out.set(f.subarray(a,a+32),4*WIDTH*N*rows+k*32);
  }
  this.field.needsUpdate=true;
  return this.field;
 }
 dispose(){super.dispose();this.field?.dispose();}
}

const fragmentShader=`
uniform sampler2D historyField,forcingField;
const int N=${N}, M=${M}, COLS=${COLS};
ivec2 slotXY(int slot){return ivec2(slot%COLS,slot/COLS);}
ivec2 info(int slot){return slotXY(slot)*ivec2(M,M+1);}
vec4 survey(int slot,ivec2 u);
vec4 previous(vec4 meta,ivec2 i,int current){
 int slot=int(meta.x);
 if(slot<0)return vec4(0.,survey(current,i).ba,0.);
 vec4 h=texelFetch(historyField,slotXY(slot)*N+i,0);
 float elapsed=meta.z-step(0.,meta.y);
 if(elapsed>0.){
  h.g*=pow(.997,elapsed);
  h.b*=pow(.943,elapsed);
  h.a=max(0.,(h.a+.000033/.029)*pow(.971,elapsed)-.000033/.029);
 }
 return h;
}
vec4 survey(int slot,ivec2 u){
 vec2 x=(vec2(u)+.5)*float(M-1)/float(N);
 ivec2 i=info(slot)+ivec2(0,1)+ivec2(x);
 vec2 s=fract(x);
 vec4 a=mix(texelFetch(forcingField,i,0),texelFetch(forcingField,i+ivec2(1,0),0),s.x);
 vec4 b=mix(texelFetch(forcingField,i+ivec2(0,1),0),texelFetch(forcingField,i+ivec2(1),0),s.x);
 return mix(a,b,s.y);
}
vec2 levels(int slot,ivec2 u){
 vec2 r=survey(slot,u).rg;
 return vec2(r.x,r.y-r.x);
}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy);
 int rows=textureSize(forcingField,0).y/(M+1);
 if(p.y>=rows*N){
  int h=(p.y-rows*N)*${WIDTH}+p.x;
  gl_FragColor=h<rows*COLS*8?texelFetch(forcingField,info(h/8)+ivec2(2+h%8,0),0):vec4(0.);
  return;
 }
 int slot=p.x/N+(p.y/N)*COLS;
 ivec2 i=p%N;
 vec4 meta=texelFetch(forcingField,info(slot),0);
 if(meta.y==0.){gl_FragColor=vec4(0.);return;}
 vec4 prev=previous(meta,i,slot);
 if(meta.y<0.){gl_FragColor=prev;return;}
 vec2 c=levels(slot,i);
 float h=c.y,head=c.x+max(prev.a,h),film=prev.a,carry=0.,convergence=0.,prior=0.,spread=0.;
 for(int k=0;k<4;k++){
  ivec2 j=i+ivec2(k==0?-1:k==1?1:0,k==2?-1:k==3?1:0);
  int other=slot;
  vec4 link=meta;
  if(any(lessThan(j,ivec2(0)))||any(greaterThanEqual(j,ivec2(N)))){
   other=int(texelFetch(forcingField,info(slot)+ivec2(1,0),0)[k]);
   if(other<0){prior=0.;continue;}
   j=(j+N)%N;
   link=texelFetch(forcingField,info(other),0);
  }
  vec2 d=levels(other,j);
  vec4 adj=previous(link,j,other);
  float dh=d.x+max(adj.a,d.y)-head;
  float flux=clamp(dh*.16,-prev.a*.22,adj.a*.22);
  film+=flux;
  float incoming=clamp(12.*dh+18.*flux,0.,1.);
  carry+=(adj.b-prev.b)*(.035+.17*incoming);
  float arrived=incoming*adj.b;
  if(k==1||k==3)convergence+=min(prior,arrived);
  prior=arrived;
  spread=max(spread,abs(h-d.y));
 }
 float edge=clamp(1.-abs(h-.023)/.105,0.,1.);
 float surge=clamp((h-prev.r)*9.,0.,1.);
 film=h>0.?min(.016,h):max(0.,film*.971-.000033);
 float source=edge*(.38*surge+.09*clamp(spread*14.,0.,1.))+.5*convergence;
 float froth=clamp((prev.b+carry)*(h>0.?.943:film>.0002?.89:.68)+source,0.,1.);
 float wet=clamp(max(film,h)*420.,0.,1.);
 gl_FragColor=vec4(h,mix(prev.g*.997,1.,wet*.56),froth,film);
}`;

class GPUFilm extends Film{
 constructor(renderer){
  super();
  this.renderer=renderer;
  this.read=new T.WebGLRenderTarget(WIDTH,height(1),{type:T.FloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  this.write=this.read.clone();
  this.scene=new T.Scene();this.camera=new T.Camera();
  const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{
   historyField:{value:null},forcingField:{value:null}
  },vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader});
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),material);this.quad.frustumCulled=false;this.scene.add(this.quad);
 }
 step(){
  const r=this.renderer,target=r.getRenderTarget(),face=r.getActiveCubeFace(),mip=r.getActiveMipmapLevel();
  this.write.setSize(WIDTH,height(this.rows));
  this.forcing.needsUpdate=true;
  this.quad.material.uniforms.forcingField.value=this.forcing;
  this.quad.material.uniforms.historyField.value=this.read.texture;
  try{r.setRenderTarget(this.write);r.render(this.scene,this.camera);}
  finally{r.setRenderTarget(target,face,mip);}
  [this.read,this.write]=[this.write,this.read];
  return this.read.texture;
 }
 dispose(){
  super.dispose();this.read.dispose();this.write.dispose();
  this.quad.material.dispose();this.quad.geometry.dispose();
 }
}

// Exercise both axes, two disconnected sites, reordered slots, dormant
// decay, growth and compaction. Read back only during backend selection.
function check(renderer){
 const probe=new GPUFilm(renderer),reference=new CPUFilm();
 let previous=new Map(),error=0;
 try{
  for(let step=0;step<8;step++){
   const pages=Array.from({length:step>=2&&step<6?10:5},(_,i)=>({
    x:i===4?45:i%2-1,z:i===4?-92:Math.floor(i/2)-1,active:i!==4||step!==3,
    old:previous.get(i)??-1,id:i,elapsed:step===5?4:1
   }));
   if(step%2)pages.reverse();
   previous=new Map(pages.map((p,k)=>[p.id,k]));
   const f=probe.prepare(pages);
   pages.forEach((p,k)=>{
    for(let j=0;j<M;j++)for(let i=0;i<M;i++){
     const a=descriptor(k)+4*((j+1)*STRIDE+i);
     const x=(M-1)*p.x+i,z=(M-1)*p.z+j;
     f[a]=.02*Math.sin(x*.5+z);
     f[a+2]=.35;f[a+3]=.12;
     f[a+1]=.04*Math.sin(.82*step+z*.12+x*.2)+.0007;
    }
   });
   reference.prepare(pages).set(f);
   probe.step();
   const expected=reference.step().image.data;
   const values=new Float32Array(expected.length);
   renderer.readRenderTargetPixels(probe.read,0,0,WIDTH,height(probe.rows),values);
   for(let k=0;k<pages.length;k++)for(let j=0;j<N;j++){
    const a=4*(origin(k)+j*WIDTH);
    for(let i=a;i<a+4*N;i++)error=Math.max(error,Math.abs(values[i]-expected[i]));
   }
   for(let i=WIDTH*N*probe.rows*4;i<expected.length;i++)
    error=Math.max(error,Math.abs(values[i]-expected[i]));
  }
 }finally{probe.dispose();reference.dispose();}
 return error;
}

export function createFilm(renderer,cpu){
 if(!cpu&&renderer?.extensions.has('EXT_color_buffer_float')){
  try{
   const error=check(renderer);
   if(error<.0001){
    const gpu=new GPUFilm(renderer);
    gpu.label='WebGL 2 · max error '+error.toExponential(1);
    return gpu;
   }
   console.warn('Swash validation error',error);
  }catch(error){console.warn('Swash GPU unavailable',error);}
 }
 return new CPUFilm();
}
