import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {graphicsProbe} from './studio-frame-timing.js';
import {checkFrame} from './coastal-endurance-metrics.js';

const profile=window.profile;
const phases=['overview fair','overview thunderstorm','foredune thunderstorm','foredune fair','wildlife fair','nearshore fair'];
const now=()=>performance.now(),draw=StudioView.prototype.draw;
let probe,gl,last,sim,warm=6,index=0,row,started,draining=false;
function sampleWind(p){
 const runner=p.stand.windRunner;
 row.wind=Math.max(row.wind,runner?.queued??0);
 row.worker=!!runner?.active;
}
function measure(object,key,label){
 const fn=object[key];
 object[key]=function(...args){
  const start=now();
  try{return fn.apply(this,args);}finally{row[label]+=now()-start;if(label==='physics')sampleWind(object);}
 };
}
function select(id,value){
 const el=document.getElementById('studio-'+id);
 if(el.value===value)return;
 el.value=value;
 if(el.value!==value)throw Error('Missing '+value);
 el.dispatchEvent(new Event('change'));
}
function next(p){
 const phase=phases[Math.floor(index/12)%phases.length];
 row={frame:index+1,phase,batches:[],wind:0,limited:0,clockLoss:0,windLoss:0,physics:0,animals:0,switchMs:0};
 sampleWind(p);
 if(index%12===0){
  profile.progress('Lap '+(1+Math.floor(index/72))+' · '+phase);
  const start=now(),[view,weather]=phase.split(' ');
  select('transect',view);select('weather-regime',weather);
  row.switchMs=now()-start;
 }
}
function fail(e){profile.finish('Stopped · '+(e.message||e));}
window.addEventListener('error',fail);
window.addEventListener('unhandledrejection',e=>fail(e.reason));
window.addEventListener('pagehide',()=>probe?.dispose(),{once:true});
StudioView.prototype.draw=function(...args){
 try{
  if(draining)return;
  const p=this.activePhysics;
  if(!probe){
   draw.apply(this,args);
   if(!p||warm-->0)return;
   gl=this.renderer.getContext();
   gl.canvas.addEventListener('webglcontextlost',()=>fail('Graphics context lost'));
   probe=profile.graphics?graphicsProbe(gl):{begin(){},end(){},dispose(){},poll(){}};
   profile.ready('WebGL2 · '+(!profile.graphics?'Graphics timing off':probe.timer?'GPU timer and fences':'Fences only, GPU timer unavailable')+
    ' · CPU physics · '+p.diagnostics().windBackend+' · seed '+document.getElementById('studio-garden-seed').value);
   p.islandClock.observeBudget=(requested,allowed)=>{
    sampleWind(p);
    row.clockLoss+=Math.max(0,requested-.2)*1000;
    const loss=Math.min(.2,requested)-allowed;
    if(loss>1e-8){row.limited++;row.windLoss+=loss*1000;}
   };
   if(p.stand.windRunner)p.stand.windRunner.observeBatch=(compute,roundTrip)=>{
    if(!draining)row.batches.push({compute,roundTrip});
   };
   measure(p,'advance','physics');
   measure(this.garden.fauna,'advance','animals');
   select('eco-cycle','diurnal');
   sim=p.time;started=last=now();
   return next(p);
  }
  sampleWind(p);
  const before=now();
  probe.begin(row);
  const start=now();
  try{draw.apply(this,args);}finally{probe.end();}
  const submitted=now();
  if(this.failed||gl.isContextLost())throw Error('Graphics failure');
  const end=now();
  row.probe=start-before+end-submitted;
  row.draw=submitted-start;row.ms=end-last;row.sim=p.time-sim;
  row.other=row.ms-row.draw-row.physics-row.animals-row.probe;
  checkFrame(row.ms,p.time,sim,{wind:row.wind});
  if(end-started>90000)throw Error('90 second playback limit');
  profile.sample(row);
  last=end;sim=p.time;
  if(++index<144)return next(p);
  draining=true;
  document.getElementById('studio-play').click();
  // Give late results a few turns without blocking on the driver.
  let left=4;
  function drain(){
   probe.poll();
   if(--left)requestAnimationFrame(drain);
   else profile.finish(gl.isContextLost()||gl.getError()?'Stopped · Graphics failure':'Complete · 144 frames');
  }
  requestAnimationFrame(drain);
 }catch(e){fail(e);}
};
await startStudioApp({mark(){},finish(){},fail},{testId:'wetland'});
document.getElementById('studio-play').click();
