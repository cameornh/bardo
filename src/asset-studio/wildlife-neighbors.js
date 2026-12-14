// Verlet lists include a half-metre margin. Both ends may move 25 cm before
// the list needs rebuilding. The normal double-precision query still decides
// actual range, ties, visibility and whether a predator already ate a fish.
export const skin=.5;
export function schoolCandidates(points) {
 const n=points.length/4, words=Math.ceil(n/32), mask=new Uint32Array(n*words);
 for(let i=0;i<n;i++){
  const j=i*4,reach=points[j+3]+skin;
  for(let k=0;k<n;k++){
   const offset=k*4;
   if(k!==i && Math.hypot(points[j]-points[offset],points[j+1]-points[offset+1],points[j+2]-points[offset+2])<=reach)
    mask[i*words+(k>>>5)]|=1<<(k&31);
  }
 }
 return mask;
}

// Run on a worker device. Positions are relative to the first fish and exact
// membership is reconciled in double precision before the list is published.
const kernel=`
@group(0) @binding(0) var<storage,read> fish:array<vec4f>;
@group(0) @binding(1) var<storage,read_write> mask:array<u32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
 let n=arrayLength(&fish);let words=(n+31u)/32u;
 if(id.x>=words*n){return;}
 let i=id.x/words;let first=id.x%words*32u;let p=fish[i];var bits=0u;
 for(var b=0u;b<32u && first+b<n;b++){
  let k=first+b;
  if(i!=k && distance(p.xyz,fish[k].xyz)<=p.w){bits|=1u<<b;}
 }
 mask[id.x]=bits;
}`;
export async function createSchoolGPU(device){
 const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:device.createShaderModule({code:kernel}),entryPoint:'main'}});
 let capacity=0,count=0,input,output,read,group;
 const free=()=>{input?.destroy();output?.destroy();read?.destroy();capacity=0;count=0;group=null;};
 async function compute(points){
  const n=points.length/4,words=Math.ceil(n/32),bytes=n*words*4;
  if(!n)return new Uint32Array();
  if(n>capacity){
   free();
   const rounded=2**Math.ceil(Math.log2(n));
   const limit=device.limits.maxBufferSize;
   capacity=Math.max(rounded*16,rounded*Math.ceil(rounded/32)*4)<=limit?rounded:n;
   const maskBytes=capacity*Math.ceil(capacity/32)*4;
   input=device.createBuffer({size:capacity*16,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
   output=device.createBuffer({size:maskBytes,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
   read=device.createBuffer({size:maskBytes,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  }
  if(n!==count){
   // WGSL uses the bound input length to compute both membership and row stride.
   group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
    {binding:0,resource:{buffer:input,size:n*16}},{binding:1,resource:{buffer:output,size:bytes}}]});
   count=n;
  }
  const local=new Float32Array(n*4);
  let extent=1;
  for(let j=0;j<local.length;j+=4)for(let d=0;d<3;d++){
   local[j+d]=points[j+d]-points[d];extent=Math.max(extent,Math.abs(local[j+d]));
  }
  for(let j=3;j<local.length;j+=4)local[j]=points[j]+skin+extent*1e-6;
  device.queue.writeBuffer(input,0,local);
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
  pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(n*words/64));pass.end();
  encoder.copyBufferToBuffer(output,0,read,0,bytes);device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ,0,bytes);
  const result=new Uint32Array(read.getMappedRange(0,bytes)).slice();read.unmap();
  // Remove only conservative f32 boundary inclusions, preserving CPU parity.
  for(let j=0;j<result.length;j++){
   const i=Math.floor(j/words)*4,base=(j%words)*32;
   let bits=result[j];
   while(bits){
    const bit=31-Math.clz32(bits&-bits),k=(base+bit)*4;
    if(Math.hypot(points[i]-points[k],points[i+1]-points[k+1],points[i+2]-points[k+2])>points[i+3]+skin)result[j]&=~(1<<bit);
    bits&=bits-1;
   }
  }
  return result;
 }
 return {compute,dispose:free};
}
