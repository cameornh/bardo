import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {createBipedRig,stepBipedIK} from '../src/asset-studio/coastal-kinematics.js';
import {growNestling,walkChick} from '../src/asset-studio/shorebird-brood.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw, plates=document.createElement('section'),report=document.createElement('pre');
 plates.id='plates';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;!view&&i<120;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {fauna,land}=view.garden,{camera,controls,renderer}=view,sim=fauna.sim;
  const birds=['laughing-gull','royal-tern','sanderling'].map(id=>sim.agents.find(a=>a.speciesId===id&&!a.natalSite));
  const site=[...sim.sectorRecords.values()].flatMap(r=>r.nurseries??[]).find(s=>s.parent.speciesId==='laughing-gull');
  const {x,z}=site;
  sim.ensureSectorsAround=()=>{};sim.step=()=>{};
  function capture(bird,label,angle,elevation,range){
   const d=range*bird.len, center=bird.y;
   sim.agents=[bird];
   camera.position.set(bird.x+d*Math.cos(angle),center+elevation*d,bird.z+d*Math.sin(angle));controls.target.set(bird.x,center,bird.z);
   controls.update();draw.call(view);
   const fig=document.createElement('figure'),caption=document.createElement('figcaption'),im=new Image();
   im.src=renderer.domElement.toDataURL();im.alt=caption.textContent=label;fig.append(im,caption);plates.append(fig);
  }
  const chick={...site.parent,natalSite:site,natalIndex:1,x,z,yaw:0,headYaw:0,airborne:false,pitch:0,roll:0,tucked:false,visibility:1,emerged:true,bipedRig:null,sizeScale:1};
  createBipedRig(chick,land);
  for(const age of [1,20,43]){
   growNestling(chick,age);chick.x=x;chick.z=z;
   walkChick(chick,.033,land,0,null);
   capture(chick,'Laughing gull · day '+age,1.28,.20,1.52);
  }
  growNestling(chick,18);Object.assign(chick,{yaw:-1.6,speed:0,satiation:1,bout:'exploring',boutX:x+.8,boutZ:z+.15,boutTime:6});
  const stills=new Set();
  for(let frame=0;frame<90;frame++){
   walkChick(chick,1/30,land,frame/30,null);
   const foot=chick.bipedRig.legs.find(leg=>leg.inSwing&&leg.swingT>.32&&leg.swingT<.75);
   if(foot&&!stills.has(foot.side)){
    stills.add(foot.side);capture(chick,'Walking turn · '+(foot.side<0?'left':'right')+' foot lifted',1.23,.24,1.2);
   }
  }
  for(const bird of birds){
   Object.assign(bird,{x,z,bedY:land.height(x,z),yaw:0,pitch:0,roll:0,headYaw:0,airborne:false,tucked:false,onPerch:false,emerged:true,visibility:1});
   bird.y=bird.bedY+bird.bipedRig.legH+bird.height*.32;
   createBipedRig(bird,land);stepBipedIK(bird,.033,land,0,0,0,false,false);
   capture(bird,bird.commonName+' · side',1.53,.13,1.63);
   capture(bird,bird.commonName+' · front quarter',.67,.23,1.55);
   bird.airborne=true;bird.y+=2;bird.bipedRig.wingFlap=.18;bird.bipedRig.wingOuterFlap=-.05;
   capture(bird,bird.commonName+' · dorsal',1.75,1.7,2.15);
  }
  report.textContent='Captured '+plates.children.length+' views. Graphics context '+(renderer.getContext().isContextLost()?'lost':'healthy')+'.';
 }catch(e){report.textContent=String(e.stack??e);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;plates.append(report);document.body.append(plates);}
};
