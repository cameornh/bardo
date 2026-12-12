import {Vector4} from 'three';
import {solarGeometry} from './coastal-climate.js';
import {waveSaturation} from './lenticular-cloud.js';

export function waveStudyClimate(climate){
 return {...climate,dayOfYear:281,solarHour:14.05,airTemperature:23,relativeHumidity:.46,
  cloudCover:.008,middleCover:0,iceCover:0,surfacePressure:1019,prevailingWindSpeed:6};
}

export function frameWaveStudy(view,climate,control=false){
 const land=view.garden.land,clouds=view.garden.clouds;
 const [beachX,,beachZ]=land.transectViewpoints().beach.target;
 const shore=land.shoreDistance(beachX,beachZ);
 const gx=land.shoreDistance(beachX+1,beachZ)-shore,gz=land.shoreDistance(beachX,beachZ+1)-shore;
 const length=Math.max(.001,Math.hypot(gx,gz));
 const x=beachX-120*gx/length,z=beachZ-120*gz/length;
 const sun=solarGeometry(climate).sunDirection;
 const az=Math.atan2(sun[2],sun[0])+1.73,dx=Math.cos(az),dz=Math.sin(az);
 const eye=view.camera.position;
 eye.set(x,Math.max(land.height(x,z),climate.seaLevelOffset)+2.2,z);
 view.oceanView.capture.preserveSkyHighlights(view.renderer);
 view.renderer.toneMappingExposure=.52;
 view.camera.fov=49;view.camera.updateProjectionMatrix();
 view.controls.target.set(x+20*dx,eye.y+20*Math.tan(.365),z+20*dz);
 view.controls.update();
 clouds.skyMaterial.defines.ISLAND_WAVE_STUDY=1;
 clouds.skyMaterial.needsUpdate=true;
 clouds.u.waveFrame={value:new Vector4(x*.001+3.50*dx,z*.001+3.50*dz,dz,-dx)};
 clouds.u.waveSaturation={value:0};
 const field=document.createElement('fieldset');
 const legend=document.createElement('legend');legend.textContent='Standing-wave cloud study';field.append(legend);
 const controls=document.querySelector('#studio-world-controls');
 controls.before(field);
 function slider(name,unit,value,min,max,step){
  const label=document.createElement('label'),output=document.createElement('output'),input=document.createElement('input');
  input.type='range';input.min=min;input.max=max;input.step=step;input.value=value;
  label.append(name,output,input);field.append(label);
  const show=()=>{output.textContent=input.value+unit;};
  input.addEventListener('input',()=>{show();update();});
  show();return input;
 }
 const uplift=slider('Wave uplift',' m',control?0:650,0,850,5);
 const moisture=slider('Humidity in the lifted layer','%',80,45,95,1);
 function update(){
  clouds.u.waveSaturation.value=waveSaturation(uplift.valueAsNumber,moisture.valueAsNumber/100);
 }
 update();
}
