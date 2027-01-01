import {dorsalRig} from './lined-seahorse.js';
import {bluefishLane,bluefishPace,bluefishLeadIn} from './bluefish.js';
import {menhadenLane,menhadenPace} from './gulf-menhaden.js';
import {mulletLane,mulletPace} from './striped-mullet.js';
import {spotLane,spotPace} from './spot.js';
import {croakerLane,croakerPace} from './atlantic-croaker.js';
import {carryBell} from './night-life/bell.js';
import {rebaseBird} from './shorebird-motion.js';
import {articulatedStride,rebaseStride} from './ground-stride.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {extendedProbe,followRoute,bodyClearance,floorBelow,stableSlope} from './wildlife-routes.js';
// Offscreen movement is a census operation. Never run a path search per
// frame, consume the recruitment RNG, or use the viewing distance as time.
import {randomSequence} from './family.js';
import {muscleReserve} from './wildlife-metabolism.js';
import {startFisher} from './surface-fishers.js';
import {fishers} from './fishing-bill.js';
import {idOf,travelMode,travelSpeed} from './wildlife-locomotion.js';
import {visitorGroups,groups} from './wildlife-presence.js';
import {bodyLength,dimensions} from './wildlife-anatomy.js';
import {sampleReachable,limit,cell,pitch} from './wildlife-paths.js';
import {ALONG_DIR_X,ALONG_DIR_Z,INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';

export {travelMode};

function passage(a,mode,level){
 const height=dimensions(a).h;
 if(mode==='swim'||mode==='drift'){
  // A submerged ridge is passable if the body fits above it.
  const ceiling=level-Math.max(.003,height*(mode==='drift'?.22:.72));
  return (from,to)=>to<=ceiling||from>ceiling&&to<from;
 }
 const floor=mode==='shore'?-Infinity:level-Math.min(.04,.2*bodyLength(a));
 return (from,to,run)=>Math.abs(to-from)<=run*1.15+1e-6&&
  (mode==='bottom'?to<=level-height*.32||to<from:to>=floor||to>from);
}

function connected(land,x,z,toX,toZ,pass,y=Infinity,mode){
 const span=Math.hypot(toX-x,toZ-z);
 if(span>limit*cell+1e-6)return false;
 const count=Math.max(1,Math.ceil(span/pitch));
 let h=floorBelow(land,x,z,y);
 for(let j=1;j<=count;j++){
  const dx=(toX-x)/count,dz=(toZ-z)/count,u=x+dx*j,v=z+dz*j;
  const next=floorBelow(land,u,v,y);
  if(!pass(h,next,span/count))return false;
  if((mode==='land'||mode==='shore'||mode==='bottom')&&
    !stableSlope(land,u-dx,v-dz,y,u,v,h,next,span/count,mode==='bottom'?1:1.15))return false;
  h=next;
 }
 return true;
}

// An escape corridor suffices for open travel. Inland pools stay local even
// when they are wider than the search. Only a blocked animal keeps its x,z.
export function travelPocket(a,land,level){
 const mode=travelMode(a);
 if(a.sessile||a.natalSite||a.hidden>0||a.state==='consumed'||a.state==='dried')return;
 const {x,z}=a;
 if(!Number.isFinite(x+z))return;
 const water=mode==='swim'||mode==='bottom'||mode==='drift';
 const shore=water?land.shoreDistance?.(x,z):undefined;
 const start=floorBelow(land,x,z,a.y);
 const can=passage(a,mode,level);
 const enclosure=extendedProbe(a,land,mode,can);
 if(enclosure||mode==='air')return enclosure;
 // Fish already share a hydrological basin. A separate anchor is needed
 // only if a barrier cuts the individual off from that basin.
 if(a.basinX!=null&&((x===a.basinX&&z===a.basinZ)||connected(land,x,z,a.basinX,a.basinZ,can)))return;
 if(water&&start>=level)return [x,z];
 const reach=limit*cell;
 if(water&&shore>=0&&shore<225){
  // A shoreline coordinate is only a survey boundary. A shallow edge
  // contiguous with the open bay need not be treated as a closed pond.
  if(shore<225-reach)return [x,z,a.y??start];
  const u=x+reach*INLAND_DIR_X,v=z+reach*INLAND_DIR_Z;
  return land.shoreDistance(u,v)>=225&&connected(land,x,z,u,v,can)?undefined:[x,z];
 }
 // Probe unmodified rolling terrain at 30 cm. Keep the fine test for
 // possible sand edits, structures and unknown terrain providers.
 const edits=land._sandTerrainRef;
 const natural=land.faunaHeight&&(edits?edits.version===0&&!edits.shoreBed?.islands?.length:!Object.hasOwn(land,'height'));
 const count=natural?8:2*limit,step=reach/count;
 const order=water?[[-step,0],[0,-step],[step,0],[0,step]]:[[step,0],[0,step],[-step,0],[0,-step]];
 for(const [dx,dz] of order){
  let h=start;
  for(let j=1;j<=count;j++){
   const y=land.height(x+j*dx,z+j*dz);
   if(!can(h,y,step))break;
   if(j===count)return;
   h=y;
  }
 }
 return [x,z];
}

export function travelClock(sim,record){
 return Math.max(0,sim.time-record.awaySince,(sim.bioHours-(record.awayHour??record.hour))/.08);
}

function draws(sim,key,a,index){
 const name=key+'/'+idOf(a);
 let seed=sim.seed^Math.imul(index+1,0x45d9f3b)^Math.floor(Math.max(sim.time,sim.bioHours/.08)/30);
 for(let i=0;i<name.length;i++)seed=Math.imul(seed^name.charCodeAt(i),16777619);
 return randomSequence(seed);
}

function drawOpen(land,a,mode,level,speed,random){
 // The regenerated slot encodes a feeding lane, wrack strip, refuge or
 // meadow. Spread around that site, preserving the habitat and shore band.
 const bx=a.basinX??a.x,bz=a.basinZ??a.z;
 const bed=land.height(bx,bz),can=passage(a,mode,level);
 const range=Math.min(3.2,Math.max(.055,bodyLength(a)*2.4,speed*3));
 for(let n=0;n<6;n++){
  const r=range*Math.sqrt(random()),theta=random()*2*Math.PI;
  const u=r*Math.cos(theta),v=.34*r*Math.sin(theta);
  const x=bx+u*ALONG_DIR_X+v*INLAND_DIR_X,z=bz+u*ALONG_DIR_Z+v*INLAND_DIR_Z;
  const h=land.height(x,z);
  if(blocked(barriers(land),bx,a.y,bz,x,a.y+h-bed,z,bodyClearance(a)))continue;
  if(mode==='air'&&a.airborne)return [x,z];
  if(can(bed,h,r)&&Math.abs(bed-h)<.04+.24*r&&
     (a.basinX==null||connected(land,bx,bz,x,z,can)))return [x,z];
 }
 return [bx,bz];
}

function settled(a){
 return a.sessile||a.hidden>0||a.natalSite||a.dependent||a.stem||a.onPerch||a.underTimber||
  a.state==='incubating'||a.state==='burrowed'||a.state==='consumed'||a.state==='dried';
}

// Called after creating the normal body, including its nursery, school or
// burrow. A travel sample must never relocate the habitat itself.
// Travel keeps physiological state and learned vigilance, never a frozen
// evasion vector from a pursuer that may no longer be present.
export function restoreReserve(a,stamina,elapsed=0){
 if(stamina==null)return;
 a.stamina=muscleReserve(stamina,elapsed,.9);
 a.fatigue=1-a.stamina;
}

export function placeReturn(sim,key,a,index,seconds,pocket,level,land=sim.land){
 restoreReserve(a,a.stamina,seconds);
 if(a.handMemory?.until<=sim.time)a.handMemory=undefined;
 if(!pocket&&settled(a))return;
 // For an open flight lane the survey already supplies the phase and
 // extent. Use the current time and reserves instead of a random offset.
 if(!pocket&&a.patrol&&fishers[a.guild])return startFisher(a,land,level,sim.time);
 const mode=travelMode(a),id=idOf(a),random=draws(sim,key,a,index);
 const speed=travelSpeed(a,mode);
 const oldBed=land.height(a.x,a.z),lift=a.y-oldBed;
 const can=passage(a,mode,level);
 const [x,z,altitude]=pocket?.length===3?followRoute(land,pocket,speed,seconds,random,mode,can,bodyClearance(a),level):
  pocket?sampleReachable(land,pocket,speed,seconds,random,can):
  drawOpen(land,a,mode,level,speed,random);
 const bed=altitude==null?land.height(x,z):floorBelow(land,x,z,altitude),depth=Math.max(0,level-bed);
 const clearance=.5*dimensions(a).h;
 let y=bed+lift;
 if(mode==='swim'&&depth>0){
  const fraction=Math.max(.16,Math.min(.83,lift/Math.max(.001,level-oldBed)));
  y=bed+Math.min(depth,Math.max(clearance,Math.min(depth-clearance,depth*fraction)));
 }else if(mode==='bottom')y=bed+Math.max(0,Math.min(depth,lift));
 else if(mode==='drift')y=bed+(depth<=a.size*.19?.079*a.size:id==='portuguese-man-o-war'?depth+.045*a.size:.62*depth);
 else if(!a.airborne&&a.len!=null)y=bed+Math.max(0,lift);
 if(altitude!=null)y=altitude;
 Object.assign(a,{x,y,z,yaw:random()*Math.PI*2});
 if(a.len!=null)a.bedY=bed;
 else a.bed=bed;
 // A new location needs new plant points, even when the initial pose
 // was built on the same patch of beach.
 if(a.jet||articulatedStride(a)||a.axial||a.crabRig||a.bipedRig?.motion)sim._initAgentRig(a,land);
 if(a.swimFromX!=null)Object.assign(a,{swimFromX:x,swimFromY:y,swimFromZ:z});
 if(pocket){
  // Prevent a school or scripted patrol from pulling a confined animal
  // straight through the barrier on its first active decision.
  a.confined=true;
 }
}

// Active saves keep moving joints, never the terrain caches or fixed
// limb dimensions. An unloaded patch discards these with the rest of the pose.
const legKeys=['hipX','hipY','hipZ','kneeX','kneeY','kneeZ','footX','footY','footZ',
 'startX','startY','startZ','targetX','targetY','targetZ','inSwing','swingT','swingDur','swingLift','touchdownTime'];
const clawKeys=['shX','shY','shZ','elX','elY','elZ','tipX','tipY','tipZ','waveAngle','open'];
const saveLimbs=(limbs,keys)=>limbs.map(limb=>keys.map(k=>limb[k]));
function restoreLimbs(limbs,keys,saved){
 for(let i=0;i<limbs.length;i++)for(let j=0;j<keys.length;j++){
  if(saved[i][j]!=null)limbs[i][keys[j]]=saved[i][j];
 }
}

export function restoreCheckpointPose(sim,a,pose){
 if(pose.recoil){sim.hasRecoil=true;pose={...pose,recoil:{...pose.recoil}};}
 else delete a.recoil;
 if(pose.fishSpine){
  const saved=structuredClone(pose);
  for(const key of ['shape','offsets']){
   const values=saved.fishSpine[key];
   if(values)saved.fishSpine[key]=new Float64Array(values);
  }
  return Object.assign(a,saved);
 }
 if(pose.mantle||pose.bell)return Object.assign(a,structuredClone(pose));
 if(a.clubbed||a.stride?.biped||pose.stride?.biped){
  Object.assign(a,structuredClone(pose));
  if(a.clubbed?!pose.stride?.walker:!pose.stride?.biped)sim._initAgentRig(a,sim.land);
  return a;
 }
 if(a.bipedRig?.motion){
  Object.assign(a,structuredClone(pose));
  if(!pose.bipedRig)sim._initAgentRig(a,sim.land);
  return a;
 }
 if(a.arrow)return Object.assign(a,structuredClone(pose));
 if(a.worm){
  // The live muscle solver and shelter planner mutate their state in
  // place. A replay must never advance the saved joint or route arrays.
  Object.assign(a,structuredClone(pose));
  if(!pose.spine?.body)sim._initAgentRig(a,sim.land);
  return a;
 }
 if(!a.crabRig)return Object.assign(a,pose);
 const {stance,...body}=pose;
 Object.assign(a,body);
 const rig=a.crabRig;
 if(!stance||stance.legs.length!==rig.legs.length||stance.claws.length!==rig.claws.length){
  // Older saves contain only the torso. Seat limbs at the restored
  // position and heading, not at the original survey location.
  sim._initAgentRig(a,sim.land);
  return a;
 }
 const {legs,claws,...motion}=stance;
 Object.assign(rig,motion);
 restoreLimbs(rig.legs,legKeys,legs);
 restoreLimbs(rig.claws,clawKeys,claws);
 return a;
}

export function checkpointPose(a){
 const {x,y,z,bedY,yaw,airborne,vx,vy,vz,confined}=a;
 const pose={x,y,z,bedY,yaw,airborne,vx,vy,vz,confined};
 if(a.arrow){
  const {arrow,pitch,phase,speed,gait,bedCanopy,state,stateLabel,fear,attention,gazeYaw,gazePitch,gazeWeight}=a;
  Object.assign(pose,structuredClone({arrow,pitch,phase,speed,gait,bedCanopy,state,stateLabel,fear,attention,gazeYaw,gazePitch,gazeWeight}));
 }
 if(a.recoil)pose.recoil={...a.recoil};
 if(a.speciesId==='baitfish'){
  // Pitch determines the displaced volume. Restore the turn and the
  // alarm that caused it, even when the fish is between strokes in air.
  const {fishSpine,speed,pitch,roll,yawVel,yawRate,smoothYawRate,phase,cStartTimer,cStartDir,
   lastFastStart,lastStartRelayed,fishAlarmAt,panicTimer,escapeX,escapeY,escapeZ,
   attention,gazeYaw,gazePitch,gazeWeight,state,stateLabel,fear,stamina,fatigue}=a;
  Object.assign(pose,structuredClone({fishSpine,speed,pitch,roll,yawVel,yawRate,smoothYawRate,phase,cStartTimer,cStartDir,
   lastFastStart,lastStartRelayed,fishAlarmAt,panicTimer,escapeX,escapeY,escapeZ,
   attention,gazeYaw,gazePitch,gazeWeight,state,stateLabel,fear,stamina,fatigue}));
  for(const key of ['shape','offsets'])if(fishSpine?.[key])pose.fishSpine[key]=Array.from(fishSpine[key]);
 }
 if(a.mantle){
  const {mantle,gait,grounded,ashore,footPace,swimY,speed,state,stateLabel,attention,gazeYaw,gazePitch,gazeWeight,
   outward,inward,tripAt,turnBack,shoreUntil,fleeUntil,fleeHeading,fear,alertStage}=a;
  Object.assign(pose,structuredClone({mantle,gait,grounded,ashore,footPace,swimY,speed,state,stateLabel,attention,gazeYaw,gazePitch,gazeWeight,
   outward,inward,tripAt,turnBack,shoreUntil,fleeUntil,fleeHeading,fear,alertStage}));
 }
 if(a.bipedRig?.motion){
  if(a.patrol){
   const {patrol,homeX,homeZ,state,stateLabel,feedTimer,digestUntil,captures}=a;
   Object.assign(pose,structuredClone({patrol,homeX,homeZ,state,stateLabel,feedTimer,digestUntil,captures}));
  }
  if(a.bankX!=null){
   const {strikeY,bankX,bankZ,flatSite,roostSite,surveyLevel,surveyAt}=a;
   Object.assign(pose,{strikeY,bankX,bankZ,flatSite,roostSite,surveyLevel,surveyAt});
  }
  const {bipedRig,phase,attention,gazeYaw,gazePitch,gazeWeight,headYaw,pitch,roll,speed,bed}=a;
  Object.assign(pose,structuredClone({bipedRig,phase,attention,gazeYaw,gazePitch,gazeWeight,headYaw,pitch,roll,speed,bed}));
 }
 if(a.crabRig){
  const {legs,claws,gaitClock,comHeave,pelagicSwim,supportCount}=a.crabRig;
  if(a.hermit){
   const {attention,gazeYaw,gazePitch,gazeWeight,yawVel,yawRate,smoothYawRate,retracted,fear,state,stateLabel}=a;
   Object.assign(pose,structuredClone({attention,gazeYaw,gazePitch,gazeWeight,yawVel,yawRate,smoothYawRate,retracted,fear,state,stateLabel}));
  }
  if(a.forageStem)Object.assign(pose,{climbAngle:a.climbAngle,gazePitch:a.gazePitch});
  if(a.guild==='fiddlerCrabs'){
   const {displayPhase,waveTimer,alertStage,alertTimer,fear,state,stateLabel,burrowDepth,attention,gazeYaw,gazeWeight}=a;
   Object.assign(pose,{displayPhase,waveTimer,alertStage,alertTimer,fear,state,stateLabel,burrowDepth,attention,gazeYaw,gazeWeight});
  }
  const {pitch,roll,phase,speed}=a;
  Object.assign(pose,{pitch,roll,phase,speed,stance:{gaitClock,comHeave,pelagicSwim,supportCount,
   legs:saveLimbs(legs,legKeys),claws:saveLimbs(claws,clawKeys)}});
 }
 if(a.axial)Object.assign(pose,structuredClone({spine:a.spine,phase:a.phase,attention:a.attention,
   gazeYaw:a.gazeYaw,gazePitch:a.gazePitch,gazeWeight:a.gazeWeight,bed:a.bed}));
 if(a.jet){
  const {bell,phase,attention,gazeYaw,gazePitch,gazeWeight,releaseAlarm}=a;
  Object.assign(pose,structuredClone({bell,phase,attention,gazeYaw,gazePitch,gazeWeight,releaseAlarm}));
 }
 if(a.decomposer){
  const {nightGrowth,visibility,emerged,stoop,state,stateLabel,activity,roam,mealMass}=a;
  Object.assign(pose,{nightGrowth,visibility,emerged,stoop,state,stateLabel,activity,roam,mealMass});
 }
 if(a.vault){
  const {vault,extension,grip,state,stateLabel,bed,homeAlong,homeX,homeZ,digestUntil,captures}=a;
  Object.assign(pose,{vault:{...vault},extension,grip,state,stateLabel,bed,homeAlong,homeX,homeZ,digestUntil,captures});
 }
 if(articulatedStride(a)){
  const {stride,phase,attention,gazeYaw,gazePitch,gazeWeight,speed}=a;
  Object.assign(pose,structuredClone({stride,phase,attention,gazeYaw,gazePitch,gazeWeight,speed}));
 }
 if(a.clubbed){
  const {gait,state,stateLabel,bed,fear,alertStage,fleeUntil,fleeHeading,homeX,homeZ,feedTimer,lastMeal,vergence}=a;
  Object.assign(pose,{gait,state,stateLabel,bed,fear,alertStage,fleeUntil,fleeHeading,homeX,homeZ,feedTimer,lastMeal,vergence});
 }
 if(a.stride?.biped){
  const {gait,state,stateLabel,fear,alertStage,fleeUntil,fleeHeading,jumping,onPerch,nextPerch,restYaw,
   retracted,shellRoll,footExtension,hopHeight,burstTime,probe,gatherAfter,gatherUntil,fetchIndex,dropX,dropZ,haulId}=a;
  Object.assign(pose,structuredClone({gait,state,stateLabel,fear,alertStage,fleeUntil,fleeHeading,jumping,onPerch,nextPerch,restYaw,
   retracted,shellRoll,footExtension,hopHeight,burstTime,probe,gatherAfter,gatherUntil,fetchIndex,dropX,dropZ,haulId}));
 }
 if(a.releaseAlarm){
  const {escapeX,escapeZ,alertStage,fear,alertTimer,panicTimer,state,stateLabel}=a;
  Object.assign(pose,{releaseAlarm:{...a.releaseAlarm},escapeX,escapeZ,alertStage,fear,alertTimer,panicTimer,state,stateLabel});
 }
 if(a.refuge?.gap!=null||a.coverGoal||a.coverRun){
  const {refuge,coverGoal,coverRun,seekingAfter,homeX,homeZ,state,stateLabel}=a;
  Object.assign(pose,{refuge,coverGoal,coverRun,seekingAfter,homeX,homeZ,state,stateLabel,onPerch:false,underTimber:false});
 }
 return pose;
}

function compactSite(a,land,level,group){
 // Retain surface contacts and perched feet across a sector boundary.
 if(visitorGroups.includes(group))return {kind:a.kind,id:a.id,approach:a,
  pocket:a.confined?[a.x,a.z,a.y]:undefined};
 // Retain the habitat origin and encounter history, including spent visits,
 // vacancies, handling and food. Discard the moving body and its path.
 const {x,y,z,bed,surface,datum,vx,vy,vz,recoil,yaw,stepX,stepY,stepZ,offsetX,offsetZ,
  seekX,seekZ,releaseAlarm,escapeTime,escapeX,escapeZ,threatX,threatZ,attention,
  confined,refuge,coverGoal,coverRun,seekingAfter,spine,stride,tuft,scan,...site}=a;
 if(site.fishSpine?.driven)delete site.fishSpine;
 if(site.buzz){delete site.buzz;delete site.blossom;}
 if(stride?.hopper)site.hop=site.travel=0;
 // The distance still to walk between feeding grounds and refuge
 // needs an origin, even on an open beach. Discard pose and heading.
 if(a.kind==='raccoon')site.rangeOrigin=[x,z];
 if(releaseAlarm){site.alarm=site.hop=site.fear=site.alertStage=site.alertTimer=site.panicTimer=0;delete site.stateLabel;}
 const pocket=travelPocket(a,land,level);
 if(pocket)site.pocket=pocket;
 // A flying insect with planted contacts keeps its approach, perch and
 // last probe across short absences. A closed pocket still uses its own
 // reachable-route survey.
 else if(a.buzz?.feet)site.approach={x,y,z,bed,vx,vy,vz,yaw,attention,releaseAlarm,buzz:a.buzz};
 return site;
}

export function archiveSites(saved,land,level,time){
 if(saved.awaySince!=null)return;
 saved.awaySince=time;
 for(const group of groups)if(saved[group]){
  saved[group]=saved[group].map(a=>compactSite(a,land,level,group));
  if(saved[group].some(a=>a.pocket))saved.confined=true;
 }
}

export function returnSites(sim,land,key,saved,group,level,seed,advanceRange){
 const sites=saved?.[group];
 if(!sites)return seed?.();
 // A fresh daily survey replaces expired encounters. Keep a confined
 // resident in its own slot, and never refresh an ongoing squid visit.
 const expired=seed&&sim.bioHours-saved.hour>=24;
 if(saved.awaySince==null)return expired?seed():sites;
 const fresh=expired?seed():null;
 const seconds=travelClock(sim,saved);
 return (fresh??sites).map((slot,i)=>{
  const old=sites[i];
  const stay=old?.pocket&&idOf(old)===idOf(slot);
  const {pocket,approach,...a}=stay?old:slot;
  if(visitorGroups.includes(group)){
   const resident=structuredClone(approach??slot);
   if(resident.bipedRig||resident.arrow||resident.fishSpine)resident.elapsedVisit=seconds;
   if(resident.frog&&seconds)resident.elapsedHunt=seconds;
   if(resident.skate||resident.oars)resident.elapsedSurface=seconds;
   if(resident.buzz&&seconds)resident.elapsedFlight=seconds;
   if(resident.stride)resident.elapsedScrub=seconds;
   return resident;
  }
  if(approach){
   // Advance an independent copy. A saved approach can be read again.
   Object.assign(a,structuredClone(approach),{elapsedFlight:seconds});
   if(a.handMemory?.until<=sim.time)delete a.handMemory;
   return a;
  }
  const id=idOf(a),rate=id==='cownose-ray'?.047:id==='spanish-mackerel'?.085:id==='brief-squid'?.041:0;
  if(advanceRange&&a.rangeOrigin){
   const [x,z]=a.rangeOrigin;
   Object.assign(a,{x,z,yaw:Math.atan2(a.homeZ-z,a.homeX-x),vy:0,vx:0,vz:0});
   delete a.rangeOrigin;
   a.y=land.height(a.x,a.z)+a.perch;
   advanceRange(a,land,seconds,!!pocket);
   if(!pocket)return a;
  }
  let x=a.homeX,z=a.homeZ;
  const search=id==='bluefish'?bluefishLane:id==='spot'?spotLane:id==='gulf-menhaden'?menhadenLane:id==='striped-mullet'?mulletLane:id==='atlantic-croaker'?croakerLane:null;
  if(search){
   const pace=search===bluefishLane?bluefishPace:search===spotLane?spotPace:search===menhadenLane?menhadenPace:search===mulletLane?mulletPace:croakerPace;
   // A new bluefish passage was already sampled at the present age.
   if(!fresh||search!==bluefishLane||stay)a.route=(a.route+seconds*pace)%(2*Math.PI);
   const lane=search(a,search===bluefishLane?bluefishLeadIn:2);
   if(level-land.height(lane.x,lane.z)>3*a.size){
    x=lane.x;z=lane.z;
   }
  }else if(rate){
   if(id==='cownose-ray')a.rank??=a.route/(2*Math.PI);
   a.route=(a.route+seconds*rate)%(2*Math.PI);
   const u=(id==='brief-squid'?4.6:16)*Math.sin(a.route);
   const v=(id==='brief-squid'?1.2:id==='cownose-ray'?7:3)*Math.cos(a.route);
   x+=u*ALONG_DIR_X+v*INLAND_DIR_X;z+=u*ALONG_DIR_Z+v*INLAND_DIR_Z;
  }
  const bed=land.height(x,z);
  const lift=a.kind?(a.kind==='bees'?a.height??.14:a.perch||(a.kind==='sand-field-cricket'?.007:a.kind==='seaside-grasshopper'?.008:a.kind==='american-bird-grasshopper'?.225*dimensions(a).l:0)):
   search===menhadenLane||search===bluefishLane?Math.max(.35*a.size,level-bed-3*a.size):search?Math.min((level-bed)*.5,a.size*1.35):.53*Math.max(0,level-bed);
  Object.assign(a,{x,z,bed,y:bed+lift,yaw:0,vx:0,vy:0,vz:0,surface:level,datum:level});
  // Schoolmates already have individual offsets in their home lanes.
  // Independent dispersal here would erase the school on every visit.
  if(search===bluefishLane&&!pocket){
   restoreReserve(a,a.stamina,seconds);
   if(a.handMemory?.until<=sim.time)a.handMemory=undefined;
   const {vx,vz}=search(a,bluefishLeadIn);
   Object.assign(a,{vx,vz,yaw:Math.atan2(vz,vx)});
  }else placeReturn(sim,key,a,i,seconds,pocket,level,land);
  if(id==='cownose-ray'){
   a.offsetX=a.x-x;a.offsetZ=a.z-z;
  }
  return a;
 });
}

// Scripted migration, retreat and schooling can propose a location on the
// opposite side of a wall. Sweep active steps too, including vertical takeoff through a roof.
export function checkReturnStep(a,x,y,z,land,level,time,shellField){
 // Axial bodies already sweep all links, including a restrained middle.
 // Reversing just their head here would separate it from the solved body.
 if(a.carried||a.alive===false||a.spine?.body)return;
 const field=barriers(land);
 const alarm=a.releaseAlarm;
 // A foot-level origin lies on the supporting solid. Sweep the torso.
 const lift=a.stride?.feet&&!articulatedStride(a) ? .020 : 0;
 const hit=field&&blocked(field,x,y+lift,z,a.x,a.y+lift,a.z,bodyClearance(a),!!alarm)||
  shellField&&blocked(shellField,x,y+lift,z,a.x,a.y+lift,a.z,bodyClearance(a),true);
 if(!hit&&!a.confined)return;
 const mode=travelMode(a);
 if(hit||mode!=='air'&&(x!==a.x||z!==a.z)&&!connected(land,x,z,a.x,a.z,passage(a,mode,level),y,mode)){
  if(idOf(a)==='cownose-ray'){
   a.offsetX=(a.offsetX??0)+x-a.x;a.offsetZ=(a.offsetZ??0)+z-a.z;
  }
  const bed=floorBelow(land,x,z,y);
  const back=x===a.x&&z===a.z?undefined:Math.atan2(z-a.z,x-a.x);
  if(a.jet)carryBell(a,x,Math.max(y,bed),z);
  if(dorsalRig(a)&&back!=null){a.bearing=back;a.stateTimer=.5;}
  Object.assign(a,{x,y:Math.max(y,bed),z,vx:0,vy:0,vz:0,yaw:a.jet||a.arrow||dorsalRig(a)||a.buzz||a.skate||a.oars||a.frog||a.stride?.feet||a.bipedRig?.motion?a.yaw:a.yaw+Math.PI});
  if(articulatedStride(a))rebaseStride(a,false);
  if(a.bipedRig?.motion)rebaseBird(a);
  if(alarm&&back!=null){
   // Native gaits may discover a collision after their proposed step.
   // Turn back along that step. A roof alone needn't change the bearing.
   a.escapeX=alarm.x=Math.cos(back);
   a.escapeZ=alarm.z=Math.sin(back);
  }
  if(a.len!=null)a.bedY=bed;
  else a.bed=bed;
 }
 if(a.confined&&time>=(a.nextExitCheck??0)){
  a.nextExitCheck=time+2+(a.rank??.25);
  if(!travelPocket(a,land,level))delete a.confined;
 }
}

export function rememberConfined(sector,field,held=[]){
 for(const group of groups)for(const a of sector[group]??[]){
  if(a.carried||!a.confined&&!field)continue;
  held.push(a,a.x,a.y,a.z);
 }
 return held;
}
