import {Passage,ShelterGeometry,shelterChanges} from './shelter-geometry.js';

import {room,settleInside,interiorStep,predatorAccess} from './shelter-access.js';
import {profile,body,established,inCover,swimmers} from './shelter-traits.js';

function residents(sim){
 const rows=sim.agents.filter(profile);
 for(const a of sim.placedLinks??[])if(profile(a))rows.push(a);
 for(const rec of sim.sectorRecords?.values()??[]){
  for(const list of [rec.duneSites,rec.callSites])if(list)for(const a of list)if(profile(a))rows.push(a);
 }
 return rows;
}
// Include both ends of a move so a distant displaced stone cannot
// leave an invisible roof at its old location. Allow for the next stride.
export function activeShelterChanges(sim,props,land,sand){
 if(!props)return;
 const bins=new Set(),cell=x=>Math.floor(x/4);
 for(const a of residents(sim))bins.add(cell(a.x)*1048576+cell(a.z));
 const near=(x,z)=>{
  for(let i=cell(x-3);i<=cell(x+3);i++)for(let j=cell(z-3);j<=cell(z+3);j++)
   if(bins.has(i*1048576+j))return true;
  return false;
 };
 return shelterChanges(props,land,sand,near);
}
const variation=a=>Number.isFinite(a.id)?a.id:Math.round(a.phase??0);
const radius=a=>body(a).r*1.09;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const samples=[[0,0],[.42,0],[-.42,0],[.65,0],[-.65,0],[0,.52],[0,-.52],[.46,.38],[.46,-.38]];
const turns=[0,.54,-.54,1.1,-1.1,1.62,-1.62,2.3,-2.3,Math.PI];
const direction=(a,p)=>Math.atan2(p.z-a.z,p.x-a.x);

function available(a,p,others){
 for(const b of others){
  if(b===a||b.emerged===false||b.present===false||b.carried||b.alive===false)continue;
  if(Math.abs(b.x-p.x)>.6&&!b.coverGoal||Math.abs(b.z-p.z)>.6&&!b.coverGoal)continue;
  const gap=radius(a)+radius(b);
  if(distance(b,p)<gap||b.coverGoal&&distance(b.coverGoal,p)<gap)return false;
 }
 return true;
}
function route(a,p,pass){
 if(pass.clear(a,p.x,p.z))return p;
 // Try going around a jamb or a rock's buried heel.
 const angle=direction(a,p),d=Math.max(.09,pass.r*3);
 for(const side of [-1,1])for(const f of [.32,.8]){
  const x=a.x+f*(p.x-a.x)+side*d*Math.sin(angle);
  const z=a.z+f*(p.z-a.z)-side*d*Math.cos(angle);
  if(pass.clear(a,x,z)&&pass.clear({x,z},p.x,p.z))return {...p,via:{x,z}};
 }
}
function choose(a,pass,others,spawn){
 const {range,strand}=profile(a);
 const sites=[];
 for(const roof of pass.roofs(a,spawn?16:range)){
  if(spawn&&roof.kind==='wood')continue;
  const {ax,az,bx,bz}=roof;
  if(!spawn&&distance(a,roof)>range+(roof.r??.4))continue;
  for(const [i,j] of samples){
   const x=roof.x+i*ax+j*bx,z=roof.z+i*az+j*bz;
   const d=Math.hypot(a.x-x,a.z-z);
   if(d>(spawn?16:range))continue;
   const floor=pass.floor(x,z);
   if(spawn&&floor-pass.geo.level>1.25)continue;
   const cost=d+(spawn?4:.17)*Math.abs(floor-pass.geo.level-strand);
   sites.push({x,z,cost,roof});
  }
 }
 sites.sort((a,b)=>a.cost-b.cost);
 let attempts=0;
 for(const {x,z,roof} of sites){
  if(++attempts>80)break;
  const c=pass.fit(x,z,true);
  if(!c||!available(a,{x,z},others))continue;
  const p={x,z,gap:pass.gap,kind:c.kind??'built',key:c.key,cx:c.x,cz:c.z,bearing:direction(roof,{x,z})};
  if(spawn){
   // Require an open approach before placing any established resident.
   for(const turn of turns){
    const angle=p.bearing+turn,walk=Math.max(.1,pass.r*3);
    const u=x+Math.cos(angle)*walk,v=z+Math.sin(angle)*walk;
    if(!pass.fit(u,v,true)&&pass.clear(p,u,v))return {...p,bearing:angle};
   }
  }else{
   const path=route(a,p,pass);
   if(path)return path;
   if(attempts>16)break;
  }
 }
}
function ground(a,pass){
 a.bedY=pass.floor(a.x,a.z);a.y=a.bedY+.5*pass.h;
 if(a.kind){a.bed=a.bedY;if(a.size)a.y=a.bed;}
 if(a.swimY!=null)a.swimY=a.y;
 a.vy=0;a.onPerch=a.underTimber=false;
}
function hide(a,p,time,pass){
 a.refuge=p;a.coverGoal=null;a.coverRun=null;
 if(established.has(a.speciesId)){a.homeX=a.x;a.homeZ=a.z;}
 a.vx=a.vz=a.speed=0;
 ground(a,pass);
 a.state='sheltering';
 a.stateLabel=p.kind==='built'?'under cover':p.kind==='rock'?'under a rock':p.kind==='shell'?'under a shell':'beneath wood';
 a.seekingAfter=time+7+(variation(a)%17);
}
function walk(a,pass,target,speed,dt,running,drive){
 // A route is a request. A contact-driven animal can lose grip or
 // overshoot a turn, so measure its actual progress on the next tick.
 a.state=a.stateLabel=running?'scurrying away':'seeking cover';
 if(drive){
  drive.heading=direction(a,target);
  drive.speed=running?speed:Math.min(speed,9*distance(a,target));
  drive.escaping=running;
  return;
 }
 const bearing=direction(a,target),delta=bearing-a.yaw;
 const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
 a.yaw+=Math.max(-18*dt,Math.min(18*dt,turn));
 const ds=Math.min(speed*dt,distance(a,target));
 const dx=Math.cos(bearing)*ds,dz=Math.sin(bearing)*ds;
 a.vx=dx/dt;a.vz=dz/dt;a.speed=ds/dt;
 a.x+=dx;a.z+=dz;a.gait=(a.gait??0)+ds*3.8/pass.l;
 ground(a,pass);
}
function run(a,p,time){
 a.refuge=a.coverGoal=null;
 a.coverRun={until:time+1.35,angle:p.bearing+.48*Math.sin(variation(a)*2.7)};
 a.seekingAfter=time+1.45;
 a.fear=1;a.alertStage=2;
}
export class Shelters extends ShelterGeometry{
 begin(sim,land,level,changes){
  this.bind(land,level,changes,sim.sectorRecords);
  this.occupants=residents(sim);
  this.ecology=sim.ecology;
  this.lookups=0;
 }
 canReach(predator,prey,contact=false){
  return predatorAccess(this,predator,prey,contact);
 }
 seed(sim,land,level,key,cache){
  this.begin(sim,land,level,this.changed);
  for(const a of this.occupants){
   if(a.isPlaced||a.sectorKey!==key||a.refuge||a.confined||a.carried||a.alive===false)continue;
   // Search for an established tenant in the same habitat, without
   // adding a body or moving an animal out of a burrow or a school.
   if((a.bedAnimal&&profile(a).interior||a.speciesId==='pink-thread'||a.speciesId==='petal-mite'||a.speciesId==='beach-hopper'&&a.id%4===0)&&a.id%3!==0){
    const range=a.bedAnimal?4.5:a.speciesId==='beach-hopper'?29:14;
    const pass=new Passage(this,a,this.nearby(a.x,a.z,range,cache));
    const p=room(a,pass,this.occupants,range,true);
    if(p){a.homeX=p.x;a.homeZ=p.z;settleInside(a,p,pass,sim.time);if(a.worm)sim._initAgentRig(a,land);continue;}
   }
   if(!established.has(a.speciesId))continue;
   // Keep established foragers on bark, at wrack and on open sand too.
   if(a.id%(a.speciesId==='mudbean'?5:3)===0)continue;
   const parts=this.nearby(a.x,a.z,16,cache);
   const pass=new Passage(this,a,parts);
   const p=choose(a,pass,this.occupants,true);
   if(!p)continue;
   a.x=p.x;a.z=p.z;a.yaw=p.bearing;
   hide(a,p,sim.time,pass);
   if(a.worm)sim._initAgentRig(a,land);
  }
 }
 step(a,dt,time,fleeing,hungry,drive=null){
  const trait=profile(a);
  if(!trait||!(dt>0)||a.carried||a.releaseAlarm)return false;
  const searching=!inCover(a)&&!a.coverGoal&&!a.coverRun;
  if(searching&&(a.onPerch||time<(a.seekingAfter??0)))return false;
  if(searching&&!established.has(a.speciesId)){
   if(a.airborne||a.airY>0||a.hop||a.falling||a.jumping||a.burrowDepth>0||a.hidden>0||a.climb>0||a.haulId||a.juvenileBuried)return false;
   if(a.bedAnimal&&a.y>a.bedY+body(a).h+.001)return false;
   // Spread speculative searches across updates. Occupied rooms, moving
   // animals and nearby edits are rechecked without a turn in this queue.
   if(this.lookups++>=14&&!fleeing)return false;
   a.seekingAfter=time+1.9+Math.abs(variation(a)%11)*.16;
   if(!fleeing&&hungry)return false;
  }
  const range=searching||a.coverGoal?trait.range+.18:.48;
  const pass=new Passage(this,a,this.nearby(a.x,a.z,range));
  if(a.kind==='marsh-conehead'&&a.coverGoal&&!a.coverGoal.cursor&&!a.coverGoal.leaving&&a.y>a.bed+pass.h){
   // Come down the stem before taking the first step towards a refuge.
   const drop=Math.min(a.y-a.bed-pass.h*.5,.85*dt);
   a.y-=drop;a.gait=(a.gait??0)+190*drop;a.state='climbing';
   return true;
  }
  if(a.refuge?.door||a.coverGoal?.door){
   if(interiorStep(a,pass,time,dt,fleeing,hungry,run,a.worm?drive:null))return true;
  }
  if(inCover(a)){
   const roof=pass.fit(a.x,a.z,true);
   if(!roof||pass.gap>a.refuge.gap+Math.max(.017,pass.h)){
    run(a,a.refuge,time);
   }else if((hungry||a.kind)&&!fleeing&&time>=a.seekingAfter){
    a.refuge=null;a.seekingAfter=time+3.1;
    return false;
   }else{
    ground(a,pass);a.speed=a.vx=a.vz=0;
    a.state='sheltering';a.alertStage=2;
    return true;
   }
  }
  if(a.coverRun){
   const r=a.coverRun;
   if(time>=r.until){
    a.coverRun=null;if(established.has(a.speciesId)){a.homeX=a.x;a.homeZ=a.z;}
    a.shelterX=a.shelterZ=null;
    return false;
   }
   a.fear=1;a.alertStage=2;
   // In a rising tide, accept a wet first step towards higher ground.
   const depth=this.level-pass.floor(a.x,a.z);
   if(depth<pass.minDepth){
    pass.minDepth=depth-.001;
    const h=.04;
    r.angle=Math.atan2(pass.floor(a.x,a.z-h)-pass.floor(a.x,a.z+h),pass.floor(a.x-h,a.z)-pass.floor(a.x+h,a.z));
   }
   if(depth>pass.maxDepth){
    pass.maxDepth=depth+.001;
    const h=.035;
    r.angle=Math.atan2(pass.floor(a.x,a.z+h)-pass.floor(a.x,a.z-h),
     pass.floor(a.x+h,a.z)-pass.floor(a.x-h,a.z));
   }
   for(const offset of turns){
    const angle=r.angle+offset,d=Math.max(.025,dt*trait.run);
    const x=a.x+d*Math.cos(angle),z=a.z+d*Math.sin(angle);
    if(!pass.clear(a,x,z))continue;
    walk(a,pass,{x,z},trait.run,dt,true,drive);
    r.angle=angle;return true;
   }
   a.speed=a.vx=a.vz=0;a.state=a.stateLabel='cornered';
   return true;
  }
  if(searching){
   if(established.has(a.speciesId))a.seekingAfter=time+1.1+.11*(variation(a)%9);
   if(!pass.parts.length&&!this.field)return false;
   a.coverGoal=room(a,pass,this.occupants,trait.range,false)??choose(a,pass,this.occupants,false);
   if(!a.coverGoal)return false;
   if(a.speciesId==='racerunner'&&a.refuge){a.duneRefuge=a.refuge;a.refuge=null;}
   if(a.kind==='marsh-conehead'&&a.y>a.bed+pass.h)return true;
   if(a.coverGoal.door)return interiorStep(a,pass,time,dt,fleeing,hungry,run,a.worm?drive:null);
  }
  const goal=a.coverGoal;
  if(!goal)return false;
  const target=goal.via??goal;
  if(swimmers.has(a.speciesId)&&a.y>pass.floor(a.x,a.z)+pass.h*.5+dt*trait.run){
   a.y-=dt*trait.run;a.swimY=a.y;a.state=a.stateLabel='diving for cover';return true;
  }
  // The full route was checked when choosing. Sweep only the next
  // stride on subsequent ticks, including newly placed obstructions.
  const speed=trait.run*(fleeing?1:.48);
  const f=Math.min(1,speed*dt/Math.max(1e-7,distance(a,target)));
  if(!available(a,goal,this.occupants)||!pass.fit(goal.x,goal.z,true)||
     !pass.clear(a,a.x+(target.x-a.x)*f,a.z+(target.z-a.z)*f)){
   a.coverGoal=null;return false;
  }
  if(!drive||distance(a,target)>drive.tolerance)walk(a,pass,target,speed,dt,false,drive);
  if(distance(a,target)<=(drive?.tolerance??1e-6)){
   if(goal.via)delete goal.via;
   else if(pass.fit(a.x,a.z,true)){goal.gap=pass.gap;hide(a,goal,time,pass);}
   else a.coverGoal=null;
  }
  return true;
 }
}
