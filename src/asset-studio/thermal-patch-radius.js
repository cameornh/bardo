import {duneAirWarming} from './coastal-heat.js';
import {AIR_CAPACITY,ROOM} from './material-air.js';
import {submergedEye} from './coastal-water-column.js';
import {DEFAULT_COASTAL_CLIMATE, seasonalRegime} from './coastal-climate.js';

// Air cells hold excess sensible heat over the ambient reservoir. Sample at
// their centres and interpolate so travelling past a hot cell has no hard seam.
function localHeat(air,eye){
 if(!air?.cells.size)return 0;
 const x=eye.x-.5,y=eye.y-.5,z=eye.z-.5;
 const i=Math.floor(x),j=Math.floor(y),k=Math.floor(z);
 const fx=x-i,fy=y-j,fz=z-k;
 let heat=0;
 for(let dz=0;dz<2;dz++)for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
  const cell=air.cell(i+dx,j+dy,k+dz,false);
  heat+=(cell?.heat??0)*(dx?fx:1-fx)*(dy?fy:1-fy)*(dz?fz:1-fz);
 }
 return heat/AIR_CAPACITY;
}

export function cameraTemperature(view){
 const eye=view.camera.position,garden=view.garden,air=view.activePhysics?.materialWorld?.air;
 const climate=garden?.airClimate?.climate??garden?.land?.climate;
 if(climate&&submergedEye(view,eye)){
  return garden.airClimate?.season?.waterTempC??seasonalRegime(climate.dayOfYear,climate.airTemperature).waterTempC;
 }
 const ambient=climate?.airTemperature??((air?.temperature??ROOM)-273.15);
 let sunWarming=0;
 if(garden?.land&&garden.heatSunlight>0){
  const sea=view.sea?.seaLevel??garden.land.climate.seaLevelOffset;
  const bed=(view.activePhysics?.sandTerrain??garden.land).height(eye.x,eye.z);
  const dry=Math.min(1,Math.max(0,(bed-sea)*1.6));
  const layer=Math.exp(-Math.max(0,eye.y-Math.max(bed,sea))/3.8);
  sunWarming=duneAirWarming(dry,layer,garden.heatSunlight);
 }
 return ambient+localHeat(air,eye)+sunWarming;
}

export function thermalRadius(base,celsius,reference=DEFAULT_COASTAL_CLIMATE.airTemperature){
 // An artistic response in display pixels. Keep heat from fire or lightning bounded.
 return Math.min(88,base*2**Math.max(-1,Math.min(2,(celsius-reference)/12)));
}
export function bindThermalRadius(view,output){
 const settings=view.patchUnionSettings;
 settings.radiusAtEye=()=>{
  const t=cameraTemperature(view);
  const reference=view.garden?DEFAULT_COASTAL_CLIMATE.airTemperature:ROOM-273.15;
  const radius=thermalRadius(settings.radius,t,reference);
  const label=settings.radius+' px base · '+radius.toFixed(2)+' px at '+t.toFixed(1)+' °C';
  if(output.textContent!==label)output.textContent=label;
  return radius;
 };
}
