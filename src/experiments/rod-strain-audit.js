// Validate complete pose histories in one readback. No GPU fence sits in the beach clock.
export async function measureRodStrains(records,gpu=globalThis.navigator?.gpu){
  const n=records.length/8,reference=new Float32Array(n);
  for(let i=0;i<n;i++){
    const o=8*i;
    reference[i]=Math.hypot(records[o+4]-records[o],records[o+5]-records[o+1],records[o+6]-records[o+2])/records[o+3]-1;
  }
  const adapter=await gpu?.requestAdapter();
  if(!adapter)return {backend:'CPU reference',samples:n,maxDifference:null,peak:reference.reduce((m,v)=>Math.max(m,Math.abs(v)),0)};
  const device=await adapter.requestDevice();
  try{
    const buffer=(size,usage)=>device.createBuffer({size,usage});
    const input=buffer(records.byteLength,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST),output=buffer(n*4,GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC),read=buffer(n*4,GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST);
    device.queue.writeBuffer(input,0,records);
    const module=device.createShaderModule({code:`
      struct Segment {a:vec4f,b:vec4f}
      @group(0) @binding(0) var<storage,read> edge:array<Segment>;
      @group(0) @binding(1) var<storage,read_write> strain:array<f32>;
      @compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
        if(id.x<arrayLength(&edge)){let e=edge[id.x];strain[id.x]=distance(e.a.xyz,e.b.xyz)/e.a.w-1.;}
      }`});
    const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}});
    const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer:input}},{binding:1,resource:{buffer:output}}]});
    const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
    pass.setPipeline(pipeline);pass.setBindGroup(0,bind);pass.dispatchWorkgroups(Math.ceil(n/64));pass.end();
    encoder.copyBufferToBuffer(output,0,read,0,n*4);device.queue.submit([encoder.finish()]);await read.mapAsync(GPUMapMode.READ);
    const values=new Float32Array(read.getMappedRange());let maxDifference=0,peak=0;
    for(let i=0;i<n;i++){maxDifference=Math.max(maxDifference,Math.abs(reference[i]-values[i]));peak=Math.max(peak,Math.abs(values[i]));}
    if(!(maxDifference<1e-5))throw Error('GPU strain disagrees with the CPU reference: '+maxDifference);
    return {backend:'WebGPU',samples:n,maxDifference,peak};
  }finally{device.destroy();}
}
