import {stepCrabIK,stepBipedIK,stepRayUndulation,stepScallopValves,solveFishSpine,solveLizardSpine} from '../coastal-kinematics.js';
import {aquaticSpecies} from '../wildlife-metabolism.js';
import {bodyLength} from './animal-contact.js';

const birds=new Set(['sanderling','laughing-gull','royal-tern','wilsons-plover','american-oystercatcher']);
const fliers=new Set(['kelp-fly','sand-gnat','dragonlet']);
const burrowers=new Set(['mole-crab','coquina-clam']);
const speeds={
 'violet-lookout':1.2,hobbleshell:.16,'petal-mite':.15,mudbean:.31,
 'checker-curl':.61,'blue-veilfin':2.35,'pink-thread':.044,'milk-star':.12,
 'ghost-crab':1.45,'fiddler-crab':.33,'hermit-crab':.12,'marsh-periwinkle':.005,
 'mole-crab':.14,'coquina-clam':.024,'bay-scallop':.38,'grass-shrimp':.41,
 'beach-hopper':.38,racerunner:1.5,'tiger-beetle':.72,'diamondback-terrapin':.38,
 'sand-gnat':.54,'kelp-fly':.85,dragonlet:1.65,'blue-crab':.65,'speckled-crab':.65
};
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
const flightless=a=>a.downy||(a.targetAge!=null&&a.plumageAge<(a.natalSite?.plan?.flight??a.natalSite?.plan?.young)-.05);

// Only sample the handler at the instant the hand opens. The saved heading,
// elapsed time and pose are plain data shared by local and worker ticks.
export function startEscape(a,angle,handler,scale=1){
 if(handler){
  const dx=a.x-handler.x,dz=a.z-handler.z;
  if(Math.hypot(dx,dz)>.08)angle=Math.atan2(dz,dx);
 }
 if(a.speciesId==='violet-lookout'){
  a.onPerch=false;a.jumping=false;a.landAt=0;a.haulId=null;a.fetchIndex=null;a.probe=null;
 }
 if(a.refuge?.gap!=null||a.coverGoal||a.coverRun){
  a.refuge=a.coverGoal=a.coverRun=null;a.seekingAfter=0;
 }
 if(a.speciesId==='petal-mite'||a.speciesId==='pink-thread'){a.onPerch=false;a.underTimber=false;}
 if(a.swimY!=null)a.swimY=a.y;
 const id=a.speciesId,bird=birds.has(id),fly=bird&&!flightless(a)||fliers.has(id);
 const length=bodyLength(a)*(a.sizeScale??1);
 const speed=bird?(fly?clamp(17*length,3.8,7.5):.65):
  speeds[id]??clamp(length*5.8,.36,3.8);
 const duration=scale*(bird?3.2:burrowers.has(id)||id==='marsh-periwinkle'?2.8:1.65+.55*Math.min(length,1));
 const x=Math.cos(angle),z=Math.sin(angle);
 a.releaseAlarm={x,z,speed,fly,bird,duration,left:duration,swim:(aquaticSpecies.has(id)&&!a.ashore)||id==='brief-squid'};
 Object.assign(a,{fear:1,alertStage:2,alertTimer:duration,panicTimer:duration,threatX:a.x-.2*x,threatZ:a.z-.2*z,
  escapeX:x,escapeZ:z,vx:x*speed,vz:z*speed,vy:0,prevSimX:a.x,prevSimY:a.y,prevSimZ:a.z,
  state:fly?'flushing':'escaping',stateLabel:fly?'taking flight':'fleeing',feedTimer:0});
 if(bird)Object.assign(a,{airborne:fly,preening:false,tucked:false,onPerch:false,perch:null,probing:false,distraction:0});
 if(a.len==null)a.escapeTime=duration;
 if(a.kind){a.rest=0;a.alarm=duration;a.yaw=angle;if(a.kind==='sand-field-cricket')a.hop=.32;}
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

// Dune sites and passing ocean visitors already have their own evasion
// locomotion. Keep their threat memory alive through those decisions too.
export function advanceAlarm(a,dt){
 const r=a.releaseAlarm;
 r.left=Math.max(0,r.left-dt);
 const t=r.left/r.duration;
 a.fear=.24+.76*Math.min(1,1.65*t);
 a.alertTimer=a.panicTimer=r.left;
 if(!r.left){
  delete a.releaseAlarm;
  a.alertStage=0;
  if(a.len==null){a.fear=0;a.escapeTime=0;}
  a.stateLabel=undefined;
  if(a.retracted)a.retracted=false;
 }
 return t;
}

// Keep the escape heading unless it would lead a swimmer onto dry ground
// or a runner into deep water. Probe only around a recently handled animal.
function steer(a,r,land,level,swim,stride){
 if(r.fly)return;
 const ahead=Math.max(.09,stride*2);
 const height=(x,z)=>land.height(a.x+ahead*x,a.z+ahead*z);
 const safe=h=>swim?h<level-.05:h>=level-.02;
 if(safe(height(r.x,r.z)))return;
 let best=-Infinity,dx=r.x,dz=r.z;
 for(const turn of [0,.75,-.75,1.5,-1.5,2.25,-2.25,Math.PI]){
  const c=Math.cos(turn),s=Math.sin(turn),x=c*r.x-s*r.z,z=s*r.x+c*r.z;
  const h=height(x,z),score=(safe(h)?1:0)+(swim?-h:h)+.028*c;
  if(score>best){best=score;dx=x;dz=z;}
 }
 r.x=dx;r.z=dz;
}

// An escape takes priority over feeding, nesting, patrol routes and perches.
// Metabolism, mortality, terrain edits and the normal articulated rigs stay live.
export function stepEscape(a,dt,ctx){
 const r=a.releaseAlarm;
 if(!r||dt<=0)return;
 const {land,time,seaLevel}=ctx,id=a.speciesId,age=r.duration-r.left;
 const height=(a.height??.02)*(a.sizeScale??1),clearance=height*.52;
 const buried=burrowers.has(id),hiding=id==='marsh-periwinkle'||id==='hermit-crab';
 const water=()=>ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??seaLevel;
 const surfaceHere=water(),ground=land.height(a.x,a.z);
 const wet=surfaceHere-ground>Math.max(.035,clearance);
 const turtle=id==='diamondback-terrapin',swim=r.swim||turtle;
 // A high drop should not spend the whole escape running in mid-air.
 // Wait for first contact with sand or water before starting the dash.
 const contact=swim&&wet?surfaceHere:ground+clearance;
 if(!r.fly&&age===0&&a.y>contact+.025){
  a.vy-=9.81*dt;
  a.y=Math.max(contact,a.y+a.vy*dt);
  a.vx=a.vz=a.speed=0;
  a.state='falling';a.stateLabel='falling';
  if(a.crabRig)stepCrabIK(a,dt,null,0,0,r.speed,true,2,time);
  if(a.bipedRig)stepBipedIK(a,dt,null,0,0,0,true,false,time);
  if(a.lizardSpine)solveLizardSpine(a,dt,r.speed,0);
  if(a.fishSpine)solveFishSpine(a,dt,r.speed,0,0,1,time);
  if(a.rayRig)stepRayUndulation(a,dt,r.speed);
  return;
 }
 const retreat=hiding&&age<(id==='hermit-crab'?.65:1.8);
 const burst=Math.min(1,.24+1.9*r.left/r.duration);
 let speed=r.speed*burst;
 if(retreat||buried&&age>.34)speed=0;
 if(swim&&!wet&&!turtle&&!a.crabRig)speed*=.12*Math.max(0,Math.sin(age*16));
 if(id==='grass-shrimp'||id==='bay-scallop')speed*=.8+.45*Math.sin(age*18);
 if(speed&&!buried&&!hiding)steer(a,r,land,seaLevel,swim,speed*dt);
 const turn=Math.atan2(r.z,r.x)-(a.yaw||0);
 const change=Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*13);
 a.yaw=(a.yaw||0)+change;
 a.vx=r.x*speed;a.vz=r.z*speed;a.speed=speed;
 a.x+=a.vx*dt;a.z+=a.vz*dt;
 const bed=a.bedY=land.height(a.x,a.z),surface=water(),floor=bed+clearance;
 let y=floor,state='escaping',label='running for cover';
 if(r.fly){
  // Flush, then flare before handing shorebirds back to their walking AI.
  const coast=id==='royal-tern'||id==='laughing-gull';
  const reach=r.bird?(coast?3:1.65):.48;
  const flare=coast||!r.bird?1:Math.min(1,r.left/.95);
  const top=Math.max(floor,surface+clearance);
  y=Math.max(floor,a.y+clamp(top+reach*flare-a.y,-3.8*dt,reach*1.6*dt));
  a.airborne=true;a.pitch=clamp((y-a.y)/dt*.065,-.2,.27);
  if(id==='dragonlet'){
   a.wingFore=.38*Math.sin(time*42+a.phase);
   a.wingHind=.34*Math.sin(time*42+a.phase-1.4);
  }
  state='flushing';label='flying away';
 }else if(buried){
  a.burrowDepth=height*1.4*clamp((age-.27)*1.9,0,1);
  y-=a.burrowDepth;state='burrowing';label='digging into the sand';
 }else if(retreat){
  state='shell-retracted';label='withdrawn into shell';
 }else if(swim&&wet){
  const depth=Math.max(.08,Math.min(1.25,(surface-bed)*.58));
  y=Math.max(floor,a.y+clamp(surface-depth-a.y,-1.5*dt,.75*dt));
  state='evading';label='diving away';
  if(id==='bay-scallop'){
   y=Math.min(surface-clearance,floor+.22*Math.sin(Math.PI*age/r.duration));
   y=Math.max(floor,y,a.y-1.5*dt);
   state='jet-swimming';label='swimming away';
  }
 }else if(id==='beach-hopper'||swim&&!turtle&&!a.crabRig){
  y+=Math.max(0,Math.sin(age*16))*.065;
  label=id==='beach-hopper'?'leaping away':'struggling on exposed ground';
 }
 if(hiding)a.retracted=retreat;
 if(!r.fly&&!(swim&&wet)){
  a.vy=(a.vy||0)-9.81*dt;
  y=Math.max(y,a.y+dt*a.vy);
 }
 a.vy=(y-a.y)/dt;a.y=y;a.state=state;a.stateLabel=label;
 if(a.bipedRig)stepBipedIK(a,dt,land,a.vx,a.vz,speed,r.fly,false,time);
 if(a.crabRig){
  a.pelagicSwim=swim&&wet?1:0;
  stepCrabIK(a,dt,land,a.vx,a.vz,speed,true,2,time);
 }
 if(a.rayRig)stepRayUndulation(a,dt,speed,land);
 if(a.lizardSpine)solveLizardSpine(a,dt,speed,change/dt,land);
 if(a.fishSpine)solveFishSpine(a,dt,speed,change/dt,Math.max(0,.18-age),1,time);
 if(id==='bay-scallop'){
  a.jetLift=Math.max(0,a.y-floor);
  stepScallopValves(a,dt,wet,time);
 }
 if(id==='grass-shrimp')a.tailFlex=Math.max(0,Math.cos(age*18));
 if(!advanceAlarm(a,dt)&&r.bird){a.pitch=0;a.flightTimer=0;}
}

// Placed wildlife has a Rapier body while physics plays. Drive that body
// directly, leaving contacts and any user-created joints in charge.
export function advanceSculpts(shore,dt){
 for(const [body,r] of shore.escaping){
  if(!body.isValid()||!body.isDynamic()||r.left<=0){shore.escaping.delete(body);continue;}
  const p=body.translation(),v=body.linvel(),floor=shore.pools.ground(p.x,p.z);
  const water=shore.sea.height(p.x,p.z);
  const swim=r.swim&&p.y<water;
  if(!r.fly&&!swim&&p.y>floor+.22&&r.left===r.duration){
   // Do not retain a suspended or constrained sculpt indefinitely.
   r.fall=(r.fall??0)+dt;
   if(r.fall>2.5)shore.escaping.delete(body);
   continue;
  }
  r.left=Math.max(0,r.left-dt);
  const speed=r.speed*Math.min(1,1.8*r.left/r.duration);
  const climb=r.fly?clamp((Math.max(floor,water)+(r.bird?2:.43)-p.y)*3,-2,3):
   swim?clamp((Math.max(floor+.06,water-.42)-p.y)*4,-1,1):0;
  const k=body.mass()*dt;
  body.applyImpulse({x:k*clamp((r.x*speed-v.x)*12,-20,20),z:k*clamp((r.z*speed-v.z)*12,-20,20),
   y:r.fly||swim?k*(clamp((climb-v.y)*9,-18,18)-shore.sim.world.gravity.y):0},true);
 }
}
