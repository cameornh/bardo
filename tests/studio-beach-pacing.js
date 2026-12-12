import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const report=document.querySelector('#results');
const wait=async(ms)=>{const end=performance.now()+ms;while(performance.now()<end)await frame();};
const quantile=(a,p)=>a.toSorted((x,y)=>x-y)[Math.ceil(a.length*p)-1];
function deviation(a){
 const mean=a.reduce((x,y)=>x+y,0)/a.length;
 return Math.sqrt(a.reduce((sum,x)=>sum+(x-mean)**2,0)/a.length);
}
async function run(){
 const draw=StudioView.prototype.draw;
 let view,samples=null;
 StudioView.prototype.draw=function(...args){
  view=this;const value=draw.apply(this,args);
  if(samples)samples.push([performance.now(),this.activePhysics.time,this.garden.fauna.sim.time]);
  return value;
 };
 const log=s=>{report.textContent+=s+'\n';};
 try{
  const url=new URL(location.href);url.searchParams.set('test','wetland');url.searchParams.set('seed','2187');history.replaceState(null,'',url);
  await startStudioApp();document.body.append(report);
  const control=id=>document.getElementById('studio-'+id);
  for(const [id,value] of [['lod',200],['resolution',85]]){const el=control(id);el.value=value;el.dispatchEvent(new Event('input'));}
  control('play').click();
  const deadline=performance.now()+120000;
  while(!view?.activePhysics){if(performance.now()>deadline)throw Error('Physics did not start');await frame();}
  const gl=view.renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info');
  log(view.canvas.width+' × '+view.canvas.height+' · LOD '+control('lod').value+'% · '+(info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'WebGL'));
  for(const key of ['wildlife','foredune','swale','nearshore']){
   const el=control('transect');el.value=key;el.dispatchEvent(new Event('change'));await wait(4500);
   const first=[performance.now(),view.activePhysics.time,view.garden.fauna.sim.time];
   samples=[first];await wait(8500);const points=samples;samples=null;
   if(points.length<3||gl.isContextLost())throw Error('Rendering stalled');
   const last=points.at(-1),seconds=(last[0]-first[0])/1000,intervals=points.slice(1).map((p,i)=>p[0]-points[i][0]);
   // Fixed wall-clock windows, including empty windows during a stall. Use
   // the last actually presented state at each boundary, never interpolate it.
   const fps=[],physics=[];let i=0;
   for(let t=first[0]+500;t<=last[0];t+=500){
    const start=i;while(i+1<points.length&&points[i+1][0]<=t)i++;
    fps.push(2*(i-start));physics.push(2*(points[i][1]-points[start][1]));
   }
   if(last[1]<=first[1]||last[2]<=first[2])throw Error(key+' simulation clock stalled');
   const r=(x,k=2)=>+x.toFixed(k);
   log(key+' '+JSON.stringify({fps:r(intervals.length/seconds,1),physics:r((last[1]-first[1])/seconds),biology:r((last[2]-first[2])/seconds),
    p50:r(quantile(intervals,.5),0),p95:r(quantile(intervals,.95),0),p99:r(quantile(intervals,.99),0),fpsSD:r(deviation(fps),1),physicsSD:r(deviation(physics)),
    minPhysics:r(Math.min(...physics)),maxPhysics:r(Math.max(...physics)),windows:fps.length}));
  }
  if(gl.getError()||gl.isContextLost())throw Error('Graphics error');
  const decisions=view.activePhysics.islandClock.decisions;
  if(!decisions?.worker||!decisions.stats.ticks)throw Error('Decision worker stopped: '+(decisions?.reason??'unavailable'));
  log('Complete · '+JSON.stringify(decisions.stats));
 }catch(e){log('Failed · '+e.message);}
 finally{samples=null;StudioView.prototype.draw=draw;window.dispatchEvent(new Event('pagehide'));}
}
document.querySelector('#run').onclick=run;
if(new URLSearchParams(location.search).has('run'))run();
