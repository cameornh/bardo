import {shader,reference} from './reaction.js';
import {FireBox,stepTime} from './model.js';

function timed(promise){
 let timer;
 return Promise.race([promise,new Promise((_,reject)=>{
  timer=setTimeout(()=>reject(Error('GPU timeout')),3000);
 })]).finally(()=>clearTimeout(timer));
}

// One submission and one readback per chemistry tick. The CPU owns the
// pressure iteration and all ledgers. A failed readback can be retried on
// the CPU without repeating the fuel input or advancing the clock twice.
export async function createReactionGPU(){
 const adapter=await timed(navigator.gpu?.requestAdapter());
 if(!adapter)throw Error('WebGPU unavailable');
 const device=await timed(adapter.requestDevice());
 try{
  const pipeline=await timed(device.createComputePipelineAsync({layout:'auto',
   compute:{module:device.createShaderModule({code:shader}),entryPoint:'react'}}));
  const probe=new FireBox({lit:false,wind:0});
  const count=probe.energy.length,U=GPUBufferUsage;
  const make=(size,usage)=>device.createBuffer({size,usage});
  const gas=make(count*16,U.STORAGE|U.COPY_DST),walls=make(count*4,U.STORAGE|U.COPY_DST);
  const output=make(count*8,U.STORAGE|U.COPY_SRC),uniform=make(16,U.UNIFORM|U.COPY_DST);
  const read=make(count*8,U.MAP_READ|U.COPY_DST);
  const group=device.createBindGroup({layout:pipeline.getBindGroupLayout(0),
   entries:[gas,walls,output,uniform].map((buffer,binding)=>({binding,resource:{buffer}}))});
  const state=new Float32Array(count*4),area=new Float32Array(count),params=new Float32Array(4);
  new Uint32Array(params.buffer)[3]=count;
  let error;
  device.lost.then(()=>{error=Error('GPU disconnected');});
  device.onuncapturederror=e=>{error=e.error;};
  async function solve(box,dt){
   if(error)throw error;
   if(box.energy.length!==count)throw Error('Grid changed');
   for(const k of box.grid.cells){
    state[4*k]=box.fuel[k];state[4*k+1]=box.oxygen[k];
    state[4*k+2]=box.energy[k];state[4*k+3]=box.smoke[k];
   }
   area.set(box.area);params[0]=box.capacity;params[1]=box.grid.h;params[2]=dt;
   device.queue.writeBuffer(gas,0,state);device.queue.writeBuffer(walls,0,area);device.queue.writeBuffer(uniform,0,params);
   const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
   pass.setPipeline(pipeline);pass.setBindGroup(0,group);pass.dispatchWorkgroups(Math.ceil(count/64));pass.end();
   encoder.copyBufferToBuffer(output,0,read,0,count*8);
   device.queue.submit([encoder.finish()]);
   await timed(read.mapAsync(GPUMapMode.READ));
   try{box.changes.set(new Float32Array(read.getMappedRange()));}finally{read.unmap();}
   if(error)throw error;
   for(const k of box.grid.cells)if(!Number.isFinite(box.changes[2*k]+box.changes[2*k+1]))throw Error('Invalid GPU result');
   return box.changes;
  }
  // Sweep the cold, ignition, rich, oxygen-free and hot smoky limits.
  for(const k of probe.grid.cells){
   probe.energy[k]=(k%103)*19*probe.capacity;probe.fuel[k]=k%11*1e-5;
   probe.oxygen[k]*=(k%13)/12;probe.smoke[k]=(k%7)*1e-6;
  }
  const expected=reference(probe,stepTime).slice(),actual=await solve(probe,stepTime);
  let massError=0,heatError=0;
  for(const k of probe.grid.cells){
   massError=Math.max(massError,Math.abs(actual[2*k]-expected[2*k]));
   heatError=Math.max(heatError,Math.abs(actual[2*k+1]-expected[2*k+1]));
  }
  if(!(massError<1e-10&&heatError<.0001))throw Error('GPU outside tolerance');
  // Include transfer and synchronization. Small volumes often finish
  // on the CPU before the round trip to the GPU has completed.
  async function median(run){
   const samples=[];
   for(let i=0;i<5;i++){
    const start=performance.now();await run(probe,stepTime);
    samples.push(performance.now()-start);
   }
   return samples.sort((a,b)=>a-b)[2];
  }
  const cpuMs=await median(reference),gpuMs=await median(solve);
  return {solve,massError,heatError,cpuMs,gpuMs,dispose:()=>device.destroy()};
 }catch(error){device.destroy();throw error;}
}
