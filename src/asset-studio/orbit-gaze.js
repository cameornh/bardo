import {aimEyes,fixationWeight,gazeGain,observerInterest,senses,visibleTarget} from './animal-attention.js';
import {eyeSocket,setPupil} from './sketch-fauna/eyed-crab.js';

const angles=['gazeYaw','gazePitch','gazeWeight','vergence'];

// Orbit has no physical player. Preview a nearby observer on the two lens
// pigments only. The animal, its actual attention and its contacts remain
// identical in the worker, the main thread and a save of either one.
export class OrbitGaze {
 eyes=new WeakMap();
 constructor(clock){this.clock=clock;}

 project(owner,a,rows,first,position,land,bed){
  if(!a.stride||a.alive===false||a.carried||a.falling)return;
  const {range}=senses(a),{visualSeconds:now,paused}=this.clock;
  let pose=this.eyes.get(owner);
  if(!pose&&(Math.abs(position.x-a.x)>range||Math.abs(position.z-a.z)>range))return;
  const eye=eyeSocket(a,0);
  // Apply the same sand correction as the rest of this interpolated pose.
  eye.y+=rows[first].cy-a.y;
  const x=position.x-eye.x,z=position.z-eye.z,d=Math.hypot(x,position.y-eye.y,z);
  const forward=x*Math.cos(a.yaw)+z*Math.sin(a.yaw);
  const interest=observerInterest(d,range);
  const visible=d<range&&forward>0&&interest>(a.attention?.score??0)&&visibleTarget(land,eye,position,bed);
  if(!pose){
   if(!visible||paused)return;
   pose={time:now};
   for(const key of angles)pose[key]=a[key]??0;
   this.eyes.set(owner,pose);
  }
  const dt=now-pose.time;
  if(dt>0&&!paused){
   pose.time=now;
   if(visible){
    // Roll off near the limits of range and across the sides of the shell.
    const weight=Math.min(fixationWeight(interest),4*(1-d/range),4*forward/d);
    aimEyes(a,eye,position,weight,dt,pose);
   }else{
    // Ease back to the real fixation when something passes between us.
    const gain=gazeGain(a,dt);
    let error=0;
    for(const key of angles){
     const delta=(a[key]??0)-pose[key];
     pose[key]+=gain*delta;
     error=Math.max(error,Math.abs(delta));
    }
    if(error<.001){this.eyes.delete(owner);return;}
   }
  }
  for(let i=first;i<rows.length;i++){
   const iris=rows[i].iris;
   if(iris?.sclera)setPupil(iris,pose,a.stride.pitch??0);
  }
 }
}
