import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,report=document.createElement('pre'),captures=document.createElement('div');
 captures.id='captures';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  async function until(check){
   for(let i=0;i<300;i++){
    if(check())return;
    await new Promise(resolve=>requestAnimationFrame(resolve));
   }
   throw Error('Timed out waiting for the island simulation');
  }
  await until(()=>view?.garden);
  const {land,reeds,weather}=view.garden;
  const p=land.crowns(-5,1,reeds.assets).find(p=>p.speciesId==='sea-oats'&&land.environment(p.x,p.z).moisture<.08);
  if(!p)throw Error('Use seed 2187 for this dry dune fixture');
  view.camera.position.set(p.x+1,p.y+.65,p.z+1.5);
  view.controls.target.set(p.x,p.y+.16,p.z);view.controls.update();
  function capture(label){
   draw.call(view);
   const fig=document.createElement('figure'),img=new Image();
   img.src=view.canvas.toDataURL();img.alt=label;fig.append(img,label);captures.append(fig);
  }
  capture('Before the strike');
  document.getElementById('studio-lightning-btn').click();
  await until(()=>view.activePhysics?.time>1);
  document.getElementById('studio-play').click();
  const world=view.activePhysics.materialWorld;
  capture('After the flash');
  const gl=view.renderer.getContext();
  report.textContent=JSON.stringify({pass:world.plume.sources.length>0&&world.plume.particles.length>0&&!gl.isContextLost()&&gl.getError()===0,
   target:[p.x,p.z],strike:weather._lastBoltPos,burning:world.plume.sources.map(a=>a.site.material.name),particles:world.plume.particles.length},null,2);
 }catch(error){report.textContent=String(error.stack??error);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;document.body.append(report,captures);}
};
