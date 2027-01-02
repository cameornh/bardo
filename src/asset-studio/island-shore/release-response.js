import {bodyStroke} from '../animal-earthwork.js';
import {feetExposed,stanceGrip,stepCrabIK,stepBipedIK,stepRayUndulation,stepScallopValves,solveFishSpine,solveLizardSpine} from '../coastal-kinematics.js';
import {articulatedStride,driveWalker} from '../ground-stride.js';
import {sketchById} from '../sketch-fauna/residents.js';
import {swimMantle,waterline} from '../mantle-motion.js';
import {flightless} from '../wildlife-locomotion.js';
import {power,advanceAlarm,prepareResponse,support,response} from '../wildlife-defence.js';
import {barriers,blocked} from '../wildlife-barriers.js';
import {bodyClearance,floorBelow} from '../wildlife-routes.js';
export {advanceAlarm};

const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));

// Contact invalidates a previous support or perch, not the animal's hunger,
// energy, or memory. Don't sample the moving hand after contact has ended.
export function startEscape(a,angle,source,scale=1,kind='hand',time=0,id){
 const r=response(a,angle,source,scale,kind,time,id);
 if(!r)return;
 if('haulId' in a){a.haulId=null;a.fetchIndex=null;a.probe=null;}
 if('jumping' in a){a.jumping=false;a.landAt=0;}
 // Losing one's footing doesn't erase the location of a home perch.
 if('onPerch' in a)a.onPerch=false;
 if('underTimber' in a)a.underTimber=false;
 if(a.refuge?.gap!=null||a.coverGoal||a.coverRun){
  a.refuge=a.coverGoal=a.coverRun=null;a.seekingAfter=0;
 }
 if(a.swimY!=null)a.swimY=a.y;
 // Contact-driven walkers have to regain purchase before accelerating.
 if(a.mantle){a.mantle.rest=false;a.mantle.level=null;}
 if(!a.arrow&&!a.motor&&!a.walk&&!a.stride&&!a.bipedRig?.motion&&!a.buzz&&!a.skate&&!a.oars&&!a.frog&&!a.spine?.body&&!a.mantle&&!a.fishSpine?.driven){a.vx=r.x*r.speed;a.vz=r.z*r.speed;}
 Object.assign(a,{prevSimX:a.x,prevSimY:a.y,prevSimZ:a.z,
  state:r.fly?'flushing':'escaping',stateLabel:r.fly?'taking flight':'fleeing'});
 if(r.bird)Object.assign(a,{airborne:r.fly,preening:false,tucked:false,probing:false,distraction:0});
 if(a.kind){a.rest=0;a.alarm=r.left;if(!a.arrow&&!a.stride&&!a.bipedRig?.motion&&!a.buzz&&!a.skate&&!a.oars&&!a.frog&&!a.spine?.body)a.yaw=Math.atan2(r.z,r.x);if(r.motor.leap)a.hop=.32;}
 return r;
}

// After flushing, settle well away from the disturbance before resuming
// a nest commute, brooding, or probing. Never land a bird in deep water.
export function watchLanding(a,dt,ctx){
 const m=a.handMemory;
 if(!(m?.watchUntil>ctx.time)||a.releaseAlarm)return false;
 const {land,time}=ctx,bed=land.height(a.x,a.z);
 const water=ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??ctx.seaLevel;
 const h=(a.height??.04)*(a.sizeScale??1);
 const overWater=water-bed>h*.72;
 // Leave flightless chicks to the ordinary shallow-water recovery path.
 if(overWater&&flightless(a))return false;
 if(dt<=0)return true;
 const floor=overWater?water+1.2:bed+h*.5+(a.downy?0:(a.bipedRig?.legH??0)*(a.sizeScale??1));
 const dx=m.x-a.x,dz=m.z-a.z;
 // Bank across the escape bearing over open water until there is a
 // landing site, keeping the release point off the wing.
 const angle=Math.atan2(dz,dx)+(overWater?Math.PI*.5:0)-a.yaw;
 const turn=Math.atan2(Math.sin(angle),Math.cos(angle));
 const aloft=overWater||!flightless(a)&&a.y>floor+.035;
 const speed=overWater?3.8:aloft?Math.min(2.8,(a.y-floor)*3):Math.min(.28,Math.abs(turn)*.17);
 a.yaw+=clamp(turn,-dt*3,dt*3);
 a.vx=Math.cos(a.yaw)*speed;a.vz=Math.sin(a.yaw)*speed;
 a.x+=a.vx*dt;a.z+=a.vz*dt;
 a.bedY=land.height(a.x,a.z);
 const y=overWater?a.y+clamp(floor-a.y,-dt*2.6,dt*2.6):Math.max(floor+(a.bedY-bed),a.y-dt*2.6);
 a.vy=(y-a.y)/dt;a.y=y;
 a.airborne=aloft;a.speed=speed;a.tucked=a.probing=a.preening=false;
 a.state=overWater?'circling':aloft?'landing':'watching';
 a.stateLabel=overWater?'circling over water':aloft?'landing away from danger':'watching the release site';
 a.fear=Math.max(.23,Math.min(.64,(m.watchUntil-time)*.09));
 a.headYaw=.49*Math.sin(time*3.1+(a.phase??0))*Math.min(1,m.watchUntil-time);
 if(a.bipedRig)stepBipedIK(a,dt,land,a.vx,a.vz,speed,aloft,false,time);
 return true;
}

// Check only during an actual escape. Try the preferred heading first,
// then turn along a wall or shoreline. Sweep the whole body, including
// takeoff, and never pay for a path search for an unimpeded stride.
function steer(a,r,land,level,gait,speed,dt,bed,h,field,radius){
 const ahead=Math.max(radius*2,speed*dt*1.5);
 const dx=a.x-r.originX,dz=a.z-r.originZ;
 const range=Math.hypot(dx,dz);
 const ux=range>1e-5?dx/range:r.x,uz=range>1e-5?dz/range:r.z;
 let best=-Infinity,nextX,nextZ;
 for(const turn of [0,.52,-.52,1.05,-1.05,Math.PI/2,-Math.PI/2,2.1,-2.1,Math.PI]){
  const c=Math.cos(turn),s=Math.sin(turn),x=c*ux-s*uz,z=s*ux+c*uz;
  const u=a.x+ahead*x,v=a.z+ahead*z;
  const y=floorBelow(land,u,v,a.y);
  if(gait.swim&&level-y<h&&y>=bed)continue;
  if(!gait.fly&&!gait.swim){
   if(Math.abs(y-bed)>ahead+h*.55)continue;
   if(!r.motor.water&&level-y>h&&y<bed)continue;
  }
  const target=gait.swim||gait.fly?Math.max(a.y,y+h*.5):a.y+y-bed;
  if(gait.fly&&y>Math.max(bed,a.y)+ahead)continue;
  if(blocked(field,a.x,a.y,a.z,u,target,v,radius,true))continue;
  const score=c+.24*(x*r.x+z*r.z);
  if(score>best){best=score;nextX=x;nextZ=z;}
  if(!turn)break;
 }
 if(best===-Infinity)return 0;
 a.escapeX=r.x=nextX;a.escapeZ=r.z=nextZ;
 return speed;
}

// Keep ordinary metabolism and the articulated rigs live during escape.
export function stepEscape(a,dt,ctx){
 if(!a.releaseAlarm||dt<=0)return;
 const r=prepareResponse(a,a.releaseAlarm),{motor:m,age}=r;
 const {land,time,seaLevel}=ctx;
 const height=Math.max(.001,(a.height??.25*m.length)*(a.sizeScale??1)),clearance=height*.52;
 const water=()=>a.mantle?waterline(a,ctx):ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??seaLevel;
 const surfaceHere=water(),ground=floorBelow(land,a.x,a.z,a.y);
 const wet=surfaceHere-ground>clearance;
 const effort=power(a),gait=support(m,a.y,ground,surfaceHere,height);
 const {fly,swim}=gait;
 const field=barriers(land),radius=bodyClearance(a);
 const ox=a.x,oz=a.z;
 const contact=m.water&&wet?surfaceHere:ground+clearance;
 const swimmer=m.water&&sketchById.get(a.speciesId);
 if(swimmer?.mantle&&surfaceHere-ground>height){
  const burst=Math.min(1,Math.sqrt(3*r.risk));
  const speed=steer(a,r,land,surfaceHere,{swim:true},m.water*burst,dt,ground,height,field,radius);
  swimMantle(a,swimmer,dt,ctx,surfaceHere,{heading:Math.atan2(r.z,r.x),speed,dive:true});
  advanceAlarm(a,dt,burst);
  return;
 }
 if(articulatedStride(a)||a.axial){
  const burst=Math.min(1,Math.sqrt(3*r.risk));
  const speed=steer(a,r,land,surfaceHere,gait,gait.speed*effort*burst,dt,ground,height,field,radius);
  driveWalker(a,dt,ctx,{speed,heading:Math.atan2(r.z,r.x),escaping:true,depthGoal:surfaceHere-m.length});
  const falling=!a.stride?.paddling&&a.y>ground+(a.stride?.walker||a.stride?.night?clearance:height);
  a.state=falling?'falling':a.stride?.paddling?'evading':'fleeing';
  a.stateLabel=falling?'falling':a.stride?.paddling?'diving away':'scrambling away';
  if(!falling)advanceAlarm(a,dt,burst);
  return;
 }
 if(!m.flight&&age===0&&a.y>contact+.025){
  a.vy=(a.vy??0)-9.81*dt;
  const y=Math.max(contact,a.y+a.vy*dt);
  if(!blocked(field,a.x,a.y,a.z,a.x,y,a.z,radius,true))a.y=y;
  else {a.vy=0;advanceAlarm(a,dt,0);}
  a.vx=a.vz=a.speed=0;
  a.state='falling';a.stateLabel='falling';
  if(a.crabRig)stepCrabIK(a,dt,null,0,0,r.speed,true,2,time);
  if(a.bipedRig)stepBipedIK(a,dt,null,0,0,0,true,false,time);
  if(a.lizardSpine)solveLizardSpine(a,dt,r.speed,0);
  if(a.fishSpine)solveFishSpine(a,dt,r.speed,0,0,1,time);
  if(a.rayRig)stepRayUndulation(a,dt,r.speed);
  return;
 }

 const retreat=m.withdraw&&r.risk>Math.min(.8,.22+1.35*m.run);
 const grip=a.hermit?(retreat||!feetExposed(a)?0:stanceGrip(a,land)):1;
 const digging=m.dig&&gait.foot>0;
 const burst=Math.min(1,Math.sqrt(3*r.risk));
 let speed=gait.speed*effort*burst*grip;
 if(retreat||digging)speed=0;
 if(m.jet)speed*=.8+.45*Math.sin(age*18);
 if(speed)speed=steer(a,r,land,surfaceHere,gait,speed,dt,ground,height,field,radius);
 const turn=Math.atan2(r.z,r.x)-(a.yaw||0);
 const change=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*13)*grip;
 a.yaw=(a.yaw||0)+change;
 a.vx=r.x*speed;a.vz=r.z*speed;a.speed=speed;
 a.x+=a.vx*dt;a.z+=a.vz*dt;

 const bed=a.bedY=floorBelow(land,a.x,a.z,a.y),surface=water(),floor=bed+clearance;
 let y=floor,state='escaping',label='running for cover';
 if(fly){
  const reach=Math.min(3,.44*m.flight),flare=Math.min(1,r.left/r.tau);
  const top=Math.max(floor,surface+clearance);
  y=Math.max(floor,a.y+clamp(top+reach*flare-a.y,-3.8*dt,reach*1.6*effort*dt));
  if(a.wingFore!=null){
   a.wingFore=.38*Math.sin(time*42+a.phase);
   a.wingHind=.34*Math.sin(time*42+a.phase-1.4);
  }
  state='flushing';label='flying away';
 }else if(digging){
  a.burrowDepth=Math.min(height*1.4,Math.max(0,floor-a.y)+dt*effort*m.run);
  a.burrowDepth=bodyStroke(a,ctx,a.burrowDepth,dt);
  y-=a.burrowDepth;state='burrowing';label='digging into the sand';
 }else if(retreat){
  state='shell-retracted';label='withdrawn into shell';
 }else if(swim&&wet){
  const depth=Math.max(.08,Math.min(1.25,(surface-bed)*.58));
  y=Math.max(floor,a.y+clamp(surface-depth-a.y,-1.5*effort*dt,.75*effort*dt));
  state='evading';label='diving away';
  if(m.valves){
   y=Math.min(surface-clearance,floor+.22*Math.sin(Math.PI*age/r.duration));
   y=Math.max(floor,y,a.y-1.5*effort*dt);
   state='jet-swimming';label='swimming away';
  }
 }else if(m.leap||!m.run&&m.water){
  y+=Math.max(0,Math.sin(age*16))*.065*effort;
  label=m.leap?'leaping away':'struggling on exposed ground';
 }
 if(m.withdraw)a.retracted=retreat;
 if(!fly&&!swim){
  a.vy=(a.vy||0)-9.81*dt;
  y=Math.max(y,a.y+dt*a.vy);
 }
 if(blocked(field,ox,a.y,oz,a.x,y,a.z,radius,true)){
  y=a.y;
  if(blocked(field,ox,a.y,oz,a.x,y,a.z,radius,true)){
   a.x=ox;a.z=oz;a.bedY=ground;
   a.vx=a.vz=a.speed=speed=0;
  }
 }
 if(m.flight)a.airborne=fly;
 if(m.water){
  a.ashore=!wet;
  if(a.swimY!=null)a.swimY=y;
 }
 if(fly)a.pitch=clamp((y-a.y)/dt*.065,-.2,.27);
 a.vy=(y-a.y)/dt;a.y=y;a.state=state;a.stateLabel=label;
 if(a.bipedRig)stepBipedIK(a,dt,land,a.vx,a.vz,speed,fly,false,time);
 if(a.crabRig){
  a.pelagicSwim=swim&&wet?1:0;
  stepCrabIK(a,dt,land,a.vx,a.vz,speed,true,2,time);
 }
 if(a.rayRig)stepRayUndulation(a,dt,speed,land);
 if(a.lizardSpine)solveLizardSpine(a,dt,speed,change/dt,land);
 if(a.fishSpine)solveFishSpine(a,dt,speed,change/dt,Math.max(0,.18-age),1,time);
 if(m.valves){
  a.jetLift=Math.max(0,a.y-floor);
  stepScallopValves(a,dt,wet,time);
 }
 if(m.tail)a.tailFlex=Math.max(0,Math.cos(age*18));

 if(!advanceAlarm(a,dt,retreat&&!digging?0:burst)&&r.bird)a.pitch=0;
}

// Placed animals use the same drive. Their rigid bodies resolve contact,
// gravity and joints in Rapier, so don't also translate an AI proxy.
export function advanceSculpts(shore,dt){
 for(const [body,r] of shore.escaping){
  if(!body.isValid()||!body.isDynamic()||r.left<=0){shore.escaping.delete(body);continue;}
  const p=body.translation(),v=body.linvel(),floor=shore.pools.ground(p.x,p.z);
  const a=shore.waryBodies?.get(body)??{};
  Object.assign(a,{x:p.x,y:p.y,z:p.z,releaseAlarm:r,lastRest:shore.sim.time});
  const m=prepareResponse(a,r).motor,water=shore.sea.height(p.x,p.z);
  const gait=support(m,p.y,floor,water,a.height??m.length*.25);
  const {swim,fly}=gait;
  const speed=gait.speed*power(a)*Math.min(1,Math.sqrt(3*r.risk));
  const climb=fly?clamp((Math.max(floor,water)+.44*m.flight-p.y)*3,-2,3):
   swim?clamp((Math.max(floor+.06,water-.42)-p.y)*4,-1,1):0;
  if(gait.speed){
   const k=body.mass()*dt;
   body.applyImpulse({x:k*clamp((r.x*speed-v.x)*12,-20,20),z:k*clamp((r.z*speed-v.z)*12,-20,20),
    y:fly||swim?k*(clamp((climb-v.y)*9,-18,18)-shore.sim.world.gravity.y):0},true);
  }
  if(!advanceAlarm(a,dt,gait.speed?1:0))shore.escaping.delete(body);
 }
}
