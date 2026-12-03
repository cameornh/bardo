import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

const {finish,status,report}=window.profile;
const fail=e=>finish('Stopped · '+(e.message||e));
const phases=['overview fair','overview thunderstorm','foredune thunderstorm','foredune fair','wildlife fair','nearshore fair'];
const now=()=>performance.now();
let duration=0,simulated=0;
let times={},warm=6,index=0,count=0,last,start,sim,peak;
function instrument(target,key,label){
 const fn=target[key];
 target[key]=function(...args){
  const t=now();
  if(label==='configure')times.resets=(times.resets||0)+1;
  if(label==='crowns')times.tiles=(times.tiles||0)+1;
  try{return fn.apply(this,args);}finally{times[label]=(times[label]||0)+now()-t;}
 };
}
function select(id,value){
 const el=document.getElementById('studio-'+id);
 if(el.value===value)return;
 el.value=value;
 if(el.value!==value)throw Error('Missing '+value);
 el.dispatchEvent(new Event('change'));
}
function enter(p){
 const phase=phases[index%phases.length];
 status.textContent='Running '+phase+' · '+(index+1)+'/12 · milliseconds per frame, nested timings overlap';
 times={};count=peak=0;sim=p.time;start=last=now();
 const [view,weather]=phase.split(' ');
 select('transect',view);select('weather-regime',weather);
 times.switch=now()-start;
}
const draw=StudioView.prototype.draw;
StudioView.prototype.draw=function(...args){
 try{
  const t=now();
  const site=this.garden?.reeds.group.children[0]?.geometry.attributes.site,version=site?.version;
  draw.apply(this,args);
  if(site&&site.version!==version)times.builds=(times.builds||0)+1;
  const p=this.activePhysics;
  if(!p||warm-->0)return;
  if(this.failed||this.renderer.getContext().isContextLost())throw Error('Graphics unavailable');
  if(!start){
   instrument(this.garden,'configure','configure');
   instrument(this.garden,'update','garden');
   instrument(this.garden.reeds,'update','reeds');
   instrument(this.garden.props,'update','props');
   instrument(this.garden.fauna,'update','models');
   instrument(this.garden.fauna.sim,'step','agents');
   instrument(this.garden.land,'crowns','crowns');
   instrument(this.renderer,'render','render');
   instrument(p,'advance','physics');
   instrument(p.pondSea,'advance','sea');
   instrument(this.garden.fauna,'advance','fauna');
   instrument(this,'applyClimate','climate');
   select('eco-cycle','diurnal');
   return enter(p);
  }
  const end=now();
  times.draw=(times.draw||0)+end-t;
  peak=Math.max(peak,end-last);last=end;
  if(peak>2500)throw Error('Frame exceeded 2.5 seconds '+JSON.stringify(times));
  if(++count<12)return;
  const elapsed=(end-start)/1000;
  duration+=elapsed;simulated+=p.time-sim;
  const row=[(count/elapsed).toFixed(2),((p.time-sim)/elapsed).toFixed(2),Math.round(peak),
   ...['draw','garden','reeds','crowns','props','models','render','physics','sea','fauna','agents','climate'].map(k=>Math.round((times[k]||0)/count)),
   Math.round(times.switch),this.garden.fauna.sim.agents.length,times.tiles||0,times.builds||0,times.resets||0];
  report.textContent+=phases[index%phases.length].replace('thunderstorm','storm').padEnd(16)+row.map(x=>String(x).padStart(8)).join('')+'\n';
  if(++index===phases.length*2)return finish('Complete · '+(index*count/duration).toFixed(2)+' FPS · '+(simulated/duration).toFixed(2)+'× simulation · nested ms/frame overlap. Switch is total ms. Tiles, builds and resets are counts.');
  enter(p);
 }catch(e){fail(e);}
};
await startStudioApp({mark(){},finish(){},fail},{testId:'wetland'});
document.getElementById('studio-play').click();
