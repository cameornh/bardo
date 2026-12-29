import {SculptGPU} from './gpu-sculpt.js';
import {gridSpec} from './sculpt.js';
import {SculptFieldPool} from './sculpt-checkpoints.js';
import {sampleCheckpointGPU} from './sculpt-page-gpu.js';
import {LIMITS} from './model.js';
export class Baker{
 constructor(onStatus,{incremental=false,longHistories=false}={}){this.longHistories=longHistories;this.incremental=incremental;this.status=onStatus;this.backend='CPU worker';this.next=0;this.waiting=new Map();this.createWorker();}
 createWorker(){
  this.worker=this.incremental?new Worker(new URL('./incremental-worker.js',import.meta.url),{type:'module'}):
   new Worker(new URL('./bake-worker.js',import.meta.url),{type:'module'});
  this.worker.onmessage=({data})=>{
   const job=this.waiting.get(data.id);
   if(!job)return;
   clearTimeout(job.timer);
   if(data.progress){job.timer=setTimeout(job.timeout,15000);return;}
   this.waiting.delete(data.id);
   this.lastStats=data.stats;
   data.error?job.reject(Error(data.error)):job.resolve(data.surface);
  };
  this.worker.onerror=e=>this.resetWorker(e.message);
 }
 resetWorker(message){this.worker.terminate();for(const job of this.waiting.values()){clearTimeout(job.timer);job.reject(Error(message));}this.waiting.clear();if(!this.disposed)this.createWorker();}
 async init(){if(this.initializing)return this.initializing;this.initializing=this.prepareGPU().finally(()=>{this.initializing=null;});return this.initializing;}
 async prepareGPU(){const candidate=new SculptGPU();this.preparing=candidate;try{await candidate.init();if(this.disposed)throw Error('Studio closed');this.validation=await candidate.validate();if(this.disposed)throw Error('Studio closed');this.gpu=candidate;this.backend='WebGPU sculpt + CPU surface extraction';}catch(e){candidate.dispose();this.gpu=null;this.backend='CPU worker reference';this.validation={pass:false,fallback:true,reason:e.message};}finally{this.preparing=null;}this.status(this.backend);}
 async bake(stamps,spacing,useGPU=true,optimized=false,options={}){
  const grid=gridSpec(stamps,spacing);
  const reuse=this.incremental&&optimized&&options.incremental!==false;
  const key=reuse&&options.retainField?options.key:null;
  // Preserve the existing editor path up to the original stamp budget.
  const paged=!!grid&&this.incremental&&this.longHistories&&stamps.length>LIMITS.stamps;
  let values,pageStats;
  if(grid&&this.gpu&&!this.gpu.failed&&useGPU){
   try{
    if(paged){
     this.pages??=new SculptFieldPool();
     const field=this.pages.take(key,grid);
     values=await sampleCheckpointGPU(this.gpu,field,key,grid,stamps);
     this.pages.retain(field);
     pageStats=field.stats;
    }else values=await this.gpu.sample(stamps,grid,key);
   }catch(e){
    this.status('CPU worker fallback · '+e.message);
    this.gpu.dispose();this.gpu=null;this.pages=null;this.backend='CPU worker reference';
   }
  }
  if(this.disposed)throw Error('Studio closed');
  const id=++this.next;
  return new Promise((resolve,reject)=>{
   const timeout=()=>this.resetWorker('Surface bake timed out; worker stopped');
   this.waiting.set(id,{resolve,reject,timeout,timer:setTimeout(timeout,15000)});
   // With a sampled field the worker only needs the winning indices' names.
   // Share each material record across all of its marks in the message.
   if(paged&&values){
    const materials=new Map();
    stamps=stamps.map(({materialId,pigment})=>{
     if(pigment)return {materialId,pigment};
     if(!materials.has(materialId))materials.set(materialId,{materialId});
     return materials.get(materialId);
    });
   }
   const sentAt=paged?performance.timeOrigin+performance.now():undefined;
   this.worker.postMessage({id,stamps,spacing,optimized,key:options.key,paged,pageStats,sentAt,
    incremental:reuse&&(!values||options.gpuIncremental===true),...(values?{grid,values}:{})},values?[values.buffer]:[]);
  });
 }
 dispose(){this.disposed=true;this.preparing?.dispose();this.gpu?.dispose();this.pages=null;this.resetWorker('Studio closed');}
}
