import {waterline,surfaceRest,settleMantle,swimMantle} from '../mantle-motion.js';
import {driveWalker,initPair} from '../ground-stride.js';
import {eyeSocket} from './eyed-crab.js';
import {notice,surfaceThreat,watchNeighbors} from '../animal-attention.js';
import {eyePoint} from './nautilus.js';
import {stepAxial} from '../axial-motion.js';
import {withinStrike} from '../shelter-traits.js';
import {gatherTarget} from './shingle.js';
import {feedingContact} from './posture.js';
import {shoreSketchById} from './residents.js';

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

export {timberFloor} from './footing.js';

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
  const reach=a.stride?.biped?feedingContact(a,prey):d<.64*a.len+.014;
  if((prey.refuge?.gap!=null||reach)&&consume(a,prey,.115,ctx))a.lastMeal=prey.guild;
  return;
 }
 // Grazing pays for a small bite from an existing resource. Animal
 // prey can only be caught via the visible contact transaction above.
 if(a.worm&&!a.spine.body.nodes[0].normal)return;
 const submerged=(s.intertidal?waterline(a,ctx):ctx.seaLevel)>a.bedY;
 let source,weight=0;
 for(const key in s.food){
  if(!Object.hasOwn(eco.resources,key))continue;
  if(s.intertidal&&key==='benthicAlgae'&&!submerged)continue;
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

// Burst duration sets effort, never the airborne path or a foot position.
function graze(a,s,dt,ctx,heading,fleeing){
 const retreat=fleeing&&a.fleeUntil-ctx.time>2;
 const rhythm=a.stride.rhythm;
 const interval=.254+.024*sin(rhythm),steps=fleeing?6:3+rhythm%3;
 const rest=fleeing?.25:7.9+3.2*cos(rhythm);
 const seed=a.shellSeed??rhythm;
 a.burstTime=retreat?0:((a.burstTime??seed*.719%10)+dt*(fleeing?1.19:1))%(interval*steps+rest);
 const active=!retreat&&a.burstTime<interval*steps;
 const bound=active&&(fleeing||seed%5!==2);
 const speed=active?s.pace*(fleeing?2.9:bound?1.82:.8):0;
 driveWalker(a,dt,ctx,{heading,speed,bound});
 a.state=a.stateLabel=retreat?'shell-retracted':fleeing?'scurrying away':active?bound?'skipping':'hobbling':'resting';
}

function lookout(a,s,dt,ctx,p,looking,fleeing,forage,prey,gravel){
 const {time,land,seaLevel}=ctx,L=a.len*a.sizeScale;
 const seat=p&&p.y>Math.max(seaLevel+.025,land.height(p.x,p.z)+.012);
 const range=seat?Math.hypot(a.x-p.x,a.z-p.z):Infinity;
 const leaving=!!(fleeing||forage||gravel);
 const watching=a.onPerch&&seat&&!leaving;
 const homing=seat&&!leaving&&time>=(a.nextPerch??0);
 const target=gravel&&!gravel.paused?gravel:prey??(homing?p:null);
 const dx=(target?.x??a.homeX+.82*sin(.23*time+a.stride.rhythm))-a.x;
 const dz=(target?.z??a.homeZ+.82*cos(.31*time+2*a.stride.rhythm))-a.z;
 const d=Math.hypot(dx,dz),heading=fleeing?a.fleeHeading:angle(dx,dz);
 const order={heading,speed:fleeing?4.6*s.pace:Math.min(s.pace,d*6)};
 const focus=gravel&&!gravel.paused?gravel:prey??(homing&&!watching?p:null);
 if(focus)notice(a,focus.id??a.fetchIndex,gravel?'pebble':prey?'prey':'perch',
  focus.x,focus.y??land.height(focus.x,focus.z),focus.z,.66,time,.38);
 if(gravel?.paused){
  order.speed=0;order.heading=a.yaw;
 }else if(gravel){
  const gap=d-gravel.reach;
  order.speed=Math.abs(gap)<.018*L?0:clamp(gap*11,-.5*s.pace,s.pace);
 }
 if(prey&&!gravel&&!fleeing&&!a.jumping&&d<.78*L){
  const low=clamp((a.y-prey.y)/(.53*L),0,1);
  const aligned=Math.max(0,cos(heading-a.yaw));
  order.stoop=1.14*low*aligned;
  const reach=L*(.18+.245*low);
  order.speed=clamp((d-reach)*9,-.4*s.pace,.56*s.pace);
 }
 if(watching){
  // A newly noticed object can be inspected on the stalks before
  // committing to the slower turn on the branch.
  const attending=a.attention?.kind==='player'&&(a.gazeWeight??0)<.28;
  order.heading=attending?a.yaw:looking??(a.restYaw??a.yaw)+.39*sin(.26*time+a.stride.rhythm);
  order.speed=0;
 }else if(!a.jumping){
  if(a.onPerch&&leaving){
   const reach=fleeing?.38:Math.min(.26,d);
   const x=a.x+reach*cos(heading),z=a.z+reach*sin(heading);
   order.jump={x,z,y:land.height(x,z)};
   a.nextPerch=time+(fleeing?5:2.4);
  }else if(homing&&range<2.05*L&&range>.22*L&&p.y>a.y-.5*a.height*a.sizeScale+.05*L){
   order.jump=p;
  }
 }
 driveWalker(a,dt,ctx,order);
 // Acquisition requires actual support at the branch, including when
 // a moving or removed perch passes beneath a falling animal.
 const landed=seat&&!a.jumping&&Math.hypot(a.x-p.x,a.z-p.z)<.51*L&&
  Math.abs(a.y-.5*a.height*a.sizeScale-p.y)<.18*L&&a.stepFloor>a.bedY+.002;
 if(landed&&!a.onPerch)a.restYaw=a.yaw;
 a.onPerch=!!landed;
 a.state=a.onPerch?'perched':a.jumping?'jumping':gravel?.action??(fleeing?'scurrying away':
  gravel?a.haulId?'carrying a pebble':'collecting pebbles':homing?'returning to perch':prey?'stalking':'foraging');
 a.stateLabel=a.onPerch?looking!=null?'watching you':'watching from '+a.perch.material:a.state;
}

export function stepSketch(a,dt,ctx,placed,consume){
 if(!dt)return;
 const s=shoreSketchById.get(a.speciesId),{time,land,seaLevel,stimuli}=ctx;
 const watch=s.id==='violet-lookout',shell=s.id==='hobbleshell';
 if((watch||shell)&&!a.stride?.biped)initPair(a,land);
 const level=s.mantle||s.intertidal?waterline(a,ctx):seaLevel;
 let sense=stimuli?.senseThreat?.(a,null,seaLevel);
 if(s.clubbed)watchNeighbors(a,eyeSocket(a,0),ctx);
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
 const drive=a.worm||watch||shell||s.clubbed?{heading:a.yaw,speed:0,tolerance:.12*a.len}:null;
 // Let the jet clear the surface before choosing a route along the bottom.
 const sounding=s.mantle&&fleeing&&a.y>a.bedY+a.height*a.sizeScale&&!a.coverGoal;
 if(!sounding&&ctx.shelters?.step(a,dt,time,fleeing,hungry,drive)){
  if(s.mantle)settleMantle(a);
  if(drive)driveWalker(a,dt,ctx,drive);
  return;
 }
 const timber=s.id==='petal-mite'||s.id==='pink-thread';
 if(timber&&timberWalk(a,dt,land,seaLevel,fleeing,drive)){
  if(drive)driveWalker(a,dt,ctx,drive);
  if(forage)eat(a,s,ctx,null,consume);
  return;
 }
 const prey=forage&&hunter?closestMeal(a,s,ctx):null;
 // Take a reachable mite before leaving a log. Once on the sand a
 // grazer high up the timber is no longer within the skipper's reach.
 if(watch&&prey&&feedingContact(a,prey)&&withinStrike(a,prey,ctx,true)){
  eat(a,s,ctx,prey,consume);
  driveWalker(a,dt,ctx);
  return;
 }
 const gravel=watch?gatherTarget(a,perch,ctx,placed||forage||fleeing):null;
 if(watch){
  lookout(a,s,dt,ctx,perch,looking,fleeing,forage,prey,gravel);
  if(forage&&!a.onPerch&&!a.jumping)eat(a,s,ctx,prey,consume);
  return;
 }
 const range=s.swims?1.8:shell?1.14:s.clubbed?.71:.24;
 const trip=s.amphibious?tideTrip(a,ctx,fleeing,prey,level):null;
 const target=trip??prey??(timber&&!fleeing?
  s.id==='pink-thread'&&a.shelterX!=null?{x:a.shelterX,z:a.shelterZ}:a.perch?.read?.():null);
 const rhythm=a.stride?.rhythm??a.id;
 const dx=(target?.x??a.homeX+range*Math.sin(.23*time+rhythm))-a.x;
 const dz=(target?.z??a.homeZ+range*Math.cos(.31*time+2*rhythm))-a.z;
 const heading=fleeing&&!(s.amphibious&&a.grounded&&trip)?a.fleeHeading:angle(dx,dz);
 if(s.clubbed){
  // Keep an approaching object in view while pushing away. In quiet
  // water the foraging bearing and the body's bearing come back together.
  const L=a.len*a.sizeScale,focus=a.attention;
  const watching=focus&&focus.until>time;
  // Keep the eyes free to scan across the front of the shell. Only
  // reorient the body when a subject nears the limit of that sweep.
  const bearing=watching?angle(focus.x-a.x,focus.z-a.z):a.yaw;
  const delta=bearing-a.yaw;
  const beyond=Math.atan2(sin(delta),cos(delta));
  const deep=level-a.bedY> -s.tidalRange[0]&&!fleeing;
  const course=deep?angle(a.homeX-a.x,a.homeZ-a.z):heading;
  const distance=deep?Math.hypot(a.homeX-a.x,a.homeZ-a.z):Math.hypot(dx,dz);
  const facing=watching?bearing-clamp(beyond,-.51,.51):fleeing||distance<.1*L?a.yaw:course;
  const pace=s.pace*Math.sqrt(a.sizeScale);
  const speed=fleeing?pace*2.65:Math.min(pace,distance*4);
  driveWalker(a,dt,ctx,{heading:course,facing,speed});
  a.state=a.stateLabel=fleeing?'scurrying away':watching?'watching':'foraging';
  if(forage&&a.stride.contacts&&a.y-a.bedY<.5*L)eat(a,s,ctx,null,consume);
  return;
 }
 if(shell){
  graze(a,s,dt,ctx,heading,fleeing);
  if(forage&&!a.jumping)eat(a,s,ctx,null,consume);
  return;
 }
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
 if(a.footPace!==0)turn(a,heading,dt*(fleeing?18:7));
 const stride=fleeing?(s.swims?3.4:2.65):1;
 let speed=Math.min(s.pace*stride,fleeing?Infinity:Math.hypot(dx,dz)/dt);
 if(s.amphibious)speed*=a.footPace;
 a.gait+=dt*stride*(a.grounded?(a.footPace?9:.24):s.swims?4.8:12);
 if(s.id==='milk-star'){
  speed*=Math.max(0,Math.sin(a.gait)-.56)*6;
  a.yaw+=dt*9*Math.sin(3.8*a.gait);
 }
 if(s.id==='pink-thread')speed*=.92+.78*Math.cos(a.gait);
 a.speed=speed;
 a.vx=speed*Math.cos(a.yaw);a.vz=speed*Math.sin(a.yaw);
 const x=a.x+a.vx*dt,z=a.z+a.vz*dt;
 const bed=land.height(x,z),depth=level-bed;
 const h=.5*a.height*a.sizeScale;
 const wetLimit=s.id==='milk-star'?.36:.08;
 const unsuitable=s.amphibious?depth<-.088:s.swims?depth<2.3*h:depth>wetLimit;
 if(unsuitable&&bed*(s.swims?1:-1)>=(a.bedY??bed)*(s.swims?1:-1)){
  a.vx=a.vz=a.speed=0;turn(a,angle(a.homeX-a.x,a.homeZ-a.z),dt*6);
 }else{
  a.x=x;a.z=z;a.bedY=bed;
 }
 a.y=a.bedY+h;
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
 a.state=fleeing?s.swims&&!a.grounded?'jetting away':'scurrying away':
  a.grounded?!a.footPace?'resting':a.ashore?'crawling on shore':'walking on the seabed':
  prey?'stalking':
  s.swims?'swimming':'foraging';
 a.stateLabel=a.state;
 if(forage&&(!s.swims||level>a.y))eat(a,s,ctx,prey,consume);
}
