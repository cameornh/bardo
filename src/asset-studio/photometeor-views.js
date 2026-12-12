// Reproducible observation conditions in a temporary Shell Island Beach.
// These configure the atmosphere and camera. The renderer never sees a study ID.
import {solarGeometry,lunarGeometry} from './coastal-climate.js';
import {solarContact} from './coastal-air.js';
import {skyDate,skyFrame,lunarClockHours} from './coastal-astronomy.js';
import {Matrix3,Vector3} from 'three';

const rad=Math.PI/180;
const studies={
 bow:{solarHour:7.35,showerMmHr:9,cloudCover:.14,look:'antisun',pitch:18,fov:74},
 fog:{solarHour:7.2,relativeHumidity:.95,airTemperature:24,cloudCover:.04,look:'antisun',pitch:17,fov:69},
 corona:{solarHour:8.5,middleCover:.99,look:'sun',fov:20},
 irisation:{solarHour:8.6,middleCover:.72,look:'sun',azOffset:6,fov:17},
 halo:{solarHour:8.55,iceCover:.8,look:'sun',fov:63},
 lunarhalo:{dayOfYear:32,solarHour:20.5,iceCover:.88,look:'moon',fov:64},
 lunarcorona:{dayOfYear:32,solarHour:20.5,middleCover:.99,look:'moon',fov:19},
 glory:{solarHour:8.7,cloudCover:.85,relativeHumidity:.76,altitude:2200,look:'antisun',fov:24},
 bishop:{solarHour:8.6,volcanicAod:.28,look:'sun',fov:81},
 mirage:{dayOfYear:320,solarHour:17,airTemperature:13,relativeHumidity:.38,look:'sun',sunContact:.004,pitch:.4,fov:4.2},
 'mirage-red':{dayOfYear:320,airTemperature:13,relativeHumidity:.80,cloudCover:.19,look:'sun',sunContact:-.008,pitch:.5,fov:6,exposureEV:-1.8},
 'mirage-land':{dayOfYear:300,solarHour:9,airTemperature:12,relativeHumidity:.50,look:'land',offshore:460,pitch:.58,fov:6},
 shimmer:{dayOfYear:205,solarHour:13,airTemperature:36,look:'dunes',pitch:.7,fov:17},
 scintillation:{dayOfYear:12,solarHour:19.6,look:'sirius',fov:19},
 flash:{dayOfYear:320,airTemperature:13,relativeHumidity:.38,look:'sun',sunContact:solarContact+.0000525,pitch:.33,fov:3,exposureEV:-2.15},
 twilight:{dayOfYear:320,solarHour:17.58,look:'sun',pitch:8,fov:43},
 rays:{dayOfYear:320,solarHour:16.8,cloudCover:.43,relativeHumidity:.82,look:'sun',pitch:10,fov:47}
};

export function observationClimate(id,base){
 if(!Object.hasOwn(studies,id))return null;
 const {look,pitch,fov,azOffset,altitude,offshore,exposureEV,sunContact,...conditions}=studies[id];
 const climate={...base,solarHour:9,dayOfYear:77,cloudCover:.04,relativeHumidity:.54,
  airTemperature:22,prevailingWindSpeed:2,...conditions};
 delete climate.lunarHours;delete climate.moonOffsetDeg;delete climate.spinOffset;
 if(sunContact!==undefined){
  let lo=12,hi=21;
  for(let i=0;i<38;i++){
   const hour=.5*(lo+hi);
   if(solarGeometry({...climate,solarHour:hour}).sunDirection[1]>sunContact)lo=hour;else hi=hour;
  }
  climate.solarHour=(lo+hi)*.5;
 }
 return climate;
}
export function framePhotometeor(view,id,climate){
 const {look,pitch,fov,azOffset=0,altitude,offshore,exposureEV=0}=studies[id];
 const land=view.garden.land,beach=land.transectViewpoints().beach.target;
 const eye=view.camera.position;
 eye.set(beach[0],land.height(beach[0],beach[2])+1.65,beach[2]);
 let d=new Vector3().fromArray(solarGeometry(climate).sunDirection);
 if(look==='moon')d.fromArray(lunarGeometry(climate).moonDirection);
 if(look==='antisun')d.negate();
 if(look==='dunes'){
  eye.x+=10;eye.z+=20;eye.y=land.height(eye.x,eye.z)+1.2;d.set(.94,0,-.34);
 }
 if(offshore){
  const shore=land.shoreDistance(eye.x,eye.z);
  d.set(land.shoreDistance(eye.x+1,eye.z)-shore,0,land.shoreDistance(eye.x,eye.z+1)-shore).normalize();
  eye.addScaledVector(d,-offshore);eye.y=climate.seaLevelOffset+1.8;
 }
 if(look==='sirius'){
  const a=101.287*rad,b=-16.716*rad;
  const matrix=skyFrame(skyDate(lunarClockHours(climate)),climate.latitude).matrix;
  d.set(Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)).applyMatrix3(new Matrix3().fromArray(matrix));
 }
 if(altitude)eye.y=altitude;
 const az=Math.atan2(d.z,d.x)+azOffset*rad;
 const elevation=pitch===undefined?Math.asin(d.y):pitch*rad;
 d.set(Math.cos(az)*Math.cos(elevation),Math.sin(elevation),Math.sin(az)*Math.cos(elevation));
 view.renderer.toneMappingExposure=1.05*2**exposureEV;
 view.camera.fov=fov;view.camera.updateProjectionMatrix();
 view.controls.target.copy(eye).addScaledVector(d,25);view.controls.update();
}

export function addObservationSliders(climate,anchor){
 const fields=[['middleCover','Liquid cloud cover',1,.01],['iceCover','Ice cloud cover',1,.01],
  ['showerMmHr','Local shower (mm/h)',30,.1]];
 for(const [key,name,max,step] of fields){
  if(climate[key]===undefined)continue;
  const label=document.createElement('label'),output=document.createElement('output'),input=document.createElement('input');
  input.type='range';input.min=0;input.max=max;input.step=step;input.id='studio-climate-'+key;
  output.id=input.id+'-label';label.append(name,output,input);anchor.before(label);
 }
}
