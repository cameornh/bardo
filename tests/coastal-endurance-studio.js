import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

window.runCheck(async ({ready,sample,fail,stage})=>{
 function select(id,value){
  const el=document.getElementById('studio-'+id);
  if(el.value===value)return;
  el.value=value;
  if(el.value!==value)throw Error('Missing control option '+value);
  el.dispatchEvent(new Event('change'));
 }
 function enter(phase){
  select('transect',phase.name);
  select('weather-regime',phase.name==='foredune'?'thunderstorm':'fair');
 }
 const draw=StudioView.prototype.draw;
 let warmup=6,started=false;
 StudioView.prototype.draw=function(...args){
  try{
  draw.apply(this,args);
  const physics=this.activePhysics;
  if(!physics||warmup-->0)return;
  const sea=physics.pondSea;
  if(this.failed||!sea)throw Error('Studio renderer or ocean unavailable');
  if(!started){
   started=true;
   const phase=ready(this.renderer,physics.time,{render:'WebGL2',physics:'CPU',wind:physics.diagnostics().windBackend,seed:document.querySelector('#studio-garden-seed').value});
   select('eco-cycle','diurnal');
   enter(phase);
   return;
  }
  const next=sample(physics.time,{...sea.whitewater.count,drops:sea.drops.length,animals:this.garden.fauna.sim.agents.length,
   shapes:this.surfaces.size,cached:this.cache.size,splats:this.gaussianCount});
  if(next&&next!==true)enter(next);
  }catch(e){fail(e);}
 };
 stage('Preparing Shell Island');
 await startStudioApp({mark:stage,finish(){},fail},{testId:'wetland'});
 document.getElementById('studio-play').click();
});
