import * as T from 'three';

// A rolling window on the world lattice. The live ocean is the boundary condition, never
// overwritten by the film. RGBA = signed inundation, pore moisture, foam, film (m).
export const HZ=12, EXTENT=16, SIDE=128, SURVEY=41;
const clamp=x=>Math.min(1,Math.max(0,x));
const offsets=[[-1,0],[1,0],[0,-1],[0,1]];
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
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const x=(i+.5)*(m-1)/n,y=(j+.5)*(m-1)/n,a=Math.floor(x),b=Math.floor(y),s=x-a,t=y-b;
  const at=k=>{
   const p=4*(a+b*m)+k,q=p+4*m;
   return ((1-s)*forcing[p]+s*forcing[p+4])*(1-t)+((1-s)*forcing[q]+s*forcing[q+4])*t;
  };
  const k=i+j*n;
  bed[k]=at(0);depth[k]=at(1)-bed[k];
 }
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=i+n*j,p=4*k,h=depth[k],thick=old[p+3],head=bed[k]+Math.max(thick,h);
  let film=thick,froth=old[p+2],carry=0,convergence=0,prior=0,spread=0;
  for(const [di,dj] of offsets){
   const u=i+di,v=j+dj;
   if(u<0||u>=n||v<0||v>=n)continue;
   const r=u+v*n,q=4*r,near=old[q+3],dh=bed[r]+Math.max(near,depth[r])-head;
   // Each face is visited at both ends with opposite signs. Even four
   // draining neighbours cannot remove more than the donor contains.
   const flux=Math.min(near*.22,Math.max(-thick*.22,dh*.16));
   film+=flux;
   const incoming=clamp(12*dh+18*flux);
   carry+=(old[q+2]-old[p+2])*(.035+.17*incoming);
   const arrived=incoming*old[q+2];
   if(di+dj>0)convergence+=Math.min(prior,arrived);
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

const fragmentShader=`
uniform sampler2D historyField, forcingField;
uniform ivec2 filmScroll;
vec4 previous(ivec2 i){
 ivec2 p=i+filmScroll;
 if(any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,textureSize(historyField,0))))return vec4(0.);
 return texelFetch(historyField,p,0);
}
vec2 levels(ivec2 u){
 vec2 x=(vec2(u)+.5)*float(textureSize(forcingField,0).x-1)/float(textureSize(historyField,0).x);
 ivec2 i=ivec2(x);
 vec2 s=fract(x);
 vec2 a=mix(texelFetch(forcingField,i,0).rg,texelFetch(forcingField,i+ivec2(1,0),0).rg,s.x);
 vec2 b=mix(texelFetch(forcingField,i+ivec2(0,1),0).rg,texelFetch(forcingField,i+ivec2(1),0).rg,s.x);
 vec2 r=mix(a,b,s.y);
 return vec2(r.x,r.y-r.x);
}
void main(){
 ivec2 i=ivec2(gl_FragCoord.xy);
 vec4 prev=previous(i);
 vec2 c=levels(i);
 float h=c.y,head=c.x+max(prev.a,h),film=prev.a,carry=0.,convergence=0.,prior=0.,spread=0.;
 for(int k=0;k<4;k++){
  ivec2 j=i+ivec2(k==0?-1:k==1?1:0,k==2?-1:k==3?1:0);
  if(any(lessThan(j,ivec2(0)))||any(greaterThanEqual(j,textureSize(historyField,0))))continue;
  vec2 d=levels(j);
  vec4 adj=previous(j);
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

function texture(n){
 const t=new T.DataTexture(new Float32Array(n*n*4),n,n,T.RGBAFormat,T.FloatType);
 t.needsUpdate=true;return t;
}

class GPUFilm{
 constructor(renderer,n,m){
  this.renderer=renderer;this.forcing=texture(m);
  this.read=new T.WebGLRenderTarget(n,n,{type:T.FloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter});
  this.write=this.read.clone();
  this.scene=new T.Scene();this.camera=new T.Camera();
  const material=new T.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{
   filmScroll:{value:new T.Vector2()},historyField:{value:null},forcingField:{value:this.forcing}
  },vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader});
  this.quad=new T.Mesh(new T.PlaneGeometry(2,2),material);this.quad.frustumCulled=false;this.scene.add(this.quad);
  this.reset();
 }
 reset(){
  const r=this.renderer,target=r.getRenderTarget(),alpha=r.getClearAlpha(),color=r.getClearColor(new T.Color());
  try{r.setRenderTarget(this.read);r.setClearColor(0,0);r.clearColor();}
  finally{r.setClearColor(color,alpha);r.setRenderTarget(target);}
 }
 step(dx=0,dz=0){
  this.quad.material.uniforms.filmScroll.value.set(dx,dz);
  const r=this.renderer,target=r.getRenderTarget();
  this.forcing.needsUpdate=true;
  this.quad.material.uniforms.historyField.value=this.read.texture;
  try{r.setRenderTarget(this.write);r.render(this.scene,this.camera);}
  finally{r.setRenderTarget(target);}
  [this.read,this.write]=[this.write,this.read];
  return this.read.texture;
 }
 dispose(){
  this.read.dispose();this.write.dispose();this.forcing.dispose();
  this.quad.material.dispose();this.quad.geometry.dispose();
 }
}

function check(renderer){
 const n=12,m=5,probe=new GPUFilm(renderer,n,m);
 let a=new Float32Array(n*n*4),b=a.slice(),error=0;
 try{
  const f=probe.forcing.image.data;
  for(let step=0;step<8;step++){
   for(let k=0;k<m*m;k++){
    f[k*4]=.015*(k%m-2)+.012*Math.sin(k);
    f[k*4+1]=.04*Math.sin(.82*step+k*.12)+.0007;
   }
   const dx=step===4?3:0,dz=step===4?-2:0;
   probe.step(dx,dz);advanceFilm(a,b,f,n,m,dx,dz);[a,b]=[b,a];
  }
  renderer.readRenderTargetPixels(probe.read,0,0,n,n,b);
  for(let i=0;i<a.length;i++)error=Math.max(error,Math.abs(a[i]-b[i]));
 }finally{probe.dispose();}
 return error;
}

export function createFilm(renderer,cpu){
 if(!cpu&&renderer.extensions.has('EXT_color_buffer_float')){
  try{
   const error=check(renderer);
   if(error<.0001){
    const gpu=new GPUFilm(renderer,SIDE,SURVEY);
    gpu.label='WebGL 2 · max error '+error.toExponential(1);
    return gpu;
   }
   console.warn('Swash validation error',error);
  }catch(error){console.warn('Swash GPU unavailable',error);}
 }
 const forcing=texture(SURVEY),field=texture(SIDE);
 let scratch=new Float32Array(SIDE*SIDE*4);
 return {label:'CPU reference',forcing,reset(){field.image.data.fill(0);},
  step(dx=0,dz=0){
   advanceFilm(field.image.data,scratch,forcing.image.data,SIDE,SURVEY,dx,dz);
   [scratch,field.image.data]=[field.image.data,scratch];field.needsUpdate=true;return field;
  },
  dispose(){field.dispose();forcing.dispose();}
 };
}
