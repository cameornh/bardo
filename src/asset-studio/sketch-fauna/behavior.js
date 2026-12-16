import {sketchById} from './residents.js';

const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const angle=(x,z)=>Math.atan2(z,x);
function turn(a,heading,step){
 const delta=heading-a.yaw;
 a.yaw+=clamp(Math.atan2(Math.sin(delta),Math.cos(delta)),-step,step);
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

function hop(a,p,dt,ctx,away,watching,forage){
 const {land,seaLevel,time}=ctx;
 const feet=.5*a.height*a.sizeScale;
 const seat=p&&p.y>Math.max(seaLevel+.025,land.height(p.x,p.z)+.012);
 const range=seat?Math.hypot(a.x-p.x,a.z-p.z):Infinity;
 if(a.onPerch){
  if(seat&&range<.32&&away==null&&!forage){
   mountLookout(a,p,land);
   if(watching!=null){turn(a,watching,dt*4.8);a.stateLabel='watching you';}
   else turn(a,a.restYaw+.36*Math.sin(time*.81+a.id),dt*1.6);
   return true;
  }
  a.onPerch=false;a.vy=.43;a.jumping=true;
  const heading=away??angle(a.homeX-a.x,a.homeZ-a.z);
  a.vx=1.05*Math.cos(heading);a.vz=1.05*Math.sin(heading);
  a.nextPerch=time+(away!=null?5:2.4);
 }
 if(!a.jumping&&!forage&&seat&&range<.29&&away==null&&time>=(a.nextPerch??0)&&p.y-a.y<.64){
  a.jumping=true;a.vy=(p.y+feet-a.y)/.29+4.905*.29;
  a.vx=(p.x-a.x)/.29;a.vz=(p.z-a.z)/.29;
  a.landAt=time+.29;
 }
 if(!a.jumping)return false;
 a.x+=a.vx*dt;a.z+=a.vz*dt;
 a.y+=dt*(a.vy-4.905*dt);a.vy-=9.81*dt;
 a.yaw=angle(a.vx,a.vz);a.bedY=land.height(a.x,a.z);
 a.state=a.landAt?'hopping up':'jumping down';a.stateLabel=a.state;
 if(a.landAt&&time>=a.landAt){
  a.landAt=0;
  if(seat&&range<.16&&away==null){a.jumping=false;mountLookout(a,p,land);return true;}
 }
 if(a.y<=a.bedY+feet&&a.vy<0){
  a.jumping=false;a.landAt=0;a.y=a.bedY+feet;a.vy=0;
  if(seaLevel>a.bedY)ctx.sea?.ripple?.(a.x,a.z,.04,.16);
 }
 return true;
}

function closestMeal(a,s,ctx){
 let best,limit=Math.min(2,5*a.len+.12)**2;
 for(const bucket of ['sketchPrey','shrimp','forageFish']){
  if(bucket==='shrimp'&&!s.food.seagrassShrimp||bucket==='forageFish'&&!s.food.baitfish)continue;
  for(const p of ctx.nearList?.(bucket,a)??[]){
   if(!s.food[p.guild]||p.alive===false||p.carried||!p.emerged||p.visibility<=.05)continue;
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
  if(d<.64*a.len+.014&&consume(a,prey,.115,ctx))a.lastMeal=prey.guild;
  return;
 }
 // Grazing pays for a small bite from an existing resource. Animal
 // prey can only be caught via the visible contact transaction above.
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

export function stepSketch(a,dt,ctx,placed,consume){
 if(!dt)return;
 const s=sketchById.get(a.speciesId),{time,land,seaLevel,stimuli}=ctx;
 const watch=s.id==='violet-lookout',shell=s.id==='hobbleshell';
 const sense=stimuli?.senseThreat(a,null,seaLevel);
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
 const forage=hungry&&!fleeing&&looking==null;
 if(watch&&hop(a,perch,dt,ctx,fleeing?a.fleeHeading:null,looking,forage))return;
 const prey=forage&&hunter?closestMeal(a,s,ctx):null;
 const returnHome=watch&&perch&&time>=(a.nextPerch??0)&&!prey&&!forage;
 const range=s.swims?1.8:watch?.82:shell?1.14:.24;
 const target=prey??(returnHome?perch:null);
 const dx=(target?.x??a.homeX+range*Math.sin(.23*time+a.id))-a.x;
 const dz=(target?.z??a.homeZ+range*Math.cos(.31*time+2*a.id))-a.z;
 const heading=fleeing?a.fleeHeading:angle(dx,dz);
 const sideways=s.id==='scarlet-scuttle'?Math.PI*.5:0;
 turn(a,heading-sideways,dt*(shell?2.2:fleeing?18:7));
 const stride=fleeing?(shell?1.38:s.swims?3.4:watch?4.6:2.65):1;
 let speed=Math.min(s.pace*stride,fleeing?Infinity:Math.hypot(dx,dz)/dt);
 a.gait+=dt*stride*(shell?4.3:s.swims?4.8:12);
 if(shell)speed*=.17+1.28*Math.max(0,Math.sin(2*a.gait))*(1+.36*Math.sin(a.gait));
 if(s.id==='milk-star'){
  speed*=Math.max(0,Math.sin(a.gait)-.56)*6;
  a.yaw+=dt*9*Math.sin(3.8*a.gait);
 }
 if(s.id==='pink-thread')speed*=.92+.78*Math.cos(a.gait);
 // Tuck the feet away for the first half second, or while approached.
 const retreat=shell&&fleeing&&a.fleeUntil-time>2;
 if(retreat)speed=0;
 a.retracted=retreat;a.speed=speed;
 a.vx=speed*Math.cos(a.yaw+sideways);a.vz=speed*Math.sin(a.yaw+sideways);
 const x=a.x+a.vx*dt,z=a.z+a.vz*dt;
 const bed=land.height(x,z),depth=seaLevel-bed;
 const h=.5*a.height*a.sizeScale;
 const wetLimit=s.id==='milk-star'?.36:watch?.11:.08;
 const unsuitable=s.swims?depth<2.3*h:depth>wetLimit;
 if(unsuitable&&bed*(s.swims?1:-1)>=(a.bedY??bed)*(s.swims?1:-1)){
  a.vx=a.vz=a.speed=0;a.yaw=angle(a.homeX-a.x,a.homeZ-a.z)-sideways;
 }else{a.x=x;a.z=z;a.bedY=bed;}
 a.y=a.bedY+h;
 if(s.swims){
  const top=(ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??seaLevel)-h;
  const cruise=prey?.y??a.bedY+(.52+.31*Math.sin(.64*time+a.id))*(s.id==='checker-curl'?.19:.83);
  a.y=clamp((a.swimY??cruise)+(cruise-(a.swimY??cruise))*Math.min(1,dt*3),a.y,Math.max(a.y,top));
  a.swimY=a.y;
 }
 a.state=retreat?'shell-retracted':fleeing?s.swims?'jetting away':'scurrying away':
  prey?'stalking':returnHome?'returning to perch':shell?'hobbling':s.swims?'swimming':'foraging';
 a.stateLabel=a.state;
 if(forage&&(!s.swims||seaLevel>a.y))eat(a,s,ctx,prey,consume);
}
