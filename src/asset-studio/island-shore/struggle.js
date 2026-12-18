import {startEscape} from './release-response.js';
import {animalMass,bodyLength} from './animal-contact.js';
import {stepCrabIK,stepBipedIK,stepRayUndulation,stepScallopValves,solveFishSpine,solveLizardSpine} from '../coastal-kinematics.js';

// World-space joints have to follow the *integrated* hand, even if the
// animal's ordinary gait/decision tick is suspended. Only solve held rigs.
function poseHeld(actor){
 const {a,elapsed:t,dt,beat,burst,length}=actor;
 const speed=length*(1.7+3*burst);
 if(a.fishSpine){
  const cycle=t%.62;
  solveFishSpine(a,dt,speed,3*Math.sin(beat),Math.max(0,.24-cycle),Math.sin(.5*beat)>0?1:-1,t);
 }else if(a.crabRig){
  a.pelagicSwim=1;
  stepCrabIK(a,dt,null,0,0,speed,true,2,t);
 }else if(a.bipedRig){
  a.airborne=!a.downy;
  if(a.downy)a.wingPractice=burst*.7;
  stepBipedIK(a,dt,null,0,0,speed,true,false,t);
  a.headYaw=.45*Math.sin(beat*.63);
 }else if(a.rayRig)stepRayUndulation(a,dt,speed);
 else if(a.lizardSpine)solveLizardSpine(a,dt,speed,4*Math.sin(beat));
 else if(a.speciesId==='bay-scallop')stepScallopValves(a,dt,true,t);
 else if(a.speciesId==='grass-shrimp')a.tailFlex=burst;
 else if(a.speciesId==='dragonlet'){
  a.wingFore=.62*Math.sin(beat);a.wingHind=.55*Math.sin(beat-1.4);
 }else if(a.kind==='sand-field-cricket'||a.kind==='marsh-conehead'){
  a.gait=beat;a.travel=.1;a.alarm=3;
 }
}

function response(a,offset){
 if(!a||a.alive===false||a.sessile||/(?:^|-)(?:oyster|barnacle|sponge|coral|sea-whip)$/.test(a.speciesId))return;
 const passive=['moon-jelly','sea-nettle','portuguese-man-o-war'].includes(a.speciesId);
 const withdraw=['marsh-periwinkle','coquina-clam','hermit-crab'].includes(a.speciesId);
 const angle=offset&&Math.hypot(offset.x,offset.z)>.002?Math.atan2(offset.z,offset.x):a.yaw||0;
 return {length:bodyLength(a),angle,passive,withdraw,elapsed:0,dt:0,burst:1,beat:a.phase||0};
}

// A quick pickup can end before the force constraint has taken a step.
// The biology hand also works without a rigid-body grip.
export function releaseWildAnimal(a,handler,actor=response(a)){
 if(!actor||a.alive===false)return;
 if(actor.passive){
  if(a.speciesId!=='portuguese-man-o-war')a.pulseTime=1.8;
 }else startEscape(a,actor.angle,handler);
}

// Both free wildlife and rigid animal sculpts push back at the point of
// contact. A packed handful shares acceleration by carried mass.
function resist(actor,force,fx,fz,vertical,dt,share){
 actor.dt=dt;actor.elapsed+=dt;
 const {length}=actor,speed=Math.hypot(fx,fz);
 const dy=Math.abs(vertical)>2?-vertical/Math.max(1,Math.hypot(speed,vertical)):0;
 const lateral=Math.sqrt(1-.88*dy*dy);
 const beat=actor.beat+=dt*Math.min(34,9+4/Math.sqrt(length));
 const burst=actor.burst=(.25+.75*(.5+.5*Math.sin(beat))**2)*
  (actor.withdraw ? .045+.95*Math.exp(-5*actor.elapsed) : 1);
 if(speed>.2)actor.angle=Math.atan2(-fz,-fx);
 const angle=actor.angle+.38*Math.sin(beat*.54),x=Math.cos(angle),z=Math.sin(angle);
 const effort=burst*Math.min(26,9+7*Math.sqrt(length))*share;
 force.x+=x*effort*lateral;force.z+=z*effort*lateral;force.y+=dy*effort*.75;
 // Rigid bodies integrate the impulse and angular response in Rapier.
 if(!actor.a)return;
 const {a,offset,origin}=actor;
 const reach=Math.min(.13,.22*length)*burst;
 offset.copy(origin);offset.x+=reach*x*lateral;offset.z+=reach*z*lateral;offset.y+=reach*dy*.75;
 // Turn over a finite interval so small reversals of the hand spring
 // don't flip an entire animal through 180 degrees in one step.
 const turn=angle-(a.yaw||0);
 a.yaw=(a.yaw||0)+Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-18*dt));
 if(a.bodyYaw!=null)a.bodyYaw=a.yaw;
 a.phase=(a.phase||0)+dt*(6+13*burst);a.fear=1;
 a.escapeX=x;a.escapeZ=z;
}

export function struggle(grip,hand,placed,handler,loose,onSculptRelease){
 const sculpts=[];
 // Placed assets already have mass and a body in the grip. Keep the
 // response local to that constraint, without moving the AI proxy too.
 if(placed?.length)for(const item of grip.items){
  if(!item.record?.asset?.fauna||!item.body.isDynamic())continue;
  const link=placed.find(a=>a.id===item.record.instance.id);
  const actor=response(link,item.offset);
  if(!actor||actor.passive)continue;
  loose?.delete(item.body);
  sculpts.push({actor,item,link});
  item.resist=(force,v,dt)=>resist(actor,force,force.x+12*v.x,force.z+12*v.z,force.y-9.81+12*v.y,dt,1);
 }
 const actors=[];
 for(const item of hand??[]){
  const {animal:a,offset}=item;
  const actor=response(a,offset),mass=item.mass??animalMass(a);
  if(!actor||!(mass>0))continue;
  delete a.releaseAlarm;
  const saved={};
  for(const k of ['state','stateLabel','pelagicSwim','retracted','wingPractice','airborne','headYaw','tailFlex','wingFore','wingHind'])
   saved[k]=a[k];
  item.restOffset=offset.clone();
  Object.assign(actor,{a,item,mass,offset,origin:item.restOffset,saved});
  actors.push(actor);
  item.pose=()=>poseHeld(actor);
  if(actor.passive){a.state='drifting';continue;}
  if(a.bipedRig){a.onPerch=false;a.perch=null;a.tucked=false;a.preening=false;}
  if(a.crabRig)for(const leg of a.crabRig.legs)leg.inSwing=false;
  if(actor.withdraw)a.retracted=true;
  Object.assign(a,{fear:1,alertStage:2,alertTimer:2,panicTimer:1.8,
   state:'struggling',stateLabel:actor.withdraw?'withdrawing':'struggling'});
  poseHeld(actor);
 }
 if(!actors.length&&!sculpts.length)return;
 if(actors.length)grip.struggle=(force,c,dt)=>{
  const fx=force.x+12*c.velocity.x,fz=force.z+12*c.velocity.z,vertical=force.y-9.81+12*c.velocity.y;
  for(const actor of actors){
   const {a,mass}=actor;
   if(a.alive===false)continue;
   if(actor.passive){a.phase=(a.phase||0)+dt*2;continue;}
   resist(actor,force,fx,fz,vertical,dt,mass/Math.max(mass,grip.mass));
  }
 };
 return ()=>{
  delete grip.struggle;
  for(const {actor,item,link} of sculpts){
   if(!loose||!item.body.isValid()||link.alive===false)continue;
   const p=item.body.translation();
   const route={speciesId:link.speciesId,len:link.len,x:p.x,y:p.y,z:p.z};
   startEscape(route,actor.angle,handler);
   loose.set(item.body,route.releaseAlarm);
   onSculptRelease?.(item.body,route);
  }
  for(const actor of actors){
   const {a,saved,item}=actor;
   delete item.pose;delete item.restOffset;delete item.turn;
   if(a.alive===false)continue;
   Object.assign(a,saved);
   releaseWildAnimal(a,handler,actor);
  }
 };
}
