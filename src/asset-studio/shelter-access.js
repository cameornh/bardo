import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {profile} from './shelter-traits.js';
import {clear,dist,floor} from './shelter-clearance.js';
export {predatorAccess} from './feeding-path.js';

const along=(o,d)=>({x:o.x+o.dx*d,y:o.y+o.dy*d,z:o.z+o.dz*d});
const same=(p,o)=>p?.key===o.key&&p?.index===o.index;
function oxygen(geo,a){
 return geo.ecology?.foodAt?.('marineOxygen',a.foodSector??a.sectorKey)??1;
}
function suitable(a,pass,o,seat){
 const water=profile(a).water,level=pass.geo.level;
 if(o.kind==='sponge'&&(typeof water==='number'||level<o.y+pass.cross||oxygen(pass.geo,a)<.09))return false;
 if(water==='wet'&&level<Math.max(o.y,seat.y)+pass.cross)return false;
 if(typeof water==='number'&&level-Math.min(o.y,seat.y)>water)return false;
 return true;
}
// Rest within the mouth. A startled tenant can retreat farther down a
// deep canal, changing which predators have enough reach to take it.
const restingDepth=(o,l)=>Math.min(o.depth-.54*l,.61*l+.59*o.radius);
function doorPath(a,pass,o){
 const {geo,cross,l}=pass;
 if(cross*1.09>o.radius||l*1.04>o.depth)return;
 const insert=restingDepth(o,l);
 const seat=along(o,insert);
 if(!suitable(a,pass,o,seat))return;
 // Approach the mouth from outside. For upright canals, climb the
 // outside of the host before crossing the rim and descending.
 const lip=along(o,-Math.max(.6*l,o.radius));
 const theta=Math.abs(o.dy)>.8?(a.refuge?.bearing??Math.atan2(a.z-o.z,a.x-o.x)):Math.atan2(-o.dz,-o.dx);
 const span=o.kind==='sponge'?o.radius*7:o.radius*2.2;
 const edge={x:lip.x+span*Math.cos(theta),z:lip.z+span*Math.sin(theta),y:lip.y};
 const foot={...edge,y:floor(geo,edge)+pass.h*.5};
 // A belly crawler needs continuous support through the aperture.
 // Project its route onto the bed only where the actual bore admits it.
 if(a.worm){
  if(o.dy<-.98&&o.outer>o.radius){
   // Route the centreline via the exposed face of a wet tubular wall.
   // No points on this route are constraints. Losing the film, missing
   // the rim or slipping can leave the animal outside.
   const offset=(r,y)=>({x:o.x+r*Math.cos(theta),y,z:o.z+r*Math.sin(theta)});
   const outside=o.outer+cross,inside=o.radius-cross;
   const base=offset(outside,0);
   base.y=floor(geo,base)+pass.h*.5;
   const route=[base,offset(outside,o.y+cross),offset(inside,o.y+cross),offset(inside,seat.y)];
   if(base.y>o.y||!pass.fit(base.x,base.z))return;
   for(let i=1;i<route.length;i++)if(!clear(geo,route[i-1],route[i],pass.core,pass.parts))return;
   return {...route.at(-1),kind:o.kind,key:o.key,index:o.index,gap:o.radius*2,insert,door:o,bearing:theta,route,upright:true};
  }
  if(Math.abs(o.dy)>.5||!pass.fit(foot.x,foot.z))return;
  const route=[foot];
  for(const point of [lip,o,seat]){
   const onBed={x:point.x,z:point.z,y:floor(geo,point)+pass.h*.5};
   if(Math.abs(onBed.y-point.y)+cross>o.radius||!clear(geo,route.at(-1),onBed,pass.core,pass.parts))return;
   route.push(onBed);
  }
  return {...route.at(-1),kind:o.kind,key:o.key,index:o.index,gap:o.radius*2,insert,door:o,bearing:theta,route};
 }
 if(edge.y<foot.y||edge.y-foot.y>(o.kind==='shell'?.27:.34))return;
 const r=pass.core;
 if(!pass.fit(foot.x,foot.z)||!clear(geo,foot,edge,r,pass.parts)||
    !clear(geo,edge,lip,r,pass.parts)||!clear(geo,lip,seat,r,pass.parts))return;
 return {...seat,kind:o.kind,key:o.key,index:o.index,gap:o.radius*2,insert,door:o,
  bearing:theta,route:[foot,edge,lip,seat]};
}
export function room(a,pass,others,range,spawn){
 if(!profile(a).interior)return;
 const doors=pass.parts.filter(p=>p.interior&&Math.hypot(p.x-a.x,p.z-a.z)<=range);
 doors.sort((b,c)=>dist(a,b)-dist(a,c));
 for(const o of doors){
  if(spawn&&a.sectorIdx!=null&&Math.floor((o.x*ALONG_DIR_X+o.z*ALONG_DIR_Z)/FAUNA_SECTOR_M)!==a.sectorIdx)continue;
  if(others.some(b=>b!==a&&b.alive!==false&&!b.carried&&b.present!==false&&
    (same(b.refuge,o)||same(b.coverGoal,o))))continue;
  const p=doorPath(a,pass,o);
  if(p&&(spawn||pass.clear(a,p.route[0].x,p.route[0].z)))return p;
 }
}
function setPosition(a,p,pass){
 a.x=p.x;a.y=p.y;a.z=p.z;
 a.bedY=pass.floor(a.x,a.z);
 if(a.kind)a.bed=a.bedY;
 a.vx=a.vy=a.vz=a.speed=0;
 a.onPerch=a.underTimber=false;
}
export function settleInside(a,p,pass,time,drive=null){
 if(!drive){setPosition(a,p,pass);a.yaw=p.bearing;}
 a.refuge=p;a.coverGoal=a.coverRun=null;
 a.state='sheltering';a.stateLabel=p.kind==='shell'?'inside an empty shell':'in a sponge canal';
 a.seekingAfter=time+12+(a.rank??.4)*20;
}
export function interiorStep(a,pass,time,dt,fleeing,hungry,run,drive=null){
 const p=a.refuge?.door?a.refuge:a.coverGoal;
 const match=b=>b.interior&&same(p,b);
 // A fast hand can carry the whole case farther than one search radius.
 const o=pass.parts.find(match)??(a.refuge===p&&pass.geo.loose.find(match));
 if(!o){
  run(a,p,time);return false;
 }
 const moved=(p.door.baseY==null||o.baseY==null)&&
  (dist(p.door,o)>.006||dist(along(p.door,p.insert),along(o,p.insert))>.006);
 // A departing animal is still inside until it crosses the lip.
 if(moved&&p.leaving&&!p.retreat&&p.cursor===0){a.refuge=p;a.coverGoal=null;}
 if(a.refuge===p){
  // The chamber moves with its host. A plugged opening keeps its
  // resident inside until the opening clears again.
  const wanted=fleeing?o.depth-.54*pass.l:restingDepth(o,pass.l);
  const stride=profile(a).run*dt*(fleeing?1:.23);
  const insert=p.insert+Math.max(-stride,Math.min(stride,wanted-p.insert));
  if(!drive&&insert!==p.insert&&clear(pass.geo,along(o,p.insert),along(o,insert),pass.core,pass.parts))p.insert=insert;
  const seat=along(o,p.insert);
  if(drive){
   // A displaced case leaves the tenant on its support.
   if(p.upright){
    seat.x=p.x;seat.z=p.z;
    // A resting animal can still slip on the wall.
    if(a.y<=o.y&&a.y>=o.y-o.depth){
     p.insert=o.y-a.y;seat.y=a.y;
    }
   }else seat.y=pass.floor(seat.x,seat.z)+pass.h*.5;
   if(moved||dist(seat,a)>o.radius){run(a,p,time);return false;}
  }else setPosition(a,seat,pass);
  const water=suitable(a,pass,o,seat);
  const leave=moved||p.leaving||!water||(!fleeing&&(hungry||a.kind)&&time>=a.seekingAfter);
  Object.assign(p,seat,{door:o,leaving:leave});
  // The route over the rim is expensive to sweep. Only trace it when
  // actually entering or attempting an exit. A strike has its own sweep.
  if(moved||!leave)return true;
  const path=doorPath(a,pass,o);
  if(!path&&water){
   a.state=a.stateLabel='sheltered behind blocked opening';
   return true;
  }
  const lip=drive&&path?path.route[1]:along(o,-Math.max(.6*pass.l,o.radius));
  if(!clear(pass.geo,seat,lip,pass.core,pass.parts)){
   a.state=a.stateLabel='trapped';a.fear=1;return true;
  }
  // Flooding can invalidate the route down to the bed. Climb out
  // first, then use the normal wet-ground escape or swimming response.
  a.refuge=null;
  a.coverGoal={...p,leaving:true,route:path?path.route.slice(0,-1).reverse():[lip],cursor:0};
 }
 const goal=a.coverGoal;
 if(!goal.leaving){
  // The entry path is reserved. Sweep the next stride and recheck
  // the size and water here instead of retracing the entire climb.
  if(moved||dist(goal.door,o)>.008||!suitable(a,pass,o,goal)||
     pass.cross*1.09>o.radius||pass.l*1.04>o.depth){
   run(a,goal,time);return false;
  }
 }
 const target=goal.route[goal.cursor??0],d=dist(target,a);
 const speed=profile(a).run*(goal.leaving||fleeing?1:.57);
 const f=Math.min(1,dt*speed/Math.max(1e-8,d));
 const next={x:a.x+(target.x-a.x)*f,y:a.y+(target.y-a.y)*f,z:a.z+(target.z-a.z)*f};
 // At the first waypoint some residents report their feet at bed
 // height. Sweep the body centre even during the change of origin.
 const approaching=!goal.leaving&&!goal.cursor;
 const centre=p=>({x:p.x,y:Math.max(p.y,pass.floor(p.x,p.z)+pass.h/2),z:p.z});
 if(!clear(pass.geo,approaching?centre(a):a,approaching?centre(next):next,pass.core,pass.parts)){
  if(!goal.leaving){
   if(!goal.cursor){run(a,goal,time);return false;}
   // A newly blocked climb must retrace the completed part at walking
   // speed. The animal has not yet settled inside the moving case.
   goal.route=goal.route.slice(0,goal.cursor).reverse();
   goal.cursor=0;goal.leaving=goal.retreat=true;
  }
  a.speed=0;a.state=a.stateLabel='cornered';return true;
 }
 if(drive){
  drive.heading=Math.atan2(target.z-a.z,target.x-a.x);
  drive.speed=Math.min(speed,9*d);
  if(goal.upright&&!approaching){
   const radial=Math.atan2(o.z-a.z,o.x-a.x);
   drive.heading=goal.leaving?radial+Math.PI:radial;
   // A negative slope requests descent. Across the rim the contact
   // normal alone turns the pad stroke from vertical to horizontal.
   if(Math.abs(target.y-a.y)>pass.l*.34)drive.elevation=Math.sign(target.y-a.y);
  }
 }else{
  a.yaw=Math.atan2(target.z-a.z,target.x-a.x);
  setPosition(a,next,pass);
  a.speed=speed;a.gait=(a.gait??0)+f*d*3.8/pass.l;
 }
 a.state=a.stateLabel=goal.leaving?'climbing out':'entering shelter';
 const reached=goal.upright&&drive?
  Math.abs(a.y-target.y)<Math.max(drive.tolerance,pass.cross*2)&&
  Math.abs(Math.hypot(a.x-o.x,a.z-o.z)-Math.hypot(target.x-o.x,target.z-o.z))<Math.max(drive.tolerance,pass.cross*2):
  drive?d<=drive.tolerance:f===1||d<1e-6;
 if(reached){
  goal.cursor=(goal.cursor??0)+1;
  if(goal.cursor===goal.route.length){
   if(goal.leaving)run(a,goal,time);
   else{
    delete goal.cursor;
    settleInside(a,goal,pass,time,drive);
   }
  }
 }
 return true;
}
