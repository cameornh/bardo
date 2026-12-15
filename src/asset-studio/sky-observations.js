import {planetNames} from './coastal-stars.js';
import {phaseOffsetDeg} from './coastal-astronomy.js';
import {solarGeometry} from './coastal-climate.js';
import {activeShowers,meteorTrack,poleward,upperPulses} from './upper-atmosphere.js';

const views={
 airglow:'Airglow',perseids:'Perseids',geminids:'Geminids',aurora:'Auroral curtains',
 'aurora-glow':'Distant auroral glow','aurora-storm':'Auroral storm','aurora-corona':'Overhead aurora',
 steve:'STEVE and picket fence',
 pillar:'Light pillar and sundogs',zenith:'Circumzenithal arc',circumscribed:'Circumscribed halo',horizontal:'Circumhorizontal arc',
 starter:'Blue starter',jet:'Blue jet',gigantic:'Gigantic jet',sprite:'Red sprites from shore','sprite-high':'Red sprites from 11 km',halo:'Sprite halo',elves:'ELVES'
};
const iceHours={pillar:6.6,zenith:7.65,circumscribed:8.62,horizontal:10.15};
// Only input conditions and framing change between observations.
const polarViews={
 aurora:{magneticLatitude:54.9,kp:5,flow:.32,pitch:37},
 'aurora-glow':{magneticLatitude:55.5,kp:3,flow:.12,pitch:21},
 'aurora-storm':{magneticLatitude:45.3,kp:9,flow:.46,pitch:30},
 'aurora-corona':{magneticLatitude:54.6,kp:6,flow:.96,pitch:72},
 steve:{magneticLatitude:51.5,kp:5,flow:1,pitch:41}
};
const toRad=Math.PI/180;

// Temporary observation URLs use the running beach and normal condition
// model. Only the short-lived events get a held time sample for inspection.
export function skyObservation(id,base){
 if(!Object.hasOwn(views,id))return null;
 const ice=Object.hasOwn(iceHours,id);
 const c={...base,dayOfYear:({perseids:225,geminids:348,horizontal:172})[id]??80,
  solarHour:iceHours[id]??(id==='perseids'?3.6:22.5),cloudCover:0,
  airTemperature:ice?-22:22,relativeHumidity:ice?.91:.47,prevailingWindSpeed:ice?.7:2};
 delete c.lunarHours;delete c.spinOffset;
 c.moonOffsetDeg=phaseOffsetDeg(c,0);
 const settings={};
 if(polarViews[id]){
  const {magneticLatitude,kp,flow}=polarViews[id];
  Object.assign(settings,{magneticLatitude,kp,flow});
 }
 if(id==='airglow')settings.glowGain=4;
 if(id==='perseids'||id==='geminids')Object.assign(settings,{burn:23,age:id==='geminids'?.63:.39});
 return {id,climate:c,settings};
}
export function aimSky(view,walk,direction){
 const {camera,controls}=view;
 const eye=camera.position.clone();
 if(view.firstPerson){
  camera.lookAt(eye.clone().add(direction));
  walk.angle.setFromQuaternion(camera.quaternion,'YXZ');walk.aim();
 }else{
  const distance=eye.distanceTo(controls.target),damping=controls.enableDamping;
  // Flush pending pan/orbit deltas so a snap cannot drift after release.
  controls.enableDamping=false;controls.update();
  camera.position.copy(eye);
  controls.target.copy(eye).addScaledVector(direction,distance);
  controls.update();controls.enableDamping=damping;
 }
}
function flashStudy(id,eye,look){
 const km=id==='sprite'?350:id==='elves'?260:120;
 const escape={starter:.045,jet:.015,gigantic:.0005}[id];
 const parent={id:7,x:eye.x+look.x*km*1000,z:eye.z+look.z*km*1000,attachment:0,
  kind:escape?'cloud':'ground',escape,sourceKm:10,
  strokes:[{time:0,peak:id==='elves'?112000:47000,charge:id==='sprite'?51:id==='halo'?30:9}]};
 const pulses=upperPulses(parent,{windTurbulence:.99,rainIntensity:.93});
 const p=pulses.find(x=>x.kind===id);
 if(!p)return null;
 return {pulses,age:p.time+p.duration*(id==='elves'?.22:.48),km,height:(p.base+p.top)*.5};
}
export function frameObservation(view,walk,study){
 const {climate:c,id,settings}=study,land=view.garden.land;
 const eye=view.camera.position,beach=land.transectViewpoints().beach.target;
 eye.set(beach[0],land.height(beach[0],beach[2])+3.2,beach[2]);
 const dir=poleward.clone().negate();
 let pitch=18,fov=57;
 if(polarViews[id]){
  dir.copy(poleward);pitch=polarViews[id].pitch;fov=79;
  if(id==='steve'){
   // Look obliquely along the arc so its convergence is visible.
   dir.set(poleward.x-.94*poleward.z,0,poleward.z+.94*poleward.x);
  }
 }else if(Object.hasOwn(iceHours,id)){
  dir.fromArray(solarGeometry(c).sunDirection);pitch={pillar:22,zenith:45,circumscribed:35,horizontal:26}[id];
  fov={pillar:69,zenith:90,circumscribed:80,horizontal:62}[id];
 }else if(settings.burn){
  const stream=activeShowers(c.dayOfYear,view.garden.skyUniforms.equatorToSky.value)[0];
  const track=meteorTrack(stream,settings.burn,settings.age);
  dir.copy(track.origin).addScaledVector(track.tangent,Math.tan(track.theta*.5)).normalize();
  pitch=null;fov=37;
 }else if(id!=='airglow'){
  const high=id==='sprite-high',kind=high?'sprite':id;
  if(high)eye.y=11000;
  const event=flashStudy(kind,eye,dir);
  settings.pulses=event.pulses;settings.age=event.age;
  pitch=Math.atan2(event.height-eye.y*.001-.0000785*event.km**2,event.km)/toRad;
  fov={starter:13,jet:24,gigantic:44,sprite:60,halo:35,elves:56}[kind];
 }
 if(pitch!==null){dir.y=0;dir.normalize();dir.y=Math.tan(pitch*toRad);dir.normalize();}
 view.camera.fov=fov;view.camera.updateProjectionMatrix();
 aimSky(view,walk,dir);
}

export function skyControls(view,walk,$,notice,study,seed){
 const settings=view.upperSky;
 const anchor=$('climate-solarHour').closest('label');
 anchor.insertAdjacentHTML('afterend',`
 <label>Planet<select id="studio-planet">${planetNames.map(n=>'<option value="'+n+'">'+n+'</option>').join('')}</select></label>
 <button type="button" id="studio-aim-planet">Look at planet</button>
 <div id="studio-planet-status"></div>
 <details id="studio-sky-events"><summary>Atmospheric observations</summary>
 <label>Sky conditions<select id="studio-sky-event">${Object.entries(views).map(([key,label])=>'<option value="'+key+'">'+label+'</option>').join('')}</select></label>
 <button type="button" id="studio-sky-open">Open in a new beach view</button>
 <div id="studio-sky-sample"></div>
 <div id="studio-sky-report"></div>
 <label><input type="checkbox" id="studio-space-manual"> Set space weather manually</label>
 <div id="studio-space-settings" hidden></div>
 </details>`);
 const planet=$('planet'),status=$('planet-status'),aim=$('aim-planet');
 const menu=$('sky-event'),report=$('sky-report'),fields=$('space-settings'),manual=$('space-manual');
 const target=()=>view.garden?.starlight.planetAt(planet.value);
 function describe(){
  const p=target();aim.disabled=!p||p.elevation<=0;
  if(!p)return;
  for(const option of planet.options){
   const body=view.garden.starlight.planetAt(option.value);
   const label=option.value+' · '+body.elevation.toFixed(1)+'°';
   if(option.textContent!==label)option.textContent=label;
  }
  const message=planet.value+' · mag '+p.magnitude.toFixed(1)+' · '+p.status;
  if(status.textContent!==message)status.textContent=message;
 }
 planet.value='Jupiter';planet.onchange=describe;
 aim.onclick=()=>{
  const p=target();describe();
  if(!p||p.elevation<=0)return;
  aimSky(view,walk,p.direction);notice(status.textContent+' · Clouds can obscure the view.');
 };
 menu.value=study?.id??'airglow';
 $('sky-open').onclick=()=>{
  const url=new URL(location.href);
  url.search=new URLSearchParams({test:url.searchParams.get('test'),seed,skyEvent:menu.value});
  window.open(url,'_blank','noopener');
 };
 if(study){
  $('sky-events').open=true;
  const sample=$('sky-sample');
  sample.textContent=views[study.id]+' · '+(settings.pulses?'Distant test discharge':settings.burn?'Sample meteor':'Observation conditions');
  if(Object.hasOwn(iceHours,study.id)){
   sample.insertAdjacentHTML('beforeend','<label>Suspended ice fraction <output id="studio-ice-label"></output><input id="studio-ice-fraction" type="range" min="0" max="100" value="100"></label>');
   const slider=$('ice-fraction');
   slider.oninput=()=>{settings.iceFraction=Number(slider.value)/100;$('ice-label').value=slider.value+'%';};
   slider.oninput();
  }
  if(settings.age!=null){
   const p=settings.pulses?.at(-1);
   const end=p?(p.time+p.duration)*1000:1350;
   sample.insertAdjacentHTML('beforeend','<label>Event time <output id="studio-sky-ms"></output><input type="range" min="0" id="studio-sky-time"></label>');
   const time=$('sky-time');
   time.max=end;time.step=end<10?.005:.1;time.value=settings.age*1000;
   time.oninput=()=>{settings.age=Number(time.value)*.001;$('sky-ms').value=time.value+' ms';};time.oninput();
  }
 }
 const keys=[['magneticLatitude','Magnetic latitude (°)',-90,90,.1],['kp','Planetary Kp',0,9,.1],['flow','Substorm flow',0,1,.01]];
 for(const [key,name,min,max,step] of keys){
  fields.insertAdjacentHTML('beforeend','<label>'+name+'<output id="studio-space-'+key+'-value"></output><input type="range" id="studio-space-'+key+'"></label>');
  const el=$('space-'+key);
  Object.assign(el,{min,max,step});
  el.oninput=()=>{settings[key]=Number(el.value);$('space-'+key+'-value').value=el.value;};
 }
 if(settings.glowGain){
  $('sky-sample').insertAdjacentHTML('beforeend','<label>Airglow gain <output id="studio-glow-label"></output><input id="studio-glow" type="range" min="0" max="6" step=".1"></label>');
  const slider=$('glow');slider.value=settings.glowGain;
  slider.oninput=()=>{settings.glowGain=Number(slider.value);$('glow-label').value=slider.value+'×';};slider.oninput();
 }
 manual.checked=settings.kp!=null;
 manual.onchange=()=>{
  fields.hidden=!manual.checked;
  const r=view.garden?.upperSky?.report;
  for(const [key] of keys){
   if(!manual.checked){delete settings[key];continue;}
   const el=$('space-'+key);
   el.value=settings[key]??r?.[key==='magneticLatitude'?'latitude':key]??0;el.oninput();
  }
 };
 if(manual.checked)manual.onchange();
 let last=-Infinity;
 return now=>{
  if(now-last<300)return;
  last=now;describe();
  const r=view.garden?.upperSky?.report;
  if(!r||!$('sky-events').open)return;
  report.textContent='Magnetic latitude '+r.latitude.toFixed(1)+'° · Kp '+r.kp.toFixed(1)+
   (r.shower?' · '+r.shower+' ~'+r.rate.toFixed(1)+'/h before extinction':'')+
   (r.ice>0?' · Diamond dust '+Math.round(100*r.ice)+'%':'')+(r.discharge?' · '+r.discharge:'')+' · '+r.backend;
 };
}
