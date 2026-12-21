import {senses,notice,vigilance} from './animal-attention.js';
import {locomotion} from './wildlife-locomotion.js';
import {muscleReserve} from './wildlife-metabolism.js';

// Dimensionless alarm, normalized to contact. Observation and pursuit
// are samples, not impulses. Re-reading the same stimulus cannot add fear.
const clamp=x=>Math.min(1,Math.max(0,x));
const quiet=Math.exp(-2);
const retention=a=>senses(a)?.retention??1;
export function observeDanger(a,kind,id,p,intensity,time){
 if(!(intensity>0))return;
 const risk=clamp(intensity*(1+.18*vigilance(a,time)));
 const span=retention(a)*(1+risk);
 notice(a,id??kind,kind,p.x,p.y??a.y??0,p.z,.45+intensity,time,span);
 const f=a.attention;
 if(f&&f.kind===kind&&f.id===(id??kind)){
  f.risk=risk;f.seen=time;
  return f;
 }
}

export function reserve(a){
 return clamp(Math.min(a.stamina??1,1-(a.fatigue??0)));
}

// Same fast reserve as ordinary gait. Force falls with fatigued muscle.
// Even an isometric pull costs effort. A resting animal recovers instead.
export function exert(a,effort,dt){
 const work=2.4*clamp(effort);
 a.stamina=muscleReserve(reserve(a),dt,work);
 a.fatigue=1-a.stamina;
}
export const power=a=>Math.sqrt(reserve(a));

// Released wildlife, placed bodies and grips use the same movement envelope.
// Only limbs with purchase on the bed can supply a sustained ground reaction.
// Water damps running. A free leg can still deliver a short inertial kick.
export function support(m,y,ground,surface,h){
 const immersion=clamp((surface-y)/h+.5);
 const foot=clamp(1-(y-ground-h*.55)/(h*.65));
 const air=1-immersion;
 const run=m.run*foot*(1-.84*immersion);
 const swim=m.water*immersion,fly=m.flight*air;
 const speed=Math.max(run,swim,fly);
 return {foot,immersion,speed,fly:fly>0&&fly>=speed,swim:swim>0&&swim>=speed};
}

// The pressure at the end of the last step is retained across interruptions.
// The two time values are forecasts for older state readers, calculated from
// pressure and sensory retention. No deadline decides whether to stop.
export function response(a,angle,source,intensity=1,kind='hand',time=0,id){
 const m=locomotion(a);
 if(m.fixed||m.passive||a.alive===false||!(intensity>quiet))return;
 const dx=a.x-source?.x,dz=a.z-source?.z;
 if(Math.hypot(dx,dz)>Math.min(.08,.5*m.length))angle=Math.atan2(dz,dx);
 const x=Math.cos(angle),z=Math.sin(angle);
 const origin=source??{x:a.x-x*m.length,y:a.y,z:a.z-z*m.length};
 const old=a.releaseAlarm;
 const focus=source&&source===a.attention?source:observeDanger(a,kind,id,origin,intensity,time);
 const risk=Math.max(old?.risk??0,focus?.risk??clamp(intensity));
 const tau=.76+.29*retention(a);
 const duration=tau*Math.log(risk/quiet);
 const speed=Math.max(m.flight,m.run,m.water)*power(a);
 const r=a.releaseAlarm={x,z,originX:origin.x,originZ:origin.z,kind,sourceId:id,
  speed,fly:m.flight>0,bird:m.bird,swim:m.water>0&&!a.ashore,
  risk,tau,age:0,duration,left:duration,motor:m};
 a.escapeX=x;a.escapeZ=z;
 a.threatX=origin.x;a.threatZ=origin.z;
 a.fear=Math.max(a.fear||0,risk);
 a.alertStage=2;a.alertTimer=a.panicTimer=duration;
 if(a.len==null)a.escapeTime=duration;
 return r;
}

// A sighting can sustain a flight in progress without restarting a jump,
// resetting a dive or turning a passing glance into another restraint.
export function respondToCue(a,focus,time,threshold=.74){
 if(!focus||focus.seen!==time||!(focus.risk>quiet)||a.refuge?.gap!=null||a.coverRun||a.coverGoal)return;
 const r=a.releaseAlarm&&prepareResponse(a,a.releaseAlarm);
 if(!r){
  if(focus.risk<threshold)return;
  return response(a,a.yaw??0,focus,focus.risk,focus.kind,time,focus.id);
 }
 if(focus.risk<r.risk&&focus.id!==r.sourceId)return;
 const dx=a.x-focus.x,dz=a.z-focus.z,d=Math.hypot(dx,dz);
 if(d>.001){a.escapeX=r.x=dx/d;a.escapeZ=r.z=dz/d;}
 r.originX=focus.x;r.originZ=focus.z;r.range=d;
 r.sourceId=focus.id;r.kind=focus.kind;
 a.threatX=focus.x;a.threatZ=focus.z;
 r.risk=Math.max(r.risk,focus.risk);
 r.duration=Math.max(r.duration,r.tau*Math.log(r.risk/quiet));
}

export function prepareResponse(a,r){
 // Upgrade an active save from before pressure was stored.
 if(!r.motor){
  r.motor=locomotion(a);
  r.age=r.duration-r.left;r.tau=r.duration/2;
  r.risk=quiet*Math.exp(r.left/r.tau);
 }
 return r;
}

// Relief follows actual separation, including a complete lack of progress
// behind a wall. An approaching pursuer can renew and redirect the response.
export function advanceAlarm(a,dt,effort=1){
 const r=prepareResponse(a,a.releaseAlarm);
 const range=Math.hypot(a.x-r.originX,a.z-r.originZ);
 const gain=Number.isFinite(range)?Math.max(0,range-(r.range??range)):0;
 r.range=range;r.age+=dt;
 const relief=Math.min(dt,gain/Math.max(.001,r.speed));
 r.risk*=Math.exp(-(dt+.26*relief)/r.tau);
 r.left=Math.max(0,r.tau*Math.log(r.risk/quiet));
 exert(a,effort*power(a),dt);
 a.alertTimer=a.panicTimer=r.left;
 a.fear=clamp(.15+5.4*(r.risk-quiet));
 if(a.len==null)a.escapeTime=r.left;
 if(r.risk<=quiet){
  a.releaseAlarm=undefined;
  a.alertStage=0;
  a.stateLabel=undefined;
  if(r.motor.withdraw)a.retracted=false;
  if(a.kind)a.alarm=0;
 }
 return r.left/r.duration;
}
