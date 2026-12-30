import {animalMass,dimensions} from './wildlife-anatomy.js';
import {fluidImpulse,pressure} from './animal-water.js';
import {randomSequence} from './family.js';
import {gulfSector,surveySite,visitDue} from './wildlife-presence.js';
import {localStock,reserve} from './coastal-food.js';
import {canHunt} from './coastal-diets.js';
import {consumePrey} from './coastal-ai.js';
import {finishCapture} from './coastal-predators.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {levelAt,surfaceHabitat} from './swale-surface.js';
import {advanceGaze,notice,visibleTarget} from './animal-attention.js';
import {advanceAlarm,exert,observeDanger,respondToCue} from './wildlife-defence.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {wingFlight,insectFooting} from './dune-flight.js';
import {checkReturnStep} from './wildlife-travel.js';
import {hawkFrame,bodySize,footTarget,trailAbdomen,basketContact} from './pondhawk-body.js';

const {sin,cos,hypot,atan2,PI,min,max}=Math,tau=PI*2;
const sat=x=>max(0,min(1,x));

// Sample the same stretches of shoreline as flying midges. Each potential
// visit keeps its own clock even in the absence of a suitable waterline.
export function pondhawkSites(margins,rng,key){
 return margins.map(({x,z},i)=>({
  kind:'eastern-pondhawk',commonName:'Eastern pondhawk',scientific:'Erythemis simplicicollis',
  seed:rng()*4294967296>>>0,site:key+'/eastern-pondhawk/'+i,offset:rng(),
  interval:2+4*rng(),homeX:x,homeZ:z,present:false
 }));
}

// A low lookout needs dry ground next to water. Sample both sides
// of the margin again on each visit, including edits and tide changes.
function bank(ctx,x,z){
 let fit=0,perch,water,clearance=Infinity;
 for(const r of [0,.45,1.1,2.15,3.4]){
  for(let i=0;i<(r?8:1);i++){
   const px=x+r*cos(i*PI/4),pz=z+r*sin(i*PI/4);
   const bed=ctx.land.height(px,pz),level=levelAt(ctx,px,pz);
   if(level>bed){
    const salt=ctx.land.environment(px,pz,bed).salinity;
    const score=surfaceHabitat(bed,level,salt);
    if(score>fit){fit=score;water={x:px,y:level,z:pz};}
   }else if(bed-level>.015&&bed-level+.15*r<clearance){
    clearance=bed-level+.15*r;
    perch={x:px,z:pz,bed};
   }
  }
  if(fit&&perch)break;
 }
 if(perch)perch.water=water;
 return {perch,fit};
}

// Adult visits sample the existing odonate guild. They share its aquatic
// recruitment and the same local ceiling for prey taken in flight.
export function pondhawkSupply(eco,key){
 const stock=id=>max(0,localStock(eco,id,key)-reserve(id));
 const adults=stock('dragonlets'),prey=stock('sandGnats')+stock('kelpFlies');
 return adults/(.19+adults)*prey/(.21+prey);
}

function arrival(site,ctx,cycle,age){
 const {homeX,homeZ}=site,foodSector=gulfSector({x:homeX,z:homeZ});
 const rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1)),rank=rng();
 const bed=ctx.land.height(homeX,homeZ);
 const a={...site,id:site.site+'/'+cycle,rank,cycle,x:homeX,y:bed,z:homeZ,bed,foodSector};
 const supply=pondhawkSupply(ctx.ecology,foodSector);
 if(rank>=supply)return a;
 const {perch,fit}=bank(ctx,homeX,homeZ);
 if(!perch||rank>=supply*fit)return a;
 const size=.038+.006*rng(),phase=tau*rng();
 Object.assign(a,perch,{size,phase,wingSpan:size*1.71,adult:true,male:rng()<.5,
  present:true,guild:'dragonlets',densityKgM3:564,strokeHz:35,strokeLength:.041,
  pace:1.66,vx:0,vy:0,vz:0,y:perch.bed+.139*size,yaw:tau*rng(),stamina:1,energy:.6,
  lookout:perch,state:'resting',buzz:{feet:[],phase,amplitude:0,tilt:0,spin:0,
   swing:0,sideRate:0,elevation:.048,riseRate:0}});
 advance(a,min(age/ecologyHoursPerSecond,4+2*rng()),ctx,true);
 return a;
}

function quarry(a,ctx,taken){
 const [x,y,z]=hawkFrame(a).head(.04,.03),eye={x,y,z};
 let nearest=3.1,choice;
 for(const p of ctx.prey??[]){
  if(p.guild!=='sandGnats'&&p.guild!=='kelpFlies'||p.isPlaced||p.carried||p.alive===false||
     p.emerged===false||p.airborne===false||p.visibility<=.05||taken?.has(p))continue;
  const d=hypot(x-p.x,y-p.y,z-p.z);
  if(d>=nearest||!canHunt(a,p,ctx.ecology)||p.y<=levelAt(ctx,p.x,p.z)||!visibleTarget(ctx.land,eye,p))continue;
  nearest=d;choice=p;
 }
 return choice;
}

function steer(a,ctx,dt,t,prey,history,effort){
 const b=a.buzz,L=bodySize(a),alarm=a.releaseAlarm;
 const aim=prey??a.lookout;
 const focus=prey??(a.airborne?aim:aim.water??aim);
 if(!alarm)notice(a,prey?prey.id:'bank',prey?'food':'shelter',focus.x,focus.y??focus.bed,focus.z,prey?.8:.38,t,.32);
 advanceGaze(a,dt,t);
 // Aim a little ahead of a moving target, keeping it below the head.
 const lead=prey&&!history?min(.14,hypot(aim.x-a.x,aim.z-a.z)/a.pace):0;
 const dx=alarm?alarm.x:aim.x-a.x+(prey?lead*(aim.vx??0)-.13*L*cos(a.yaw):0);
 const dz=alarm?alarm.z:aim.z-a.z+(prey?lead*(aim.vz??0)-.13*L*sin(a.yaw):0);
 const range=hypot(dx,dz),delta=atan2(dz,dx)-a.yaw;
 b.spin+=((range>.35*L?atan2(sin(delta),cos(delta))*11:0)-b.spin)*-Math.expm1(-dt*19);
 a.yaw+=b.spin*dt;
 const water=levelAt(ctx,a.x,a.z);
 const target=prey?aim.y+.11*L+lead*(aim.vy??0):aim.bed+.139*L;
 const dy=alarm?.37:max(target,water+min(.14,range),a.bed+min(.16,range*.55))-a.y;
 const landing=!alarm&&!prey&&range<.27*L&&dy>-.085*L&&water<a.bed;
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
  const lift=dt*9.81*wet*1000/a.densityKgM3;
  a.vy+=lift-dt*9.81*wet;
  pressure(cell,lift*m);
  const drag=-Math.expm1(-dt*wet*(43+180*Math.abs(a.vy-cell.v)));
  fluidImpulse(a,m,cell,(cell.u-a.vx)*drag,(cell.v-a.vy)*drag,(cell.w-a.vz)*drag,drag);
 }
 wingFlight(a,dt,ctx,dx,dy,dz,alarm?.speed??a.pace*(prey?effort:1),landing,water-.061*L,1-wet);
 insectFooting(a,null,ctx.land,dt,hawkFrame,footTarget,6);
 trailAbdomen(a,dt,ctx.land,(a.vx-vx)/dt,(a.vy-vy)/dt,(a.vz-vz)/dt);
 if(a.confined||history)checkReturnStep(a,x,y,z,ctx.land,water,t);
 a.airborne=!b.feet.some(Boolean)&&a.y>water;
 a.state=alarm?'evading':!a.airborne?'resting':prey?'hawking':'returning';
 if(alarm)advanceAlarm(a,dt);
 else exert(a,.49*b.amplitude**2,dt);
 if(a.state!=='hawking'||hypot(a.x-prey.x,a.y-prey.y,a.z-prey.z)>.4*L+prey.len)return false;
 const gain=.12*min(1,(prey.len/.006)**3);
 if(history){
  // Historical consumption is already in the regional balance. Only
  // reconstruct the hunter's recovery, leaving today's prey untouched.
  if(!basketContact(a,prey))return false;
  finishCapture(a,{...prey},gain,t);
  return true;
 }
 return ctx.elapsedHours!==0&&consumePrey(a,prey,gain,{...ctx,time:t,waterHeightAtFn:(_,land,x,z)=>levelAt(ctx,x,z)});
}

function advance(a,seconds,ctx,history){
 if(!(seconds>0))return;
 const {solarHour=12,airTemperature=26}=ctx.land.climate??{};
 const daylight=sat(5*sin(PI*(solarHour-6)/12));
 const effort=daylight*sat((airTemperature-12)/10)*sat((13-ctx.windSpeed)/5);
 const steps=Math.ceil(60*seconds),dt=seconds/steps;
 const taken=history?new Set():null;
 let prey;
 for(let i=0;i<steps;i++){
  const t=ctx.time-(steps-i-1)*dt;
  if(i%6===0){
   prey=!a.releaseAlarm&&effort>0&&!(a.digestUntil>t)?quarry(a,ctx,taken):null;
   if(!prey&&!a.releaseAlarm){
    const {x,z}=a.lookout;
    a.lookout.bed=ctx.land.height(x,z);
    if(hypot(a.x-x,a.z-z)>4||a.lookout.bed<=levelAt(ctx,x,z))
     a.lookout=bank(ctx,a.x,a.z).perch??{x:a.x,z:a.z,bed:max(a.bed,levelAt(ctx,a.x,a.z))};
   }
  }
  if(steer(a,ctx,dt,t,prey,history,effort)){taken?.add(prey);prey=null;}
 }
}

export function stepPondhawks(sites,dt,ctx){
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
   advance(a,min(6,a.elapsedFlight),{...field,exchange:null},true);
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
