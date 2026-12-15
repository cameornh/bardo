import * as T from 'three';
import {DX,DT,CAPACITY,SEDIMENT_UNITS,field,seed,makeRocks} from './model.js';
import {cpuStep} from './reference.js';

const vertexShader=`void main(){gl_Position=vec4(position.xy,0.,1.);}`;
const prelude=`
uniform sampler2D soil,water,edits,flux,historyTex;
uniform vec3 press;
uniform vec3 stone[5];
uniform float level,drain;
const float dx=${DX}, N=${DT/DX}, cap=${CAPACITY};
#define get(t,c) texelFetch(t,c,0)
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float bed(ivec2 p){return get(soil,p).x+get(edits,p).x;}`;
const obstacle=`
float solid(ivec2 p,ivec2 size){
 vec2 x=(vec2(p)+.5-.5*vec2(size))*dx;
 float h=0.;
 for(int i=0;i<5;i++){
  vec3 s=stone[i];vec2 d=x-s.xy;
  h=max(h,s.z*1.55*sat(2.*(1.-dot(d,d)/max(1e-7,s.z*s.z))));
 }
 return h;
}`;
const faces=prelude+obstacle+`
layout(location=0) out vec4 outFlow;
vec2 passFace(float a,float d,float h,float old,float moisture,ivec2 p,ivec2 size){
 if(any(greaterThanEqual(p,size)))return vec2(0.);
 float b=bed(p),g=b+solid(p,size),v=get(water,p).x;
 float depth=clamp(max(d+h,g+v)-max(d,g),0.,.64);
 float flow=old*(depth/(depth+.00043))+9.81*N*depth*((d+h)-(g+v));
 float limit=min(depth,flow>0.?h:v)*.245/N;
 float m=(moisture+get(soil,p).y)/(2.*cap);
 float yieldSlope=.59+.77*smoothstep(.1,.72,m)-.91*smoothstep(.82,1.,m);
 return vec2(clamp(flow,-limit,limit),sign(a-b)*max(0.,abs(a-b)-dx*yieldSlope)*.115);
}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(soil,0);
 float a=bed(p),d=a+solid(p,size),m=get(soil,p).y;vec4 w=get(water,p);
 ivec2 ex=ivec2(1,0),ez=ivec2(0,1);
 vec2 mean=.25*(get(water,max(p-ex,ivec2(0))).yz+get(water,min(p+ex,size-1)).yz+
  get(water,max(p-ez,ivec2(0))).yz+get(water,min(p+ez,size-1)).yz);
 vec2 old=w.yz+.085*(mean-w.yz);
 outFlow.xz=passFace(a,d,w.x,old.x,m,p+ex,size);
 outFlow.yw=passFace(a,d,w.x,old.y,m,p+ez,size);
}`;
const integrate=prelude+obstacle+`
layout(location=0) out vec4 toSoil;
layout(location=1) out vec4 toWater;
layout(location=2) out vec4 toHistory;
float concentration(ivec2 p){vec4 v=get(water,p);return v.w/max(v.x,.000001);}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy),end=textureSize(soil,0)-1;
 ivec2 l=max(p-ivec2(1,0),ivec2(0)),u=max(p-ivec2(0,1),ivec2(0));
 ivec2 r=min(p+ivec2(1,0),end),b=min(p+ivec2(0,1),end);
 vec4 s=get(soil,p),w=get(water,p),q=get(flux,p);
 vec2 left=p.x==0?vec2(0.):get(flux,l).xz,up=p.y==0?vec2(0.):get(flux,u).yw;
 vec4 flow=vec4(left.x,up.x,-q.xy),arrive=max(vec4(0.),flow);
 float net=N*dot(flow,vec4(1.)),h=w.x,dep=max(0.,h+net);
 float bottom=bed(p)+left.y+up.y-q.z-q.w;
 vec4 loads=vec4(concentration(l),concentration(u),concentration(r),concentration(b));
 float load=max(0.,w.w+N*(dot(arrive,loads)+dot(min(flow,vec4(0.)),vec4(concentration(p)))));
 vec4 hist=get(historyTex,p);
 float exchange=level>-10.&&p.y<8?(max(0.,level-bottom)-dep)*(.24*(1.-float(p.y)/8.)):0.;
 dep+=exchange;
 float permeability=1.-sat(hist.x*18.);
 float infil=min(dep,max(0.,cap-s.y)*.006*drain*permeability);
 dep-=infil;
 float seep=.000008*smoothstep(-.08,.13,bottom+dep)*smoothstep(.42,1.,s.y/cap)*permeability;
 float loss=min(s.y+infil,(seep+(dep<.0002?.0000012:0.))*drain);
 float pore=s.y+infil-loss;
 float speed=.5*length(flow.xy+q.xy)/max(.002,h);
 float capacity=dep*.012*sq(sat((speed-.34)*1.6));
 const float units=${SEDIMENT_UNITS}.0;
 float desired=dep<.0006?-load:(capacity-load)*(capacity>load?.019:.038);
 float pickup=max(-floor(load*units),floor(desired*units+.5))/units;
 float incoming=dot(arrive,vec4(1.));
 float foamIn=dot(arrive,vec4(get(soil,l).z,get(soil,u).z,get(soil,r).z,get(soil,b).z));
 float carry=(s.z*max(0.,h+net-N*incoming)+N*foamIn)/max(.00001,h+net);
 float foam=dep>.0006?carry:s.z;
 float front=(1.-smoothstep(.008,.086,h))*smoothstep(.0002,.003,net);
 float agitation=smoothstep(.003,.019,net)*smoothstep(.03,.16,h);
 float impact=smoothstep(.2,.88,speed)*sat((abs(q.x-left.x)+abs(q.y-up.x))/max(.01,h));
 float source=sat(.78*front+.20*agitation+.11*impact);
 toWater=vec4(dep,q.xy,load+pickup);
 vec2 offset=(vec2(p)-.5*vec2(end))*dx-press.xy;
 float pressure=.021*solid(p,end+1);
 if(press.z>0.)pressure+=.022*sat(1.-dot(offset,offset)/sq(press.z));
 float edit=abs(get(edits,p).x);
 float packing=hist.x+.038*max(0.,pressure-hist.x)-hist.x*sat(18.*(edit+abs(pickup)));
 float edge=(1.-smoothstep(.0001,.004,dep))*s.z*sat(-net*350.);
 float line=max(edge,hist.y*(1.-.015*smoothstep(.001,.025,dep)-.00008)*sat(1.-edit*20.));
 toHistory=vec4(packing,line,hist.z+exchange,hist.w+loss);
 toSoil=vec4(bottom-pickup+(hist.x-packing),pore,sat(foam*(dep>.0006?.993:.984)+source*(1.-foam)),
  max(smoothstep(.0004,.006,dep),s.w*.997));
}`;
function data(f,a,red=false){
 const t=new T.DataTexture(a,f.nx,f.nz,red?T.RedFormat:T.RGBAFormat,T.FloatType);
 t.needsUpdate=true;return t;
}
export function createSolver(renderer,f,useGPU){
 const a=data(f,f.soil),b=data(f,f.water),history=data(f,f.history),ed=data(f,f.edit,true);
 const stone=Array.from({length:5},()=>new T.Vector3());
 const uniforms={soil:{value:a},water:{value:b},edits:{value:ed},flux:{value:null},stone:{value:stone},
  historyTex:{value:history},press:{value:new T.Vector3()},level:{value:0},drain:{value:1}};
 const filter=renderer.extensions.has("OES_texture_float_linear")?T.LinearFilter:T.NearestFilter;
 const target=count=>new T.WebGLRenderTarget(f.nx,f.nz,{count,type:T.FloatType,depthBuffer:false,minFilter:filter,magFilter:filter});
 for(const t of [a,b,history])t.magFilter=t.minFilter=filter;
 const flow=useGPU?target(1):null,pair=useGPU?[target(3),target(3)]:[];
 const camera=new T.Camera(),plane=new T.PlaneGeometry(2,2);
 const mesh=shader=>{const m=new T.Mesh(plane,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:shader,
  glslVersion:T.GLSL3,depthWrite:false,depthTest:false}));m.frustumCulled=false;return m;};
 const pass1=mesh(faces),pass2=mesh(integrate);
 let current=null,clearEdit=false,disposed=false;
 function tick(settings){
  if(!useGPU){
   cpuStep(f,settings);
   a.image.data=f.soil;b.image.data=f.water;a.needsUpdate=b.needsUpdate=history.needsUpdate=true;return;
  }
  const next=current===pair[0]?pair[1]:pair[0];
  stone.forEach((v,i)=>{const r=settings.rocks?.[i];v.set(r?.x??0,r?.z??0,r?.r??0);});
  uniforms.level.value=settings.sea??-99;uniforms.drain.value=settings.drain??1;
  const p=settings.press;uniforms.press.value.set(p?.x??0,p?.z??0,p?.r??0);
  if(f.dirty||clearEdit)ed.needsUpdate=true;
  renderer.setRenderTarget(flow);renderer.render(pass1,camera);
  uniforms.flux.value=flow.texture;
  renderer.setRenderTarget(next);renderer.render(pass2,camera);
  renderer.setRenderTarget(null);
  uniforms.soil.value=next.textures[0];uniforms.water.value=next.textures[1];uniforms.historyTex.value=next.textures[2];current=next;
  clearEdit=!!f.dirty;
  if(clearEdit){f.edit.fill(0);f.dirty=false;}
 }
 // Read a completed snapshot for picking and rigid contact. Neither GPU pass
 // waits for a CPU copy. Limit this to one outstanding set of reads.
 let pending=false;
 const arrays=useGPU?[new Float32Array(f.soil.length),new Float32Array(f.water.length)]:[];
 async function sync(includeHistory=false){
  if(!current||pending||disposed)return false;
  pending=true;
  try{
   const reads=includeHistory?[...arrays,f.history]:arrays;
   await Promise.all(reads.map((arr,k)=>renderer.readRenderTargetPixelsAsync(current,0,0,f.nx,f.nz,arr,0,k)));
   if(!disposed){f.soil.set(arrays[0]);f.water.set(arrays[1]);return true;}
   return false;
  }finally{pending=false;}
 }
 function dispose(){
  disposed=true;
  for(const t of [a,b,history,ed,flow,...pair,pass1.material,pass2.material,plane])t?.dispose();
 }
 return {tick,sync,dispose,uniforms,useGPU};
}
export async function validate(renderer){
 if(!renderer.extensions.has('EXT_color_buffer_float'))return null;
 const a=seed(field(48,40)),b=seed(field(48,40)),rocks=[{...makeRocks()[0],x:0,z:0,r:.16}];
 const gpu=createSolver(renderer,b,true);
 try{
  for(let i=0;i<12;i++){
   if(i===3){for(const f of [a,b]){f.edit[612]=-.14;f.dirty=true;}}
   const step={rocks,sea:.07,drain:1,press:i>4?rocks[0]:null};cpuStep(a,step);gpu.tick(step);
  }
  await gpu.sync(true);
  let error=0;
  for(const key of ['soil','water','history'])for(let k=0;k<a[key].length;k++)error=Math.max(error,Math.abs(a[key][k]-b[key][k]));
  return error;
 }finally{gpu.dispose();}
}
