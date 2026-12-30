import {ecologyHoursPerSecond} from './coastal-origins.js';
import {randomSequence} from './family.js';
import {createBipedRig} from './coastal-kinematics.js';
import {beginBird,finishBird,initBird} from './shorebird-motion.js';
import {billLandmarks} from './beach-birds.js';
import {notice,advanceGaze,visibleTarget} from './animal-attention.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {advanceAlarm,exert,power,respondToCue,observeDanger} from './wildlife-defence.js';
import {gulfSector,surveySite,visitDue} from './wildlife-presence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {dabblingSupply,siftLarvae,tealSeason} from './swale-emergence.js';
import {levelAt} from './swale-surface.js';

const {sin,cos,max,min,hypot,atan2,PI,abs}=Math;
const sat=x=>min(1,max(0,x));
const dayOf=ctx=>ctx.land.climate?.dayOfYear??ctx.ecology?.season?.day??155;
const shallow=(depth,L)=>sat((depth-.013)/.045)*sat((.36*L-depth)/(.12*L));

// Survey one pond margin per stretch. Two independently moving birds can
// arrive on the same passage. The wet contour moves over the bed between
// arrivals, so the survey stores the basin, never a fixed landing point.
export function tealSites(basins,key,rng){
 if(!basins.length)return [];
 const {x,z}=basins[Math.floor(rng()*basins.length)];
 const interval=.83+.39*rng(),offset=rng(),seed=rng()*4294967296>>>0;
 return [0,1].map(i=>surveySite({kind:'blue-winged-teal',commonName:'Blue-winged teal',
  scientific:'Spatula discors',site:key+'/teal/'+i,homeX:x,homeZ:z,offset,interval,seed,forage:{i,key}}));
}

function margin(p,ctx,rng,L){
 const {land}=ctx;
 let best=0,edge;
 const start=2*PI*rng();
 for(let j=0;j<8;j++){
  const angle=start+j*PI*.25,dx=cos(angle),dz=sin(angle);
  for(let r=0;r<=14;r+=.54){
   const x=p.homeX+r*dx,z=p.homeZ+r*dz;
   if(gulfSector({x,z})!==p.forage.key)break;
   const bed=land.height(x,z),surface=levelAt(ctx,x,z);
   const wet=shallow(surface-bed,L);
   if(wet<=best)continue;
   const env=land.environment(x,z,bed);
   const score=wet*sat((.59-env.salinity)/.37)*sat((.32-env.slope)/.16);
   if(score>best){best=score;edge={x,z,bed,surface,angle,score};}
   if(best>.99)return edge;
  }
 }
 return edge;
}

function arrival(slot,ctx,cycle){
 const p=surveySite(slot),rng=randomSequence(p.seed^Math.imul(cycle,0x9e3779b1));
 const day=dayOf(ctx),a={...p,cycle,id:p.site+'/'+cycle,x:p.homeX,z:p.homeZ,y:ctx.land.height(p.homeX,p.homeZ)};
 const chance=tealSeason(day)*dabblingSupply(ctx.ecology,p.forage.key);
 const rank=rng();
 if(rank>=chance)return a;
 const edge=margin(p,ctx,rng,.39);
 if(!edge||rank>=chance*edge.score)return a;
 const i=p.forage.i;
 if(i&&rng()>.58)return a;
 const phi=edge.angle+i*PI/2,sep=i*.84;
 const x=edge.x+sep*cos(phi),z=edge.z+sep*sin(phi);
 const bed=ctx.land.height(x,z),surface=levelAt(ctx,x,z);
 if(!shallow(surface-bed,.39)||gulfSector({x,z})!==p.forage.key)return a;
 const draw=randomSequence(p.seed^Math.imul(cycle,0x85ebca6b)^Math.imul(i+1,0x517cc1b7));
 const len=.354+.051*draw(),sex=draw()<.52?'M':'F';
 const height=.275*len;
 Object.assign(a,{x,z,bed,bedY:bed,y:max(surface+.038*len,bed+.146*len+.38*height),surface,
  speciesId:p.kind,present:true,adult:true,lifeStage:'adult',alive:true,emerged:true,visibility:1,sex,
  drake:sex==='M'&&(day<132||day>313),tint:draw(),len,size:len,width:.312*len,height,
  wingSpan:1.61*len,stamina:1,phase:2*PI*draw(),yaw:edge.angle+PI*.5+.6*(draw()-.5),
  patchX:x,patchZ:z,headYaw:0,state:'searching',cadence:2.1+draw(),foodSector:p.forage.key});
 createBipedRig(a,ctx.land);
 initBird(a);
 return a;
}

// Feeding is limited by the reach of the lowered bill and actual water
// over the bed. Flying over a pond or probing dry sediment yields nothing.
export function filterAtBill(a,ctx){
 if(a.airborne||a.carried||a.bipedRig.neckPitch<.55)return 0;
 const {tip,radius}=billLandmarks(a);
 const bed=ctx.land.height(tip.x,tip.z),level=levelAt(ctx,tip.x,tip.z);
 if(tip.y>=level||level<=bed||abs(tip.y-bed)>radius*2)return 0;
 return siftLarvae(ctx.ecology,gulfSector(tip),dayOf(ctx));
}

function move(a,dt,ctx,history){
 const {time,land,stimuli}=ctx,L=a.len*(a.sizeScale??1);
 a.surface=levelAt(ctx,a.x,a.z);
 if(a.handMemory&&stimuli)watchHandler(a,stimuli,a.surface);
 const actor=stimuli?.player;
 if(actor){
  const target={x:actor.x,y:max(actor.y-1.62,min(actor.y,a.y)),z:actor.z};
  const risk=1-hypot(target.x-a.x,target.y-a.y,target.z-a.z)/(9*L);
  if(risk>0&&visibleTarget(land,a,target))observeDanger(a,'player','player',target,risk,time);
 }
 respondToCue(a,a.attention,time);
 const speed=power(a),alarm=a.releaseAlarm,phase=time*a.cadence+a.phase;
 const order={heading:a.yaw,speed:0,flight:false,headYaw:.38*sin(phase*.73)};
 const dx=a.patchX-a.x,dz=a.patchZ-a.z,d=hypot(dx,dz);
 const above=a.y-max(a.surface,land.height(a.x,a.z));
 if(alarm){
  Object.assign(order,{heading:atan2(alarm.z,alarm.x),flight:true,speed:alarm.speed*speed,vy:min(2,1.6-above)*speed});
  a.state='flushing';
 }else if(d>8*L||a.airborne&&d>4*L){
  Object.assign(order,{heading:atan2(dz,dx),flight:true,speed:min(d,2.5)*speed,vy:min(1.2,.76-above)});
  a.state='returning';
 }else{
  // Compare shallow bottom within a short sweep of the head. Back
  // away from the bank or turn across the slope if the bill falls dry.
  let best=-Infinity;
  for(const delta of [0,-.51,.51,-1.14,1.14]){
   const angle=a.yaw+delta,x=a.x+.55*L*cos(angle),z=a.z+.55*L*sin(angle);
   const bed=land.height(x,z),depth=levelAt(ctx,x,z)-bed;
   const score=shallow(depth,L)-.31*hypot(a.patchX-x,a.patchZ-z)/L-.06*abs(delta);
   if(score<=best)continue;
   best=score;order.heading=angle;
  }
  const tip=billLandmarks(a,.78).tip;
  const bed=land.height(tip.x,tip.z);
  a.foodSector=gulfSector(tip);
  const wet=shallow(levelAt(ctx,tip.x,tip.z)-bed,L);
  order.probing=!!(wet&&sin(phase)>.08&&dabblingSupply(ctx.ecology,a.foodSector)>0&&above<.24*L);
  if(order.probing){
   notice(a,'sediment','food',tip.x,bed,tip.z,.71,time,.32);
   order.headYaw=0;
  }
  order.speed=L*speed*(order.probing?.085:.62);
  a.state=order.probing?'dabbling':a.airborne?'landing':'searching';
 }
 advanceGaze(a,dt,time);
 beginBird(a);
 if(order.flight){
  order.vx=order.speed*cos(order.heading);
  order.vz=order.speed*sin(order.heading);
 }
 a.bipedRig.intent.order=order;
 finishBird(a,dt,ctx);
 if(alarm)advanceAlarm(a,dt);
 else exert(a,a.bipedRig.motion.effort+.19*abs(order.speed)/L,dt);
 if(order.probing&&!history){
  const meal=filterAtBill(a,ctx);
  if(meal)a.intake=(a.intake??0)+meal;
 }
}

export function stepTeal(sites,dt,field){
 const ctx={...field,waterHeightAtFn:(_sea,_land,x,z)=>levelAt(field,x,z)};
 for(let i=0;i<sites.length;i++){
  let a=sites[i];
  if(a.carried)continue;
  const due=visitDue(a,ctx);
  if(due){
   if(a.transferred){sites.splice(i--,1);continue;}
   a=sites[i]=arrival(a,ctx,due.cycle);
  }
  if(!a.present||a.alive===false)continue;
  const past=due?due.age/ecologyHoursPerSecond:a.elapsedVisit;
  delete a.elapsedVisit;
  if(past>0){
   // Reconstruct the staggered visit at the current sheltered tide.
   // Regional consumption already covers this interval.
   const still={...ctx,stimuli:null,physics:null,exchange:null};
   const duration=min(a.interval/ecologyHoursPerSecond,past);
   // The partial arrival tick comes first. Rescaling all later
   // ticks with the age changes the phase of the planted-foot solver.
   const n=Math.ceil(duration*24);
   for(let j=n-1;j>=0;j--){
    const h=j===n-1?duration-j/24:1/24;
    const {x,y,z}=a;
    still.time=ctx.time-j/24;
    move(a,h,still,true);
    checkReturnStep(a,x,y,z,ctx.land,a.surface,still.time);
   }
  }else if(!due&&dt>0)move(a,dt,ctx,false);
 }
}
