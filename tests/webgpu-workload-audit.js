import {setupTrial} from './nedo-benchmark.js';
import {createSchoolGPU,schoolCandidates} from '../src/asset-studio/wildlife-neighbors.js';

const $=id=>document.getElementById(id);
const quantile=(samples,p)=>{
 const sorted=[...samples].sort((a,b)=>a-b);
 return +sorted[Math.ceil(sorted.length*p)-1].toFixed(3);
};

async function verifySchools(device){
 const sizes=[31,32,33,65,63,64,127,128,129,512,0,31,32,1,512];
 const kernel=await createSchoolGPU(device);
 try{
  let checkedWords=0;
  for(const size of sizes){
   const points=new Float64Array(size*4);
   for(let i=0;i<size;i++)
    points.set([150000+(i%19)*.47,(i%3)*.07,-75000+Math.floor(i/19)*.49,1.85],4*i);
   const reference=schoolCandidates(points);
   const actual=await kernel.compute(points);
   if(actual.length!==reference.length||actual.some((v,i)=>v!==reference[i]))
    throw Error('Fish-school mask mismatch at '+size+' nodes');
   checkedWords+=actual.length;
  }
  return {checkedWords,sizes};
 }finally{kernel.dispose();}
}

async function clothTiming(backend,device,budget,group,cpuPose){
 const trial=await setupTrial('Layered fabric',backend,device,budget);
 try{
  trial.step(0);
  const first=await trial.read();
  let maxError=0;
  for(let b=0;b<first.length;b++)for(let k=0;k<first[b].length;k++)
   maxError=Math.max(maxError,Math.abs(first[b][k]-cpuPose[b][k])*1000);
  if(!(maxError<.1))throw Error('First sheet pose differs by '+maxError+' mm');
  for(let i=1;i<5;i++)trial.step(i);
  await trial.flush?.();
  const total=[],encode=[];
  for(let i=5;i<37;i+=group){
   const start=performance.now();
   for(let k=0;k<group;k++)trial.step(i+k);
   encode.push((performance.now()-start)/group);
   await trial.flush?.();
   total.push((performance.now()-start)/group);
  }
  const poses=await trial.read();
  if(!poses.every(body=>body.every(Number.isFinite)))throw Error('Nonfinite sheet position');
  return {ticksPerWait:group,samples:total.length,medianMsPerTick:quantile(total,.5),
   p95MsPerTick:quantile(total,.95),medianStepCallMsPerTick:quantile(encode,.5),firstPoseMaxMm:maxError};
 }finally{trial.dispose();}
}

export async function runAudit(budget,progress=()=>{}){
 const ref=await setupTrial('Layered fabric','cpu-ref',null,budget);
 let cpuPose;
 try{ref.step(0);cpuPose=await ref.read();}finally{ref.dispose();}
 let adapter,device,reason;
 try{
  adapter=await navigator.gpu?.requestAdapter({powerPreference:'high-performance'});
  device=await adapter?.requestDevice();
  if(!device)reason='No WebGPU adapter';
 }catch(error){reason=error.message;}
 const backend=device?'webgpu':'cpu-ref';
 const info={backend,precision:'fp32',budget,reason,rows:[]};
 try{
  if(device){
   const {vendor,architecture,description}=adapter.info;
   Object.assign(info,{vendor,architecture,description,
    supportsF16:adapter.features.has('shader-f16'),supportsTimestamps:adapter.features.has('timestamp-query')});
   device.pushErrorScope('validation');
   progress('Checking school masks on the GPU');
   info.schools=await verifySchools(device);
  }
  for(const group of (device?[1,4,4,1]:[1])){
   progress('Timing '+backend+' contact, '+group+' tick(s) per wait');
   info.rows.push(await clothTiming(backend,device,budget,group,cpuPose));
  }
  if(device){
   const invalid=await device.popErrorScope();
   if(invalid)throw Error(invalid.message);
  }
  return info;
 }finally{device?.destroy();}
}

$('run').onclick=async()=>{
 $('budget').disabled=$('run').disabled=true;
 $('timings').hidden=true;
 const rows=document.querySelector('tbody');
 rows.replaceChildren();
 try{
  const result=await runAudit($('budget').value,s=>{$('status').textContent=s;});
  $('result').textContent=JSON.stringify(result,null,2);
  for(const sample of result.rows){
   const row=rows.insertRow();
   for(const value of [sample.ticksPerWait,sample.medianMsPerTick,sample.p95MsPerTick,sample.medianStepCallMsPerTick])
    row.insertCell().textContent=value;
  }
  $('timings').hidden=false;
  $('status').textContent=result.backend==='webgpu'
   ?['Completed on WebGPU',result.vendor,result.architecture,result.schools.checkedWords+' school mask words matched'].filter(Boolean).join(' · ')
   :'Completed on the CPU reference · '+result.reason;
 }catch(error){$('status').textContent='Audit stopped · '+error.message;}
 finally{$('budget').disabled=$('run').disabled=false;}
};
