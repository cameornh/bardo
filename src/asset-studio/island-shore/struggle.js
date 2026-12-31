import {holdFrog} from '../treefrog-body.js';
import {holdArrow} from '../arrow-shrimp.js';
import {dorsalRig} from '../lined-seahorse.js';
import {holdOars} from '../backswimmer-body.js';
import {holdStrider} from '../surface-stride.js';
import {beatWings} from '../dune-flight.js';
import {holdGoby} from '../reef-motion.js';
import {holdPipefish} from '../gulf-pipefish.js';
import {finStroke} from '../bottom-swimming.js';
import {bond,cementHolds} from '../ivory-barnacle.js';
import {fixedReaction,finishReaction,releaseReaction} from './grip-reaction.js';
import {holdSwimmer} from '../raft-motion.js';
import {holdBird} from '../shorebird-motion.js';
import {stepArms} from '../brief-squid.js';
import {articulatedStride,carryStride,driveWalker} from '../ground-stride.js';
import {suspendWalker} from '../benthic-walker.js';
import {startEscape} from './release-response.js';
import {locomotion} from '../wildlife-locomotion.js';
import {power,exert,support,observeDanger} from '../wildlife-defence.js';
import {animalMass} from '../wildlife-anatomy.js';
import {stepCrabIK,stepBipedIK,stepRayUndulation,stepScallopValves,solveFishSpine,solveLizardSpine} from '../coastal-kinematics.js';

// World-space joints have to follow the *integrated* hand, even if the
// animal's ordinary gait/decision tick is suspended. Only solve held rigs.
function poseHeld(actor){
 const {a,elapsed:t,dt,beat,burst,length}=actor;
 const speed=length*(1.7+3*burst);
 if(a.swim)return holdGoby(a,dt,burst,actor.flow,actor.surface);
 if(a.arrow)return holdArrow(a,dt,burst,actor.flow,actor.surface);
 if(dorsalRig(a))return holdPipefish(a,dt,burst,actor.flow,actor.surface);
 if(a.motor)return holdSwimmer(a,dt,burst);
 if(a.frog)return holdFrog(a,dt,burst);
 if(a.oars)return holdOars(a,dt,burst,actor.surface);
 if(a.skate)return holdStrider(a,dt,burst);
 if(a.buzz)return beatWings(a,dt,burst);
 if(a.armPose)stepArms(a,dt,actor.flow);
 if(articulatedStride(a)&&actor.land)driveWalker(a,dt,{land:actor.land,flow:actor.flow,seaLevel:actor.surface,time:t});
 else if(a.stride?.feet)carryStride(a);
 else if(a.walk){
  suspendWalker(a,dt,actor.land,actor.surface,actor.flow,undefined,actor.item.turn);
 }else if(a.fishSpine?.driven||a.speciesId==='atlantic-croaker'||a.speciesId==='striped-mullet'){
  const n=Math.max(1,Math.ceil(dt*120));
  for(let i=0;i<n;i++)finStroke(a,dt/n,burst,0,0);
 }else if(a.fishSpine){
  const cycle=t%.62;
  solveFishSpine(a,dt,speed,3*Math.sin(beat),Math.max(0,.24-cycle),Math.sin(.5*beat)>0?1:-1,t);
 }else if(a.crabRig){
  if(a.climbAngle)a.climbAngle=Math.max(0,a.climbAngle-dt*8);
  a.pelagicSwim=1;
  stepCrabIK(a,dt,null,0,0,speed,true,2,t);
 }else if(a.bipedRig){
  a.airborne=!!actor.motor.flight;
  if(a.downy)a.wingPractice=burst*.7;
  if(a.bipedRig.motion)holdBird(a,dt);
  else stepBipedIK(a,dt,null,0,0,speed,true,false,t);
  a.headYaw=.45*Math.sin(beat*.63);
 }else if(a.rayRig)stepRayUndulation(a,dt,speed);
 else if(a.lizardSpine)solveLizardSpine(a,dt,speed,4*Math.sin(beat));
 else if(actor.motor.valves)stepScallopValves(a,dt,true,t);
 else if(actor.motor.tail)a.tailFlex=burst;
 else if(a.wingFore!=null){
  a.wingFore=.62*Math.sin(beat);a.wingHind=.55*Math.sin(beat-1.4);
 }else if(a.kind&&a.voice!=null){
  a.gait=beat;a.travel=.1;
 }
}

function heldResponse(a,offset){
 if(!a||a.alive===false)return;
 const motor=locomotion(a);
 if(motor.fixed)return;
 const angle=offset&&Math.hypot(offset.x,offset.z)>.002?Math.atan2(offset.z,offset.x):a.yaw||0;
 return {motor,link:a,length:motor.length,angle,passive:motor.passive,withdraw:motor.withdraw,
  elapsed:0,dt:0,burst:1,beat:a.phase||0};
}

// A quick pickup can end before the force constraint has taken a step.
// The biology hand also works without a rigid-body grip.
export function releaseWildAnimal(a,handler,actor=heldResponse(a),time=0){
 if(!actor||a.alive===false)return;
 if(actor.passive){
  if(actor.motor.bell)a.pulseTime=1.8;
 }else startEscape(a,actor.angle,handler,1,'hand',time);
}

// Both free wildlife and rigid animal sculpts push back at the point of
// contact. A packed handful shares acceleration by carried mass.
function resist(actor,force,fx,fz,vertical,dt,share,shore,p=actor.a){
 actor.dt=dt;actor.elapsed+=dt;
 const {length}=actor,speed=Math.hypot(fx,fz);
 const dy=Math.abs(vertical)>2?-vertical/Math.max(1,Math.hypot(speed,vertical)):0;
 const lateral=Math.sqrt(1-.88*dy*dy);
 const beat=actor.beat+=dt*Math.min(34,9+4/Math.sqrt(length));
 const {motor:m,link}=actor;
 const h=link.kind ? .25*length : (link.height??.25*length)*(link.sizeScale??1);
 const ground=shore?.pools?.ground?.(p.x,p.z)??-Infinity;
 const surface=shore?.sea?.height?.(p.x,p.z)??-Infinity;
 if(link.oars||link.walk||link.arrow||dorsalRig(link)||link.armPose||articulatedStride(link)){
  actor.surface=surface;actor.land=shore?.sim?.land;
  actor.flow=shore?.sea?.flow?.(p.x,p.z);
 }
 const gait=support(m,p.y??0,ground,surface,Math.max(.001,h));
 const purchase=gait.speed/Math.max(.001,m.flight,m.run,m.water);
 const pulse=(link.decomposer?link.activity:1)*(.25+.75*(.5+.5*Math.sin(beat))**2)*
  (actor.withdraw ? .045+.95*Math.exp(-5*actor.elapsed) : 1);
 if(speed>.2)actor.angle=Math.atan2(-fz,-fx);
 const angle=actor.angle+.38*Math.sin(beat*.54),x=Math.cos(angle),z=Math.sin(angle);
 const burst=actor.burst=pulse*power(link);
 // Limb momentum is intermittent in air. Sustained thrust requires a
 // surface, wings or swimming. Share the load, never the fatigue.
 const pin=link.spine?.body?.pin;
 if(pin){
  link.escapeX=x;link.escapeZ=z;
  pin.drive=burst;
  exert(link,Math.sqrt(pulse)*power(link),dt);
  // The hand already integrates its load under gravity. Replace that
  // share with the measured mean impulse from the actual constraint.
  if(pin.fy!=null){
   force.x+=share*pin.fx/actor.mass;
   force.y+=share*(pin.fy/actor.mass+9.81);
   force.z+=share*pin.fz/actor.mass;
  }
  return;
 }
 const effort=burst*9.81*(.45+1.15*purchase)*share;
 exert(link,Math.sqrt(pulse)*power(link),dt);
 force.x+=x*effort*lateral;force.z+=z*effort*lateral;force.y+=dy*effort*.75;
 // Rigid bodies integrate the impulse and angular response in Rapier.
 if(!actor.a)return;
 const {a,offset,origin}=actor;
 const reach=Math.min(.13,.22*length)*burst;
 offset.copy(origin);offset.x+=reach*x*lateral;offset.z+=reach*z*lateral;offset.y+=reach*dy*.75;
 // Turn over a finite interval so small reversals of the hand spring
 // don't flip an entire animal through 180 degrees in one step.
 const turn=angle-(a.yaw||0);
 a.yaw=(a.yaw||0)+Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-18*dt*(a.decomposer?a.activity:1)));
 if(a.bodyYaw!=null)a.bodyYaw=a.yaw;
 a.phase=(a.phase||0)+dt*(6+13*burst);a.fear=1;
 a.escapeX=x;a.escapeZ=z;
}

export function struggle(grip,hand,placed,handler,loose,onSculptRelease,shore){
 const sculpts=[];
 // Placed assets already have mass and a body in the grip. Keep the
 // response local to that constraint, without moving the AI proxy too.
 if(placed?.length)for(const item of grip.items){
  if(!item.record?.asset?.fauna||!item.body.isDynamic())continue;
  const link=placed.find(a=>a.id===item.record.instance.id);
  const actor=heldResponse(link,item.offset);
  if(!actor||actor.passive)continue;
  const previous=shore?.waryBodies?.get(item.body);
  if(previous?.stamina!=null)actor.link=previous;
  loose?.delete(item.body);
  sculpts.push({actor,item,link});
  item.resist=(force,v,dt)=>resist(actor,force,force.x+12*v.x,force.z+12*v.z,force.y-9.81+12*v.y,dt,1,shore,item.body.translation());
 }
 const actors=[];
 for(const item of hand??[]){
  const {animal:a,offset}=item;
  const actor=heldResponse(a,offset),mass=item.mass??animalMass(a);
  if(!actor||!(mass>0))continue;
  a.releaseAlarm=undefined;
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
  observeDanger(a,'hand','hand',handler??a,1,shore?.sim?.time??0);
  Object.assign(a,{fear:1,alertStage:2,
   state:'struggling',stateLabel:actor.withdraw?'withdrawing':'struggling'});
  poseHeld(actor);
 }
 const anchors=hand?.filter(i=>i.animal.cement).map(item=>({
  grip,item,mass:item.mass,anchor:item.offset.clone().copy(item.animal)
 }))??[];
 if(!actors.length&&!sculpts.length&&!anchors.length)return;
 if(actors.length||anchors.length)grip.struggle=(force,c,dt)=>{
  // A blocked grip stores work even when a tiny animal has negligible
  // inertia. Share the same point-force budget as fixed plant and wood
  // contacts. Combine the remaining springs before integrating the palm.
  let total=0,rx=0,ry=0,rz=0;
  for(const mode of anchors){
   const {animal:a,offset}=mode.item;
   if(!a.cement)continue;
   if(grip.carrier&&grip.target){
    const book=fixedReaction(mode,mode,dt),f=book.force;
    const holds=cementHolds(a,f.x,f.y,f.z);
    finishReaction(shore??grip,book,mode,!holds);
    if(!holds)continue;
   }
   const p=c.position,x=p.x+offset.x,y=p.y+offset.y,z=p.z+offset.z;
   const k=bond(a,x,y,z);
   total+=k;rx+=k*(x-a.x);ry+=k*(y-a.y);rz+=k*(z-a.z);
  }
  if(total){
   const d=dt*dt*total+Math.max(.001,grip.mass);
   force.x-=(rx+total*dt*(c.velocity.x+dt*force.x))/d;
   force.y-=(ry+total*dt*(c.velocity.y+dt*(force.y-9.81)))/d;
   force.z-=(rz+total*dt*(c.velocity.z+dt*force.z))/d;
  }
  const fx=force.x+12*c.velocity.x,fz=force.z+12*c.velocity.z,vertical=force.y-9.81+12*c.velocity.y;
  for(const actor of actors){
   const {a,mass}=actor;
   if(a.alive===false)continue;
   if(actor.passive){a.phase=(a.phase||0)+dt*2;continue;}
   resist(actor,force,fx,fz,vertical,dt,mass/Math.max(mass,grip.mass),shore);
  }
 };
 return ()=>{
  delete grip.struggle;
  for(const mode of anchors)releaseReaction(mode);
  for(const {actor,item,link} of sculpts){
   if(!loose||!item.body.isValid()||link.alive===false)continue;
   const p=item.body.translation();
   const route={speciesId:link.speciesId,len:link.len,height:link.height,locomotion:link.locomotion,
    stamina:actor.link.stamina,x:p.x,y:p.y,z:p.z};
   startEscape(route,actor.angle,handler,1,'hand',shore?.sim?.time??0);
   loose.set(item.body,route.releaseAlarm);
   onSculptRelease?.(item.body,route);
  }
  for(const actor of actors){
   const {a,saved,item}=actor;
   delete item.pose;delete item.restOffset;delete item.turn;
   if(a.alive===false)continue;
   Object.assign(a,saved);
   releaseWildAnimal(a,handler,actor,shore?.sim?.time??0);
  }
 };
}
