import {FabricContacts} from '../src/fabric-contact.js';
import {guardLayers} from '../src/experiments/planar-dat.js';
import {batchCheck} from './planar-dat-gpu.js';
import {sweptProject} from '../src/experiments/swept-projection.js';

const here=new URL(location.href),output=document.querySelector('#result'),button=document.querySelector('#run');
if(here.searchParams.has('solver')&&window!==parent){
 // This document owns its module realm. Instrument only its fixture, leaving
 // the recorded comparison and the production simulation untouched.
 if(here.searchParams.has('guard')){
  const base=FabricContacts.prototype.solve;
  FabricContacts.prototype.solve=function(...args){
   if(this.surfaces.size!==2)return base.apply(this,args);
   this.solve=base;
   const mode=here.searchParams.get('guard');
   window.trialGuard=guardLayers(this,3,mode==='dat'?0:8,mode==='swept'?sweptProject:undefined);
   return this.solve(...args);
  };
 }
 await import('./nedo-beach-load.js');
}else{
 function trial(guard,cameras){
  return new Promise((resolve,reject)=>{
   const frame=document.createElement('iframe'),url=new URL(location.href);
   url.searchParams.set('solver','xpbd-layer');
   if(guard)url.searchParams.set('guard',guard);
   else url.searchParams.delete('guard');
   url.searchParams.set('cameras',JSON.stringify(cameras));
   const timer=setTimeout(()=>done(null,'Trial timed out'),215000);
   function done(rows,error){
    clearTimeout(timer);window.removeEventListener('message',receive);frame.remove();
    if(error)reject(Error(error));else resolve(rows);
   }
   function receive({source,data}){
    if(source!==frame.contentWindow||!data)return;
    if(data.error)return done(null,data.error);
    if(data.progress){
     const r=data.progress;
     output.textContent+='\n'+r.view+'   '+r.fps+' FPS   '+r.beachSpeed+'× beach   '+r.fabricSpeed+'× fabric   '+r.clothCpuP95+' ms p95 fabric';
    }
    if(data.rows){
     const stats=frame.contentWindow.trialGuard?.stats();
     if(guard&&!stats?.calls)return done(null,'No guard calls');
     if(stats)output.textContent+='\n'+stats.calls+' passes with candidates, '+stats.limits+' tightened limits';
     if(guard==='swept')output.textContent+=', '+stats.unresolved+' unresolved pairs';
     done({rows:data.rows,stats});
    }
   }
   window.addEventListener('message',receive);
   frame.src=url;document.body.append(frame);
  });
 }
 button.onclick=async()=>{
  button.disabled=true;
  try{
   output.textContent='Checking independent contact pairs…';
   const pairs=await batchCheck();
   output.textContent=JSON.stringify(pairs);
   if(pairs.withinTolerance===false)throw Error('GPU limits disagree with CPU');
   const variants=[
    ['baseline',false,'XPBD'],
    ['guarded','dat','XPBD and Planar-DAT, up to three advances'],
    ['projected','dap','XPBD and projection, up to three advances and eight sweeps']
   ];
   if(here.searchParams.has('swept'))variants.push(['swept','swept','XPBD and relative swept projection']);
   if(here.searchParams.get('swept')==='reverse')variants.reverse();
   const results={pairs};
   let cameras=JSON.parse(here.searchParams.get('cameras')??'null');
   for(const [key,mode,label] of variants){
    output.textContent+='\n\nCPU · '+label;
    results[key]=await trial(mode,cameras??{});
    cameras??=Object.fromEntries(results[key].rows.map(r=>[r.view,r.camera]));
   }
   window.results=results;
   output.textContent+='\nComplete';
  }catch(error){window.trialError=error.message;output.textContent+='\n'+error.message;}
  finally{button.disabled=false;}
 };
}
