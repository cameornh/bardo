import {animalMass,dimensions} from './wildlife-anatomy.js';
import {fluidImpulse,pressure} from './animal-water.js';
import {gulfSector,surveySite,visitDue} from './wildlife-presence.js';
import {canHunt} from './coastal-diets.js';
import {visibleTarget} from './animal-attention.js';
import {advanceAlarm,exert,observeDanger,respondToCue} from './wildlife-defence.js';
import {levelAt} from './swale-surface.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {wingFlight,insectFooting} from './dune-flight.js';
import {checkReturnStep} from './wildlife-travel.js';
import {hawkFrame,bodySize,footTarget,trailAbdomen} from './pondhawk-body.js';

const {hypot,min,max}=Math;
const sat=x=>max(0,min(1,x));

export function quarry(a,ctx,taken,accept){
 const [x,y,z]=hawkFrame(a).head(.04,.03),eye={x,y,z};
 let nearest=3.1,choice;
 for(const p of ctx.prey??[]){
  if(p.guild!=='sandGnats'&&p.guild!=='kelpFlies'||p.isPlaced||p.carried||p.alive===false||
     p.emerged===false||p.airborne===false||p.visibility<=.05||taken?.has(p))continue;
  const d=hypot(x-p.x,y-p.y,z-p.z);
  if(d>=nearest||accept&&!accept(a,p,ctx)||!canHunt(a,p,ctx.ecology)||p.y<=levelAt(ctx,p.x,p.z)||!visibleTarget(ctx.land,eye,p))continue;
  nearest=d;choice=p;
 }
 return choice;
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
  if(a.elapsedFlight){
   const horizon=visitRate?a.interval/visitRate:6;
   advance(a,min(horizon,a.elapsedFlight),{...field,exchange:null},true);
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
