import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {liftGround,releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {Vector3} from 'three';

const total=Math.min(480,Math.max(6,Math.floor((Number(new URLSearchParams(location.search).get('edits'))||96)/6)*6));
if(parent===window){
 document.querySelector('#run').textContent='Measure '+total+' placements';
 const log=document.querySelector('#log'),preview=document.querySelector('#preview');
 let timer;
 function stop(){clearTimeout(timer);preview.replaceChildren();document.querySelector('#run').disabled=false;}
 document.querySelector('#stop').onclick=stop;
 document.querySelector('#run').onclick=()=>{
  document.querySelector('#run').disabled=true;
  log.textContent='Shell Island · WebGL2 · 640 × 400 · CPU physics\n';
  window.report=(s,end=false)=>{log.textContent+=s+'\n';if(end)stop();};
  timer=setTimeout(()=>window.report('Timeout',true),180000);
  const frame=document.createElement('iframe');frame.src='?test=wetland&seed=2187&edits='+total;preview.append(frame);
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
}else{
 document.body.replaceChildren();document.body.style.margin='0';
 const draw=StudioView.prototype.draw,report=parent.report;
 let warm=14,frames=0,start,time,edits=0,finishAt=0,physics=0,stage='Initial',batches=0;
 const times={};
 const fail=e=>report(String(e.message||e),true);
 window.addEventListener('error',fail);window.addEventListener('unhandledrejection',e=>fail(e.reason));
 StudioView.prototype.draw=function(...args){
  draw.apply(this,args);
  const p=this.activePhysics;
  if(!p||warm-->0)return;
  if(this.failed||this.renderer.getContext().isContextLost())return fail('Graphics lost');
  const now=performance.now();
  if(!start){
   for(const [label,obj,method] of [['terrain',p.sandTerrain,'advance'],['reed',p.stand,'step'],['matter',p.matter,'update'],['bridges',p.matter.capillary,'step'],['contacts',p.world,'step'],['dunes',p.dunes,'update'],['thermal',p.materialWorld,'step'],['mesh',this.matterView,'update']]){
    if(!obj?.[method])continue;
    const f=obj[method];
    obj[method]=function(...args){const t=performance.now();try{return f.apply(this,args);}finally{times[label]=(times[label]||0)+performance.now()-t;}};
   }
   const advance=p.advance;
   p.advance=function(...args){const t=performance.now();try{return advance.apply(this,args);}finally{physics+=performance.now()-t;}};
   report('Seed '+document.querySelector('#studio-garden-seed').value+' · '+p.diagnostics().windBackend);
   start=now;time=p.time;return;
  }
  frames++;
  if(stage==='Editing'&&p.time>=finishAt&&edits<total){
   // Reproduce a release at a known pose without timing a synthetic mouse drag.
   for(let i=0;i<6;i++){
    const x=(edits%12-6)*2,z=4+(Math.floor(edits/12)%8)*2+Math.floor(edits/96)*16;
    const from=new Vector3(x,p.sandTerrain.height(x,z),z);
    try{if(!liftGround(p,from,.45))break;}catch(error){return fail(edits+' edits · '+error.message);}
    const to=new Vector3(x,p.sandTerrain.height(x,z-1)+.55,z-1);
    if(p.heldDeposit)for(const q of p.heldDeposit.packets){
     q.position.copy(to).add(q.gripOffset);q.body.setTranslation(q.position,true);
    }else p.heldChunk.body.setTranslation(to,true);
    releaseChunk(p);edits++;
   }
   finishAt=p.time+.48;
   if(++batches%4===0)report(edits+' edits · '+p.matter.count+' parcels');
   if(batches>total/6+12)return fail('Active limit');
  }
  if(stage==='Editing'?(edits<total||p.time<finishAt+4):frames<60)return;
  const sec=(now-start)/1000;
  report(Object.keys(times).map(k=>k+' '+(times[k]/frames).toFixed(2)).join(' · '));
  for(const k in times)times[k]=0;
  report(stage+' · '+(frames/sec).toFixed(2)+' FPS · '+((p.time-time)/sec).toFixed(3)+'× · '+(physics/frames).toFixed(2)+' ms physics/frame · '+p.matter.count+' parcels · '+p.matter.activeCount+' active · '+frames+' frames',stage==='Settled');
  stage=stage==='Initial'?'Editing':'Settled';frames=physics=0;start=now;time=p.time;
 };
 await startStudioApp({mark(){},finish(){},fail},{testId:'wetland'});
 document.querySelector('#studio-play').click();
}
