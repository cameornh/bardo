import {Passage,ShelterGeometry,shelterChanges} from './shelter-geometry.js';

// Speed in m/s, comfortable search distance and preferred strand elevation.
// All three residents stay on the floor when the roof moves.
const traits={
 mudbean:{run:.39,range:1.8,strand:.24},
 'petal-mite':{run:.19,range:1.1,strand:.65},
 'pink-thread':{run:.087,range:.68,strand:.54}
};
// Include both ends of a move so a distant displaced stone cannot
// leave an invisible roof at its old location. Allow for the next stride.
export function activeShelterChanges(sim,props,land,sand){
 const residents=sim.agents.filter(a=>traits[a.speciesId]);
 const near=(x,z)=>residents.some(a=>Math.abs(a.x-x)<3&&Math.abs(a.z-z)<3);
 return shelterChanges(props,land,sand,near);
}
const variation=a=>Number.isFinite(a.id)?a.id:Math.round(a.phase??0);
const radius=a=>.48*Math.max(a.len,a.width)*(a.sizeScale??1);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const samples=[[0,0],[.42,0],[-.42,0],[.65,0],[-.65,0],[0,.52],[0,-.52],[.46,.38],[.46,-.38]];
const turns=[0,.54,-.54,1.1,-1.1,1.62,-1.62,2.3,-2.3,Math.PI];
const direction=(a,p)=>Math.atan2(p.z-a.z,p.x-a.x);

function available(a,p,others){
 for(const b of others){
  if(b===a||!b.emerged||b.carried||b.alive===false)continue;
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
 const {strand,range}=traits[a.speciesId];
 const sites=[];
 for(const roof of pass.roofs(a,spawn?16:range)){
  if(spawn&&roof.kind==='wood')continue;
  const {ax,az,bx,bz}=roof;
  if(!spawn&&distance(a,roof)>range+(roof.r??.4))continue;
  for(const [i,j] of samples){
   const x=roof.x+i*ax+j*bx,z=roof.z+i*az+j*bz;
   const d=Math.hypot(a.x-x,a.z-z);
   if(d>(spawn?16:range)||!available(a,{x,z},others))continue;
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
  if(!c)continue;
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
 a.vy=0;a.onPerch=a.underTimber=false;
}
function hide(a,p,time,pass){
 a.refuge=p;a.coverGoal=null;a.coverRun=null;
 a.homeX=a.x;a.homeZ=a.z;
 a.vx=a.vz=a.speed=0;
 ground(a,pass);
 a.state='sheltering';
 a.stateLabel=p.kind==='built'?'under cover':p.kind==='rock'?'under a rock':'beneath wood';
 a.seekingAfter=time+7+(variation(a)%17);
}
function walk(a,pass,target,speed,dt,running){
 const bearing=direction(a,target),delta=bearing-a.yaw;
 const turn=Math.atan2(Math.sin(delta),Math.cos(delta));
 a.yaw+=Math.max(-18*dt,Math.min(18*dt,turn));
 const ds=Math.min(speed*dt,distance(a,target));
 const dx=Math.cos(bearing)*ds,dz=Math.sin(bearing)*ds;
 a.vx=dx/dt;a.vz=dz/dt;a.speed=ds/dt;
 a.x+=dx;a.z+=dz;a.gait=(a.gait??0)+ds*3.8/a.len;
 ground(a,pass);
 a.state=a.stateLabel=running?'scurrying away':'seeking cover';
}
function run(a,p,time){
 a.refuge=a.coverGoal=null;
 a.coverRun={until:time+1.35,angle:p.bearing+.48*Math.sin(variation(a)*2.7)};
 a.seekingAfter=time+1.45;
 a.fear=1;a.alertStage=2;
}
export class Shelters extends ShelterGeometry{
 begin(sim,land,level,changes){
  this.bind(land,level,changes);
  this.occupants=sim.agents.filter(a=>traits[a.speciesId]);
  for(const a of sim.placedLinks??[])if(traits[a.speciesId])this.occupants.push(a);
 }
 seed(sim,land,level,key,cache){
  this.begin(sim,land,level,this.changed);
  for(const a of this.occupants){
   if(a.isPlaced||a.sectorKey!==key||a.refuge||a.confined||a.carried||a.alive===false)continue;
   // Keep established foragers on bark, at wrack and on open sand too.
   if(a.id%(a.speciesId==='mudbean'?5:3)===0)continue;
   const parts=this.nearby(a.x,a.z,16,cache);
   const pass=new Passage(this,a,parts);
   const p=choose(a,pass,this.occupants,true);
   if(!p)continue;
   a.x=p.x;a.z=p.z;a.yaw=p.bearing;
   hide(a,p,sim.time,pass);
  }
 }
 step(a,dt,time,fleeing,hungry){
  const trait=traits[a.speciesId];
  if(!trait)return false;
  const searching=!a.refuge&&!a.coverGoal&&!a.coverRun;
  if(searching&&(a.onPerch||time<(a.seekingAfter??0)))return false;
  const range=searching||a.coverGoal?trait.range:.45;
  const pass=new Passage(this,a,this.nearby(a.x,a.z,range));
  if(a.refuge){
   const roof=pass.fit(a.x,a.z,true);
   if(!roof||pass.gap>a.refuge.gap+Math.max(.017,pass.h)){
    run(a,a.refuge,time);
   }else if(hungry&&!fleeing&&time>=a.seekingAfter){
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
    a.coverRun=null;a.homeX=a.x;a.homeZ=a.z;
    a.shelterX=a.shelterZ=null;
    return false;
   }
   a.fear=1;a.alertStage=2;
   // In a rising tide, accept a wet first step towards higher ground.
   const depth=this.level-pass.floor(a.x,a.z);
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
    walk(a,pass,{x,z},trait.run,dt,true);
    r.angle=angle;return true;
   }
   a.speed=a.vx=a.vz=0;a.state=a.stateLabel='cornered';
   return true;
  }
  if(searching){
   a.seekingAfter=time+1.1+.11*(variation(a)%9);
   a.coverGoal=choose(a,pass,this.occupants,false);
  }
  const goal=a.coverGoal;
  if(!goal)return false;
  const target=goal.via??goal;
  // The full route was checked when choosing. Sweep only the next
  // stride on subsequent ticks, including newly placed obstructions.
  const speed=trait.run*(fleeing?1:.48);
  const f=Math.min(1,speed*dt/Math.max(1e-7,distance(a,target)));
  if(!available(a,goal,this.occupants)||!pass.fit(goal.x,goal.z,true)||
     !pass.clear(a,a.x+(target.x-a.x)*f,a.z+(target.z-a.z)*f)){
   a.coverGoal=null;return false;
  }
  walk(a,pass,target,speed,dt,false);
  if(distance(a,target)<1e-6){
   if(goal.via)delete goal.via;
   else if(pass.fit(a.x,a.z,true)){goal.gap=pass.gap;hide(a,goal,time,pass);}
   else a.coverGoal=null;
  }
  return true;
 }
}
