// An animal can move up to this distance from its sampled position before it
// must query all current events. The extra radius only affects the broad phase.
export const hearingMargin=.75;

export function audibleCandidates(listeners,sources){
 const count=listeners.length/3,words=Math.ceil(sources.length/128);
 const result=new Uint32Array(count*words);
 for(let n=0;n<count;n++){
  const i=n*3;
  for(let j=0;j<sources.length;j+=4){
   if(sources[j+3]<0)continue;
   const dx=listeners[i]-sources[j],dy=(listeners[i+1]-sources[j+1])*.65,dz=listeners[i+2]-sources[j+2];
   if(dx*dx+dy*dy+dz*dz<=(sources[j+3]+hearingMargin)**2){
    const s=j/4;
    result[n*words+(s>>>5)]|=1<<(s&31);
   }
  }
 }
 return result;
}

const code=`
@group(0) @binding(0) var<storage,read> ears:array<vec4f>;
@group(0) @binding(1) var<storage,read> events:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> result:array<u32>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id:vec3u){
 let words=(arrayLength(&events)+31u)/32u;
 if(id.x>=arrayLength(&ears)*words){return;}
 let eye=ears[id.x/words].xyz;
 let start=(id.x%words)*32u;
 var bits=0u;
 for(var k=0u;k<32u && start+k<arrayLength(&events);k++){
  let e=events[start+k];
  let v=(eye-e.xyz)*vec3f(1,.65,1);
  if(e.w>=0 && dot(v,v)<=e.w*e.w){bits|=1u<<k;}
 }
 result[id.x]=bits;
}`;

// Use a conservative floating-point margin here. The live encounter always
// evaluates range, intensity and looming in double precision.
export async function createHearingGPU(device){
 const pipeline=await device.createComputePipelineAsync({layout:'auto',compute:{module:device.createShaderModule({code}),entryPoint:'main'}});
 let ears,events,output,read,capacity=0,eventCount=0;
 const dispose=()=>{ears?.destroy();events?.destroy();output?.destroy();read?.destroy();};
 return {dispose,async compute(listeners,sources){
  const n=listeners.length/3,m=sources.length/4,words=Math.ceil(m/32);
  if(!n||!m)return new Uint32Array();
  if(n>capacity||m!==eventCount){
   dispose();capacity=2**Math.ceil(Math.log2(n));eventCount=m;
   const input=size=>device.createBuffer({size,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
   ears=input(16*capacity);events=input(16*m);
   output=device.createBuffer({size:4*capacity*words,usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_SRC});
   read=device.createBuffer({size:4*capacity*words,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ});
  }
  const local=new Float32Array(4*n),signals=new Float32Array(4*m);
  let extent=1;
  for(let i=0;i<n;i++)for(let k=0;k<3;k++){
   local[4*i+k]=listeners[3*i+k]-listeners[k];extent=Math.max(extent,Math.abs(local[4*i+k]));
  }
  for(let i=0;i<signals.length;i+=4)for(let k=0;k<3;k++){
   signals[i+k]=sources[i+k]-listeners[k];extent=Math.max(extent,Math.abs(signals[i+k]));
  }
  for(let i=3;i<signals.length;i+=4)signals[i]=sources[i]<0?-1:sources[i]+hearingMargin+extent*1e-6;
  device.queue.writeBuffer(ears,0,local);device.queue.writeBuffer(events,0,signals);
  const bytes=4*n*words;
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:[
   {binding:0,resource:{buffer:ears,size:16*n}},{binding:1,resource:{buffer:events}},{binding:2,resource:{buffer:output,size:bytes}}]});
  const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
  pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(n*words/64));pass.end();
  encoder.copyBufferToBuffer(output,0,read,0,bytes);device.queue.submit([encoder.finish()]);
  await read.mapAsync(GPUMapMode.READ,0,bytes);
  const mask=new Uint32Array(read.getMappedRange(0,bytes)).slice();read.unmap();return mask;
 }};
}
