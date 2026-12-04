import {Vector3} from 'three';
import {StudioView} from '../src/asset-studio/view.js';
import {seedLibrary} from '../src/asset-studio/model.js';
import {WindSand} from '../src/asset-studio/wind-sand.js';
import {StudioPhysics} from '../src/asset-studio/physics.js';
import {liftGround,moveChunk,releaseChunk} from '../src/asset-studio/ground-interaction.js';
import {FrameCompletion} from '../src/rtx-sand-lab/frame-completion.js';

const button=document.querySelector('button'),status=document.querySelector('pre');
button.onclick=async()=>{
 button.disabled=true;let view,sim;
 try{
  const lib=seedLibrary();lib.world.instances=[];lib.world.groundMaterialId='sand';lib.world.wind={speed:0,heading:0};
  lib.materials.find(m=>m.id==='sand').moisture=1;
  view=new StudioView(document.querySelector('canvas'),()=>{},()=>{},{liveStudio:true,preserveDrawingBuffer:true});
  const r=view.renderer,gl=r.getContext(),width=640,height=360;
  view.resizeObserver.disconnect();r.setPixelRatio(1);r.setSize(width,height,false);view.uniforms.viewport.value.set(width,height);
  view.camera.aspect=width/height;view.camera.updateProjectionMatrix();
  r.debug.onShaderError=(g,p,v,f)=>{throw Error(g.getShaderInfoLog(v)+' '+g.getShaderInfoLog(f)+' '+g.getProgramInfoLog(p));};
  view.rebuild(lib,'world','arch');view.sand=new WindSand();
  sim=await StudioPhysics.create(lib,'world','arch');
  function place(x,r,y){
   liftGround(sim,new Vector3(x,sim.sandTerrain.height(x,2),2),r);
   moveChunk(sim,new Vector3(0,y,0));
   for(let i=0;i<100;i++)sim.step();
   releaseChunk(sim);
   for(let i=0;i<220;i++)sim.step();
  }
  place(2,.55,1.2);place(3,.28,1.05);
  view.applyPhysics(sim);view.camera.position.set(1.35,.95,2);
  view.controls.target.set(0,.39,0);view.controls.update();
  const fence=new FrameCompletion(r);
  await fence.run(()=>view.draw());
  status.textContent=JSON.stringify({surfaces:view.matterView.meshes.size,glError:gl.getError(),lost:gl.isContextLost()});
 }catch(e){status.textContent=String(e.stack||e);}finally{sim?.dispose();view?.dispose();button.disabled=false;}
};
