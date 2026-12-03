import {summarize} from './coastal-endurance-metrics.js';

// A fence says whether the previous draw is finished at the next draw.
// It cannot measure GPU time. Keep missing or disjoint timings out of means.
export function graphicsProbe(gl){
 const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
 const pending=[];
 let fence=null,active=null;
 function poll(){
  if(!ext)return;
  const invalid=gl.getParameter(ext.GPU_DISJOINT_EXT);
  while(pending.length){
   const {query,row}=pending[0];
   if(!invalid&&!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))break;
   if(!invalid){
    const ns=gl.getQueryParameter(query,gl.QUERY_RESULT);
    if(Number.isFinite(ns)&&ns>0)row.gpu=ns/1e6;
   }
   gl.deleteQuery(query);
   pending.shift();
  }
 }
 return {
  timer:!!ext,poll,
  begin(row){
   poll();
   if(fence){
    const state=gl.clientWaitSync(fence,0,0);
    gl.deleteSync(fence);fence=null;
    if(state===gl.WAIT_FAILED)throw Error('Graphics fence failed');
    row.pending=state===gl.TIMEOUT_EXPIRED;
   }
   if(ext&&pending.length<4){
    const query=gl.createQuery();
    if(query){gl.beginQuery(ext.TIME_ELAPSED_EXT,query);active={query,row};}
   }
  },
  end(){
   if(active){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push(active);active=null;}
   fence=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
  },
  dispose(){
   if(fence)gl.deleteSync(fence);
   for(const {query} of pending)gl.deleteQuery(query);
   pending.length=0;fence=null;
  }
 };
}

export function breakdown(rows){
 const batches=rows.flatMap(r=>r.batches??[]);
 const avg=(key,source=rows)=>{
  const a=source.map(r=>r[key]).filter(Number.isFinite);
  return a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 };
 const summary=summarize(rows.map(r=>r.ms),rows.reduce((a,r)=>a+r.sim,0));
 return {...summary,draw:avg('draw'),physics:avg('physics'),animals:avg('animals'),other:avg('other'),
  probe:avg('probe'),batches:batches.length,compute:avg('compute',batches),roundTrip:avg('roundTrip',batches),
  clockLoss:rows.reduce((a,r)=>a+r.clockLoss,0),windLoss:rows.reduce((a,r)=>a+r.windLoss,0),
  gpu:avg('gpu'),samples:rows.filter(r=>Number.isFinite(r.gpu)).length,
  busy:rows.filter(r=>r.pending).length,checks:rows.filter(r=>r.pending!=null).length,
  maxWind:Math.max(...rows.map(r=>r.wind)),limited:rows.reduce((a,r)=>a+r.limited,0),
  worst:rows.reduce((a,b)=>a.ms>b.ms?a:b)};
}
