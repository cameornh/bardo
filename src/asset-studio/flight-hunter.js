import {localStock,reserve,changeFood,PATCH_COUNT} from './coastal-food.js';
import {fliesPerSector,gnatsPerSector} from './coastal-fliers.js';
import {animalMass,dimensions} from './wildlife-anatomy.js';
import {fluidImpulse,pressure} from './animal-water.js';
import {gulfSector,surveySite,visitDue} from './wildlife-presence.js';
import {canHunt} from './coastal-diets.js';
import {advanceGaze,notice,visibleTarget} from './animal-attention.js';
import {advanceAlarm,exert,observeDanger,respondToCue} from './wildlife-defence.js';
import {levelAt} from './swale-surface.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {wingFlight,insectFooting,approachRate} from './dune-flight.js';
import {checkReturnStep} from './wildlife-travel.js';
import {hawkFrame,bodySize,footTarget,trailAbdomen} from './pondhawk-body.js';

const {hypot,min,max,atan2,sin,cos}=Math;
const sat=x=>max(0,min(1,x));

// The caller checks physical contact. Visiting hunters take a
// representative from the same local flight, once per capture.
export function captureFlier(a,p,ctx,history,hunter){
 const eco=ctx.ecology,key=p.foodSector??p.sectorKey??gulfSector(p);
 if(!eco||p.alive===false||p.carried||!['sandGnats','kelpFlies'].includes(p.guild))return false;
 const mass=animalMass(p),m=animalMass(a);
 const count=p.guild==='kelpFlies'?fliesPerSector:gnatsPerSector;
 // One representative from the local adult flight census. An open
 // visitor carries the catch out of the regional food inventory.
 const amount=max(0,localStock(eco,p.guild,key)-reserve(p.guild))/(count*PATCH_COUNT);
 if(!history){
  if(!eco?.flierBudgets?.[p.guild]||ctx.elapsedHours===0||ctx.paused)return false;
  const debit=-changeFood(eco,p.guild,key,-amount);
  if(!(debit>0))return false;
  const losses=eco.flierBudgets[p.guild].predators;
  losses[hunter]=(losses[hunter]??0)+debit;
  eco.energyFlow.stageExported+=debit;
  eco.energyFlow.captures++;
  p.alive=false;p.visibility=0;p.deathCause='predation';
 }
 // Perfectly inelastic capture. Account for prey momentum once.
 for(const k of ['vx','vy','vz'])a[k]=(m*a[k]+mass*(p[k]??0))/(m+mass);
 return true;
}

export function quarry(a,ctx,taken,accept,origin,nearest=3.1){
 const [x,y,z]=origin??hawkFrame(a).head(.04,.03),eye={x,y,z};
 let choice;
 for(const p of ctx.prey??[]){
  if(p.guild!=='sandGnats'&&p.guild!=='kelpFlies'||p.isPlaced||p.carried||p.alive===false||
     p.emerged===false||p.airborne===false||p.visibility<=.05||taken?.has(p))continue;
  const d=hypot(x-p.x,y-p.y,z-p.z);
  if(d>=nearest||accept&&!accept(a,p,ctx)||!canHunt(a,p,ctx.ecology)||p.y<=levelAt(ctx,p.x,p.z)||!visibleTarget(ctx.land,eye,p))continue;
  nearest=d;choice=p;
 }
 return choice;
}

// Approach a perch, a flower or a moving target with the same inertial
// turn and lift limits. The last body length uses the actual mouth.
export function approach(a,ctx,t,dt,flight,prey,q,history,elapsed,aim,home,water,mouth){
 const L=bodySize(a),b=a.buzz,alarm=a.releaseAlarm;
 if(!alarm)notice(a,aim.id??(home?'nest':'strand'),home||aim.shelter?'shelter':'food',aim.x,aim.y,aim.z,prey?.85:.5,t,.28);
 advanceGaze(a,dt,t);
 // Match the fly's velocity even at short range. The position servo
 // applies approachRate * error, so a lead of 1/approachRate gives
 // the target speed when both bodies are already in contact.
 const lead=prey&&!history?elapsed+max(1/approachRate,min(.12,hypot(aim.x-a.x,aim.z-a.z)/a.pace)):0;
 const dx=alarm?alarm.x:aim.x-a.x+lead*(aim.vx??0);
 const dz=alarm?alarm.z:aim.z-a.z+lead*(aim.vz??0);
 const range=hypot(dx,dz),delta=atan2(dz,dx)-a.yaw;
 b.spin+=((range>.4*L?atan2(sin(delta),cos(delta))*11:0)-b.spin)*-Math.expm1(-dt*19);
 a.yaw+=dt*b.spin;
 const target=aim.y+(prey?.18:.222)*L+lead*(b.track?.vy??0);
 const dy=alarm?.36:max(target,water+min(.21,range),a.bed+min(.26,range*.49))-a.y;
 // Centre the mouth on a small flower. Keep turning
 // toward the flower while the wings correct the last few millimetres.
 const tip=q&&range<2*L?mouth(a):null;
 const sx=tip?q.x-tip[0]:dx,sz=tip?q.z-tip[2]:dz;
 const reach=q?.68*q.r:.32*L;
 const landing=!alarm&&(home||q)&&hypot(sx,sz)<reach&&Math.abs(dy)<.12*L&&water<aim.y;
 moveHunter(a,ctx,dt,t,history,sx,dy,sz,alarm?.speed??a.pace*(home?1:flight),landing,water,q);
 return {landing,range};
}

// Shared airborne pursuit, water entry, foot planting and the
// acceleration of the trailing abdomen. Steering supplies a desired
// displacement and a possible landing surface, never a new position.
export function moveHunter(a,ctx,dt,t,history,dx,dy,dz,speed,landing,water,support=null){
 const L=bodySize(a),b=a.buzz;
 const {x,y,z,vx,vy,vz}=a;
 // A submerged thorax displaces water and damps the launch. The
 // wing roots clear the interface before the whole body emerges.
 let wet=0;
 if(water>a.bed&&y-water<.12*L){
  const size=dimensions(a),m=animalMass(a,size);
  wet=sat(.5+(water-y)/size.h);
  const flow=ctx.sea?.flow?.(a.x,a.z);
  const cell=ctx.exchange?.at(a.x,a.z,water,a.bed,flow)??
   {u:flow?.x??0,v:flow?.y??0,w:flow?.z??0,mass:Infinity,jx:0,jy:0,jz:0};
  const volume=Math.PI/6*size.l*size.w*size.h+(a.provision?.volume??0);
  const lift=dt*9.81*wet*1000*volume/m;
  a.vy+=lift-dt*9.81*wet;
  pressure(cell,lift*m);
  const drag=-Math.expm1(-dt*wet*(43+180*Math.abs(a.vy-cell.v)));
  fluidImpulse(a,m,cell,(cell.u-a.vx)*drag,(cell.v-a.vy)*drag,(cell.w-a.vz)*drag,drag);
 }
 wingFlight(a,dt,ctx,dx,dy,dz,speed,landing,water-.061*L,1-wet);
 insectFooting(a,support,ctx.land,dt,hawkFrame,footTarget,6);
 trailAbdomen(a,dt,ctx.land,(a.vx-vx)/dt,(a.vy-vy)/dt,(a.vz-vz)/dt);
 if(a.confined||history)checkReturnStep(a,x,y,z,ctx.land,water,t);
 a.airborne=!b.feet.some(Boolean)&&a.y>water;
 if(a.releaseAlarm)advanceAlarm(a,dt);
 else exert(a,.49*b.amplitude**2,dt);
}

export function stepHuntingVisits(sites,dt,ctx,arrival,advance,visitRate){
 const {land,seaLevel}=ctx;
 // Keep the offshore datum immutable while sampling the moving
 // surface at the animal for each substep.
 const field={...ctx,windSpeed:ctx.windSpeed??land.climate?.prevailingWindSpeed??0};
 for(let i=0;i<sites.length;i++){
  const a=sites[i];
  if(a.carried)continue;
  const due=visitDue(a,ctx);
  if(due){
   if(a.transferred)sites.splice(i--,1);
   else sites[i]=arrival(surveySite(a),{...field,exchange:null},due.cycle,due.age);
   continue;
  }
  if(!a.present||a.alive===false)continue;
  const elapsed=a.elapsedHunt??a.elapsedFlight??a.elapsedScrub;
  if(elapsed!=null){
   const horizon=visitRate?a.interval/visitRate:6;
   if(elapsed>0)advance(a,min(horizon,elapsed),{...field,exchange:null},true);
   delete a.elapsedScrub;
   delete a.elapsedHunt;
   delete a.elapsedFlight;
  }
  if(!(dt>0))continue;
  if(a.handMemory&&ctx.stimuli)watchHandler(a,ctx.stimuli,seaLevel);
  const p=ctx.stimuli?.player;
  if(p){
   const risk=1-hypot(a.x-p.x,a.y-p.y,a.z-p.z)/.61;
   if(risk>0&&visibleTarget(land,a,p))respondToCue(a,observeDanger(a,'player','player',p,risk,ctx.time),ctx.time,.4);
  }
  a.foodSector=gulfSector(a);
  advance(a,dt,field,false);
 }
}
