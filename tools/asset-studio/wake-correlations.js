// Each workgroup compares the two probes at one time offset. The
// reference path computes the same series in double precision.
const shader=`
@group(0) @binding(0) var<storage,read> a:array<f32>;
@group(0) @binding(1) var<storage,read> b:array<f32>;
@group(0) @binding(2) var<storage,read_write> r:array<f32>;
var<workgroup> sums:array<vec3f,64>;
@compute @workgroup_size(64)
fn main(@builtin(workgroup_id) group:vec3u, @builtin(local_invocation_index) id:u32){
 let lag=group.x;
 let count=arrayLength(&a)+1u-arrayLength(&r);
 var s=vec3f(0.);
 for(var i=id;i<count;i+=64u){
  let x=a[i]; let y=b[i+lag];
  s+=vec3f(x*x,y*y,x*y);
 }
 sums[id]=s;
 workgroupBarrier();
 for(var stride=32u;stride>0u;stride/=2u){
  if(id<stride){sums[id]+=sums[id+stride];}
  workgroupBarrier();
 }
 if(id==0u){
  let v=sums[0]; let d=v.x*v.y;
  r[lag]=select(0.,v.z*inverseSqrt(max(d,1e-20)),d>1e-20);
 }
}`;

export async function checkLags({near,far,correlations}){
 const adapter=await navigator.gpu?.requestAdapter();
 if(!adapter)return null;
 const device=await adapter.requestDevice();
 try{
  const pipeline=await device.createComputePipelineAsync({
   layout:'auto',compute:{module:device.createShaderModule({code:shader}),entryPoint:'main'}
  });
  const {STORAGE,COPY_SRC,COPY_DST,MAP_READ}=GPUBufferUsage;
  const alloc=(size,usage)=>device.createBuffer({size,usage});
  const upload=data=>{
   const buffer=alloc(data.length*4,STORAGE|COPY_DST);
   device.queue.writeBuffer(buffer,0,new Float32Array(data));
   return buffer;
  };
  const size=correlations.length*4,output=alloc(size,STORAGE|COPY_SRC),read=alloc(size,COPY_DST|MAP_READ);
  const entries=[upload(near),upload(far),output].map((buffer,binding)=>({binding,resource:{buffer}}));
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0,device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries}));
  pass.dispatchWorkgroups(correlations.length);pass.end();
  encoder.copyBufferToBuffer(output,0,read,0,size);
  device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ);
  const gpu=new Float32Array(read.getMappedRange());
  return Math.max(...correlations.map((c,i)=>Math.abs(c-gpu[i])));
 }finally{device.destroy();}
}
