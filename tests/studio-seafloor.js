import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {coastalPropsForTile} from '../src/asset-studio/coastal-props.js';
import {REED_TILE} from '../src/asset-studio/wetland.js';

function findPatch(land){
 const [x,,z]=land.transectViewpoints().nearshore.target;
 const candidates=[];
 for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
  const tile=coastalPropsForTile(land,Math.floor(x/REED_TILE)+i,Math.floor(z/REED_TILE)+j);
  for(const item of tile.items){
   if(item.anchor?.seafloor && item.y< -1.4 && item.y> -3.8)candidates.push(item);
  }
 }
 const score=item=>item.r+(item.materialId==='pore-sponge'?1:0)-.1*Math.abs(item.y+2.2);
 return candidates.sort((a,b)=>score(b)-score(a))[0];
}

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,results=document.createElement('section'),report=document.createElement('pre');
 results.id='results';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<150&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {garden,renderer,camera,sea,controls}=view,land=garden.land;
  const errors=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  land.setClimate({...land.climate,dayOfYear:155,solarHour:12,cloudCover:0,relativeHumidity:.62},view.groundSurface);
  view.applyClimate(land.climate,view.groundSurface);
  Object.assign(garden.weather,{cloudCover:0,targetRH:.62,pressureHpa:1018});
  sea.setWind(4,48);
  sea.sampleTime(5);
  sea.organicLoad=.04;
  function capture(label){
   controls.update();
   draw.call(view);
   if(errors.length || renderer.getContext().isContextLost())throw Error(errors.join(' ')||'Lost graphics context');
   if(!view.oceanView.uniforms.submerged.value)throw Error('Camera outside water at '+label);
   const figure=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();
   caption.textContent=img.alt=label;
   figure.append(img,caption);
   results.append(figure);
  }
  const site=findPatch(land);
  if(!site)throw Error('No shallow patch in survey');
  const {x,y,z}=site;
  camera.position.set(x,y+.85,z+1.16);
  controls.target.set(x,y+.14,z);
  capture(site.label);
  camera.position.set(x,y+1.17,z+2.4);
  controls.target.set(x,y+.4,z-1.4);
  capture('Clear shallows');
  sea.organicLoad=.85;
  capture('Same channel with more organic matter');
  sea.organicLoad=.04;
  const fish=garden.fauna.sim.agents.find(a=>a.speciesId==='pompano' && a.y<sea.seaLevel-.4);
  if(fish){
   camera.position.set(fish.x-.65*Math.sin(fish.yaw),fish.y,fish.z+.65*Math.cos(fish.yaw));
   controls.target.set(fish.x,fish.y,fish.z);
   capture('Pompano');
  }
  report.textContent='Rendered '+results.childElementCount+' underwater views.';
 }catch(e){report.textContent=String(e.stack||e);}
 finally{
  window.dispatchEvent(new Event('pagehide'));
  StudioView.prototype.draw=draw;
  results.append(report);
  document.body.append(results);
 }
};
