import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {lunarGeometry,solarGeometry} from '../src/asset-studio/coastal-climate.js';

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
  const [x,,z]=land.transectViewpoints().nearshore.target;
  const errors=[],rows=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  for(const [label,dayOfYear,solarHour,cloudCover,wind,shore] of [
   ['Moon over open water',291,17.78,.075,2.8,false],
   ['Evening shoreline',290,17.65,.26,5,true],
   ['Late twilight',290,18.18,.26,5,true],
   ['Daylight control',290,12,.26,5,true]
  ]){
   const climate={...land.climate,dayOfYear,solarHour,cloudCover,relativeHumidity:.72,airTemperature:24};
   delete climate.lunarHours;
   land.setClimate(climate,view.groundSurface);
   view.applyClimate(land.climate,view.groundSurface);
   sea.setWind(wind,48);sea.sampleTime(5);
   const d=shore?solarGeometry({...climate,solarHour:17.65}).sunDirection:lunarGeometry(climate).moonDirection;
   const offset=shore?land.shoreDistance(x,z)-5:180;
   camera.position.set(x-.422618*offset,sea.seaLevel+1.25,z-.906308*offset);
   controls.target.copy(camera.position);
   controls.target.x+=6*d[0];controls.target.z+=6*d[2];
   if(shore){controls.target.x+=1.7;controls.target.z+=1.1;}controls.target.y+=shore?.6:1.18;
   camera.fov=shore?57:60;camera.updateProjectionMatrix();
   controls.update();draw.call(view);
   const source=renderer.domElement,figure=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
   img.src=source.toDataURL();caption.textContent=img.alt=label;
   figure.append(img,caption);results.append(figure);
   const canvas=document.createElement('canvas');
   canvas.width=64;canvas.height=40;
   const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0,64,40);
   function band(y){
    const data=ctx.getImageData(0,y,64,3).data;
    return [0,1,2].map(k=>Math.round(data.reduce((s,v,i)=>s+(i%4===k?v:0),0)/192));
   }
   rows.push({label,sky:band(15),surface:band(30)});
   if(errors.length||renderer.getContext().isContextLost())throw Error(errors.join(' ')||'Context lost');
   await new Promise(requestAnimationFrame);
  }
  const [moon,evening,late,noon]=rows;
  const warm=rgb=>rgb[0]>rgb[2]+10;
  const pass=[moon,evening].every(r=>warm(r.sky)&&warm(r.surface))
    && late.sky[0]<evening.sky[0]*.6 && noon.sky[2]>noon.sky[0];
  report.textContent=JSON.stringify({pass,rows},null,2);
 }catch(e){report.textContent=String(e.stack||e);}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
  results.append(report);document.body.append(results);
 }
};
