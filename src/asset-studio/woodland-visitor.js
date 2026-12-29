import {ALONG_DIR_X,ALONG_DIR_Z,INLAND_DIR_X,INLAND_DIR_Z,normalizeClimate} from './coastal-climate.js';
import {nightSearch,woodlandAccess} from './woodland-foraging.js';
import {driveWalker,sampleStride} from './ground-stride.js';
import {broodTarget,broodPoint,raidBrood} from './coastal-reproduction.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {raccoonFrame,muzzleReach,raccoonParts} from './raccoon-form.js';
import {notice} from './animal-attention.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {respondToCue} from './wildlife-defence.js';
import {stepEscape} from './island-shore/release-response.js';
import {advanceReserves,packReserves,reserveRates} from './wildlife-metabolism.js';
import {digestRaidFood} from './coastal-raid-food.js';
import {randomSequence} from './family.js';

const {sin,cos,hypot,atan2,min,max}=Math;
const input=[],rates=[],result=[];
function metabolism(a,dt,ctx){
 packReserves(a,dt,ctx,0,input);
 reserveRates(input,0,rates,0);
 advanceReserves(input,rates,result);
 if(a.raidFood)digestRaidFood(a,input,result);
 [a.energy,a.satiation,a.stamina]=result;
 a.fatigue=1-a.stamina;
 // Food outside the beach budget enters only at the woodland refuge.
 if(a.state==='resting'&&hypot(a.x-a.homeX,a.z-a.homeZ)<1)
  a.satiation+=min(.078*dt,max(0,a.full-a.satiation));
 a.hunger=a._calcHunger=1-a.satiation;
}

// Sample patrols of the dry strand along the edge of each home range.
// The search centre is a habitat coordinate, never a known nest position.
function rangePoint(a,effort,phase){
 const u=15*sin(phase),v=3.5*cos(phase);
 return {x:a.homeX+effort*(a.flatX-a.homeX+ALONG_DIR_X*u+INLAND_DIR_X*v),
  z:a.homeZ+effort*(a.flatZ-a.homeZ+ALONG_DIR_Z*u+INLAND_DIR_Z*v)};
}

const solarSeconds=24/ecologyHoursPerSecond;
function intention(a,target,ctx,effort,dt){
 a.feedTimer=max(0,(a.feedTimer??0)-dt);
 a.route+=a.rate*dt*effort;
 const p=target?broodPoint(target,ctx.land):rangePoint(a,effort,a.route);
 const dx=p.x-a.x,dz=p.z-a.z,d=hypot(dx,dz);
 const gap=d-(target?muzzleReach(a,p.y):.04);
 if(target)notice(a,target.id??target.parent?.id,'food',p.x,p.y,p.z,.82,ctx.time,.8);
 const resting=!effort&&d<.24;
 a.state=a.feedTimer?'feeding':resting?'resting':target?'stalking':effort?'searching':'returning';
 if(!a.feedTimer)a.stateLabel=a.state;
 const speed=a.feedTimer||resting?0:min(a.pace*(.68+.32*a.stamina),max(-.12,2.7*gap));
 const heading=resting||a.feedTimer?a.yaw:atan2(dz,dx);
 return {speed,heading,stoop:target?min(1,max(0,1.45-gap/a.len)):a.feedTimer?.88:0};
}

// The open-boundary approximation omits individual encounters. Regional
// brood losses already cover that search. Retain transit time, digestion,
// travel phase and the terrain limit, then resolve the last half-second
// with planted feet and tail contacts. Active saves bypass this entirely.
export function rangeHistory(a,land,seconds,confined=false){
 const climate=normalizeClimate(land.climate),seaLevel=climate.seaLevelOffset;
 const ctx={land,seaLevel,time:0},frame=raccoonFrame(a);
 const days=max(0,Math.floor(seconds/solarSeconds)-1);
 if(days){
  // Bound the history of a long absence. Integrate older search angles
  // with the local photoperiod and spend any remaining traced meal first.
  let night=0;
  for(let i=0;i<96;i++)night+=nightSearch({...climate,solarHour:(i+.5)/4})/96;
  a.route+=days*solarSeconds*night*a.rate;
  seconds-=days*solarSeconds;
  metabolism(a,days*solarSeconds,ctx);
 }
 a.gazeWeight=a.gazeYaw=a.gazePitch=a.stoop=0;
 while(seconds>1e-8){
  const coarse=seconds>.50001;
  const dt=coarse?min(.5,seconds-.5):min(.05,seconds);
  const solarHour=(climate.solarHour+48-(seconds-.5*dt)*ecologyHoursPerSecond)%24;
  const effort=nightSearch({...climate,solarHour});
  metabolism(a,dt,ctx);
  const order=intention(a,null,ctx,effort,dt);
  if(!confined){
   if(coarse){
    const delta=order.heading-a.yaw;
    a.yaw+=max(-frame.maxTurn*dt,min(frame.maxTurn*dt,atan2(sin(delta),cos(delta))));
    a.speed=order.speed*max(0,cos(delta));
    const x=a.x+dt*a.speed*cos(a.yaw),z=a.z+dt*a.speed*sin(a.yaw);
    if(a.speed===0||land.height(x,z)>seaLevel+frame.minFreeboard){a.x=x;a.z=z;}
    else a.speed=0;
   }else{
    if(!a.stride){
     a.y=land.height(a.x,a.z)+frame.base;
     a.vx=a.speed*cos(a.yaw);a.vz=a.speed*sin(a.yaw);
    }
    driveWalker(a,dt,ctx,order);
   }
  }
  seconds-=dt;
 }
}

export function seedRaccoons(land,worldAtShore,mid,key,seed){
 if(!woodlandAccess(seed,key))return [];
 const rnd=randomSequence(seed^Math.imul(Number(key.slice(5)),39233)^0xd1fb);
 const climate=normalizeClimate(land.climate),level=climate.seaLevelOffset;
 const along=mid+10*(rnd()-.5);
 let low=Infinity,flatX,flatZ;
 const clearance=.36+.65*rnd();
 for(let d=5;d<=42;d+=2){
  const [x,z]=worldAtShore(land,d,along),y=land.height(x,z)-level;
  if(y<.19||Math.abs(y-clearance)>=low)continue;
  low=Math.abs(y-clearance);flatX=x;flatZ=z;
 }
 if(!Number.isFinite(low))return [];
 const [homeX,homeZ]=worldAtShore(land,44+14*rnd(),along);
 if(land.height(homeX,homeZ)<level+.19)return [];
 const len=.47+.1*rnd(),phase=2*Math.PI*rnd(),rank=rnd();
 const a={kind:'raccoon',speciesId:'raccoon',guild:'raccoons',id:key+'/raccoon',foodSector:key,
  commonName:'Raccoon',scientific:'Procyon lotor',lifeStage:'adult',alive:true,present:true,emerged:true,visibility:1,
  size:len,len,width:.35*len,height:.74*len,densityKgM3:340,phase,rank,pace:.86+.14*rank,walkCruise:1.11,
  flatX,flatZ,homeX,homeZ,route:2*Math.PI*rnd(),rate:(.025+.013*rnd())*(rnd()<.5?-1:1),
  full:.4+.26*rnd(),energy:1,satiation:0,stamina:1,speed:0,vy:0};
 a.perch=raccoonFrame(a).base;
 // Start at the midday refuge in the previous solar cycle. The phase
 // is uniform on the route, including before the first live step.
 Object.assign(a,{x:homeX,y:land.height(homeX,homeZ)+a.perch,z:homeZ,vx:0,vz:0,
  yaw:atan2(flatZ-homeZ,flatX-homeX)+phase-3,state:'resting',satiation:a.full});
 rangeHistory(a,land,(24+(12+climate.solarHour)%24)/ecologyHoursPerSecond);
 return [a];
}

export function stepRaccoons(list,dt,ctx){
 const effort=nightSearch(ctx.land.climate);
 for(const a of list){
  if(!a.present||!a.alive||a.carried||ctx.paused)continue;
  if(!a.stride)driveWalker(a,0,ctx);
  if(!(dt>0))continue;
  metabolism(a,dt,ctx);
  if(a.handMemory&&ctx.stimuli)watchHandler(a,ctx.stimuli,ctx.seaLevel);
  ctx.stimuli?.senseThreat?.(a,null,ctx.seaLevel);
  respondToCue(a,a.attention,ctx.time);
  if(a.releaseAlarm){a.foraging=false;stepEscape(a,dt,ctx);continue;}
  a.foraging=effort>0&&!a.feedTimer&&a.hunger>=.34;
  const target=a.foraging&&broodTarget(a,ctx,36);
  driveWalker(a,dt,ctx,intention(a,target,ctx,effort,dt));
  if(target)raidBrood(a,target,ctx);
 }
}

export function drawRaccoons(list,camera,limit,out,oval,record,focalPixels,outside,lag,display,land){
 for(const raw of list){
  if(!raw.present||raw.alive===false||outside?.(raw))continue;
  const a=sampleStride(raw,lag),range=min(limit,55);
  const d=camera?hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
  if(d>=range)continue;
  const first=out.length,alpha=min(1,5*(1-d/range));
  const dy=display&&land&&display!==land&&!a.carried?display.height(a.x,a.z)-land.height(a.x,a.z):0;
  for(const {center:c,x,z,l,h,w,color,mark,materialId} of raccoonParts(a,!focalPixels||a.len*focalPixels>d*90)){
   const eye=materialId==='fauna-eye-gloss';
   const e=oval(out,c.x,c.y+dy,c.z,x.x*l,x.y*l,x.z*l,z.x*w,z.y*w,z.z*w,h/w,...color,alpha,.02,0,eye?.10:.73,0,0,0);
   if(e){
    e.materialId=materialId;
    if(mark)e.skinParent=null;
   }
  }
  record?.(raw,first,out.length);
 }
}
