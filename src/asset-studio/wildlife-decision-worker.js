import {beachDecisionSteps} from './playback-pacing.js';
import {missingDunes} from './island-shore/aeolian.js';
import {DecisionWorld} from './wildlife-decisions.js';
import {WildlifeState} from './wildlife-state.js';
import {bindShelterSurvey} from './shelter-geometry.js';

import {installWildlifeCompute} from './wildlife-compute-service.js';
import {WildlifeRunner} from './wildlife-runner.js';

// Dispatch directly from the biology worker. Only GPU broad-phase masks
// and skinning coefficients may arrive late. Transactions always run in order.
const service={postMessage:data=>bridge.onmessage({data})};
const bridge={postMessage:data=>service.onmessage({data})};
const spatial=new WildlifeRunner(bridge,true);
installWildlifeCompute(service);
const duneSurvey={},shelterSurvey={};

let loads=[],world,preview,epoch,publishTimer,count=0,solveMs=0,ripples=[];
// Diagnostic runs compare clocks across worker and window time origins.
// Include completed ticks in the early reply too. A later reset can
// cancel a scheduled publication before its patch is ever sent.
let timing;
function stamp(){
 if(timing)return {origin:performance.timeOrigin,ticks:timing,posted:performance.now()};
}
function publish(){
 clearTimeout(publishTimer);publishTimer=null;
 if(!count||!world)return;
 const start=performance.now(),patch=world.graph.encode(world.root);
 self.postMessage({epoch,patch,count,ripples,loads,solveMs,spatial:{backend:spatial.backend,validated:spatial.validation,gpuKernels:spatial.gpuKernels,reason:spatial.reason,hearingQueries:spatial.stats.hearingQueries,schools:spatial.stats.schoolTicks,poses:spatial.stats.spinePoses},packMs:performance.now()-start,timing:stamp()},
  [patch.fields.buffer,patch.values.buffer]);
 count=0;solveMs=0;ripples=[];loads=[];timing=undefined;
}
self.onmessage=({data})=>{
 try{
  if(data.preview){
   // Compile decisions, terrain queries and delta encoding on disposable
   // state during startup. Decode the untouched packet again for Play so
   // neither the clock, random streams nor a single meal can leak across.
   if(data.warm){
    const {input,props,material,coastVersion}=data.warm;
    const {seed,climate,barrierRunup}=input;
    const dry=new DecisionWorld({state:data.preview,seed,climate,barrierRunup,props,material,coastVersion});
    dry.habitat.duneSurvey=duneSurvey;
    bindShelterSurvey(dry.habitat.land,shelterSurvey);
    const until=performance.now()+3900;
    for(let tick=1;tick<=24&&performance.now()<until;tick++){
     dry.step({...input,tick,heardThrough:tick-1,dt:beachDecisionSteps/120});
     if(tick%2===0)dry.graph.encode(dry.root);
    }
   }
   const graph=new WildlifeState();
   graph.encode(graph.apply(data.preview));
   graph.rows=null;
   preview=graph;
   self.postMessage({prepared:true,epoch:data.epoch,dunes:missingDunes(duneSurvey,data.warm?.dunes)});return;
  }
  if(data.init){
   clearTimeout(publishTimer);publishTimer=null;count=0;solveMs=0;ripples=[];
   loads=[];epoch=data.epoch;timing=undefined;
   if(data.primed&&!preview)throw Error('Missing wildlife preview');
   world=new DecisionWorld(data.init,data.primed?preview:undefined);preview=null;
   world.habitat.duneSurvey=duneSurvey;
   bindShelterSurvey(world.habitat.land,shelterSurvey);
   world.habitat.spatial=spatial;self.postMessage({epoch,ready:true});return;
  }
  if(data.epoch!==epoch||!world)return;
  const start=performance.now();
  for(const input of data.ticks){
   const begin=data.traceDecisionTimes&&performance.now();
   ripples.push(...world.step(input,loads));count++;
   if(data.traceDecisionTimes)(timing??=[]).push([input.tick,begin,performance.now()]);
  }
  solveMs+=performance.now()-start;
  // Let consecutive physics messages run while the renderer applies the
  // previous publication. Sparse inputs still get an idle-time publication.
  if(count*data.ticks[0].dt>=(data.publicationMs??250)/1000)publish();
  else{
   self.postMessage({epoch,solved:data.ticks.at(-1).tick,timing:stamp()});
   if(!publishTimer)publishTimer=setTimeout(publish,50);
  }
 }catch(e){
  clearTimeout(publishTimer);publishTimer=null;world=null;
  if(data.preview)self.postMessage({prepared:true,epoch:data.epoch,retry:e.message});
  else self.postMessage({epoch,retry:e.message});
 }
};
