// Independent vertex-face and edge-edge pairs. This checks the parallel
// limiting pass, not the broad phase, shared-vertex reduction or time step.
import {node,divide} from '../src/experiments/planar-dat.js';

const shader=`
struct Pair { x:array<vec4f,4>, dx:array<vec4f,4> }
@group(0) @binding(0) var<storage,read> pairs:array<Pair>;
@group(0) @binding(1) var<storage,read_write> result:array<vec4f>;
fn project(a:vec3f,b:vec3f,c:vec3f,d:vec3f)->vec3f{
 let u=b-a; let v=d-c; let w=a-c;
 let uu=dot(u,u); let vv=dot(v,v); let uv=dot(u,v); let du=dot(w,u);let dv=dot(w,v);
 let det=uu*vv-uv*uv;
 var s=0.;
 if(det>1.e-7*uu*vv){s=saturate((uv*dv-vv*du)/det);}
 let t=saturate((dv+uv*s)/max(1.e-20,vv));
 s=saturate((t*uv-du)/max(1.e-20,uu));
 return w+u*s-v*t;
}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
 let i=id.x;
 if(i>=arrayLength(&pairs)){return;}
 let p=pairs[i];
 let a=p.x[0].xyz;let b=p.x[1].xyz;let c=p.x[2].xyz;let d=p.x[3].xyz;
 let edge=p.x[0].w>0.;
 var n=project(a,b,c,d);
 if(!edge){
  let f=cross(c-b,d-b);
  if(min(min(dot(cross(c-b,a-b),f),dot(cross(d-c,a-c),f)),dot(cross(b-d,a-d),f))>=0.){
   n=f*sign(dot(a-b,f));
  }else{
   n=project(a,a,b,c);
   let m=project(a,a,c,d);let o=project(a,a,d,b);
   if(dot(m,m)<dot(n,n)){n=m;}
   if(dot(o,o)<dot(n,n)){n=o;}
  }
 }
 // A touching pair or collapsed feature may have no usable separator.
 result[i]=vec4f(1.);
 if(dot(n,n)<=1.e-22){return;}
 n=normalize(n);
 let x=vec4f(dot(a,n),dot(b,n),dot(c,n),dot(d,n));
 let dx=vec4f(dot(p.dx[0].xyz,n),dot(p.dx[1].xyz,n),dot(p.dx[2].xyz,n),dot(p.dx[3].xyz,n));
 let lo=select(x.x,min(x.x,x.y),edge);
 let hi=select(max(x.y,max(x.z,x.w)),max(x.z,x.w),edge);
 if(lo<hi-1.e-10){return;}
 let da=max(0.,select(-dx.x,max(-dx.x,-dx.y),edge));
 let db=max(0.,select(max(dx.y,max(dx.z,dx.w)),max(dx.z,dx.w),edge));
 let side=vec4f(1.,select(-1.,1.,edge),-1.,-1.);
 let speed=-dx*side;
 let margin=max(0.,lo-hi)/max(1.e-15,da+db);
 let plane=select(vec4f(hi+db*margin),vec4f(lo-da*margin),side>vec4f(0.));
 let t=saturate(.8*side*(x-plane)/max(speed,vec4f(1.e-13)));
 result[i]=select(vec4f(1.),t,speed>vec4f(1.e-10));
}`;

export async function batchCheck(count=4096){
 const input=new Float32Array(32*count),reference=new Float32Array(4*count);
 let seed=2187;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296-.5);
 for(let i=0;i<count;i++){
  const points=Array.from({length:4},node);
  for(let k=0;k<4;k++){
   const j=i*32+4*k;
   input.set([random(),random(),random(),i%2],j);
   input.set([random(),random(),random()],j+16);
   points[k].at.fromArray(input,j);points[k].delta.fromArray(input,j+16);
  }
  const split=1+i%2;
  divide(points.slice(0,split),points.slice(split));
  points.forEach((p,k)=>reference[i*4+k]=p.limit);
 }
 const adapter=await globalThis.navigator?.gpu?.requestAdapter({powerPreference:'high-performance'});
 if(!adapter)return {backend:'CPU',count,limited:reference.filter(t=>t<1).length};
 const device=await adapter.requestDevice();
 try{
  const bytes=reference.byteLength;
  const buffer=(size,usage)=>device.createBuffer({size,usage});
  const src=buffer(input.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST);
  const dst=buffer(bytes,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC);
  const read=buffer(bytes,GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST);
  const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:device.createShaderModule({code:shader}),entryPoint:'main'}});
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[src,dst].map((buffer,binding)=>({binding,resource:{buffer}}))});
  device.queue.writeBuffer(src,0,input);
  const cmd=device.createCommandEncoder(),pass=cmd.beginComputePass();
  pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(count/64));pass.end();
  cmd.copyBufferToBuffer(dst,0,read,0,bytes);device.queue.submit([cmd.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const actual=new Float32Array(read.getMappedRange());
  let max=0,worst=0;
  actual.forEach((v,i)=>{
   if(!Number.isFinite(v))throw Error('Invalid GPU limit');
   const error=Math.abs(v-reference[i]);if(error>max){max=error;worst=i;}
  });
  read.unmap();
  return {backend:'WebGPU',count,max,worst,withinTolerance:max<.0005};
 }finally{device.destroy();}
}
