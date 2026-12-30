import {shoreExposure} from './ocean.js';
import {randomSequence} from './family.js';
import {advanceGaze,notice,visibleTarget} from './animal-attention.js';
import {advanceAlarm,exert,observeDanger,power,respondToCue} from './wildlife-defence.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {gulfSector} from './wildlife-presence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {surfaceStride,striderPose} from './surface-stride.js';
import {surfaceSupply,skimEmergence} from './swale-emergence.js';

const {sin,cos,hypot,min,max,atan2,PI}=Math;
const sat=x=>max(0,min(1,x));
export function surfaceHabitat(bed,level,salt){
 return sat((level-bed-.003)/.032)*sat((.31-salt)/.14);
}

// One survey position per separated pool sample. Each is an open
// succession of independent adult visits, with a staggered time origin.
// A held or recently displaced animal cannot be replaced by a new survey.
export function surfaceSites(swales,rng,key){
 return swales.map(({x,z},i)=>{
  const d=.42*rng(),angle=2*PI*rng();
  return {kind:'water-strider',commonName:'Water strider',scientific:'Gerridae',
   site:key+'/water-strider/'+i,seed:rng()*4294967296>>>0,offset:rng(),interval:4+5*rng(),
   homeX:x+d*cos(angle),homeZ:z+d*sin(angle),present:false};
 });
}
// A survey without the wave field still sees the sheltered tide used
// by the ocean at this distance inland.
function tideAt(ctx,x,z){
 const d=ctx.land.shoreDistance?.(x,z);
 return (ctx.sea?.seaLevel??ctx.seaLevel)*(d==null?1:shoreExposure(d).tideFactor);
}
function levelAt(ctx,x,z){
 return ctx.sea?.height?.(x,z)??tideAt(ctx,x,z);
}

function arrival(site,ctx,cycle,age){
 const {land}=ctx,{homeX:x,homeZ:z,seed}=site;
 const rng=randomSequence(seed^Math.imul(cycle,0x9e3779b1));
 const level=levelAt(ctx,x,z),bed=land.height(x,z);
 const salt=land.environment(x,z,bed).salinity;
 const rank=rng(),foodSector=gulfSector({x,z});
 const supply=surfaceSupply(ctx.ecology,foodSector);
 const a={...site,cycle,rank,foodSector,x,y:level,z,bed,surface:level,id:site.site+'/'+cycle};
 if(rank>=surfaceHabitat(bed,level,salt)*supply)return a;
 const size=.009+.005*rng(),phase=rng();
 Object.assign(a,{size,densityKgM3:905,pace:.113,adult:true,present:true,
  y:level+.207*size,yaw:rng()*2*PI,vx:0,vy:0,vz:0,bearing:2*PI*rng(),cadence:1.3+rng(),cross:2*PI*rng(),
  skate:{phase,spin:0,drive:0,turn:0,grasp:0,contacts:0,planted:[]},
  encounterSeed:rng()*4294967296>>>0,hazard:-Math.log(1-rng()),state:'gliding'});
 // Settle the fast contact and stroke cycle with a finite portion of
 // this visit. No retroactive flow, danger or charges to the food web.
 const seconds=min(age/.08,6+16*rng());
 if(seconds)replay(a,seconds,ctx);
 // Sector creation can precede the water solver. In that case the
 // opening height is relative to the still tide. Resolve the missing
 // wave displacement once, before the very first dynamics tick.
 if(!ctx.sea?.height&&a.skate.contacts&&!a.skate.walking)a.initialY=a.y;
 return a;
}

function replay(a,seconds,ctx){
 const still={land:ctx.land,seaLevel:levelAt(ctx,a.x,a.z),
  flow:ctx.flow??ctx.sea?.flow?.(a.x,a.z),ecology:ctx.ecology,surfaceTension:ctx.surfaceTension};
 const n=Math.ceil(seconds*24),dt=seconds/n;
 for(let i=1;i<=n;i++){
  still.time=ctx.time-(n-i)*dt;
  const {x,y,z}=a;
  move(a,dt,still,true);
  checkReturnStep(a,x,y,z,still.land,a.surface,still.time);
 }
}

function surveySite({kind,commonName,scientific,site,seed,offset,interval,homeX,homeZ}){
 return {kind,commonName,scientific,site,seed,offset,interval,homeX,homeZ,present:false};
}

// A carried visitor may reach another stretch before the next wildlife
// step. Move the individual once, leaving the original visit vacant.
// The destination gains no extra source of future arrivals.
export function transferStriders(sim){
 for(const [key,source] of sim.sectorRecords){
  if(!source.striders)continue;
  for(let i=source.striders.length-1;i>=0;i--){
   const a=source.striders[i];
   if(!a.present||a.carried||a.alive===false)continue;
   const gulf=gulfSector(a);
   const next=sim.land?.shoreDistance?.(a.x,a.z)>=175?'bay:'+gulf.slice(5):gulf;
   if(key===next)continue;
   const target=sim.sectorRecords.get(next);
   if(!target)continue;
   if(a.transferred)source.striders.splice(i,1);
   else source.striders[i]={...surveySite(a),cycle:a.cycle,id:a.site+'/vacant',
    x:a.homeX,z:a.homeZ,y:a.surface,bed:sim.land.height(a.homeX,a.homeZ),surface:a.surface};
   a.transferred=true;
   (target.striders??=[]).push(a);
   if(a.confined)target.hasConfinedSites=true;
  }
 }
}

function move(a,dt,ctx,history){
 const {time,stimuli,land}=ctx;
 if(a.handMemory&&stimuli)watchHandler(a,stimuli,ctx.seaLevel);
 const player=stimuli?.player;
 if(player){
  const p={x:player.x,y:max(player.y-1.62,min(a.y,player.y)),z:player.z};
  const risk=1-hypot(a.x-p.x,a.y-p.y,a.z-p.z)/.52;
  if(risk>0&&visibleTarget(land,a,p))respondToCue(a,observeDanger(a,'player','player',p,risk,time),time,.43);
 }
 a.foodSector=gulfSector(a);
 const food=surfaceSupply(ctx.ecology,a.foodSector),alarm=a.releaseAlarm;
 // Search a changing patch around the last suitable stretch of film.
 // After displacement, hunt at the new pond rather than crossing land
 // to recover the old coordinates.
 if(hypot((a.patchX??a.homeX)-a.x,(a.patchZ??a.homeZ)-a.z)>1.1&&a.surface>a.bed+.004&&!history){
  a.patchX=a.x;a.patchZ=a.z;
 }
 const angle=a.bearing+time*a.cadence;
 const x=(a.patchX??a.homeX)+.134*cos(angle),z=(a.patchZ??a.homeZ)+.108*sin(a.cross+time*a.cadence*.71);
 if(!alarm)notice(a,'surface','movement',x,a.surface,z,.39,time,.3);
 advanceGaze(a,dt,time);
 const dx=alarm?alarm.x:x-a.x,dz=alarm?alarm.z:z-a.z;
 const delta=atan2(dz,dx)-a.yaw;
 const turn=max(-1,min(1,1.7*atan2(sin(delta),cos(delta))));
 const effort=alarm?1:food*sat(hypot(dx,dz)/.08);
 const water=history||ctx.sea?.height?ctx:{...ctx,seaLevel:levelAt(ctx,a.x,a.z)};
 surfaceStride(a,dt,water,effort*power(a),turn);
 if(alarm)advanceAlarm(a,dt,effort);
 else exert(a,effort*.34,dt);
 const s=a.skate;
 a.state=alarm?'evading':s.walking?'walking':a.y<a.surface?'surfacing':s.drive>.14&&s.phase<.235?'rowing':'gliding';
 // Unresolved midges surfacing in the area swept by the grasping legs.
 // A strike requires actual contact. No access through air or at depth.
 if(!alarm&&s.grasp&&food&&a.y>a.surface&&ctx.elapsedHours!==0){
  // Poisson encounters in swept area. Persist the residual hazard
  // across step boundaries, travel and saves.
  a.hazard-=dt*food*.5*s.grasp*(.45+min(1,a.speed/.05));
  if(a.hazard<=0){
   const rng=randomSequence(a.encounterSeed);
   a.encounterSeed=rng()*4294967296>>>0;
   a.hazard-=Math.log(1-rng());
   if(history)return;
   const [fx,,fz]=striderPose(a).legs[0].tip,bed=land.height(fx,fz);
   // A strider carried out to sea cannot draw on the pond's larvae.
   const fit=surfaceHabitat(bed,a.surface,land.environment(fx,fz,bed).salinity);
   if(rng()<fit&&skimEmergence(ctx.ecology,gulfSector({x:fx,z:fz}))>0)
    notice(a,'emergence','food',fx,a.surface,fz,.73,time,.34);
  }
 }
}

export function stepStriders(sites,dt,ctx){
 for(let i=0;i<sites.length;i++){
  let a=sites[i];
  if(a.carried){delete a.initialY;continue;}
  if(a.handMemory?.until<=ctx.time)delete a.handMemory;
  const {offset,interval}=a;
  const visit=(ctx.bioHours??0)/interval+offset,cycle=Math.floor(visit);
  if(a.cycle!==cycle&&!a.releaseAlarm&&!a.handMemory&&!a.confined){
   if(a.transferred)sites.splice(i--,1);
   else sites[i]=arrival(surveySite(a),ctx,cycle,(visit-cycle)*interval);
   continue;
  }
  if(!a.present||a.alive===false){delete a.elapsedSurface;continue;}
  if(a.initialY!=null&&(dt>0||a.elapsedSurface>0)){
   if(ctx.sea?.height&&a.y===a.initialY&&!a.handMemory&&!a.releaseAlarm){
    const offset=levelAt(ctx,a.x,a.z)-tideAt(ctx,a.x,a.z);
    if(a.surface+offset>a.bed){a.surface+=offset;a.y+=offset;}
   }
   delete a.initialY;
  }
  if(a.elapsedSurface!=null){
   const t=a.elapsedSurface;delete a.elapsedSurface;
   if(t>0)replay(a,min(t,6),ctx);
  }
  if(dt>0)move(a,dt,ctx,false);
 }
}
