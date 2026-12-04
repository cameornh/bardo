import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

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
  sea.reset();sea.setWind(4,48);
  sea.sampleTime(5);
  sea.organicLoad=.04;
  async function capture(label,below=true){
   await new Promise(resolve=>requestAnimationFrame(resolve));
   controls.update();
   draw.call(view);
   if(errors.length || renderer.getContext().isContextLost())throw Error(errors.join(' ')||'Lost graphics context');
   if(!!view.oceanView.uniforms.submerged.value!==below)throw Error('Camera outside water at '+label);
   const figure=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();
   caption.textContent=img.alt=label;
   figure.append(img,caption);
   results.append(figure);
  }
  const [x,,z]=land.transectViewpoints().nearshore.target;
  const y=sea.seaLevel;
  camera.position.set(x,y-.42,z+.95);
  controls.target.set(x,y-.24,z);
  await capture('Before impact');
  sea.splash(x,z,1.7);
  for(const t of [.36,1.24,2.5]){
   while(sea.time<5+t-1e-8)sea.advance(Math.min(1/60,5+t-sea.time));
   await capture('After impact · '+t+' s');
  }
  sea.organicLoad=.74;
  camera.position.set(x,y-.29,z+.28);
  controls.target.set(x,y+.03,z);
  await capture('Surface film from below');
  camera.position.set(x,y+.46,z+.48);
  controls.target.set(x,y,z);
  await capture('Surface film from above',false);
  report.textContent='Rendered '+results.childElementCount+' views.';
 }catch(e){report.textContent=String(e.stack||e);}
 finally{
  window.dispatchEvent(new Event('pagehide'));
  StudioView.prototype.draw=draw;
  results.append(report);
  document.body.append(results);
 }
};
