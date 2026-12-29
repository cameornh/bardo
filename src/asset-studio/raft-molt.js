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

const {min,max,cos,sin}=Math;
// The open boundary supplies young with a 14–23 mm carapace. A 13%
// width increment and 14 days at 18 mm are estimates, not fitted rates.
export const swimmer={id:'sargassum-crab',name:'Sargassum swimming crab',scientific:'Portunus sayi',
 min:.014,max:.023,length:.58,height:.32,pace:4.2,paddles:true};
const growth={ratio:1.13,days:14};
const hardening=width=>6*width/.018;
const floor=.25;

function nextShell(a){
 const c=a.shellCycle;
 a.stage=a.lifeStage=a.width>=c.mature?'adult':'juvenile';
 const factor=min(growth.ratio,c.limit/a.width);
 c.factor=factor;
 c.hours=hours(growth,0)*a.width/.018;
 // At a molt, old body + investment = expanded body + old cuticle.
 c.required=factor>1+1e-9?animalMass(a)*(factor**3-1)+castMass(a):0;
}

// A steady upstream flux samples time within the current size class.
// Scale the build rate by the food remaining after maintenance. The
// incoming reserve balances that drain and the increasing capacity.
// Migrating an old census preserves the exact mass of stored food.
export function incomingShell(a,eco,balance,ctx,elapsed=0){
 if(!a.nutrition||a.shellCycle)return;
 const rng=randomSequence((a.phase*1e8)^0x512d9b);
 const c=a.shellCycle={limit:.047+.013*rng(),mature:.032+.008*rng(),
  built:0,stress:0,counted:false};
 nextShell(a);
 const cap=capacity(a),stored=cap*a.nutrition.fill;
 const supply=oxygenAccess(eco,a.foodSector);
 const {rate,loss}=balance??{rate:0,loss:0};
 const interval=c.hours+hardening(a.width);
 let time=rng()*interval;
 // The inlet samples an instar. Animals already downstream on the
 // first survey have also spent time in the observed water column.
 if(elapsed>0&&balance&&supply>0&&eco.crabCuticle){
  const surplus=max(0,rate*(1-floor)-loss*floor)*cap*PATCH_COUNT;
  const pace=thermal(eco)*min(supply,surplus*c.hours/(c.required*(1+reserveFraction*floor)));
  time+=elapsed*pace;
  if(time>=interval){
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
 const previous=min(1,fill*preShed)*Math.exp(-loss*min(time,hardening(a.width)));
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

export function ageSwimmerCrab(a,ctx){
 const c=a.shellCycle,h=ctx.elapsedHours,eco=ctx.ecology;
 if(!c||!a.alive||!(h>0))return;
 const b=admit(a,eco),air=survival(a,ctx,c,b);
 if(!a.alive||!air)return;
 const warm=h*thermal(eco)*air;
 const active=max(0,warm-a.softHours);
 a.softHours=max(0,a.softHours-warm);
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
