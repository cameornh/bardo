import {Vector3} from 'three';
import {INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';
import {acousticArrival} from './lightning-discharge.js';

export function lightningControls(view,$,clock){
 const row=$('lightning-btn').parentElement;
 row.insertAdjacentHTML('beforebegin',`<label>Lightning test
  <select id="studio-lightning-kind">
   <option value="ground">Ground · aim at center</option>
   <option value="offshore">Offshore · turn toward Gulf</option>
   <option value="cloud">In cloud · look up</option>
  </select></label>`);
 row.insertAdjacentHTML('afterend',`<div id="studio-lightning-report" aria-live="polite"></div>
 <label>Inspect last flash <output id="studio-flash-time">No flash yet</output>
 <input id="studio-flash-scrub" type="range" min="0" max="1" step="0.1" disabled title="Pauses the world. Scrub the light only. Resume with P."></label>`);
 const range=$('flash-scrub'),label=$('flash-time'),report=$('lightning-report');
 let last,arrivals;
 range.oninput=()=>{
  const storm=view.garden?.weather.storm;
  if(!storm?.last)return;
  if(!clock.paused)$('full-pause').click();
  storm.preview=Number(range.value)/1000;
 };
 return {
  trigger(x,z,walk){
   const w=view.garden.weather,mode=$('lightning-kind').value;
   if(mode==='ground')return w.triggerLightning(x,z);
   const eye=view.camera.position,dir=view.camera.getWorldDirection(new Vector3());
   dir.y=0;
   if(mode==='offshore'||dir.lengthSq()<.0001)dir.set(-INLAND_DIR_X,0,-INLAND_DIR_Z);
   dir.normalize();
   const cloud=mode==='cloud',dst=cloud?5600:1400;
   const tx=eye.x+dir.x*dst,tz=eye.z+dir.z*dst;
   const bolt=cloud?w._spawnSheetFlash(tx,tz):w.triggerLightning(tx,tz);
   const look=cloud?bolt.segments[bolt.trunk>>1].b:{x:tx,y:320,z:tz};
   if(view.firstPerson){
    view.camera.lookAt(look.x,look.y,look.z);
    walk.angle.setFromQuaternion(view.camera.quaternion,'YXZ');walk.aim();
   }else{
    const before=eye.distanceTo(view.controls.target);
    view.controls.target.subVectors(look,eye).normalize().multiplyScalar(before).add(eye);
    view.controls.update();
   }
   return bolt;
  },
  update(){
   const w=view.garden?.weather,storm=w?.storm;
   if(!storm)return;
   if(!clock.paused)storm.preview=null;
   const b=storm.last;
   if(b!==last){
    last=b;arrivals=-1;range.disabled=!b;
    range.max=b?Math.ceil(1000*b.duration):1;
    report.textContent='';
   }
   if(!b){if(label.textContent!=='No flash yet')label.textContent='No flash yet';return;}
   if(arrivals!==b.arrivals||b.age<b.duration){
    arrivals=b.arrivals;
    const delay=Math.min(...b.taps.map(tap=>acousticArrival({...tap,speed:b.speed},view.camera.position)));
    const ground=b.kind==='ground';
    report.textContent=(ground?'Ground · '+b.strokes.length+' stroke'+(b.strokes.length===1?'':'s')+
     ' · '+(b.strokes[0].peak/1000).toFixed(1)+' kA · '+b.transferredC.toFixed(1)+' C'+
     (b.continuing?' · '+Math.round(b.continuing.duration*1000)+' ms continuing current':'')+
     ' · '+Math.round((b.heatJ+b.electricalJ)/1000)+' kJ to material':'In cloud · no ground contact')+
     ' · '+delay.toFixed(2)+' s to first thunder';
   }
   const t=storm.preview??Math.min(b.age,b.duration);
   if(storm.preview==null&&Math.abs(Number(range.value)-1000*t)>.05)range.value=1000*t;
   const i=b.strokes.findLastIndex(s=>s.time<=t);
   const stage=i<0?'Leader':t-b.strokes[i].time<.02?(b.kind==='ground'?'Return ':'Pulse ')+(i+1):
    b.continuing&&i===b.strokes.length-1&&t-b.strokes[i].time<b.continuing.duration?'Continuing current':'Afterglow';
   const next=storm.preview==null?'Scrub to pause':stage+' · '+(1000*t).toFixed(1)+' ms';
   if(label.textContent!==next)label.textContent=next;
  }
 };
}
