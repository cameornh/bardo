import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';

document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 this.textContent='Rendering four cloud conditions…';
 const draw=StudioView.prototype.draw,results=document.createElement('section'),report=document.createElement('pre');
 results.id='results';
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  for(let i=0;i<150&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  if(!view)throw Error("Studio view did not start");
  const {garden,renderer,camera,sea,controls}=view,land=garden.land;
  const climate={...land.climate,dayOfYear:181,solarHour:4,relativeHumidity:.79,airTemperature:24};
  delete climate.lunarHours;
  const errors=[],rows=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  const [sx,,sz]=land.transectViewpoints().nearshore.target;
  camera.fov=36;camera.updateProjectionMatrix();
  sea.setWind(1.8,48);sea.sampleTime(5);
  for(const cover of [0,.38,.52,.9]){
   await new Promise(resolve=>requestAnimationFrame(resolve));
   climate.cloudCover=cover;
   land.setClimate(climate,view.groundSurface);view.applyClimate(land.climate,view.groundSurface);
   const [dx,,dz]=garden.airClimate.lunar.moonDirection;
   camera.position.set(sx-80,sea.seaLevel+4,sz-180);
   controls.target.set(camera.position.x+6*dx,camera.position.y+.52,camera.position.z+6*dz);
   controls.update();draw.call(view);
   if(renderer.getContext().isContextLost()||errors.length)throw Error(errors.join(' ')||'Graphics context lost');
   const source=renderer.domElement,figure=document.createElement('figure'),canvas=document.createElement('canvas');
   const w=canvas.width=source.width,h=canvas.height=source.height;
   const ctx=canvas.getContext('2d');ctx.drawImage(source,0,0);
   const pix=ctx.getImageData(0,0,w,h).data;
   function meter(x0,x1,y0,y1){
    let n=0,sum=0;
    for(let y=Math.floor(y0*h);y<y1*h;y++)for(let x=Math.floor(x0*w);x<x1*w;x++){
     const i=(y*w+x)*4;
     sum+=.213*pix[i]+.715*pix[i+1]+.072*pix[i+2];n++;
    }
    return Math.round(sum/n);
   }
   const path=meter(.46,.54,.69,.98),side=meter(.15,.25,.69,.98);
   const distant=meter(.48,.52,.66,.76)-meter(.25,.35,.66,.76);
   rows.push({cover,path,side,distant});
   const caption=document.createElement('figcaption');
   caption.textContent=Math.round(cover*100)+'% cloud · water brightness at center '+path+' / flank '+side;
   figure.append(canvas,caption);results.append(figure);
  }
  const [clear,broken,,overcast]=rows;
  const pass=clear.path>clear.side*1.5&&clear.distant>10&&broken.path>broken.side
    &&Math.abs(overcast.path-overcast.side)<10&&overcast.path<clear.path*.5;
  report.textContent=JSON.stringify({pass,rows});
 }catch(e){report.textContent=String(e.stack||e);}
 finally{
  window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;
  results.append(report);document.body.append(results);
 }
};
