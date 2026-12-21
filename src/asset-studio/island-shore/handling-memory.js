import {senses,perceivePlayer,vigilance} from '../animal-attention.js';
import {available,groups} from './animal-contact.js';
import {exert,observeDanger,respondToCue} from '../wildlife-defence.js';
import {startEscape} from './release-response.js';

// Simulation seconds. A glance, a near miss and direct restraint are different
// experiences. Store a deadline so archived sectors and worker replay agree.
export function rememberHand(a,time,seconds=35,restrained=false){
 const previous=a.handMemory,left=Math.max(0,(previous?.until??0)-time);
 const m=a.handMemory={until:time+Math.min(120,left+seconds),retry:time+2,close:false};
 if(restrained&&a.releaseAlarm?.bird){
  // Keep the last dangerous location after the handler moves out of sight.
  // An immediate commute back to the scrape would undo the entire flush.
  m.x=a.x;m.z=a.z;
  const r=a.releaseAlarm;
  // Watch for several sensory memory spans. A longer trip from the
  // disturbance allows more time to scan before returning.
  const span=senses(a)?.retention??1;
  const watch=span*(1.25+Math.min(2.4,.42*r.motor.flight));
  m.watchUntil=time+r.duration+watch+Math.min(4*span,left*.2);
 }else if(previous?.watchUntil>time){
  // Seeing a nearby grab must not erase the bird's own release site.
  m.x=previous.x;m.z=previous.z;m.watchUntil=previous.watchUntil;
 }
}

// Check only previously startled animals. Ordinary observation in the editor
// has no player position. After a dash, require another approach, not just
// elapsed time next to a stationary observer, to trigger a fresh one.
export function watchHandler(a,field,seaLevel){
 const m=a.handMemory,time=field?.time??0;
 const level=vigilance(a,time);
 if(!level||a.alive===false||a.state==='consumed'||a.state==='dried'){
  a.handMemory=undefined;return;
 }
 if(!available(a)||a.releaseAlarm)return;
 // A nervous animal may dodge a second reach before the grip closes.
 // Only a completed attempt adds memory, never a frame spent aiming.
 const aim=field?._aim;
 if(!aim)m.aimed=false;
 if(aim&&!m.aimed&&time>=m.retry&&startle(a,aim,aim.radius,false,time,field.land,seaLevel,true)){
  m.aimed=true;m.retry=time+2;return;
 }
 const danger=field?perceivePlayer(a,field,seaLevel):0;
 a.fear=Math.max(a.fear??0,Math.min(.19,.12*level));
 if(danger<.012){m.close=false;return;}
 if(danger<.045||m.close||time<m.retry)return;
 startEscape(a,a.yaw??0,field.player,Math.min(1,.56+.16*level),'player',time);
 m.close=true;m.retry=time+4;
}

// Use distance to the edge of the attempted grab. Only physical hand events
// call this, so a flock cannot pass the same alarm back and forth forever.
function startle(a,point,radius,caught,time,land,level,aim=false){
 const dx=a.x-point.x,dy=a.y-point.y,dz=a.z-point.z;
 if(Math.abs(dx)>19||Math.abs(dz)>19)return false;
 const profile=senses(a);
 if(!profile)return false;
 const wary=vigilance(a,time);
 const range=Math.min(18,profile.range*(aim?.21:caught?.96:.45)*(1+.52*wary));
 const dist=Math.max(0,Math.hypot(dx,dy,dz)-radius);
 if(dist>=range)return false;
 // Splash and ground motion stay local. A grab high in the air shouldn't
 // scatter a submerged school or vibrate the substrate.
 const water=profile.medium==='water',ground=profile.medium==='substrate';
 if(water&&point.y-radius>level+.15||ground&&Math.abs(dy)>radius+.2)return false;
 if(!water&&a.y>level&&point.y+radius<level-.3)return false;
 if(land?.height&&!ground&&dist>.5){
  for(const f of [.33,.67]){
   if(land.height(a.x-dx*f,a.z-dz*f)>a.y-dy*f+.1+radius*f)return false;
  }
 }
 const intensity=1-dist/range;
 if(aim&&intensity<.26)return false;
 // Freeze under intact cover. A geometry change will trigger the dash.
 if(a.refuge?.gap!=null){a.fear=1;return false;}
 if(!aim)rememberHand(a,time,(caught?10:5)+intensity*(caught?12:10));
 if(intensity<.26&&!a.releaseAlarm){
  observeDanger(a,'hand','hand',point,intensity,time);
  a.fear=Math.max(a.fear??0,.22+intensity*.6);
  return false;
 }
 const strength=.42+.44*intensity;
 if(a.releaseAlarm){
  respondToCue(a,observeDanger(a,'hand','hand',point,strength,time),time);
  return true;
 }
 return !!startEscape(a,a.yaw??0,point,strength,'hand',time);
}

export function alertNeighbors(sim,point,radius,caught){
 const time=sim.time??0,level=sim.swaleLevel??sim.land?.climate?.seaLevelOffset??0;
 function check(a){
  if(available(a))startle(a,point,radius,caught,time,sim.land,level);
 }
 for(const a of sim.agents)check(a);
 for(const rec of sim.sectorRecords.values())for(const group of groups){
  const entries=rec[group];
  if(entries)for(const a of entries)check(a);
 }
}

// Placed animals are driven by rigid bodies on the physics thread. Keep this
// small set separate from the worker's ecology ledger and ignore inert casts.
function held(sim,body){
 return sim.sphereGrip?.items?.some(i=>i.body===body)||
  sim.beachHands?.parked.sphereGrip?.items?.some(i=>i.body===body);
}
export function releasedSculpt(shore,body,route){
 route.handMemory=shore.waryBodies?.get(body)?.handMemory;
 route.emerged=true;route.visibility=1;
 rememberHand(route,shore.sim.time);
 (shore.waryBodies??=new Map()).set(body,route);
}

export function alertSculpts(shore,placed,point,radius,caught){
 if(!shore||!placed?.length)return;
 const {sim,sea,pools}=shore;
 for(const {body,asset,instance} of sim.bodies.values()){
  if(!asset?.fauna||!body.isDynamic()||held(sim,body))continue;
  const link=placed.find(a=>a.id===instance.id);
  if(!link||link.alive===false||link.sessile)continue;
  const a=shore.waryBodies?.get(body)??{speciesId:link.speciesId,len:link.len,emerged:true,visibility:1};
  const {x,y,z}=body.translation();
  Object.assign(a,{x,y,z,releaseAlarm:shore.escaping?.get(body)});
  if(startle(a,point,radius,caught,sim.time,{height:pools.ground},sea.seaLevel??0))
   (shore.escaping??=new Map()).set(body,a.releaseAlarm);
  if(a.handMemory)(shore.waryBodies??=new Map()).set(body,a);
 }
}

export function watchSculpts(shore,view){
 const {waryBodies,sim}=shore;
 const p=view.firstPerson&&view.camera.position;
 const field={time:sim.time,land:{height:shore.pools.ground},_aim:view.aimedGrab?.(),
  player:p?{x:p.x,y:p.y,z:p.z,vx:0,vz:0,speed:0}:null};
 for(const [body,a] of waryBodies){
  if(!body.isValid()||!body.isDynamic()||a.handMemory.until<=sim.time){waryBodies.delete(body);continue;}
  if(held(sim,body)||shore.escaping?.has(body))continue;
  const {x,y,z}=body.translation();
  if(a.lastRest!=null&&a.stamina<1)exert(a,0,Math.max(0,sim.time-a.lastRest));
  Object.assign(a,{x,y,z,releaseAlarm:null,lastRest:sim.time});
  watchHandler(a,field,shore.sea.seaLevel??0);
  if(a.releaseAlarm)(shore.escaping??=new Map()).set(body,a.releaseAlarm);
 }
}
