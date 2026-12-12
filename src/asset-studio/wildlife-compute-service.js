import {predictInsects} from './wildlife-insect-motion.js';
import {activityClimate,guildActivity} from './wildlife-activity.js';
import {spineOffsets,createSpineGPU} from './wildlife-spines.js';
import {reserveRates,reserveInputs,reserveOutputs} from './wildlife-metabolism.js';
import {schoolCandidates,createSchoolGPU} from './wildlife-neighbors.js';
import {audibleCandidates,createHearingGPU} from './wildlife-events.js';

// The helper and the authoritative decision worker use the same validated kernels.
export function installWildlifeCompute(port){
let kernels,device,validation=null,reason;
const kernelNames=()=>Object.keys(kernels??{});
const backend=()=>!kernels?'CPU worker':validation?'WebGPU worker':'WebGPU + CPU worker';

async function initialize(){
 try{
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter)throw Error('WebGPU adapter unavailable');
  device=await adapter.requestDevice();
  device.lost.then(info=>{kernels=null;reason=info.message||'WebGPU device lost';});
  const [school,spines,hearing]=await Promise.all([createSchoolGPU(device),createSpineGPU(device),createHearingGPU(device)]);
  // Include a 32-bit word boundary, ties, a silent source and a far world origin.
  const probe=new Float64Array(41*4),ears=new Float64Array(41*3);
  for(let i=0;i<41;i++){
   probe.set([150000+(i%9)*.5,i%2*.25,-75000+Math.floor(i/9)*.5,1.5],4*i);
   ears.set(probe.subarray(4*i,4*i+3),3*i);
  }
  const signals=probe.slice();signals[3]=-1;
  const shapes=new Float64Array([
   .22,4.4,3.2,.035,1,.015,.54,2, .12,6.4,100000,.02,.37,-.001,-.32,0,
   .75,9.2,-123456,.14,.9,-.08,.65,1, .51,Math.PI,Math.PI/2,.16,1,.09,-.8,0
  ]);
  const exact=new Float64Array(shapes.length/2);
  for(let i=0;i<shapes.length;i+=8)spineOffsets(shapes,i,exact,i/2);
  const [neighbors,pose,events]=await Promise.all([school.compute(probe),spines.compute(shapes),hearing.compute(ears,signals)]);
  const reference=schoolCandidates(probe),audible=audibleCandidates(ears,signals);
  // Hearing may conservatively include another slot. It must never omit one.
  const checked={},failed=[];
  if(neighbors.length===reference.length&&neighbors.every((v,i)=>v===reference[i]))checked.school=school;
  else failed.push('school neighbors');
  if(pose.length===exact.length&&pose.every((v,i)=>Math.abs(v-exact[i])<1e-6))checked.spines=spines;
  else failed.push('spine offsets');
  if(events.length===audible.length&&events.every((v,i)=>((v&audible[i])>>>0)===audible[i]))checked.hearing=hearing;
  else failed.push('hearing');
  validation=failed.length===0;
  if(!validation)reason='Using CPU reference for '+failed.join(', ');
  if(!checked.school)school.dispose();
  if(!checked.spines)spines.dispose();
  if(!checked.hearing)hearing.dispose();
  if(Object.keys(checked).length)kernels=checked;
 }catch(error){reason=error.message;device?.destroy();}
 port.postMessage({ready:true,backend:backend(),validation,gpuKernels:kernelNames(),reason});
}
const ready=initialize();

port.onmessage=async({data})=>{
 await ready;
 const count=data.reserves.length/reserveInputs;
 const reserves=new Float64Array(count*reserveOutputs);
 for(let i=0;i<count;i++)reserveRates(data.reserves,i*reserveInputs,reserves,i*reserveOutputs);
 let activity;
 if(data.activity){
  const a=data.activity,forcing=activityClimate(a.climate,{speed:a.speed},{cloudCover:a.cloud,rainIntensity:a.rain});
  activity=Object.fromEntries(a.guilds.map(g=>[g,guildActivity(g,forcing)]));
 }
 const insects=data.insects&&predictInsects(data.insects.rows,data.insects.dt,data.insects.seaLevel,data.insects.player);
 let mask,offsets,audible;
 if(kernels){
  try{
   [mask,offsets,audible]=await Promise.all([
    data.points&&kernels.school?.compute(data.points),kernels.spines?.compute(data.shapes),
    data.listeners&&kernels.hearing?.compute(data.listeners,data.sources)]);
  }catch(error){kernels=null;reason=error.message;device.destroy();}
 }
 if(data.points&&!mask)mask=schoolCandidates(data.points);
 if(data.listeners&&!audible)audible=audibleCandidates(data.listeners,data.sources);
 if(!offsets){
  offsets=new Float64Array(data.shapes.length/2);
  for(let i=0;i<data.shapes.length;i+=8)spineOffsets(data.shapes,i,offsets,i/2);
 }
 const buffers=[reserves.buffer,offsets.buffer];
 if(mask)buffers.push(mask.buffer);
 if(audible)buffers.push(audible.buffer);
 port.postMessage({insects,mask,backend:backend(),gpuKernels:kernelNames(),reason,reserves,offsets,activity,audible},buffers);
};
}
