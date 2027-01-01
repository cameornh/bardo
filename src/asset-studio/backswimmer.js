import {randomSequence} from './family.js';
import {surfaceHabitat,levelAt} from './swale-surface.js';
import {surfaceSupply,skimEmergence} from './swale-emergence.js';
import {pondSites,stepPondVisitors,watchBank} from './pond-visitors.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {gulfSector} from './wildlife-presence.js';
import {advanceAlarm,exert,power} from './wildlife-defence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {advanceGaze,notice} from './animal-attention.js';
import {row} from './backswimmer-body.js';
import {rowers} from './pond-hunters.js';

const {cos,sin,hypot,atan2,PI,min,max}=Math;
const sat=x=>max(0,min(1,x));

export function backswimmerSites(swales,rng,key){
 return pondSites(swales,rng,key,'backswimmer','Backswimmer','Notonectidae',1.3,.7);
}

function arrival(site,ctx,cycle,age){
 const {homeX:x,homeZ:z,seed}=site,bed=ctx.land.height(x,z),surface=levelAt(ctx,x,z);
 const rng=randomSequence(seed^Math.imul(cycle,0x9e3779b1)),rank=rng(),foodSector=gulfSector({x,z});
 const a={...site,cycle,rank,x,z,bed,surface,foodSector,id:site.site+'/'+cycle};
 const salt=ctx.land.environment(x,z,bed).salinity;
 const plan=rowers[site.kind],size=plan.length+plan.spread*rng();
 const habitat=surfaceHabitat(bed,surface,salt)*sat((surface-bed-plan.clearance*size)/(plan.room*size));
 if(rank>=habitat*surfaceSupply(ctx.ecology,foodSector))return a;
 Object.assign(a,{present:true,adult:true,size,densityKgM3:1016,pace:.1,y:surface-.13*size,
  vx:0,vy:0,vz:0,yaw:rng()*2*PI,bearing:rng()*2*PI,cadence:1.1+1.1*rng(),state:'breathing',
  encounterSeed:rng()*4294967296>>>0,hazard:-Math.log(1-rng()),
  oars:{...plan.stroke,air:1,capacity:plan.capacity+.016*rng(),phase:2*PI*rng(),spin:0,pitch:-.28,nod:0,
   incline:0,turn:0,drive:0,hold:0,grip:0}});
 replay(a,age/ecologyHoursPerSecond,ctx);
 if(!ctx.sea?.height&&a.y>bed+size)a.initialY=a.y;
 return a;
}

// The visit starts at the interface. Integrate its actual elapsed time
// against the local column, without billing past meals or impulses twice.
function replay(a,seconds,ctx){
 // Confinement and handling can extend a visit across many survey
 // periods. Bound catch-up to one visit, retaining that same body.
 seconds=min(seconds,a.interval/ecologyHoursPerSecond);
 const env={land:ctx.land,ecology:ctx.ecology,seaLevel:ctx.seaLevel,sea:ctx.sea,flow:ctx.flow};
 // Align decision times to the end of the visit, including the first
 // partial step after arrival. Retain substep lengths on a revisit.
 const n=Math.ceil(seconds*30);
 for(let i=n-1;i>=0;i--){
  const dt=i===n-1?seconds-i/30:1/30;
  env.time=ctx.time-i/30;
  const {x,y,z}=a;
  move(a,dt,env,true);
  checkReturnStep(a,x,y,z,env.land,a.surface,env.time);
 }
}

// Expected intersections with ascending midges in the upper water
// column. Each jaw or grasping tip sweeps a disc through the relative flow.
// The substrate and air both cut off access to this prey.
function intercept(a,dt,ctx,history,food){
 const plan=rowers[a.kind],L=a.size*(a.sizeScale??1);
 const flow=ctx.flow??ctx.sea?.flow?.(a.x,a.z);
 const travel=dt*hypot(a.vx-(flow?.x??0),a.vy-(flow?.y??0)-.014,a.vz-(flow?.z??0));
 const volume=PI*(L*plan.reach)**2*travel;
 for(const [x,y,z] of plan.contacts(plan.pose(a))){
  const depth=a.surface-y;
  if(depth<0||depth>.095||y<=a.bed)continue;
  // Effective encounters per cubic metre in a fully supplied patch.
  a.hazard-=volume*food*310000*sat((.095-depth)/.04);
  if(a.hazard>0)continue;
  const rng=randomSequence(a.encounterSeed);
  a.encounterSeed=rng()*4294967296>>>0;
  a.hazard-=Math.log(1-rng());
  const bed=ctx.land.height(x,z);
  if(y<=bed||rng()>=surfaceHabitat(bed,a.surface,ctx.land.environment(x,z,bed).salinity))return;
  a.oars.hold=.23;
  if(!history&&skimEmergence(ctx.ecology,gulfSector({x,z}))>0)
   notice(a,'emergence','food',x,y,z,.82,ctx.time,.33);
  return;
 }
}

function move(a,dt,ctx,history){
 const {time}=ctx,s=a.oars,plan=rowers[a.kind];
 if(!history)watchBank(a,ctx);
 a.foodSector=gulfSector(a);
 const food=surfaceSupply(ctx.ecology,a.foodSector),alarm=a.releaseAlarm;
 if(hypot((a.patchX??a.homeX)-a.x,(a.patchZ??a.homeZ)-a.z)>.52&&a.surface>a.bed+.025){
  a.patchX=a.x;a.patchZ=a.z;
 }
 const L=a.size*(a.sizeScale??1),depth=a.surface-a.y;
 const angle=a.bearing+time*a.cadence;
 const x=(a.patchX??a.homeX)+.102*cos(angle),z=(a.patchZ??a.homeZ)+.098*sin(.71*angle);
 const oxygen=sat((s.air-.2)/.43),bottom=max(0,a.surface-a.bed-1.1*L);
 // Hunt a band below the film. Low reserves reduce the downward
 // stroke until the air pocket lifts the tail to the atmosphere.
 const search=min(bottom,alarm?.235:plan.depth+plan.range*sin(angle));
 const target=oxygen*search;
 if(!alarm)notice(a,'pond','movement',x,a.surface-target,z,.44,time,.31);
 advanceGaze(a,dt,time);
 const dx=alarm?alarm.x:x-a.x,dz=alarm?alarm.z:z-a.z;
 const d=atan2(dz,dx)-a.yaw;
 const turn=max(-1,min(1,1.45*atan2(sin(d),cos(d))));
 const dive=max(-1,min(1,(target-depth)/(1.5*L)));
 const wet=sat(.5+depth/(.275*L))*sat((a.surface-a.bed)/(.5*L));
 // Station keeping starts outside a resting radius. A cruising
 // hunter also rows through the search patch when it is undisturbed.
 const range=hypot(dx,dz),thrust=plan.cruise+plan.pursuit*sat((range-plan.wait*L)/.075);
 const effort=wet*(alarm?1:sat(food+.36)*thrust)*oxygen*(1-.68*s.grip);
 row(a,dt,ctx,effort*power(a),turn,-.12-.91*dive);
 if(alarm)advanceAlarm(a,dt,effort);
 else exert(a,effort*.35,dt);
 a.state=!wet?'stranded':alarm?'evading':s.hold?'grasping':s.air<.26?'surfacing':
  a.surface-a.y<.22*L?'breathing':s.drive>.28&&sin(s.phase)>0?'rowing':'gliding';
 if(!alarm&&wet&&food&&!s.hold&&ctx.elapsedHours!==0)intercept(a,dt,ctx,history,food);
}

export function stepRowers(sites,dt,ctx){
 stepPondVisitors(sites,dt,ctx,arrival,replay,move);
}
export {stepRowers as stepBackswimmers};
