import {DecisionWorld} from './wildlife-decisions.js';

import {installWildlifeCompute} from './wildlife-compute-service.js';
import {WildlifeRunner} from './wildlife-runner.js';

// Dispatch directly from the biology worker. Only GPU broad-phase masks
// and skinning coefficients may arrive late. Transactions always run in order.
const service={postMessage:data=>bridge.onmessage({data})};
const bridge={postMessage:data=>service.onmessage({data})};
const spatial=new WildlifeRunner(bridge,true);
installWildlifeCompute(service);

let world,epoch,publishTimer,count=0,solveMs=0,ripples=[];
function publish(){
 clearTimeout(publishTimer);publishTimer=null;
 if(!count||!world)return;
 const start=performance.now(),patch=world.graph.encode(world.root);
 self.postMessage({epoch,patch,count,ripples,solveMs,spatial:{backend:spatial.backend,validated:spatial.validation,gpuKernels:spatial.gpuKernels,reason:spatial.reason,hearingQueries:spatial.stats.hearingQueries,schools:spatial.stats.schoolTicks,poses:spatial.stats.spinePoses},packMs:performance.now()-start},
  [patch.fields.buffer,patch.values.buffer]);
 count=0;solveMs=0;ripples=[];
}
self.onmessage=({data})=>{
 try{
  if(data.init){
   clearTimeout(publishTimer);publishTimer=null;count=0;solveMs=0;ripples=[];
   epoch=data.epoch;world=new DecisionWorld(data.init);world.habitat.spatial=spatial;self.postMessage({epoch,ready:true});return;
  }
  if(data.epoch!==epoch||!world)return;
  const start=performance.now();
  for(const input of data.ticks){ripples.push(...world.step(input));count++;}
  solveMs+=performance.now()-start;
  // Let consecutive physics messages run while the renderer applies the
  // previous publication. Sparse inputs still get an idle-time publication.
  if(count>=4)publish();
  else{
   self.postMessage({epoch,solved:data.ticks.at(-1).tick});
   if(!publishTimer)publishTimer=setTimeout(publish,50);
  }
 }catch(e){
  clearTimeout(publishTimer);publishTimer=null;world=null;
  self.postMessage({epoch,retry:e.message});
 }
};
