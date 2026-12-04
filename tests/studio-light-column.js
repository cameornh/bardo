import {solarGeometry} from '../src/asset-studio/coastal-climate.js';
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
  for(const [label,hour,cover,stock] of [
   ['Near sunset · broken banks',17.65,.69,1],
   ['Near sunset · clear control',17.65,.06,1],
   ['Looking up · background plankton',10,0,1],
   ['Looking up · elevated plankton',10,0,2.25]
  ]){
   const climate={...land.climate,dayOfYear:290,solarHour:hour,cloudCover:cover,relativeHumidity:.74};
   land.setClimate(climate,view.groundSurface);
   view.applyClimate(land.climate,view.groundSurface);
   Object.assign(garden.weather,{cloudCover:cover,targetRH:.74,pressureHpa:1018});
   sea.setWind(3,48);sea.sampleTime(5);sea.organicLoad=.08;
   garden.ecology.resources.phytoplankton=stock;
   const under=hour===10,d=solarGeometry(climate).sunDirection;
   camera.position.set(x-.422618*125,sea.seaLevel+(under?-3:1.2),z-.906308*125);
   controls.target.copy(camera.position);
   controls.target.x+=6*d[0];controls.target.z+=6*d[2];
   controls.target.y+=under?8*Math.sqrt(1-.75**2*(1-d[1]**2))-1.7:1.1;
   camera.fov=under?75:46;camera.updateProjectionMatrix();
   await capture(label,under);
  }
  report.textContent='Rendered '+results.childElementCount+' views.';
 }catch(e){report.textContent=String(e.stack||e);}
 finally{
  window.dispatchEvent(new Event('pagehide'));
  StudioView.prototype.draw=draw;
  results.append(report);
  document.body.append(results);
 }
};
