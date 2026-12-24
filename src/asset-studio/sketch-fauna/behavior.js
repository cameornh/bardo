import {waterline,surfaceRest,settleMantle,swimMantle} from '../mantle-motion.js';
import {surfaceThreat} from '../animal-attention.js';
import {eyePoint} from './nautilus.js';
import {stepAxial} from '../axial-motion.js';
import {withinStrike} from '../shelter-traits.js';
import {gatherTarget} from './shingle.js';
import {sketchById} from './residents.js';

const {sin,cos}=Math;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const angle=(x,z)=>Math.atan2(z,x);
function turn(a,heading,step){
 const delta=heading-a.yaw;
 const change=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-step,step);
 a.yaw+=change;
 return change;
}

// Two lookouts can share a long branch. Use the fitted surface itself,
// including edits and motion, for the feet and the takeoff point.
export function lookoutSeat(a){
 const p=a.perch?.read?.();
 if(!p)return;
 if(!p.shape)return p;
 const [,,,xx,zz,xz]=p.shape;
 const axis=.5*Math.atan2(2*xz,xx-zz);
 const offset=a.seatSide*Math.min(.10,.65*Math.sqrt(Math.max(xx,zz)));
 const x=p.x+offset*Math.cos(axis),z=p.z+offset*Math.sin(axis);
 const y=p.height(x,z);
 return Number.isFinite(y)?{x,y,z}:p;
}
export function mountLookout(a,p,land){
 if(!a.onPerch)a.restYaw=a.yaw;
 a.x=p.x;a.z=p.z;a.y=p.y+.5*a.height*a.sizeScale;
 a.bedY=land.height(p.x,p.z);a.onPerch=true;
 a.state='perched';a.stateLabel='watching from '+a.perch.material;
 a.vx=a.vy=a.vz=a.speed=0;
}

// Pause between weight transfers, then turn over a planted foot. The
// free foot steps round even if the animal is watching from a fixed perch.
function stepTurn(a,target,dt,pace){
 const delta=Math.atan2(sin(target-a.yaw),cos(target-a.yaw));
 if(!a.turnLeft&&Math.abs(delta)>.085){
  a.turnLeft=1;a.turnAmount=clamp(delta,-.88,.88);
  a.turnSide=-(a.turnSide||1);
 }
 if(!a.turnLeft){a.turnStep=0;return;}
 const old=a.turnLeft;
 a.turnLeft=Math.max(0,old-dt*pace);
 const weight=t=>t*t*(3-2*t);
 a.yaw+=a.turnAmount*(weight(old)-weight(a.turnLeft));
 a.turnStep=Math.sin(Math.PI*a.turnLeft);
 a.turnPose=a.turnSide*a.turnStep;
}

// Use the projected footprint of each physical timber lobe, including
// inclined forks. Sample a swept disk so a fast step cannot cross a thin
// branch in a single tick. The underside can clear a walking animal.
export function timberFloor(a,x,z,floor){
 const parts=a.perch?.readWood?.();
 if(!parts?.length)return floor;
 const r=.19*a.len*a.sizeScale,h=a.height*a.sizeScale;
 const n=Math.max(1,Math.min(10,Math.ceil(Math.hypot(x-a.x,z-a.z)/r)));
 let top=floor;
 for(const [cx,cy,cz,xx,zz,xz,det,sx,sz,b] of parts){
  if(Math.abs(cx-x)>1.32*Math.sqrt(xx)+r+Math.abs(x-a.x)||
     Math.abs(cz-z)>1.32*Math.sqrt(zz)+r+Math.abs(z-a.z))continue;
  for(let j=1;j<=n;j++){
   const dx=a.x+(x-a.x)*j/n-cx,dz=a.z+(z-a.z)*j/n-cz;
   const gx=zz*dx-xz*dz,gz=xx*dz-xz*dx;
   const t=Math.min(Math.hypot(dx,dz),r)/(Math.hypot(gx,gz)||1);
   const u=dx-gx*t,v=dz-gz*t;
   const cap=1.71-(zz*u*u-2*xz*u*v+xx*v*v)/det;
   if(cap<=0)continue;
   const y=cy+sx*u+sz*v,dy=b*Math.sqrt(cap);
   if(y-dy<Math.max(a.y+.5*h,floor+h))top=Math.max(top,y+dy);
  }
 }
 return top;
}

function hop(a,p,dt,ctx,away,watching,forage){
 const {land,seaLevel,time}=ctx;
 const feet=.5*a.height*a.sizeScale;
 const seat=p&&p.y>Math.max(seaLevel+.025,land.height(p.x,p.z)+.012);
 const range=seat?Math.hypot(a.x-p.x,a.z-p.z):Infinity;
 if(a.onPerch){
  if(seat&&range<.32&&away==null&&!forage){
   mountLookout(a,p,land);
   if(watching!=null){stepTurn(a,watching,dt,5.3);a.stateLabel='watching you';}
   else stepTurn(a,a.restYaw+.39*sin(.26*time+a.id),dt,4.4);
   return true;
  }
  a.onPerch=false;a.vy=.43;a.jumping=true;
  a.turnStep=a.turnLeft=a.turnPose=0;
  const heading=away??(forage&&typeof forage==='object'?angle(forage.x-a.x,forage.z-a.z):angle(a.homeX-a.x,a.homeZ-a.z));
  a.vx=1.05*Math.cos(heading);a.vz=1.05*Math.sin(heading);
  a.nextPerch=time+(away!=null?5:2.4);
 }
 if(!a.jumping&&!forage&&seat&&range<.29&&away==null&&time>=(a.nextPerch??0)&&p.y-a.y<.64){
  a.jumping=true;a.vy=(p.y+feet-a.y)/.29+4.905*.29;
  a.vx=(p.x-a.x)/.29;a.vz=(p.z-a.z)/.29;
  a.landAt=time+.29;
 }
 if(!a.jumping)return false;
 const x=a.x+a.vx*dt,z=a.z+a.vz*dt;
 const floor=timberFloor(a,x,z,land.height(x,z));
 a.x=x;a.z=z;
 a.y+=dt*(a.vy-4.905*dt);a.vy-=9.81*dt;
 turn(a,angle(a.vx,a.vz),dt*14);a.bedY=land.height(a.x,a.z);
 a.state=a.landAt?'hopping up':'jumping down';a.stateLabel=a.state;
 if(a.landAt&&time>=a.landAt){
  a.landAt=0;
  if(seat&&range<.16&&away==null){a.jumping=false;mountLookout(a,p,land);return true;}
 }
 if(a.y<floor+feet)a.y=floor+feet;
 if(a.y<=floor+feet&&a.vy<0&&!a.landAt){
  a.jumping=false;a.landAt=0;a.y=floor+feet;a.vy=0;
  if(seaLevel>a.bedY)ctx.sea?.ripple?.(a.x,a.z,.04,.16);
 }
 return true;
}

function closestMeal(a,s,ctx){
 let best,limit=Math.min(2,5*a.len+.12)**2;
 for(const bucket of ['sketchPrey','shrimp','forageFish']){
  if(bucket==='shrimp'&&!s.food.seagrassShrimp||bucket==='forageFish'&&!s.food.baitfish)continue;
  for(const p of ctx.nearList?.(bucket,a)??[]){
   if(p.refuge?.gap!=null&&!ctx.shelters?.canReach(a,p)||!s.food[p.guild]||p.alive===false||p.carried||!p.emerged||p.visibility<=.05)continue;
   const d=(a.x-p.x)**2+(a.y-p.y)**2+(a.z-p.z)**2;
   if(d<limit){limit=d;best=p;}
  }
 }
 return best;
}
function eat(a,s,ctx,prey,consume){
 const sector=a.foodSector??a.sectorKey,eco=ctx.ecology;
 if(prey){
  const d=Math.hypot(a.x-prey.x,a.y-prey.y,a.z-prey.z);
  if((prey.refuge?.gap!=null||d<.64*a.len+.014)&&consume(a,prey,.115,ctx))a.lastMeal=prey.guild;
  return;
 }
 // Grazing pays for a small bite from an existing resource. Animal
 // prey can only be caught via the visible contact transaction above.
 if(a.worm&&!a.spine.body.nodes[0].normal)return;
 const submerged=ctx.seaLevel>a.bedY;
 let source,weight=0;
 for(const key in s.food){
  if(!Object.hasOwn(eco.resources,key))continue;
  if((key==='phytoplankton'||key==='bedWorms'&&s.swims)&&!submerged)continue;
  if(key==='bedWorms'&&a.y-a.bedY>a.len*.8)continue;
  const score=s.food[key]*((eco.foodAt(key,sector)??0)-.02);
  if(score>weight){source=key;weight=score;}
 }
 a.feedTimer=.8;
 if(!source)return;
 // The lookout spends most of a feeding cycle watching from its perch.
 const portion=s.id==='violet-lookout'?4:1;
 const paid=eco.transfer(source,a.guild,portion*.000014*a.len/.2,.31,undefined,sector,0,true);
 if(paid>0){
  a.satiation=Math.min(1,a.satiation+.135*portion*paid);a.lastMeal=source;
  a.feedTimer=2.3;a.state='feeding';a.stateLabel='feeding on '+source;
 }
}

// Follow the principal axis of a real driftwood segment and sample its
// curved top. A carried animal released elsewhere must crawl back first.
export function timberWalk(a,dt,land,seaLevel,fleeing,drive){
 const p=a.perch?.read?.();
 a.underTimber=false;
 if(!p?.shape||p.y<seaLevel+.009||dt&&a.speciesId!=='pink-thread'&&!a.onPerch&&Math.hypot(p.x-a.x,p.z-a.z)>.038){
  a.onPerch=false;return false;
 }
 const [,,,xx,zz,xz]=p.shape;
 const theta=.5*Math.atan2(2*xz,xx-zz);
 const radius=Math.sqrt((xx+zz+Math.hypot(xx-zz,2*xz))*.5);
 const track=a.perch.track;
 const extent=track?track.span*radius:Math.min(.28,.79*radius);
 const worm=a.speciesId==='pink-thread';
 a.grainRun??=a.id*.731;
 const speed=worm?.016:.048;
 a.grainRun+=dt*speed*(fleeing?3:1)/Math.max(.022,extent);
 const u=extent*(.35*sin(a.grainRun)+.47*(worm?1:-1)+.12*a.seatSide);
 const cx=track?p.shape[0]+track.center*radius*cos(theta):p.x;
 const cz=track?p.shape[2]+track.center*radius*sin(theta):p.z;
 let x=cx+u*cos(theta),z=cz+u*sin(theta);
 if(worm){
  // Seek headroom just inside the projected edge of the timber. Stay on
  // the sand when lifted, so moving the log uncovers its residents.
  const width=Math.sqrt((xx*zz-xz*xz)/(radius*radius));
  const off=1.30767*width*Math.sqrt(Math.max(0,1-(((x-p.shape[0])*cos(theta)+(z-p.shape[2])*sin(theta))/radius)**2/1.71));
  let best=-Infinity;
  for(const sign of [a.seatSide,-a.seatSide])for(const q of [.69,.82,.92,.98,1.025]){
   const b=off*q*sign,px=x-b*sin(theta),pz=z+b*cos(theta);
   const bed=land.height(px,pz),clear=p.height(px,pz,true)-bed;
   if(bed<seaLevel||clear<a.height*.96&&q<1)continue;
   const score=(q<1?1:0)-q-.03*(a.seatSide!==sign);
   if(score<=best)continue;
   best=score;a.shelterX=px;a.shelterZ=pz;a.shelterYaw=theta+sign*Math.PI*.5;
  }
  if(!Number.isFinite(best))return false;
  x=a.shelterX;z=a.shelterZ;
  const bed=land.height(x,z),gap=Math.hypot(x-a.x,z-a.z);
  if(dt&&(gap>.038||p.y-bed>.06+3.2*width)){
   a.onPerch=false;
   return false;
  }
  if(drive){
   if(fleeing)return false;
   a.underTimber=true;a.onPerch=false;
   a.homeX=x;a.homeZ=z;
   a.state='sheltering';a.stateLabel='beneath driftwood';
   drive.heading=angle(x-a.x,z-a.z);drive.speed=Math.min(speed,gap*6);
   return true;
  }
  const fraction=dt?Math.min(1,speed*dt/Math.max(.00001,gap)):1;
  a.vx=dt?(x-a.x)*fraction/dt:0;a.vz=dt?(z-a.z)*fraction/dt:0;
  a.x+=(x-a.x)*fraction;a.z+=(z-a.z)*fraction;
  a.y=(a.bedY=land.height(a.x,a.z))+.5*a.height*a.sizeScale;
  a.homeX=x;a.homeZ=z;a.speed=Math.hypot(a.vx,a.vz);a.vy=0;
  a.onPerch=false;a.underTimber=true;a.gait+=dt*(fleeing?13:5);
  if(dt)turn(a,theta+(cos(a.grainRun)<0?Math.PI:0),dt*5);else a.yaw=theta;
  a.state='sheltering';a.stateLabel='beneath driftwood';
  return true;
 }
 const bed=land.height(x,z),top=p.height(x,z);
 if(!Number.isFinite(top)||top<Math.max(bed,seaLevel)||dt&&a.onPerch&&Math.hypot(x-a.x,z-a.z)>.12){
  a.onPerch=false;return false;
 }
 a.onPerch=true;a.homeX=p.x;a.homeZ=p.z;
 a.vx=dt?(x-a.x)/dt:0;a.vz=dt?(z-a.z)/dt:0;
 a.vy=0;a.speed=Math.hypot(a.vx,a.vz);a.x=x;a.z=z;a.bedY=bed;
 a.y=top+a.height*a.sizeScale*(fleeing?.18:.48);
 const heading=theta+(cos(a.grainRun)<0?Math.PI:0);
 if(dt)turn(a,heading,dt*8);else a.yaw=heading;
 a.gait+=dt*(fleeing?19:8);
 a.state=fleeing?'hiding':'foraging';
 a.stateLabel=fleeing?'sheltering in driftwood':'searching the grain of driftwood';
 return true;
}

// Short, staggered runs of alternating takeoffs with a planted pause.
// Some individuals also shuffle, particularly just after pausing.
function skip(a,dt,fleeing,retreat){
 if(retreat){
  a.stepPhase=a.shellRoll=a.hopHeight=a.burstTime=0;
  return 0;
 }
 const seconds=.254+.024*sin(a.id);
 const steps=fleeing?6:3+(a.id%3);
 const duration=steps*seconds;
 const rest=fleeing?.25:7.9+3.2*cos(a.id);
 a.burstTime=((a.burstTime??((a.shellSeed??a.id)*.719%10)) +dt*(fleeing?1.19:1))%(duration+rest);
 const u=a.burstTime/seconds;
 if(u>=steps){
  a.stepPhase=a.shellRoll=a.hopHeight=0;
  return 0;
 }
 const shuffle=!fleeing&&(a.shellSeed??a.id)%5===2;
 // Extend during the first push off and tuck in during the last landing.
 const extension=clamp(Math.min(u,steps-u)*3,0,1);
 a.footExtension=extension*extension*(3-2*extension);
 const q=u%1,air=clamp((q-.09)/.78,0,1);
 const flight=seconds*.78/(fleeing?1.19:1);
 a.stepPhase=u*Math.PI;
 a.shellRoll=(shuffle?.09:.229)*cos(a.stepPhase)*a.footExtension;
 a.hopHeight=shuffle?.004*sin(Math.PI*q):4.905*flight*flight*air*(1-air);
 return (shuffle?.8:1.94)*(.26+1.24*sin(Math.PI*q));
}

// A foray ends at the local waterline even if tide or sculpting moves it.
// Time above water is bounded, and a startled crawler heads back to sea.
function tideTrip(a,ctx,fleeing,prey,level){
 const {time}=ctx,h=.5*a.height*a.sizeScale;
 const depth=level-a.bedY;
 const cycle=(time+a.id*5.23)%39;
 a.ashore=depth<=0;
 a.tripAt??=time+8+(a.id%6)*5;
 if(a.ashore&&a.shoreUntil==null)a.shoreUntil=time+5.4;
 if(fleeing||time>(a.turnBack??Infinity)||time>=(a.shoreUntil??Infinity)||depth<-.082){
  a.outward=false;a.inward=true;
 }
 if(a.inward&&depth>h*3.1){
  a.inward=false;a.turnBack=a.shoreUntil=null;a.tripAt=time+38+7*(a.id%5);
 }
 if(!a.inward&&!fleeing&&!prey&&time>=a.tripAt&&a.shoreX!=null&&!a.outward){
  a.outward=true;a.turnBack=time+135;
 }
 const target=a.inward?{x:a.homeX,z:a.homeZ}:a.outward?{x:a.shoreX,z:a.shoreZ}:null;
 const resting=!target&&!prey&&!fleeing&&cycle<6;
 a.grounded=depth<2.7*h||(!target&&!prey&&!fleeing&&cycle<16);
 a.footPace=resting?0:a.grounded?.52:1;
 return target;
}

export function stepSketch(a,dt,ctx,placed,consume){
 if(!dt)return;
 const s=sketchById.get(a.speciesId),{time,land,seaLevel,stimuli}=ctx;
 const watch=s.id==='violet-lookout',shell=s.id==='hobbleshell';
 const level=s.mantle?waterline(a,ctx):seaLevel;
 let sense=stimuli?.senseThreat?.(a,null,seaLevel);
 if(s.mantle&&level>a.bedY&&a.refuge?.gap==null){
  const eye=eyePoint(a);
  if(eye.y>level-.36*a.len*a.sizeScale){
   const loom=surfaceThreat(a,eye,ctx);
   if(loom&&loom.threat>(sense?.threat??0))sense=loom;
  }
 }
 const player=a.sightBlocked?null:stimuli?.player;
 const distance=player?Math.hypot(a.x-player.x,a.z-player.z,Math.max(0,Math.abs(a.y-player.y)-1.6)):Infinity;
 const looking=watch&&distance<7?angle(player.x-a.x,player.z-a.z):null;
 const shy=(watch||shell)&&distance<(watch?2.5:2.1)+(a.handMemory?.until>time?1.7:0);
 const alarm=shy||(sense?.threat??0)>.23;
 if(alarm){
  const x=shy?player.x:sense.threatX,z=shy?player.z:sense.threatZ;
  a.fleeHeading=angle(a.x-x,a.z-z);
  a.fleeUntil=time+(watch?1.85:shell?2.5:1.04);
 }
 const fleeing=time<(a.fleeUntil??0);
 a.fear=fleeing?1:Math.max(0,a.fear-dt*.52);a.alertStage=fleeing?2:0;
 const perch=watch?lookoutSeat(a):null;
 const hunter=watch||s.swims;
 const hungry=!placed&&ctx.ecology&&a.feedTimer<=0&&a.satiation<(hunter?.25:.73)&&time>=(a.digestUntil??0);
 // Leave the lookout to feed, then return after a short spell on the sand.
 const forage=hungry&&!fleeing&&looking==null&&!a.haulId&&!a.probe;
 const drive=a.worm?{heading:a.yaw,speed:0,tolerance:.12*a.len}:null;
 // Let the jet clear the surface before choosing a route along the bottom.
 const sounding=s.mantle&&fleeing&&a.y>a.bedY+a.height*a.sizeScale&&!a.coverGoal;
 if(!sounding&&ctx.shelters?.step(a,dt,time,fleeing,hungry,drive)){
  if(s.mantle)settleMantle(a);
  if(drive)stepAxial(a,dt,ctx,drive);
  return;
 }
 const timber=s.id==='petal-mite'||s.id==='pink-thread';
 if(timber&&timberWalk(a,dt,land,seaLevel,fleeing,drive)){
  if(drive)stepAxial(a,dt,ctx,drive);
  if(forage)eat(a,s,ctx,null,consume);
  return;
 }
 const prey=forage&&hunter?closestMeal(a,s,ctx):null;
 // Take a reachable mite before leaving a log. Once on the sand a
 // grazer high up the timber is no longer within the skipper's reach.
 if(watch&&prey&&withinStrike(a,prey,ctx,Math.hypot(a.x-prey.x,a.y-prey.y,a.z-prey.z)<.64*a.len+.014)){
  eat(a,s,ctx,prey,consume);return;
 }
 const gravel=watch?gatherTarget(a,perch,ctx,placed||forage||fleeing):null;
 if(gravel?.paused){
  a.speed=a.vx=a.vz=a.turnStep=a.turnPose=0;
  a.state=a.stateLabel=gravel.action;
  return;
 }
 if(watch&&hop(a,perch,dt,ctx,fleeing?a.fleeHeading:null,looking,forage||gravel))return;
 const returnHome=watch&&perch&&time>=(a.nextPerch??0)&&!prey&&!forage;
 const range=s.swims?1.8:watch?.82:shell?1.14:.24;
 const trip=s.amphibious?tideTrip(a,ctx,fleeing,prey,level):null;
 const target=gravel??trip??prey??(returnHome?perch:timber&&!fleeing?
  s.id==='pink-thread'&&a.shelterX!=null?{x:a.shelterX,z:a.shelterZ}:a.perch?.read?.():null);
 const dx=(target?.x??a.homeX+range*Math.sin(.23*time+a.id))-a.x;
 const dz=(target?.z??a.homeZ+range*Math.cos(.31*time+2*a.id))-a.z;
 const heading=fleeing&&!(s.amphibious&&a.grounded&&trip)?a.fleeHeading:angle(dx,dz);
 if(drive){
  const speed=Math.min(s.pace*(fleeing?2.65:1),fleeing?Infinity:Math.hypot(dx,dz)*6);
  stepAxial(a,dt,ctx,{heading,speed});
  a.state=a.stateLabel=fleeing?'escaping':'foraging';
  if(forage)eat(a,s,ctx,null,consume);
  return;
 }
 if(s.mantle){
  const rest=surfaceRest(a,s,dt,level,!fleeing&&!trip&&!prey&&(!a.grounded||a.mantle?.rest));
  const h=.5*a.height*a.sizeScale;
  const dive=fleeing&&level>a.bedY+2.15*h;
  if(rest||dive||!a.grounded||a.y>a.bedY+h+.001){
   const cruise=prey?.y??a.bedY+(.52+.31*sin(.64*time+a.id))*1.6*a.len*a.sizeScale;
   const speed=dive?3.4*s.pace:a.grounded?0:Math.min(s.pace,Math.hypot(dx,dz)*3);
   swimMantle(a,s,dt,ctx,level,{heading,speed,cruise,rest,dive,land:a.grounded&&!dive});
   if(prey&&!dive)a.state=a.stateLabel='stalking';
   if(forage&&!rest&&level>a.y)eat(a,s,ctx,prey,consume);
   return;
  }
  settleMantle(a);
 }
 const retreat=shell&&fleeing&&a.fleeUntil-time>2;
 const hopSpeed=shell?skip(a,dt,fleeing,retreat):1;
 if(watch)stepTurn(a,heading,dt,fleeing?9:6.6);
 else if(a.footPace!==0&&hopSpeed>0)turn(a,heading,dt*(shell?hopSpeed*1.76:fleeing?18:7));
 const stride=fleeing?(shell?1.38:s.swims?3.4:watch?4.6:2.65):1;
 let speed=Math.min(s.pace*stride,fleeing?Infinity:Math.hypot(dx,dz)/dt);
 if(gravel)speed=clamp((Math.hypot(dx,dz)-gravel.reach)/dt,-.5*s.pace,s.pace);
 if(s.amphibious)speed*=a.footPace;
 a.gait+=dt*stride*(a.grounded?(a.footPace?9:.24):s.swims?4.8:12);
 if(s.id==='milk-star'){
  speed*=Math.max(0,Math.sin(a.gait)-.56)*6;
  a.yaw+=dt*9*Math.sin(3.8*a.gait);
 }
 if(s.id==='pink-thread')speed*=.92+.78*Math.cos(a.gait);
 if(shell)speed*=hopSpeed;
 if(watch)speed*=Math.max(0,cos(heading-a.yaw));
 a.speed=speed;
 a.vx=speed*Math.cos(a.yaw);a.vz=speed*Math.sin(a.yaw);
 const x=a.x+a.vx*dt,z=a.z+a.vz*dt;
 const bed=land.height(x,z),depth=level-bed;
 const h=.5*a.height*a.sizeScale;
 const wetLimit=s.id==='milk-star'?.36:watch?.11:.08;
 const unsuitable=s.amphibious?depth<-.088:s.swims?depth<2.3*h:depth>wetLimit;
 if(unsuitable&&bed*(s.swims?1:-1)>=(a.bedY??bed)*(s.swims?1:-1)){
  a.vx=a.vz=a.speed=0;if(!shell&&!watch)turn(a,angle(a.homeX-a.x,a.homeZ-a.z),dt*6);
 }else{
  if(watch)a.stepFloor=timberFloor(a,x,z,bed);
  a.x=x;a.z=z;a.bedY=bed;
 }
 if(shell){
  a.retracted=!a.speed;
  if(a.retracted)a.footExtension=a.hopHeight=a.shellRoll=0;
 }
 a.y=(watch?Math.max(a.bedY,a.stepFloor??-Infinity):a.bedY)+h+(shell?a.hopHeight:0);
 if(s.amphibious){
  a.ashore=level<=a.bedY;
  if(a.grounded)a.swimY=a.y;
 }
 if(s.swims&&!a.grounded){
  const top=(ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??seaLevel)-h;
  const cruise=prey?.y??a.bedY+(.52+.31*Math.sin(.64*time+a.id))*.83;
  a.y=clamp((a.swimY??cruise)+(cruise-(a.swimY??cruise))*Math.min(1,dt*3),a.y,Math.max(a.y,top));
  a.swimY=a.y;
 }
 a.state=retreat?'shell-retracted':fleeing?s.swims&&!a.grounded?'jetting away':'scurrying away':
  gravel?a.haulId?'carrying a pebble':'collecting pebbles':
  a.grounded?!a.footPace?'resting':a.ashore?'crawling on shore':'walking on the seabed':
  prey?'stalking':returnHome?'returning to perch':shell?a.retracted?'resting':(a.shellSeed??a.id)%5===2?'hobbling':'skipping':
  s.swims?'swimming':'foraging';
 a.stateLabel=a.state;
 if(forage&&(!s.swims||level>a.y))eat(a,s,ctx,prey,consume);
}
