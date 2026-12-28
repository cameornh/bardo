import {Baker} from '../src/asset-studio/baker.js';
import {gridSpec} from '../src/asset-studio/sculpt.js';
import {bakeFast,extractSurfaceFast,sampleGridFast} from '../src/asset-studio/sculpt-fast.js';
import {SculptCheckpoints} from '../src/asset-studio/sculpt-checkpoints.js';
import {sampleCheckpointGPU} from '../src/asset-studio/sculpt-page-gpu.js';
import {coilVase,localPaint,growRim} from './studio-long-sculpt-fixture.js';

const run=document.querySelector('#run'),out=document.querySelector('#result');
const require=(ok,label)=>{if(!ok)throw Error(label);};
const median=values=>values.slice().sort((a,b)=>a-b)[Math.floor(values.length/2)];
const round=n=>Math.round(n*10)/10;

async function crossCheck(gpu){
 const ops=coilVase().assets[0].parts[0].stamps.concat(localPaint());
 const g=gridSpec(ops,.174),cpu=sampleGridFast(ops,g);
 const values=await sampleCheckpointGPU(gpu,new SculptCheckpoints(),'compare',g,ops);
 let maxError=0,materialErrors=0,signErrors=0;
 for(let i=0;i<values.length;i+=2){
  maxError=Math.max(maxError,Math.abs(cpu[i]-values[i]));
  if((cpu[i]<0)!==(values[i]<0))signErrors++;
  if(ops[values[i+1]].materialId!==ops[cpu[i+1]].materialId)materialErrors++;
 }
 require(maxError<2e-5&&!materialErrors&&!signErrors,'CPU and GPU disagreed on the long sculpt');
 return {samples:g.count,maxError,materialErrors,signErrors};
}

async function check(baker,gpu,report){
 const key='vessel',spacing=.093,base=coilVase().assets[0].parts[0].stamps;
 const rows=[],options={key,retainField:true,gpuIncremental:true};
 const source=gpu?'gpu':'cpu';
 report[source]=rows;
 async function measure(name,stamps,verify=true){
  const t=performance.now();
  const surface=await baker.bake(stamps,spacing,gpu,true,options);
  const ms=performance.now()-t,stats=baker.lastStats;
  require(stats.source===source,'Unexpected backend change');
  const row={name,marks:stamps.length,ms:round(ms),sample:round(stats.computeMs),
   read:round(stats.readbackMs),extract:round(stats.extractMs),samples:stats.gridSamples,
   reused:stats.reusedSamples,restored:stats.checkpointSamples,readBytes:stats.readbackBytes,
   checkpoints:stats.checkpointBytes,workerBytes:stats.bytes,rebuilt:stats.rebuiltBricks,bricks:stats.totalBricks};
  if(verify){
   // The reference has no checkpoints and never reuses an extraction.
   const grid=gridSpec(stamps,spacing);
   const full=gpu?extractSurfaceFast(await baker.gpu.sample(stamps,grid),grid,stamps):bakeFast(stamps,spacing);
   require(JSON.stringify(surface)===JSON.stringify(full),source+' surface mismatch at '+name);
  }
  rows.push(row);
  out.textContent=JSON.stringify(report,null,2);
  return row;
 }
 const cold=await measure('open',base);
 require(!cold.reused,'Unexpected cold cache hit');
 const painted=base.slice(),edits=[];
 for(let i=0;i<7;i++){
  painted.push(localPaint(i));
  const edit=await measure('paint '+(i+1),painted,i===6);
  if(gpu)require(edit.readBytes>0&&edit.readBytes<edit.samples*8,'Expected page-only readback');
  require(edit.rebuilt<edit.bricks,'Local edit rebuilt the entire surface');
  edits.push(edit);
 }
 report[source+'MedianPaint']=Object.fromEntries(['ms','sample','read','extract','readBytes'].map(k=>[k,median(edits.map(r=>r[k]))]));
 for(const n of [2048,1984,1920]){
  const undo=await measure('undo',base.slice(0,n));
  require(undo.restored===undo.samples&&!undo.readBytes,'Checkpoint restore required resampling');
 }
 const redo=await measure('redo',base);
 require(redo.restored===redo.samples&&!redo.readBytes,'Redo required resampling');
 const wide=await measure('grow',base.concat(growRim()));
 require(wide.reused>0&&wide.reused<wide.samples,'Interior not reused on expansion');
 const limit=base.concat(base.map(s=>({...s,mode:'paint'})));
 await measure('limit',limit);
 const restore=await measure('remove 64',limit.slice(0,-64));
 require(restore.restored===restore.samples,'Could not recover previous 64 marks');
}

run.onclick=async()=>{
 run.disabled=true;
 delete out.dataset.passed;
 const report={};
 const baker=new Baker(message=>out.textContent=message,{incremental:true,longHistories:true});
 try{
  await baker.init();
  report.backend=baker.backend;
  if(baker.gpu){
   await check(baker,true,report);
   report.validation=baker.gpu.pageValidation;
   report.longValidation=await crossCheck(baker.gpu);
  }
  await check(baker,false,report);
  const {checkFloorProjection}=await import('./studio-floor-projection.js');
  report.floor=checkFloorProjection();
  out.textContent=JSON.stringify(report,null,2);
  out.dataset.passed='true';
 }catch(error){
  out.textContent=error.stack+'\n'+JSON.stringify(report,null,2);
  out.dataset.passed='false';
 }finally{baker.dispose();run.disabled=false;}
};
