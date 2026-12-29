import {randomSequence} from './family.js';
import {animalMass} from './wildlife-anatomy.js';
import {castDensity,castThickness,castMass,depositCast,hours} from './crab-development.js';
import {PATCH_COUNT} from './coastal-food.js';
import {admit,capacity,deposit,survival,oxygenAccess,thermal,reserveFraction} from './raft-feeding.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {INLAND_DIR_X,INLAND_DIR_Z,ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {stirredFraction} from './raft-habitat.js';
import {broadsideSpeed} from './island-shore/water-entry.js';
import {blocked,barriers} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';
import {orange} from './raft-limbs.js';
import {ageBrood,broodInterval,firstFill,firstWidth,swimmer} from './raft-brood.js';
export {swimmer};

const {min,max,cos,sin}=Math;
// A 13% width increment and 14 days at 18 mm are estimates.
const growth={ratio:1.13,days:14};
const hardening=width=>6*width/.018;
const buildHours=width=>hours(growth,0)*width/.018;
const floor=.25;
// Reconstruct the earlier growing intervals from a newly emerged first
// crab. With geometric width increments their durations form the same sum.
const ageAtWidth=w=>(buildHours(1)+hardening(1))*max(0,w-firstWidth)/(growth.ratio-1);
const longevity=2*365*24;
const offshoreResidence=60*24;
const hazard=age=>(age/longevity)**4;
function lifetime(a,age){
 a.age=age;
 // Draw remaining lifetime conditional on survival to the observed age.
 const u=randomSequence(a.phase*1e8^0x71926)();
 a.shellCycle.lifespan=longevity*(hazard(age)-Math.log1p(-u))**.25;
}

function traits(phase){
 const rng=randomSequence((phase*1e8)^0x512d9b);
 return {limit:.047+.013*rng(),mature:.032+.008*rng(),phase:rng(),sex:rng()<.5?'F':'M'};
}

// Until they reach the size sampled independently at the inlet, siblings
// can still travel with their natal mat. Resolve surviving young through
// the same soft and growing intervals as the older boundary population.
export function nurseryInstar(hours,eco){
 let width=firstWidth,time=hours;
 const age=hours/thermal(eco);
 while(width<swimmer.min){
  const interval=hardening(width)+buildHours(width);
  if(time<interval)return {age,width,time,retained:Math.exp(-age/offshoreResidence-hazard(age))};
  time-=interval;
  width*=growth.ratio;
 }
}

// The full barrier community receives a steady stream from a nursery
// with constant offshore turnover (assumed mean residence 60 days).
// Advance the original 14–23 mm cohort through the actual molt intervals
// under sustained feeding. The reduced nursery inlet still supplies young.
export function inletInstar(sample,phase,eco){
 let width=swimmer.min+sample*(swimmer.max-swimmer.min);
 if(!eco.barrierWildlife)return {width};
 const shape=traits(phase),random=randomSequence(phase*1e8^0x487afe);
 const temp=thermal(eco),base=ageAtWidth(width)/temp;
 let age;
 do age=base-Math.log1p(-random())*offshoreResidence;
 while(random()>Math.exp(hazard(base)-hazard(age)));
 let time=(age-base)*temp,brood;
 while(true){
  const soft=hardening(width),build=width<shape.limit?buildHours(width):Infinity;
  if(time<=soft)return {width,time,age,brood};
  if(width>=shape.mature&&shape.sex==='F'){
   brood??={random:randomSequence(phase*1e8^0xb8b0e),broods:0,eggKg:0,hatches:[]};
   const {grown,remaining}=broodInterval(brood,width,time-soft,build);
   if(!remaining)return {width,time:soft+grown,age,brood};
   time=remaining;
  }else{
   if(time<soft+build)return {width,time,age};
   time-=soft+build;
  }
  width=min(shape.limit,width*growth.ratio);
 }
}

function nextShell(a){
 const c=a.shellCycle;
 a.stage=a.lifeStage=a.width>=c.mature?'adult':'juvenile';
 const factor=min(growth.ratio,c.limit/a.width);
 c.factor=factor;
 c.hours=buildHours(a.width);
 // At a molt, old body + investment = expanded body + old cuticle.
 c.required=factor>1+1e-9?(animalMass(a)-c.eggKg)*(factor**3-1)+castMass(a):0;
}

export function newShell(a){
 const {limit,mature,sex}=traits(a.phase);
 a.sex=sex;
 a.shellCycle={limit,mature,built:0,stress:0,counted:false,eggKg:0,broods:0};
 lifetime(a,0);
 a.softHours=hardening(a.width);
 nextShell(a);
}

// A steady upstream flux samples time within the current size class.
// Scale the build rate by the food remaining after maintenance. The
// incoming reserve balances that drain and the increasing capacity.
// Migrating an old census preserves the exact mass of stored food.
export function incomingShell(a,eco,balance,ctx,elapsed=0,prior){
 if(!a.nutrition)return;
 if(a.shellCycle){
  a.sex??=traits(a.phase).sex;
  a.shellCycle.eggKg??=0;
  a.shellCycle.broods??=0;
  if(a.shellCycle.lifespan==null)lifetime(a,ageAtWidth(a.width)/thermal(eco));
  return;
 }
 newShell(a);
 const c=a.shellCycle;
 const cap=capacity(a),stored=cap*a.nutrition.fill;
 const supply=oxygenAccess(eco,a.foodSector);
 const {rate,loss}=balance??{rate:0,loss:0};
 const interval=c.hours+hardening(a.width);
 let time=prior?.time??traits(a.phase).phase*interval;
 lifetime(a,(prior?.age??(ageAtWidth(a.width)+time)/thermal(eco))+elapsed);
 // The inlet samples an instar. Animals already downstream on the
 // first survey have also spent time in the observed water column.
 if(elapsed>0&&balance&&supply>0&&eco.crabCuticle){
  const surplus=max(0,rate*(1-floor)-loss*floor)*cap*PATCH_COUNT;
  const pace=thermal(eco)*(c.required?min(supply,surplus*c.hours/(c.required*(1+reserveFraction*floor))):supply);
  let dt=elapsed*pace;
  if(prior?.brood){
   for(const q of prior.brood.hatches)q.hours+=dt;
   const soft=min(dt,max(0,hardening(a.width)-time));
   const {grown,remaining}=broodInterval(prior.brood,a.width,dt-soft,c.required?interval-time-soft:Infinity);
   dt=soft+grown+remaining;
  }
  time+=dt;
  if(c.required&&time>=interval&&pace>0){
   const age=(time-interval)/pace/ecologyHoursPerSecond;
   const cast=oldShell(a);
   if(room(a,ctx,c.factor)&&priorFall(cast,age,a.level,eco.origins.rafts.transport,ctx)){
    c.priorCast=castMass(a)/PATCH_COUNT;
    depositCast(eco.crabCuticle,cast);
    expand(a);
    time-=interval;
   }else time=interval;
  }
 }
 a.softHours=max(0,hardening(a.width)-time);
 const fraction=min(1,max(0,(time-hardening(a.width))/c.hours));
 c.built=c.required*fraction;
 if(!balance){
  a.nutrition.fill=stored/capacity(a);
  return;
 }
 const spend=supply*c.required/(c.hours*capacity(a)*PATCH_COUNT);
 const fill=max(min(floor,a.nutrition.fill),(rate-spend)/(rate+loss+reserveFraction*spend));
 // Soft claws cannot catch prey yet. After hardening, recover towards
 // the balance over the feeding time since shedding.
 const preShed=1+castMass(a)/(animalMass(a)*growth.ratio**3);
 const afterShed=a.width===firstWidth?firstFill:min(1,fill*preShed);
 const previous=afterShed*Math.exp(-loss*min(time,hardening(a.width)));
 a.nutrition.fill=fill+(previous-fill)*Math.exp(-(rate+loss)*fraction*c.hours);
}

// Check an oriented shell across its span, including the ends of both
// lateral spines. Stems flex. A solid case, surface or bed can stop expansion.
function room(a,ctx,k){
 const c=cos(a.yaw),s=sin(a.yaw),r=.5*a.height*k,solids=barriers(ctx.land);
 for(const f of [-.18,0,.18]){
  const l=f*a.len*k,w=(f===0?.5:.33)*a.width*k-r;
  const x=a.x+c*l,z=a.z+s*l;
  if(blocked(solids,x-s*w,a.y,z+c*w,x+s*w,a.y,z-c*w,r))return false;
  for(const v of [-w,0,w]){
   const u=x-s*v,t=z+c*v;
   if(floorBelow(ctx.land,u,t,a.y)>a.y-r||
      (ctx.sea?.height?.(u,t)??ctx.seaLevel)<a.y+r)return false;
  }
 }
 return true;
}

// Rewind the carrier in the bulk flow. The cast then drops through a
// progressively slower column. Resolve the path to one second or first
// bed contact. Later bed motion belongs to the loose-body solver.
function priorFall(c,seconds,level,flow,ctx){
 const u=flow.inland*INLAND_DIR_X+(flow.along??0)*ALONG_DIR_X;
 const v=flow.inland*INLAND_DIR_Z+(flow.along??0)*ALONG_DIR_Z;
 const speed=broadsideSpeed(c.width,castThickness(c.len),castMass(c),castDensity);
 c.x-=seconds*u;c.z-=seconds*v;
 const r=c.release;
 if(r.y<=ctx.land.height(c.x,c.z))return false;
 while(seconds>0){
  const dt=min(1,seconds);
  const f=stirredFraction(r,level,ctx.land.height(c.x,c.z));
  r.vx=f*u;r.vz=f*v;r.vy=-speed;
  c.x+=dt*r.vx;c.z+=dt*r.vz;r.y+=dt*r.vy;
  const bed=ctx.land.height(c.x,c.z);
  if(r.y<=bed){r.y=bed;r.vx=r.vy=r.vz=0;break;}
  seconds-=dt;
 }
 return true;
}

function oldShell(a){
 const {speciesId,x,y,z,len,width,height,yaw,vx,vy,vz,motor:m}=a;
 const legs=m.legs.map(l=>[l.hip,l.knee,l.toe]);
 return {speciesId,x,z,len,width,height,yaw,legs,paddle:m.paddle??0,
  stroke:m.stroke,color:orange(a.tint),release:{y,vx,vy,vz,wy:-m.rate}};
}

function expand(a){
 // The casing retains its pose and velocity. Rescale local joints
 // about the centre and preserve angular momentum of the expanding body.
 const {motor:m,shellCycle:c}=a,k=c.factor;
 a.len*=k;a.height*=k;a.width*=k;a.pace*=k;
 m.rate/=k*k;m.load=0;
 for(const leg of m.legs){
  leg.grip=null;
  for(const name of ['hip','knee','toe'])leg[name]=leg[name].map(v=>v*k);
 }
 c.built=0;
 a.softHours=hardening(a.width);
 nextShell(a);
}

export function ageSwimmerCrab(a,ctx,rec){
 const c=a.shellCycle,h=ctx.elapsedHours,eco=ctx.ecology;
 if(!c||!a.alive||!(h>0))return;
 a.age+=h;
 const b=admit(a,eco),air=survival(a,ctx,c,b);
 if(!a.alive)return;
 const warm=h*thermal(eco)*air;
 const active=max(0,warm-a.softHours);
 a.softHours=max(0,a.softHours-warm);
 const brooding=c.incubation!=null;
 ageBrood(a,ctx,rec,b,air,active);
 if(brooding)return;
 if(!active||!c.required||a.carried||a.releaseAlarm||a.state==='escaping')return;
 const store=a.nutrition,cap=capacity(a);
 // Capacity is 8% of current wet mass. Reserve a quarter of the new
 // capacity for maintenance even when a long step contains a full meal.
 const available=max(0,cap*(store.fill-floor)*PATCH_COUNT/(1+reserveFraction*floor));
 const build=min(c.required-c.built,c.required*active/c.hours,available);
 c.built+=build;
 const paid=build/PATCH_COUNT;
 b.stored-=paid;b.tissue+=paid;
 const left=cap*store.fill-paid;
 if(c.built>=c.required&&eco.crabCuticle&&room(a,ctx,c.factor)){
  const mass=castMass(a)/PATCH_COUNT;
  depositCast(eco.crabCuticle,oldShell(a));
  b.tissue-=mass;b.casts+=mass;
  expand(a);
 }
 const after=capacity(a);
 if(left>after){
  b.stored-=left-after;
  deposit(eco,b,a.foodSector,left-after);
 }
 store.fill=min(1,left/after);
}
