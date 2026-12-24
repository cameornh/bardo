import {applyWind,runWind,windLayout} from './wind-frame.js';

// One transferable buffer in flight. Preserve the fixed steps and wind history,
// even when a frame is late or the browser refuses to run the worker.
export async function startWindWorker(stand){
 if(!stand?.windWorld||typeof Worker==='undefined')return;
 const sim=stand.windWorld,layout=windLayout(sim);
 let worker;
 try{
  worker=new Worker(new URL('./wind-worker.js',import.meta.url),{type:'module'});
  const instances=stand.samples.map(s=>s.instance),ids=new Set(instances.map(i=>i.assetId));
  const {assets,materials,world}=stand.library;
  const library={assets:assets.filter(a=>ids.has(a.id)),materials,world:{...world,wetlandSeed:undefined,instances}};
  await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('Wind worker startup timeout')),12000);
   worker.onerror=worker.onmessageerror=e=>{e.preventDefault();clearTimeout(timer);reject(Error(e.message??'Wind worker unavailable'));};
   worker.onmessage=({data})=>{
    clearTimeout(timer);
    if(data.signature!==layout.signature)reject(Error(data.error??'Wind reference layout mismatch'));
    else resolve();
   };
   try{worker.postMessage({library,gravity:-sim.world.gravity.y,shoreReference:sim.shoreReference});}catch(error){clearTimeout(timer);reject(error);}
  });
  stand.windRunner=windQueue(worker,sim,layout.size);
 }catch(error){worker?.terminate();stand.workerError=error.message;console.warn('Using local plant physics',error.message);}
}

export function windQueue(worker,sim,size){
 let observe,sent;
 let pending=[],flight=null,buffer=new Float64Array(size),timer,closed=false,queued=0;
 function dispose(){
  closed=true;clearTimeout(timer);worker.terminate();
 }
 function fallback(reason){
  if(closed)return;
  sim.workerError=reason??"timeout";
  dispose();
  if(flight)runWind(sim,flight);
  runWind(sim,pending);
  flight=null;pending=[];queued=0;
 }
 function flush(){
  if(closed||flight||!pending.length)return;
  flight=pending;pending=[];
  timer=setTimeout(fallback,2500);
  const message={batch:flight,buffer};
  if(observe){message.timed=true;sent=performance.now();}
  try{worker.postMessage(message,[buffer.buffer]);}catch{fallback();}
 }
 worker.onerror=worker.onmessageerror=e=>{e.preventDefault();fallback(e.message??"worker error");};
 worker.onmessage=({data})=>{
  if(closed)return;
  if(data.error||data.data?.length!==size||!flight)return fallback(data.error??"bad frame");
  clearTimeout(timer);
  if(observe&&Number.isFinite(data.computeMs))observe(data.computeMs,performance.now()-sent);
  applyWind(sim,data);
  buffer=data.data;
  for(const job of flight)queued-=job.count;
  flight=null;flush();
 };
 return {dispose,flush,set observeBatch(fn){observe=fn;},get active(){return !closed;},get queued(){return queued;},
  step(dt,wind){
   if(queued>=40)fallback("overload");
   if(closed){sim.wind=wind;sim.step(dt);return;}
   const last=pending.at(-1);
   if(last&&last.dt===dt&&last.wind.speed===wind.speed&&last.wind.heading===wind.heading&&last.wind.turbulence===wind.turbulence)last.count++;
   else pending.push({dt,wind:{...wind},count:1});
   if(++queued===1)queueMicrotask(flush);
  }
 };
}
