import {raccoonHead} from './raccoon-form.js';
import {eyeSocket,eyeOffset} from './sketch-fauna/eyed-crab.js';
import {skipperPose,worldPoint} from './sketch-fauna/posture.js';
import {billLandmarks} from './beach-birds.js';
import {posture} from './night-life/anatomy.js';
import {reptileHead} from './reptile-anatomy.js';
import {barriers,blocked} from './wildlife-barriers.js';

// A solid partition cuts off a sighting. Sound and substrate motion
// are sampled separately and can still provide evidence of danger.
export function obscured(land,a,x,y,z){
 return !!land&&blocked(barriers(land),a.x,a.y,a.z,x,y??a.y,z,.001);
}

// Ranges and retention times are behavioral tuning in world metres and seconds.
// One short-lived focus per animal. Goal memory survives changes of focus.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x));
const profiles=new Map();
function register(names,medium,range,alarmRange,retention){
 for(const name of names.split(' '))profiles.set(name,{medium,range,alarmRange,retention});
}
register('violet-lookout hobbleshell','shore',7,2.25,2.8);
register('giltjaw','water',9,2,2);
register('mourning-bell','water',3.5,.55,1.4);
register('pearl-rake','water',1.6,.3,1);
register('checker-curl blue-veilfin','water',3.8,1.05,1.6);
register('wedge belfry crook hollow-cheek','shore',14,3,2);
register('shroud-worm black-worm coal-grub forktail cowl-slug','shore',1.7,.45,1);
register('petal-mite pink-thread milk-star mudbean','shore',1.3,.46,.82);
register('laughing-gull royal-tern least-tern black-skimmer sanderling willet semipalmated-plover ruddy-turnstone great-blue-heron blue-winged-teal lesser-scaup redhead northern-mockingbird yellow-rumped-warbler','air',10,2.7,2.4);
register('raccoon','air',10,3,2);
register('green-treefrog green-anole racerunner dragonlet tiger-beetle','air',3.2,1.0,1.0);
register('ghost-crab fiddler-crab gulf-marsh-fiddler purple-marsh-crab marsh-tree-crab eyed-crab hermit-crab bead-hermit bay-hermit-crab','shore',2.8,.85,1.2);
register('kelp-fly shore-fly sand-gnat beach-hopper','air',.85,.35,.45);
register('planehead-filefish pinfish baitfish killifish pompano red-drum spotted-seatrout southern-flounder','water',2.4,.85,1.3);
register('bonnethead-shark atlantic-stingray cownose-ray spanish-mackerel bluefish gulf-flounder atlantic-croaker spot striped-mullet gulf-menhaden scaled-sardine','water',3.6,1.4,1.7);
register('sargassum-crab blue-crab speckled-crab grass-shrimp arrow-shrimp pink-shrimp bay-scallop','water',1.2,.55,.8);
register('backswimmer diving-beetle giant-water-bug','water',.52,.26,.85);
register('naked-goby','water',.52,.21,1.1);
register('flatback-mud-crab marsh-mud-crab double-crab','water',.24,.11,.84);
register('green-porcelain-crab','water',.18,.075,.65);
register('coffee-bean-snail saltmarsh-isopod','substrate',.16,.073,.54);
register('mole-crab coquina-clam marsh-periwinkle','substrate',.65,.36,.7);
// Extra coastal residents have their own routine player logic. Share the
// sensory checks below while they are wary after a hand encounter.
const handlingProfiles=new Map([
 ['snowy-plover',profiles.get('sanderling')],['wilsons-plover',profiles.get('sanderling')],['american-oystercatcher',profiles.get('sanderling')],
 ['brief-squid',profiles.get('pompano')],
 ['diamondback-terrapin',{medium:'shore',range:5,alarmRange:1.8,retention:2}],
 ['mice',{medium:'air',range:6,alarmRange:2.8,retention:1}],
 ['snakes',{medium:'air',range:6,alarmRange:2.8,retention:1}],
 ...['bees','sweat-bee','water-strider','eastern-pondhawk','american-sand-wasp','southeastern-blueberry-bee','mining-bee','common-buckeye','gulf-fritillary','saltmarsh-moth','wrack-springtail','carrion-beetle','wrack-isopod','rove-beetle','beach-earwig','beach-darkling-beetle','spiders','marsh-conehead','sand-field-cricket','seaside-grasshopper','american-bird-grasshopper'].map(k=>[k,{medium:'air',range:2,alarmRange:.7,retention:1}])
]);
export const attentionProfile=id=>profiles.get(id)??handlingProfiles.get(id);
// For a small seabed animal without a measured range, use a local
// disturbance footprint in body lengths, in the water around the animal.
export function senses(a){
 const known=attentionProfile(a.kind??a.speciesId);
 if(known||!a.bedAnimal)return known;
 const reach=Math.max(.04,Math.min(.45,5*a.len));
 return {medium:'water',range:reach*2,alarmRange:reach,retention:.6+reach};
}
export const vigilance=(a,time)=>a.handMemory?clamp((a.handMemory.until-time)/35,0,3):0;

export function notice(a,id,kind,x,y,z,score,time,retention=1){
 if(score<=.08||!Number.isFinite(x+y+z+time))return;
 const old=a.attention;
 if(old&&(old.id!==id||old.kind!==kind)&&time<old.until&&score<old.score*Math.max(0,(old.until-time)/old.duration)+.09)return;
 const f=old??(a.attention={});
 Object.assign(f,{id,kind,x,y,z,score,until:time+retention,duration:retention,risk:0});
}

export const observerInterest=(distance,range)=>.22+.56*(1-distance/range);
export const gazeGain=(a,dt)=>-Math.expm1(-(a.clubbed?13:7)*dt);
export const fixationWeight=score=>clamp(score*1.8,0,1);

export function advanceGaze(a,dt,time){
 const f=a.attention;
 if(!f)return;
 const eye=a.kind==='raccoon'?raccoonHead(a).root:a.clubbed?eyeSocket(a,0):a.subtidal&&(a.jet||a.stride?.night)?posture(a).head:a;
 const confidence=clamp((f.until-time)/f.duration*2,0,1)*fixationWeight(f.score);
 aimEyes(a,eye,f,confidence,dt,a);
 if(time>=f.until&&a.gazeWeight<.015){a.attention=null;a.gazeWeight=0;if(a.clubbed)a.vergence=0;}
}

// The same angular limits and response apply to an observed fixation in
// the world and to an isolated preview of what the eyes would do.
export function aimEyes(a,eye,f,confidence,dt,eyes){
 const dx=f.x-eye.x,dz=f.z-eye.z,dist=Math.hypot(dx,dz);
 const delta=wrap(Math.atan2(dz,dx)-(a.yaw||0));
 // Birds inspect a large nearby animal using a lateral eye. Feeding and landing
 // line up the bill with a point ahead instead.
 const aside=!a.clubbed&&!a.subtidal&&f.kind==='player'&&Math.abs(delta)>.42?Math.sign(delta)*.46:0;
 const gain=gazeGain(a,dt);
 const yawLimit=a.clubbed?1.02:1.40;
 eyes.gazeYaw=(eyes.gazeYaw||0)+gain*(clamp(delta-aside,-yawLimit,yawLimit)-(eyes.gazeYaw||0));
 eyes.gazePitch=(eyes.gazePitch||0)+gain*(clamp(Math.atan2(f.y-eye.y,Math.max(.04,dist)),-.62,a.clubbed?1.18:.68)-(eyes.gazePitch||0));
 eyes.gazeWeight=(eyes.gazeWeight||0)+gain*(confidence-(eyes.gazeWeight||0));
 if(a.clubbed){
  // Converge on a close object. Limit medial rotation and relax both
  // eyes gradually when the last visible position is forgotten.
  const offset=eyeOffset*a.len*a.sizeScale;
  const inward=Math.min(.32,Math.atan2(offset*Math.cos(eyes.gazeYaw),dist))*confidence;
  eyes.vergence=(eyes.vergence||0)+gain*(inward-(eyes.vergence||0));
 }
}

export function visibleTarget(land,eye,p,bed=land){
 if(obscured(land,eye,p.x,p.y,p.z))return false;
 if(bed?.height)for(const t of [.25,.5,.75]){
  if(bed.height(eye.x+(p.x-eye.x)*t,eye.z+(p.z-eye.z)*t)>eye.y+(p.y-eye.y)*t)return false;
 }
 return true;
}

// Apparent size and movement across the visual field attract a glance
// even when there is no danger. Only visible observations refresh memory.
export function watchNeighbors(a,eye,ctx){
 const {time,land}=ctx,{range,retention}=senses(a);
 let best,score=0;
 for(const bucket of ['silhouettes','smallSilhouettes']){
  const bodies=ctx.nearList?.(bucket,a);
  if(!bodies)continue;
  for(const p of bodies){
   if(p===a||p.alive===false||p.emerged===false||p.visibility<=.05||p.hidden>0||p.sessile)continue;
   const dx=p.x-eye.x,dz=p.z-eye.z;
   if(Math.abs(dx)>range||Math.abs(dz)>range)continue;
   const dy=p.y-eye.y,d=Math.hypot(dx,dy,dz);
   const size=Math.max(p.len||0,p.width||0,p.height||0)*(p.sizeScale??1);
   if(!(d<range&&size>.018*d))continue;
   const movement=Math.hypot((p.vx||0)-(a.vx||0),(p.vy||0)-(a.vy||0),(p.vz||0)-(a.vz||0));
   const interest=(1-d/range)*(.22+.46*size/(size+.24*d)+.22*Math.min(1,movement/(.1+d)));
   if(interest>score&&visibleTarget(land,eye,p)){best=p;score=interest;}
  }
 }
 if(best)notice(a,best.id,'animal',best.x,best.y,best.z,score,time,retention);
}

export function perceivePlayer(a,field,seaLevel){
 const p=field.player;
 if(!p)return 0;
 const wary=vigilance(a,field.time);
 const profile=wary||a.stride?.reptile||(a.bedAnimal&&field.sharedDefence!==false)?senses(a):profiles.get(a.speciesId);
 if(!profile)return 0;
 const range=profile.range*(1+.34*wary);
 const dx=p.x-a.x,dz=p.z-a.z,h2=dx*dx+dz*dz;
 if(h2>range**2)return 0;
 const foot=p.y-1.62;
 const aquatic=profile.medium==='water';
 if(aquatic&&foot>seaLevel+.05)return 0;
 if(!aquatic&&p.y<seaLevel-.10&&a.y>seaLevel+.05)return 0;
 const nearestY=clamp(a.y,foot,p.y);
 const dist=Math.hypot(dx,dz,nearestY-a.y);
 if(dist>=range)return 0;
 const footSense=profile.medium==='substrate';
 if(footSense&&(p.speed<.18||Math.abs(foot-a.y)>.48))return 0;
 const aimY=footSense?foot:aquatic?Math.min(seaLevel-.03,p.y):p.y;
 const source=a.kind==='raccoon'?raccoonHead(a).eye:a.clubbed?eyeSocket(a,0):a.stride?.biped==='skipper'?worldPoint(a,skipperPose(a).eye(0)):a.bipedRig?.motion?billLandmarks(a).eye:a.stride?.reptile?reptileHead(a).head:a.jet||a.stride?.night?posture(a).head:a;
 if(field.sharedDefence!==false&&!footSense&&obscured(field.land,source,p.x,aimY,p.z))return 0;
 if(!footSense&&field.land?.height){
  if(field.time>=(a.nextSightCheck??-Infinity)||a.sightRevision!==p.revision){
   a.nextSightCheck=field.time+.18;
   a.sightRevision=p.revision;
   a.sightBlocked=false;
   for(const fraction of [.33,.67]){
    if(field.land.height(source.x+(p.x-source.x)*fraction,source.z+(p.z-source.z)*fraction)>source.y+(source===a?.035:0)+(aimY-source.y)*fraction){a.sightBlocked=true;break;}
   }
  }
  if(a.sightBlocked)return 0;
 }
 const closing=Math.max(0,-(dx*p.vx+dz*p.vz)/Math.max(.1,Math.sqrt(h2)));
 // A resting observer earns a glance. Rapid approach increases the flight distance.
 const danger=clamp(1-dist/(profile.alarmRange*(1+1.15*wary+Math.min(1,closing*.24))),0,1);
 const score=observerInterest(dist,range)+.25*danger;
 notice(a,'player','player',p.x,aimY,p.z,score,field.time,profile.retention*(1+wary));
 return danger*danger*(.8+Math.min(.65,closing*.20));
}

// Record food only at actual contact. Return to the last observed site first;
// reacquire by sight locally, then abandon an empty site after a short search.
export function rememberMeal(a,food,time,retention=35){
 const m=a.mealMemory??(a.mealMemory={});
 Object.assign(m,{food,x:food.x,z:food.z,until:time+retention,search:0});
}
export function findMeal(a,carcasses,time,dt,canSearch,discoveryRange=a.airborne?15:6,accessible=null){
 let memory=a.mealMemory;
 if(memory&&time>memory.until){a.mealMemory=null;memory=null;}
 if(memory && (!accessible||accessible(memory.food))){
  const range=Math.hypot(a.x-memory.x,a.z-memory.z);
  if(range>1.5)return memory;
  if(carcasses?.includes(memory.food)&&memory.food.nutrition>.02&&Math.hypot(memory.food.x-a.x,memory.food.z-a.z)<1.8)return memory.food;
  if(canSearch&&range<.65)memory.search+=dt;
  if(memory.search<1.5)return memory;
  a.mealMemory=null;
 }
 let best=null,nearest=discoveryRange**2;
 for(const c of carcasses??[]){
  if(!c||c.nutrition<=.02)continue;
  const d=(a.x-c.x)**2+(a.z-c.z)**2;
  if(d<nearest && (!accessible||accessible(c))){best=c;nearest=d;}
 }
 return best;
}

// At a waterline an exposed eye can see a silhouette above the water,
// even when its feet never disturb the water. Use relative motion in all
// three dimensions, including the vertical part of a plunge. The short
// prediction window covers a crossing between two wildlife updates.
export function surfaceThreat(a,eye,ctx,sightings){
 const profile=senses(a),range=profile.range;
 const player=ctx.stimuli?.player;
 let bodies=ctx.nearList?.('silhouettes',a)??ctx.birds??[];
 // A small pursuing fish can fall below the general silhouette size cutoff.
 if(sightings){
  const extra=[...sightings.keys()].filter(p=>!bodies.includes(p));
  if(extra.length)bodies=bodies.concat(extra);
 }
 let risk=0,source=null;
 const length=a.len*(a.sizeScale??1);
 for(let i=player?-1:0;i<bodies.length;i++){
  const p=i<0?player:bodies[i];
  if(!p||p===a||p.alive===false||p.emerged===false||p.carried||p.visibility<=.05&&!sightings?.has(p))continue;
  const dx=p.x-eye.x,dz=p.z-eye.z;
  if(Math.abs(dx)>range||Math.abs(dz)>range)continue;
  const scale=p.sizeScale??1;
  const span=(p.wingSpan??0)*scale;
  const visible=sightings?.get(p)??1;
  if(!visible)continue;
  const pursuit=p.attention?.kind==='prey'||sightings?.has(p)&&p.attention?.kind==='food';
  const hunting=p.preyTarget===a||pursuit&&p.attention.id===a.id&&p.attention.until>ctx.time;
  const size=i<0?1.62:Math.max(p.len??2*(p.size??0),p.width||0,p.height||0)*scale;
  const flying=!!(span||p.bipedRig||p.airborne);
  if(!hunting&&!flying&&size<2.4*length)continue;
  // Use the extent of the standing observer for distance, and a visible
  // portion above the beach for sight. An overhead spectator is not a player.
  const dy=(i<0?clamp(eye.y,p.y-1.62,p.y):p.y)-eye.y;
  const distance=Math.hypot(dx,dy,dz);
  if(distance>range)continue;
  const u=(p.vx||0)-(a.vx||0),v=(p.vy||0)-(a.vy||0),w=(p.vz||0)-(a.vz||0);
  const time=clamp(-(dx*u+dy*v+dz*w)/(u*u+v*v+w*w||1),0,.28);
  const approach=Math.hypot(dx+time*u,dy+time*v,dz+time*w);
  const radius=profile.alarmRange*(flying?1.18:1)+Math.min(.94,.68*Math.max(size,span));
  const strength=1-approach/((hunting?range:radius)*Math.sqrt(visible));
  if(strength<0||.34+.66*strength<=risk||obscured(ctx.land,eye,p.x,p.y,p.z))continue;
  let hidden=false;
  for(const t of [.25,.5,.75]){
   if(ctx.land.height(eye.x+dx*t,eye.z+dz*t)>eye.y+(p.y-eye.y)*t){hidden=true;break;}
  }
  if(!hidden){source=p;risk=.34+.66*strength;}
 }
 if(!source)return;
 const id=source===player?'player':source.id,kind=source===player?'player':'predator';
 notice(a,id,kind,source.x,source.y,source.z,risk+.65,ctx.time,profile.retention);
 const alarm={threat:risk,threatX:source.x,threatZ:source.z};
 if(sightings?.has(source))alarm.threatY=source.y;
 return alarm;
}
