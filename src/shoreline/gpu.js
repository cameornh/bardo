import * as T from 'three';
import {DX,DT,CAPACITY,SEDIMENT_UNITS,field,seed,makeRocks} from './model.js';
import {cpuStep} from './reference.js';

const vertexShader=`void main(){gl_Position=vec4(position.xy,0.,1.);}`;
const prelude=`
uniform sampler2D soil,water,edits,flux,historyTex,moistureTex,banks,impactTex,layers,packedBed,entrainedTex;
uniform vec3 press;
uniform vec3 stone[5];
uniform float level,drain;
const float dx=${DX}, N=${DT/DX}, cap=${CAPACITY};
#define get(t,c) texelFetch(t,c,0)
float sat(float x){return clamp(x,0.,1.);}
float sq(float x){return x*x;}
float freeDepth(ivec2 p){return max(0.,get(water,p).x+get(impactTex,p).w);}
float bed(ivec2 p){return get(soil,p).x+get(edits,p).x;}`;
const obstacle=`
vec2 obstacleAt(ivec2 p,ivec2 size){
 vec2 x=(vec2(p)+.5-.5*vec2(size))*dx;
 float h=0.,nearWall=0.;
 for(int i=0;i<5;i++){
  vec3 s=stone[i];vec2 d=x-s.xy;
  float d2=dot(d,d)/max(1e-7,s.z*s.z);
  h=max(h,s.z*1.55*sat(2.*(1.-d2/.81)));
  if(s.z>0.)nearWall=max(nearWall,1.-smoothstep(.81,1.52,d2));
 }
 return vec2(max(h,get(packedBed,p).x),nearWall);
}`;
const faces=prelude+obstacle+`
layout(location=0) out vec4 outFlow;
layout(location=1) out vec4 slopeFlow;
float slide(float a,float m,ivec2 p,ivec2 size){
 if(any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,size)))return 0.;
 float wet=(m+get(soil,p).y)/(2.*cap),s=a-bed(p);
 float yieldSlope=.59+.77*smoothstep(.1,.72,wet)-.91*smoothstep(.82,1.,wet);
 return sign(s)*max(0.,abs(s)-sqrt(2.)*dx*yieldSlope)*.044;
}
vec2 passFace(float a,float d,float h,float old,float moisture,ivec2 p,ivec2 size){
 if(any(greaterThanEqual(p,size)))return vec2(0.);
 float b=bed(p),g=b+obstacleAt(p,size).x,v=freeDepth(p);
 float depth=clamp(max(d+h,g+v)-max(d,g),0.,.64);
 float flow=old*(depth/(depth+.00043))+9.81*N*depth*((d+h)-(g+v));
 float limit=min(depth,flow>0.?h:v)*.245/N;
 float m=(moisture+get(soil,p).y)/(2.*cap);
 float yieldSlope=.59+.77*smoothstep(.1,.72,m)-.91*smoothstep(.82,1.,m);
 return vec2(clamp(flow,-limit,limit),sign(a-b)*max(0.,abs(a-b)-dx*yieldSlope)*.088);
}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy),size=textureSize(soil,0);
 vec2 barrier=obstacleAt(p,size);
 float a=bed(p),d=a+barrier.x,m=get(soil,p).y;vec4 w=get(water,p);w.x=freeDepth(p);
 ivec2 ex=ivec2(1,0),ez=ivec2(0,1);
 vec2 mean=.25*(get(water,max(p-ex,ivec2(0))).yz+get(water,min(p+ex,size-1)).yz+
  get(water,max(p-ez,ivec2(0))).yz+get(water,min(p+ez,size-1)).yz);
 vec2 old=w.yz+.085*(mean-w.yz);
 vec3 kick=get(impactTex,p).xyz,east=get(impactTex,min(p+ex,size-1)).xyz,inland=get(impactTex,min(p+ez,size-1)).xyz;
 old+=.5*(kick.xy+vec2(east.x,inland.y))+kick.z-vec2(east.z,inland.z);
 slopeFlow=vec4(slide(a,m,p+ez+ex,size),slide(a,m,p+ez-ex,size),barrier);
 outFlow.xz=passFace(a,d,w.x,old.x,m,p+ex,size);
 outFlow.yw=passFace(a,d,w.x,old.y,m,p+ez,size);
}`;
const integrate=prelude+`
layout(location=0) out vec4 toSoil;
layout(location=1) out vec4 toWater;
layout(location=2) out vec4 toHistory;
layout(location=3) out vec4 toLayers;
float concentration(ivec2 p){vec4 v=get(water,p);return v.w/max(freeDepth(p),.000001);}
void main(){
 ivec2 p=ivec2(gl_FragCoord.xy),end=textureSize(soil,0)-1;
 ivec2 l=max(p-ivec2(1,0),ivec2(0)),u=max(p-ivec2(0,1),ivec2(0));
 ivec2 r=min(p+ivec2(1,0),end),b=min(p+ivec2(0,1),end);
 vec4 s=get(soil,p),w=get(water,p),q=get(flux,p);
 vec2 left=p.x==0?vec2(0.):get(flux,l).xz,up=p.y==0?vec2(0.):get(flux,u).yw;
 vec4 flow=vec4(left.x,up.x,-q.xy),arrive=max(vec4(0.),flow);
 float net=N*dot(flow,vec4(1.)),h=freeDepth(p),dep=max(0.,h+net);
 float bottom=bed(p)+left.y+up.y-q.z-q.w;
 vec2 outgoing=get(banks,p).xy;
 bottom+=(p.y>0&&p.x>0?get(banks,ivec2(l.x,u.y)).x:0.)+
  (p.y>0&&p.x<end.x?get(banks,ivec2(r.x,u.y)).y:0.)-outgoing.x-outgoing.y;
 vec4 loads=vec4(concentration(l),concentration(u),concentration(r),concentration(b));
 float load=max(0.,w.w+get(entrainedTex,p).r+N*(dot(arrive,loads)+dot(min(flow,vec4(0.)),vec4(concentration(p)))));
 vec4 hist=get(historyTex,p);
 float exchange=level>-10.&&p.y<8?(max(0.,level-bottom)-dep)*(.24*(1.-float(p.y)/8.)):0.;
 dep+=exchange;
 vec4 layer=get(layers,p);
 float added=get(moistureTex,p).x;
 float held=max(0.,s.y+added);
 // A new layer displaces the previous active pores down into the mound.
 float buried=added>0.?min(held,s.y*sat(max(0.,get(edits,p).x)*.30/cap)):0.;
 float stored=min(cap,held-buried);
 float deep=layer.x+held-stored;
 float wick=min(deep,(cap-stored)*.003);
 stored+=wick;deep-=wick;
 float percolation=min(deep,.000009*drain);
 deep-=percolation;
 float permeability=1.-sat(hist.x*18.);
 float infil=min(dep,max(0.,cap-stored)*.006*drain*permeability);
 dep-=infil;
 float seep=.000008*smoothstep(-.08,.13,bottom+dep)*smoothstep(.42,1.,stored/cap)*permeability;
 float loss=min(stored+infil,(seep+(dep<.0002?.0000012:0.))*drain);
 float pore=stored+infil-loss;
 float speed=.5*length(flow.xy+q.xy)/max(.002,h);
 float capacity=dep*.012*sq(sat((speed-.34)*1.6));
 const float units=${SEDIMENT_UNITS}.0;
 float desired=dep<.0006?-load:(capacity-load)*(capacity>load?.019:.038);
 float pickup=max(-floor(load*units),floor(desired*units+.5))/units;
 float incoming=dot(arrive,vec4(1.));
 float foamIn=dot(arrive,vec4(get(soil,l).z,get(soil,u).z,get(soil,r).z,get(soil,b).z));
 float carry=(s.z*max(0.,h+net-N*incoming)+N*foamIn)/max(.00001,h+net);
 float foam=dep>.0006?carry:s.z;
 vec2 meeting=min(arrive.xy,arrive.zw);
 float collision=smoothstep(.01,.26,(meeting.x+meeting.y)/max(.004,h));
 // Advect the heading and compressed foam separately from the depth.
 // Opposing surface streams pile up even after their velocities cancel.
 vec3 upstream=max(0.,h+net-N*incoming)*layer.yzw+N*(arrive.x*get(layers,l).yzw+
  arrive.y*get(layers,u).yzw+arrive.z*get(layers,r).yzw+arrive.w*get(layers,b).yzw);
 upstream/=max(.00001,h+net);
 vec2 velocity=.5*(flow.xy+q.xy)/max(.003,h);
 vec2 heading=velocity/max(.18,length(velocity));
 float folding=smoothstep(.06,.58,length(upstream.yz)-dot(upstream.yz,heading));
 float compress=smoothstep(.012,.16,net/max(.003,h))*smoothstep(.11,.55,foam);
 // Require a turn against the carried direction. Plain run-up is
 // compressive too, but should leave just a narrow, lacy front.
 float joining=max(collision,compress*folding);
 float ridge=max(layer.y*.967,upstream.x*.989);
 ridge+=joining*(1.-ridge)*.83;
 toLayers=vec4(max(0.,deep),sat(ridge)*smoothstep(.0001,.0012,dep),mix(upstream.yz,heading,.22)*sat(foam+.35));
 float wall=get(banks,p).w,splash=smoothstep(.0002,.008,get(impactTex,p).z);
 float front=(1.-smoothstep(.004,.048,h))*smoothstep(.00004,.0012,net);
 float agitation=smoothstep(.003,.019,net)*smoothstep(.03,.16,h);
 float impact=smoothstep(.2,.88,speed)*sat((abs(q.x-left.x)+abs(q.y-up.x))/max(.01,h));
 float source=sat(.88*front+.14*agitation+.065*impact+.42*joining+.17*wall*smoothstep(.065,.57,speed)+.8*splash);
 toWater=vec4(dep,q.xy,load+pickup);
 vec2 offset=(vec2(p)-.5*vec2(end))*dx-press.xy;
 float pressure=.021*get(banks,p).z;
 if(press.z>0.)pressure+=.022*sat(1.-dot(offset,offset)/sq(press.z));
 float edit=abs(get(edits,p).x);
 float packing=hist.x+.038*max(0.,pressure-hist.x)-hist.x*sat(18.*(edit+abs(pickup)));
 float retreat=sat(-net*1700.)*(1.-smoothstep(.00015,.003,dep));
 float edge=retreat*sat(load*5200.+s.z*.14);
 float line=max(edge,hist.y*(1.-.024*smoothstep(.001,.018,dep)-.000026)*sat(1.-edit*20.));
 toHistory=vec4(packing,line,hist.z+exchange,hist.w+loss+percolation);
 toSoil=vec4(bottom-pickup+(hist.x-packing),pore,sat(foam*(dep>.0006?.990:.967)+source*(1.-foam)),
  max(smoothstep(.0004,.006,dep),s.w*.997));
}`;
function data(f,a,red=false){
 const t=new T.DataTexture(a,f.nx,f.nz,red?T.RedFormat:T.RGBAFormat,T.FloatType);
 t.needsUpdate=true;return t;
}
export function createSolver(renderer,f,useGPU){
 const a=data(f,f.soil),b=data(f,f.water),history=data(f,f.history),ed=data(f,f.edit,true),pore=data(f,f.moisture,true);
 const entrained=data(f,f.entrained,true),impact=data(f,f.impact),layers=data(f,f.layers),packedBed=data(f,f.barrier,true);
 const stone=Array.from({length:5},()=>new T.Vector3());
 const uniforms={entrainedTex:{value:entrained},layers:{value:layers},packedBed:{value:packedBed},soil:{value:a},water:{value:b},edits:{value:ed},moistureTex:{value:pore},banks:{value:null},impactTex:{value:impact},flux:{value:null},stone:{value:stone},
  historyTex:{value:history},press:{value:new T.Vector3()},level:{value:0},drain:{value:1}};
 const filter=renderer.extensions.has("OES_texture_float_linear")?T.LinearFilter:T.NearestFilter;
 const target=count=>new T.WebGLRenderTarget(f.nx,f.nz,{count,type:T.FloatType,depthBuffer:false,minFilter:filter,magFilter:filter});
 for(const t of [a,b,history,layers])t.magFilter=t.minFilter=filter;
 const flow=useGPU?target(2):null,pair=useGPU?[target(4),target(4)]:[];
 const camera=new T.Camera(),plane=new T.PlaneGeometry(2,2);
 const mesh=shader=>{const m=new T.Mesh(plane,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:shader,
  glslVersion:T.GLSL3,depthWrite:false,depthTest:false}));m.frustumCulled=false;return m;};
 const pass1=mesh(faces),pass2=mesh(integrate);
 let current=null,clearEdit=false,clearPore=false,clearImpact=false,clearSediment=false,disposed=false;
 function tick(settings){
  if(!useGPU){
   cpuStep(f,settings);
   a.image.data=f.soil;b.image.data=f.water;layers.image.data=f.layers;layers.needsUpdate=a.needsUpdate=b.needsUpdate=history.needsUpdate=true;return;
  }
  const next=current===pair[0]?pair[1]:pair[0];
  stone.forEach((v,i)=>{const r=settings.rocks?.[i];v.set(r?.x??0,r?.z??0,r?.hydraulicRadius??r?.r??0);});
  uniforms.level.value=settings.sea??-99;uniforms.drain.value=settings.drain??1;
  const p=settings.press;uniforms.press.value.set(p?.x??0,p?.z??0,p?.r??0);
  if(f.barrierDirty){packedBed.needsUpdate=true;f.barrierDirty=false;}
  if(f.entrainedDirty||clearSediment)entrained.needsUpdate=true;
  if(f.impactDirty||clearImpact)impact.needsUpdate=true;
  if(f.moistureDirty||clearPore)pore.needsUpdate=true;
  if(f.dirty||clearEdit)ed.needsUpdate=true;
  renderer.setRenderTarget(flow);renderer.render(pass1,camera);
  uniforms.flux.value=flow.texture;uniforms.banks.value=flow.textures[1];
  renderer.setRenderTarget(next);renderer.render(pass2,camera);
  renderer.setRenderTarget(null);
  uniforms.soil.value=next.textures[0];uniforms.water.value=next.textures[1];uniforms.historyTex.value=next.textures[2];uniforms.layers.value=next.textures[3];current=next;
  clearSediment=!!f.entrainedDirty;
  if(clearSediment){f.entrained.fill(0);f.entrainedDirty=false;}
  clearImpact=!!f.impactDirty;
  if(clearImpact){f.impact.fill(0);f.impactDirty=false;}
  clearPore=!!f.moistureDirty;
  if(clearPore){f.moisture.fill(0);f.moistureDirty=false;}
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
   const reads=includeHistory?[...arrays,f.history,f.layers]:arrays;
   const copies=reads.map((arr,k)=>renderer.readRenderTargetPixelsAsync(current,0,0,f.nx,f.nz,arr,0,k));
   // Three leaves the last buffer bound while waiting for its GPU fence.
   // A simultaneous typed-array readPixels (the grip) would be invalid.
   // Async completion rebinds each buffer before getBufferSubData.
   const gl=renderer.getContext();
   gl.bindBuffer(gl.PIXEL_PACK_BUFFER,null);
   await Promise.all(copies);
   if(!disposed){f.soil.set(arrays[0]);f.water.set(arrays[1]);return true;}
   return false;
  }finally{pending=false;}
 }
 // A grab debits real pore water. Read only the footprint on click to
 // avoid spending the same moisture twice between async contact snapshots.
 function refreshGrip(x,z,r){
  if(!current)return;
  const i=Math.max(0,Math.floor((x-r)/DX+f.nx/2)-2),j=Math.max(0,Math.floor((z-r)/DX+f.nz/2)-2);
  const w=Math.min(f.nx-i,Math.ceil(2*r/DX)+5),h=Math.min(f.nz-j,Math.ceil(2*r/DX)+5);
  const tiles=[new Float32Array(4*w*h),new Float32Array(4*w*h)];
  for(const [attachment,tmp] of tiles.entries()){
   tmp[0]=NaN;
   renderer.readRenderTargetPixels(current,i,j,w,h,tmp,0,attachment);
   if(!Number.isFinite(tmp[0]))return false; // Keep the last complete contact pair.
  }
  for(const [attachment,out] of [f.soil,f.water].entries()){
   const tmp=tiles[attachment];
   for(let row=0;row<h;row++)out.set(tmp.subarray(4*w*row,4*w*(row+1)),4*((j+row)*f.nx+i));
  }
  return true;
 }
 function dispose(){
  disposed=true;
  for(const t of [a,b,history,ed,pore,impact,entrained,layers,packedBed,flow,...pair,pass1.material,pass2.material,plane])t?.dispose();
 }
 return {tick,sync,refreshGrip,dispose,uniforms,useGPU};
}
export async function validate(renderer){
 if(!renderer.extensions.has('EXT_color_buffer_float'))return null;
 const a=seed(field(48,40)),b=seed(field(48,40)),rocks=[{...makeRocks()[0],x:0,z:0,r:.16}];
 const gpu=createSolver(renderer,b,true);
 try{
  for(let i=0;i<12;i++){
   if(i===3){for(const f of [a,b]){f.edit[612]=-.14;f.moisture[612]=-.005;f.moisture[446]=.014;f.edit[446]=.026;f.impact[4*134+3]=-.001;f.impactDirty=true;f.barrier[180]=.07;f.barrierDirty=true;f.dirty=f.moistureDirty=true;}}
   if(i===6)for(const f of [a,b]){
    f.entrained[328]=.0021;f.entrainedDirty=true;
    f.impact.set([.003,-.002,.009,.00049],4*328);f.impactDirty=true;
   }
   const step={rocks,sea:.07,drain:1,press:i>4?rocks[0]:null};cpuStep(a,step);gpu.tick(step);
  }
  // Reproduce a grab during the four outstanding diagnostics reads.
  const pending=gpu.sync(true);
  let error=gpu.refreshGrip(0,-.36,.15)?0:Infinity;
  for(const key of ['soil','water'])for(let c=0;c<4;c++){
   const k=4*(11*a.nx+24)+c;
   error=Math.max(error,Math.abs(a[key][k]-b[key][k]));
  }
  await pending;
  for(const key of ['soil','water','history','layers'])for(let k=0;k<a[key].length;k++)error=Math.max(error,Math.abs(a[key][k]-b[key][k]));
  return error;
 }finally{gpu.dispose();}
}
