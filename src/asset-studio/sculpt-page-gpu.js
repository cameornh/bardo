import {bounded,packStamps,sculptMath} from './gpu-sculpt.js';
import {brickWidth,SculptCheckpoints} from './sculpt-checkpoints.js';
import {gridSpec,sampleGridCPU} from './sculpt.js';
import {stamp} from './model.js';
import {groupSize,influence} from './sculpt-influence.js';

// Each row of workgroups covers a disjoint brick of vertices. Keep global
// coordinates and stamp indices, even for a single small patch of paint.
const code=`
struct Config {origin:vec4f,batch:vec4u};
struct Stamp {position:vec4f,size:vec4f,extra:vec4f};
struct Page {base:vec4u,extent:vec4u};
struct Bound {low:vec4f,high:vec4f};
@group(0) @binding(0) var<uniform> cfg:Config;
@group(0) @binding(1) var<storage,read> stamps:array<Stamp>;
@group(0) @binding(2) var<storage,read> pages:array<Page>;
@group(0) @binding(3) var<storage,read_write> values:array<vec2f>;
@group(0) @binding(4) var<storage,read> bounds:array<Bound>;
${sculptMath}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) gid:vec3u){
 let page=pages[gid.y];let n=page.extent.xyz;let i=gid.x;
 let first=max(cfg.batch.x,page.extent.w);
 if(i>=n.x*n.y*n.z||first>=cfg.batch.y){return;}
 let vertex=page.base.xyz+vec3u(i%n.x,(i/n.x)%n.y,i/(n.x*n.y));
 let p=cfg.origin.xyz+vec3f(vertex)*cfg.origin.w;
 let offset=page.base.w+i;
 var result=vec2f(1e6,0);
 if(first>0u){result=values[offset];}
 let size=${groupSize}u;
 let base=cfg.batch.z;
 for(var block=(first-base)/size;base+block*size<cfg.batch.y;block++){
  let b=bounds[block];
  let delta=p-clamp(p,b.low.xyz,b.high.xyz);
  let reach=b.high.w+abs(result.x)*b.low.w;
  if(dot(delta,delta)>reach*reach){continue;}
  let start=base+block*size;
  for(var j=max(first,start);j<min(start+size,cfg.batch.y);j++){
   let s=stamps[j-base];let d=sdf(p,s);
   if(s.position.w==2.){if(d<=0.){result.y=f32(j);}}
   else if(s.position.w==1.){result.x=-smin(-result.x,d,s.extra.x);}
   else{if(d<result.x){result.y=f32(j);}result.x=smin(result.x,d,s.extra.x);}
  }
 }
 values[offset]=result;
}`;

async function runBatch(gpu,pipeline,{tasks,grid:g,stamps,end,stops,stats}){
 const device=gpu.device,usage=GPUBufferUsage,buffers=[];
 const make=(size,flags)=>{
  const b=device.createBuffer({size,usage:flags});
  buffers.push(b);return b;
 };
 const first=Math.min(...tasks.map(t=>t.start));
 const firstStop=stops.findIndex(at=>at>first);
 const count=tasks.reduce((sum,t)=>sum+t.page.count,0),bytes=count*8;
 const table=new Uint32Array(tasks.length*8),field=new Float32Array(2*count);
 let base=0;
 for(const [i,t] of tasks.entries()){
  const {page,start,input}=t;
  table.set([...page.origin,base,...page.size,start],8*i);
  if(input)field.set(input,2*base);
  base+=page.count;
  // Only an upper bound here. The shader skips distant groups per sample.
  stats.scheduledEvaluations=(stats.scheduledEvaluations??0)+page.count*(end-start);
 }
 try{
  const ops=packStamps(stamps,first,end),groups=influence(stamps,first,end);
  const config=make(32,usage.UNIFORM|usage.COPY_DST);
  const marks=make(ops.byteLength,usage.STORAGE|usage.COPY_DST);
  const pages=make(table.byteLength,usage.STORAGE|usage.COPY_DST);
  const bounds=make(groups.byteLength,usage.STORAGE|usage.COPY_DST);
  const values=make(bytes,usage.STORAGE|usage.COPY_DST|usage.COPY_SRC);
  const totalBytes=bytes*(stops.length-firstStop);
  const read=make(totalBytes,usage.MAP_READ|usage.COPY_DST);
  const bind=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
   entries:[config,marks,pages,values,bounds].map((buffer,binding)=>({binding,resource:{buffer}}))});
  const begin=performance.now();
  device.queue.writeBuffer(config,0,new Float32Array([...g.origin,g.h]));
  device.queue.writeBuffer(marks,0,ops);
  device.queue.writeBuffer(pages,0,table);
  device.queue.writeBuffer(bounds,0,groups);
  if(tasks.some(t=>t.input))device.queue.writeBuffer(values,0,field);
  // Keep dispatches short, but avoid a browser round trip after every
  // dispatch when a full scene is competing for GPU time. Queue order
  // guarantees each dispatch sees its own config and the previous field.
  const commandsPerFence=8;
  let pending=0,stop=firstStop;
  for(let start=first;start<end;){
   if(gpu.failed)throw Error(gpu.error||'GPU lost');
   const next=Math.min(stops[stop],start+64);
   device.queue.writeBuffer(config,16,new Uint32Array([start,next,first,0]));
   const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
   pass.setPipeline(pipeline);pass.setBindGroup(0,bind);
   pass.dispatchWorkgroups(Math.ceil(brickWidth**3/64),tasks.length);
   pass.end();
   if(next===stops[stop]&&next<end){
    encoder.copyBufferToBuffer(values,0,read,bytes*(stop-firstStop),bytes);
    stop++;
   }
   device.queue.submit([encoder.finish()]);
   start=next;
   if(++pending===commandsPerFence&&start<end){
    await bounded(device.queue.onSubmittedWorkDone(),'Sculpt pages');
    pending=0;
   }
  }
  // Queue the copy immediately after the last dispatch. Measuring the
  // compute fence separately must not delay the copy by a round trip.
  const computed=device.queue.onSubmittedWorkDone().then(()=>performance.now());
  const encoder=device.createCommandEncoder();
  encoder.copyBufferToBuffer(values,0,read,totalBytes-bytes,bytes);
  device.queue.submit([encoder.finish()]);
  const [copied]=await bounded(Promise.all([computed,read.mapAsync(GPUMapMode.READ)]),'Sculpt page readback');
  stats.computeMs+=copied-begin;
  if(gpu.failed)throw Error(gpu.error||'GPU lost during sculpt readback');
  const result=new Float32Array(read.getMappedRange());
  let i=0;
  for(let j=firstStop;j<stops.length;j++)for(const t of tasks){
   const next=i+2*t.page.count;
   if(j===stops.length-1)t.output=result.slice(i,next);
   else if(stops[j]>t.start)(t.snapshots??=[])[j]=result.slice(i,next);
   i=next;
  }
  read.unmap();
  stats.readbackBytes+=totalBytes;
  stats.readbackMs+=performance.now()-copied;
 }finally{for(const buffer of buffers)buffer.destroy();}
}

async function run(gpu,pipeline,cache,key,g,stamps){
 for(const batch of cache.batches(key,g,stamps,true))await runBatch(gpu,pipeline,batch);
 return cache.values;
}

// Validate the second dispatch layout on first use, including a partial
// boundary brick, a checkpoint restore, a cut and an absolute paint index.
async function prepare(gpu){
 const device=gpu.device;
 const module=device.createShaderModule({label:'Studio sculpt pages',code});
 const pipeline=await bounded(device.createComputePipelineAsync({layout:'auto',compute:{module,entryPoint:'main'}}),'Sculpt page compiler');
 const ops=[stamp('box','add',[0,0,0],[.63,.59,.55])];
 for(let i=1;i<64;i++)ops.push(stamp('sphere','paint',[i*.01,.48,0],[.21,.25,.45]));
 ops.push(stamp('capsule','subtract',[.23,.4,.1],[.2,.16,.2],'stone',.04),
   stamp('box','paint',[.24,.47,.03],[.26,.27,.29]));
 const cache=new SculptCheckpoints(),g=gridSpec(ops,.19);
 let maximumError=0,materialErrors=0;
 for(const n of [66,64,65]){
  const stamps=ops.slice(0,n),cpu=sampleGridCPU(stamps,g),values=await run(gpu,pipeline,cache,'probe',g,stamps);
  for(let i=0;i<values.length;i+=2){
   maximumError=Math.max(maximumError,Math.abs(values[i]-cpu[i]));
   if(values[i+1]!==cpu[i+1])materialErrors++;
  }
 }
 gpu.pageValidation={maximumError,materialErrors,points:g.count*3};
 if(!(maximumError<2e-5)||materialErrors)throw Error('GPU sculpt page mismatch: '+JSON.stringify(gpu.pageValidation));
 return pipeline;
}

export async function sampleCheckpointGPU(gpu,cache,key,grid,stamps){
 if(gpu.failed||gpu.busy)throw Error('GPU sculpt unavailable or busy');
 gpu.busy=true;
 try{
  gpu.pagePipeline??=await prepare(gpu);
  return await run(gpu,gpu.pagePipeline,cache,key,grid,stamps);
 }finally{gpu.busy=false;}
}
