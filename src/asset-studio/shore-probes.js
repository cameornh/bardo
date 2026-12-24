import {billLandmarks} from './beach-birds.js';
import {stepBipedIK} from './coastal-kinematics.js';
import {notice} from './animal-attention.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {takeEggs} from './horseshoe-life.js';

const {min,max,abs,cos,sin,hypot,atan2}=Math;
const clamp=(x,k)=>max(-k,min(k,x));
const wrap=x=>atan2(sin(x),cos(x));
const eggRadius=.0015;

// Sample the same exposed patches for sight and drawing. Disturbance can
// remove cover between incubation ticks. A raised bed can bury them again.
function surface(land,p){
 if(p.outcome||p.mass<=0)return;
 const bed=land.height(p.x,p.z);
 if(bed-p.y>eggRadius)return;
 return min(p.y,bed+eggRadius);
}

export function drawSpawn(life,land,camera,limit,out,oval,display=land){
 if(!life?.clutches.length||!land?.height)return;
 for(const nest of life.clutches){
  if(camera&&hypot(camera.x-nest.x,camera.z-nest.z)>min(5,limit))continue;
  for(const p of nest.patches??[]){
   const y=surface(land,p);
   if(y===undefined)continue;
   // One sample of a scatter of olive eggs. Positions are in metres.
   for(let i=0;i<7;i++){
    const r=eggRadius*(.91+.09*cos(i)),d=i?.0033*(1+i%2):0;
    const x=p.x+d*cos(i*2.4),z=p.z+d*sin(i*2.4);
    const h=land.height(x,z);
    if(abs(h-y)>.005)continue;
    const dy=display===land?0:display.height(x,z)-h;
    const e=oval(out,x,dy+min(h+r,max(h,y)),z,r,0,0,0,r,0,1,.24,.31,.115,1,.035,0,.25,0,.18);
    if(e){e.micro=true;e.bedAligned=true;}
   }
  }
 }
}

function visible(land,eye,x,y,z){
 if(blocked(barriers(land),eye.x,eye.y,eye.z,x,y,z,.001))return false;
 const steps=Math.ceil(hypot(eye.x-x,eye.z-z)/.04);
 for(let i=1;i<steps;i++){
  const t=i/steps;
  if(land.height(x+t*(eye.x-x),z+t*(eye.z-z))>y+t*(eye.y-y))return false;
 }
 return true;
}

function findSpawn(a,ctx,clutches){
 const {land,sea,seaLevel}=ctx;
 let best,eye,range=a.len*12;
 for(const nest of clutches){
  if((nest.x-a.x)**2+(nest.z-a.z)**2>(range+.09)**2)continue;
  for(const p of nest.patches??[]){
   const {x,z}=p,d=hypot(x-a.x,z-a.z);
   if(d>range)continue;
   const y=surface(land,p);
   if(y===undefined||(sea?.height?.(x,z)??seaLevel)-y>.16*a.len)continue;
   eye??=billLandmarks(a).eye;
   if(!visible(land,eye,x,y,z))continue;
   range=d;
   best={x,y,z,nest,p};
  }
 }
 return best;
}

// Approach the stance at which the lowered bill can reach the observed
// patch. A step backwards is possible when the target is under the breast.
export function probeSpawn(a,dt,ctx){
 const {ecology:eco,time,land}=ctx,clutches=eco?.benthicBrood?.clutches;
 if(!clutches?.length||a.carried||a.airborne||a.falling||a.releaseAlarm||a.fear>.2||
    !(dt>0)||a.feedTimer>0||time<a.digestUntil||a.satiation>=.86)return false;
 const target=findSpawn(a,ctx,clutches);
 if(!target)return false;
 const {x,y,z,nest,p}=target;
 const score=.49+.49*(1-a.satiation);
 notice(a,'spawn','prey',x,y,z,score,time,.55);
 if(a.attention?.id!=='spawn')return false;
 const dx=x-a.x,dz=z-a.z,angle=atan2(dz,dx);
 const error=wrap(angle-a.yaw);
 const support=(a.bipedRig?.supportCount??2)/2;
 const yawRate=clamp(error*12,7)*min(1,support*2);
 a.yaw=wrap(a.yaw+yawRate*dt);
 a.yawRate=yawRate;
 a.pitch=(a.pitch||0)*Math.exp(-12*dt);
 a.roll=(a.roll||0)*Math.exp(-12*dt);
 a.headYaw=(a.headYaw||0)*Math.exp(-12*dt);
 const full=billLandmarks(a,.72);
 const gap=hypot(dx,dz)-hypot(full.tip.x-a.x,full.tip.z-a.z);
 const goal=clamp(gap*9,3*a.len)*max(0,cos(error));
 const limit=dt*7*min(1,support*2);
 a.vx=(a.vx||0)+clamp(goal*cos(angle)-(a.vx||0),limit);
 a.vz=(a.vz||0)+clamp(goal*sin(angle)-(a.vz||0),limit);
 const u=a.x+dt*a.vx,v=a.z+dt*a.vz,bed=land.height(u,v);
 if(abs(bed-land.height(a.x,a.z))>.15*a.len||
    blocked(barriers(land),a.x,a.y,a.z,u,bed+a.height,v,a.width*.38))return false;
 a.x=u;a.z=v;a.bedY=bed;
 a.speed=hypot(a.vx,a.vz);
 a.y=bed+(a.bipedRig?.legH??.18*a.len)+a.height*.51;
 a.tucked=a.preening=false;
 const probing=abs(gap)<full.length&&abs(error)<.34;
 a.state=probing?'probing':'stalking';
 a.stateLabel=probing?'probing exposed spawn':'approaching exposed spawn';
 stepBipedIK(a,dt,land,a.vx,a.vz,a.speed,false,probing,time);
 const {eye,tip,radius}=billLandmarks(a.bipedRig?.intent?{...a,...a.bipedRig.intent}:a);
 // The packet spans the scatter drawn above, just over a centimetre.
 if(probing&&a.bipedRig.supportCount>0&&hypot(tip.y-y,max(0,hypot(tip.x-x,tip.z-z)-.0066))<.5*radius+eggRadius&&
    visible(land,eye,x,y,z)){
  const units=takeEggs(eco,nest,p);
  if(units>0){
   const gain=min(1-a.satiation,.085*units*(.19/a.len)**3);
   a.satiation+=gain;
   a.energy=min(1,a.energy+.35*gain);
   a.feedTimer=.36;
   a.digestUntil=time+.42+gain*4;
   a.captures=(a.captures??0)+1;
   a.stateLabel='swallowing horseshoe crab eggs';
  }
 }
 return true;
}
