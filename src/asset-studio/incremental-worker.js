import {SculptCachePool} from './sculpt-incremental.js';
import {SculptFieldPool,sampleCheckpointCPU} from './sculpt-checkpoints.js';
import {bakeFast,extractSurfaceFast} from './sculpt-fast.js';
import {bakeCPU,extractSurface,gridSpec} from './sculpt.js';

const cache=new SculptCachePool(),cpu=new SculptFieldPool();
self.onmessage=({data})=>{
 const {key,id,stamps,spacing,optimized,incremental,paged}=data;
 try{
  let {grid,values,pageStats}=data;
  // Compare time origins across threads. Includes message preparation,
  // delivery and waiting for an available worker.
  const delivery=data.sentAt?performance.timeOrigin+performance.now()-data.sentAt:0;
  if(paged&&!values){
   grid=gridSpec(stamps,spacing);
   const start=performance.now();
   // A dense cold replay may take longer than the normal watchdog. Renew
   // it only on completed pages, so a stalled worker still times out.
   let last=start;
   const part=incremental?key:null,field=cpu.take(part,grid);
   values=sampleCheckpointCPU(field,part,grid,stamps,()=>{
    const now=performance.now();
    if(now-last>=2000){self.postMessage({id,progress:true});last=now;}
   });
   cpu.retain(field);
   pageStats=field.stats;
   pageStats.computeMs=performance.now()-start;
  }
  const start=performance.now();
  let surface,stats;
  if(incremental&&optimized&&key){
   ({surface,stats}=cache.update(key,stamps,spacing,grid?{grid,values,paged}:undefined));
  }else{
   cache.drop(key);
   surface=grid?(optimized?extractSurfaceFast:extractSurface)(values,grid,stamps):
    (optimized?bakeFast:bakeCPU)(stamps,spacing);
   stats={mode:'full reference'};
  }
  if(paged){
   Object.assign(stats,pageStats,{mode:'checkpointed',source:data.grid?'gpu':'cpu',
    deliveryMs:Math.max(0,delivery),extractMs:performance.now()-start});
  }
  self.postMessage({id,surface,stats});
 }catch(e){
  cache.drop(key);cpu.clear();self.postMessage({id,error:e.message});
 }
};
