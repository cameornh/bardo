import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {StimulusField,updateAgentAI} from '../src/asset-studio/coastal-ai.js';
import {createBipedRig} from '../src/asset-studio/coastal-kinematics.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,plates=document.createElement('section'),report=document.createElement('pre');
 plates.id='plates';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;!view&&i<120;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {land,fauna}=view.garden,{camera,controls,renderer}=view,sim=fauna.sim;
  const bird=sim.agents.find(a=>a.speciesId==='laughing-gull'&&!a.natalSite);
  const site=[...sim.sectorRecords.values()].flatMap(r=>r.nurseries??[]).find(s=>s.parent.speciesId===bird.speciesId);
  const {x,z}=site,bed=land.height(x,z),field=new StimulusField();
  sim.agents=[bird];sim.ensureSectorsAround=()=>{};sim.step=()=>{};
  Object.assign(bird,{x,z,bedY:bed,y:bed+.14,yaw:0,pitch:0,roll:0,headYaw:0,airborne:false,fear:0,
   vx:0,vz:0,speed:0,energy:.99,satiation:.98,stamina:.91,fatigue:.91,brood:null,perch:null,
   hasNest:false,waterRestX:undefined,roostX:x,roostZ:z,visibility:1,emerged:true});
  createBipedRig(bird,land);
  const ctx={land,seaLevel:land.climate.seaLevelOffset??0,stimuli:field,windSpd:0,windX:0,windZ:0,
   alongWorldFn:()=>0,waterHeightAtFn:()=>bed-.4,worldAtShoreFn:()=>[x,z],time:0};
  field.land=land;
  const gaze=[];
  for(const side of [-1,1]){
   field.setPlayer(null);field.setPlayer({x,y:bed+1.62,z:z+3.6*side},1/30);
   for(let i=0;i<30;i++){ctx.time+=1/30;field.step(1/30,ctx.time);updateAgentAI(bird,1/30,ctx);}
   if(bird.attention?.kind!=='player')throw Error('Observer was not detected');
   gaze.push(Math.round(bird.gazeYaw*180/Math.PI));
   const d=bird.len*1.75;
   camera.position.set(x+d,bed+.20+d*.20,z);controls.target.set(x,bed+.15,z);controls.update();draw.call(view);
   const fig=document.createElement('figure'),caption=document.createElement('figcaption'),im=new Image();
   im.src=renderer.domElement.toDataURL();im.alt=caption.textContent='Observer on the '+(side<0?'right':'left')+' · head yaw '+gaze.at(-1)+'°';
   fig.append(im,caption);plates.append(fig);
  }
  if(gaze[0]>-35||gaze[1]<35||renderer.getContext().isContextLost())throw Error('Gaze or renderer check failed');
  report.textContent='Passed. Both views use the same camera and the same resting bird.';
 }catch(e){report.textContent=String(e.stack??e);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;plates.append(report);document.body.append(plates);}
};
