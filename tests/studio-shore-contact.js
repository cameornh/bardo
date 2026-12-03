import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {entrainment} from '../src/asset-studio/wind-sand.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from '../src/asset-studio/coastal-climate.js';

// Replay a measured sharp bend and its neighbouring phases with the full
// renderer. Keep the camera, bed, tide and sea clock identical across builds.
document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,results=document.createElement('section'),report=document.createElement('pre');
 results.id='results';let view;const errors=[];
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;!view&&i<120;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  if(!view)throw Error('Studio did not render a frame');
  const {garden,sea,camera,renderer}=view;
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  sea.setWind(8.55,65);sea.seaLevel=0;
  const field=sea.shoreBreak;
  function frame(label){
   draw.call(view);const fig=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();img.alt=label;caption.textContent=label;fig.append(img,caption);results.append(fig);
  }
  function overhead(along,cross,t){
   sea.sampleTime(t);
   const x=ax*along+nx*cross,z=az*along+nz*cross;
   camera.position.set(x+nx*5,22,z+nz*5);view.controls.target.set(x,0,z);view.controls.update();
   frame('Alongshore '+along+' m, '+t.toFixed(2)+' s');
  }
  if(new URLSearchParams(location.search).get('bed')==='aged'){
   const {sand,groundSurface}=view;
   sand.reset();
   for(let tick=0;tick<1440;tick++)sand.transfer(nx,nz,Math.max(0,sea.speed-entrainment(groundSurface)),groundSurface,1/12);
   overhead(36,-77,121.2655);overhead(36,-77,125.41);overhead(-446,-81,120.5491);
   return;
  }
  overhead(5,-74,136.78);overhead(5,-74,137.98);overhead(5,-74,139.18);
  const far=field.section(-61),event=field.event(far,far.cycle+4);
  overhead(-122,-76,event.peak);
  const items=[];
  for(let j=-5;j<=4;j++)for(let i=-5;i<=4;i++)items.push(...coastalPropsForTile(garden.land,i,j).items);
  for(const [label,match,distance] of [
   ['Stranded seaweed',p=>p.source==='strandline',.7],
   ['Beach pebble',p=>p.materialId==='pebble-dark',.30],
   ['Live sand dollars',p=>p.materialId==='live-sand-dollar',.40],
   ['Stiff pen shell',p=>p.materialId==='pen-shell',.38]
  ]){
   const site=items.filter(match).sort((a,b)=>a.x*a.x+a.z*a.z-b.x*b.x-b.z*b.z)[0];
   if(!site)throw Error('Missing '+label);
   camera.position.set(site.x+distance,site.y+distance*.55,site.z+distance);
   view.controls.target.set(site.x,site.y,site.z);view.controls.update();frame(label);
  }
 }catch(e){report.textContent=String(e.stack??e);}
 finally{
  if(!report.textContent)report.textContent=JSON.stringify({views:results.children.length,errors,contextLost:view.renderer.getContext().isContextLost()});
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;results.append(report);document.body.append(results);
 }
};
