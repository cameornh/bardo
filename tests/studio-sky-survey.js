import {startStudioApp} from '../src/asset-studio/main.js';
import {StudioView} from '../src/asset-studio/view.js';
import {solarGeometry,lunarGeometry} from '../src/asset-studio/coastal-climate.js';

// Solar elevation, cloud fraction, humidity, relative bearing, pitch, height, vertical field.
const cases=[
 ['Hazy sunrise',2,.035,.88,0,10,15,36],
 ['Red afterglow',-2,.21,.86,0,12,12,41],
 ['Clear gradient',-3,0,.45,23,13,2,34],
 ['Blue hour above clouds',-6,.75,.74,0,12,2250,80],
 ['Nov 30 · marine banks',15,.44,.82,60,9],
 ['Dec 2 · dark towers',-4,.64,.85,23,9],
 ['Dec 3 · violet bank',.8,.52,.76,0,8,10,29],
 ['9448 · rays',.5,.35,.89,0,15],
 ['9444 · pink high veil',-2,.24,.69,42,20],
 ['9443 · twilight wisps',-5,.13,.53,15,18],
 ['9450 · broken layers',3,.38,.72,8,12],
 ['9446 · amber clouds',-.6,.32,.81,-20,15],
 ['9451 · golden gaps',6,.39,.68,0,12],
 ['9445 · red streaks',-1.5,.24,.81,20,19],
 ['Dec 4 · dark opening',.3,.69,.74,0,9],
 ['Dec 9 · moon and rose belt',-1,.075,.72,'moon',16],
 ['Dec 9 · coral and blue',1,.26,.72,28,17],
 ['Noon control',45,.22,.72,65,18],
 ['Sunrise control',-3,0,.45,23,13,2,34],
 ['Opposite the Sun',-3,.04,.63,180,15],
 ['Night control',-20,.08,.65,0,25]
];
document.querySelector('#start').onclick=async function(){
 this.disabled=true;
 const draw=StudioView.prototype.draw,report=document.querySelector('#status'),results=document.querySelector('#survey');
 let view;
 try{
  StudioView.prototype.draw=function(){view=this;};
  await startStudioApp(undefined,{testId:'wetland',cpuOnly:true});
  document.title='Shell Island sky survey';
  document.body.append(report,results);
  for(let i=0;i<150&&!view;i++)await new Promise(resolve=>requestAnimationFrame(resolve));
  const {garden,renderer,camera,sea,controls}=view,land=garden.land;
  const [x,,z]=land.transectViewpoints().nearshore.target;
  const errors=[];
  renderer.debug.onShaderError=(gl,p,v,f)=>errors.push(gl.getShaderInfoLog(v),gl.getShaderInfoLog(f),gl.getProgramInfoLog(p));
  for(const [label,elevation,cloudCover,relativeHumidity,bearing,pitch,height=2,fov=52] of cases){
   const climate={...land.climate,dayOfYear:bearing==='moon'?291:290,cloudCover,relativeHumidity,airTemperature:24};
   delete climate.lunarHours;
   let lo=12,hi=22;
   for(let i=0;i<20;i++){
    climate.solarHour=(lo+hi)/2;
    if(solarGeometry(climate).elevationDeg>elevation)lo=climate.solarHour;
    else hi=climate.solarHour;
   }
   if(label==='Hazy sunrise'||label==='Sunrise control')climate.solarHour=24-climate.solarHour;
   land.setClimate(climate,view.groundSurface);
   view.applyClimate(land.climate,view.groundSurface);
   sea.setWind(3,48);sea.sampleTime(5);
   const d=bearing==='moon'?lunarGeometry(climate).moonDirection:solarGeometry(climate).sunDirection;
   const a=Math.atan2(d[0],d[2])+(Number(bearing)||0)*Math.PI/180;
   camera.position.set(x-.422618*220,sea.seaLevel+height,z-.906308*220);
   controls.target.copy(camera.position);
   controls.target.x+=6*Math.sin(a);controls.target.z+=6*Math.cos(a);controls.target.y+=6*Math.tan(pitch*Math.PI/180);
   camera.fov=fov;camera.updateProjectionMatrix();
   controls.update();draw.call(view);
   if(errors.length||renderer.getContext().isContextLost())throw Error(errors.join(' ')||'Context lost');
   const figure=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption');
   img.src=renderer.domElement.toDataURL();caption.textContent=img.alt=label+' · '+elevation+'°';
   figure.append(img,caption);results.append(figure);
   report.textContent=results.childElementCount+' / '+cases.length;
   await new Promise(requestAnimationFrame);
  }
 }catch(e){report.textContent=String(e.stack||e);}
 finally{window.dispatchEvent(new Event('pagehide'));StudioView.prototype.draw=draw;}
};
