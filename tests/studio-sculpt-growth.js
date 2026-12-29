import {Baker} from '../src/asset-studio/baker.js';
import {gridSpec} from '../src/asset-studio/sculpt.js';
import {stamp} from '../src/asset-studio/model.js';
import {bakeFast,extractSurfaceFast,sampleGridFast} from '../src/asset-studio/sculpt-fast.js';
import {SculptCheckpoints} from '../src/asset-studio/sculpt-checkpoints.js';
import {sampleCheckpointGPU} from '../src/asset-studio/sculpt-page-gpu.js';
import {coilVase,growRim} from './studio-long-sculpt-fixture.js';

const button=document.querySelector('#run'),out=document.querySelector('#result');
const check=(ok,msg)=>{if(!ok)throw Error(msg);};
const round=x=>Math.round(x*10)/10;

// The same stroke shifts the origin at both spacings. On the finer grid
// it also crosses the sample budget and must resample at a new spacing.
async function compare(baker,gpu,report,verify=true){
 const base=coilVase().assets[0].parts[0].stamps;
 const rim=growRim();rim.position[0]*=-1;
 const extended=base.concat(rim);
 const source=gpu?'gpu':'cpu',rows=report[source]=[];
 async function edit(label,key,ops,spacing,reference=false){
  const t=performance.now();
  const surface=await baker.bake(ops,spacing,gpu,true,{key,retainField:true,gpuIncremental:true});
  const ms=performance.now()-t,s=baker.lastStats,g=gridSpec(ops,spacing);
  check(s.source===source,'Unexpected backend change');
  rows.push({label,key,marks:ops.length,spacing,h:g.h,samples:g.count,ms:round(ms),
   compute:round(s.computeMs),read:round(s.readbackMs),extract:round(s.extractMs),delivery:round(s.deliveryMs),
   reused:s.reusedSamples,readBytes:s.readbackBytes,checkpointBytes:s.retainedBytes??s.checkpointBytes});
  out.textContent=JSON.stringify(report,null,2);
  if(reference&&verify){
   const full=gpu?extractSurfaceFast(await baker.gpu.sample(ops,g),g,ops):bakeFast(ops,spacing);
   check(JSON.stringify(surface)===JSON.stringify(full),source+' full replay mismatch at '+label);
  }
  return surface;
 }
 for(const h of [.093,.05]){
  const a=await edit('open','vase',base,h);
  const b=await edit('grow low','vase',extended,h,true);
  const undo=await edit('undo','vase',base,h);
  const redo=await edit('redo','vase',extended,h);
  check(JSON.stringify(undo)===JSON.stringify(a)&&JSON.stringify(redo)===JSON.stringify(b),'Grid restore changed the surface');
 }
 // Distinct histories and material order. Alternate three parts on every
 // pass, first with geometry, then with localized paint.
 const parts=[0,1,2].map(i=>base.concat(stamp('box','subtract',[.2*i,.63,.8],[.17,.17,.14])));
 for(let pass=0;pass<3;pass++)for(const [i,ops] of parts.entries()){
  if(pass)for(let j=0;j<96;j++){
   const angle=i*2+j*.02;
   ops.push(stamp('sphere',pass===1?'add':'paint',[.82*Math.cos(angle),.93+.05*Math.sin(4*angle),.82*Math.sin(angle)],
    [.083,.06,.071],['clay','wood','bronze'][i],.018));
  }
  await edit(['select','smear','paint'][pass],'part'+i,ops,.093,pass===2);
 }
}

// Compare all vertices against the unpruned GPU shader, including marks
// with different aspect ratios, smooth blends, and a nonaligned append.
// Use a separate CPU comparison for floating point drift.
async function checkFields(gpu){
 const ops=[stamp('box','add',[-.3,.19,-.13],[.71,.52,.61],'clay',.045)];
 for(let i=1;i<211;i++){
  const p=i%13<8?[6,.06*i,4]:[.81*Math.cos(i),.65*Math.sin(3*i),.52*Math.sin(i)];
  ops.push(stamp(['sphere','capsule','box'][i%3],['add','paint','subtract'][Math.floor(i/3)%3],p,
   [.028+.033*(i%7),.217+.13*(i%4),.287],i%2?'wood':'bronze',.043*(i%11)));
 }
 const cache=new SculptCheckpoints(),grid={h:.137,origin:[-1.13,-1.27,-.947],dims:[19,18,15],count:19*18*15};
 let samples=0,maxError=0,winningDifferences=0;
 for(const n of [71,211,192,128,211,64,211]){
  const stamps=ops.slice(0,n);
  const values=await sampleCheckpointGPU(gpu,cache,'bounds',grid,stamps);
  if(n===192||n===128)check(cache.stats.checkpointSamples===grid.count&&!cache.stats.readbackBytes,
   'Intermediate GPU undo point was lost');
  const full=await gpu.sample(stamps,grid);
  const cpu=sampleGridFast(stamps,grid);
  for(let i=0;i<values.length;i+=2){
   check(Object.is(full[i],values[i])&&full[i+1]===values[i+1],'GPU replay changed a field sample');
   maxError=Math.max(maxError,Math.abs(cpu[i]-values[i]));
   if(cpu[i+1]!==values[i+1])winningDifferences++;
   samples++;
  }
 }
 check(maxError<2e-5&&!winningDifferences,'CPU and GPU differed on mixed strokes');
 return {samples,maxError,winningDifferences};
}

button.onclick=async()=>{
 button.disabled=true;delete out.dataset.passed;
 const baker=new Baker(()=>{},{incremental:true,longHistories:true}),report={};
 try{
  await baker.init();
  report.backend=baker.backend;
  if(baker.gpu){
   await compare(baker,true,report);
   report.validation=baker.gpu.pageValidation;
   report.mixedFields=await checkFields(baker.gpu);
  }
  await compare(baker,false,report);
  out.textContent=JSON.stringify(report,null,2);
  out.dataset.passed='true';
 }catch(e){
  out.textContent=e.stack+'\n'+JSON.stringify(report,null,2);out.dataset.passed='false';
 }finally{baker.dispose();button.disabled=false;}
};
