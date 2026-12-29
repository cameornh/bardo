import {randomSequence} from './family.js';
import {obscured} from './animal-attention.js';
import {localStock,PATCH_COUNT,reserve} from './coastal-food.js';
import {capacity,deposit,oxygenAccess,requestLarvalMeal,reserveFraction,thermal,visitorAccount} from './raft-feeding.js';

export const swimmer={id:'sargassum-crab',name:'Sargassum swimming crab',scientific:'Portunus sayi',
 min:.014,max:.023,length:.58,height:.32,pace:4.2,paddles:true};

const {min,max,hypot,exp,expm1,log,floor}=Math;
const wetMass=diameter=>1000*Math.PI/6*diameter**3;
const bodyMass=w=>wetMass(w)*swimmer.length*swimmer.height;
const eggKg=wetMass(.0002);
const provision=16*24;
export const incubation=9*24;
const clutch=a=>floor(.03*bodyMass(a.width)/eggKg);
const stocked=a=>a.shellCycle.eggKg>=clutch(a)*eggKg;
const ready=(a,eco)=>a.stage==='adult'&&a.alive&&!a.carried&&!a.releaseAlarm&&a.state!=='escaping'&&
 a.softHours===0&&a.nutrition?.fill>.32&&a.y<a.level&&a.y>=a.bedY&&
 oxygenAccess(eco,a.foodSector)>0&&
 (a.sex==='M'||a.sex==='F'&&a.shellCycle.incubation==null&&stocked(a));

export function crabPartner(a,crabs,ctx){
 if(!ready(a,ctx.ecology))return;
 let range=16*a.width,mate;
 for(const p of crabs){
  if(p.sex===a.sex||!ready(p,ctx.ecology))continue;
  const d=hypot(p.x-a.x,p.y-a.y,p.z-a.z);
  if(d>=range||obscured(ctx.land,a,p.x,p.y,p.z))continue;
  mate=p;range=d;
 }
 return mate;
}

function facing(a,p,time){
 return a.state==='courting'&&a.attention?.kind==='mate'&&a.attention.id===p.id&&a.attention.until>time&&
  Math.cos(Math.atan2(p.z-a.z,p.x-a.x)-a.yaw)>=Math.cos(Math.PI/6);
}

// Read both completed movements once. No joint or attachment holds the
// pair in place. A distraction, partition or separated headings break it.
export function pairCrabs(crabs,ctx,dt){
 if(!(dt>0))return;
 for(const a of crabs){
  if(a.sex!=='F')continue;
  const old=a.pairing;
  a.pairing=null;
  if(!ready(a,ctx.ecology)||a.state!=='courting')continue;
  const p=crabs.find(b=>b.id===a.attention?.id);
  if(!p||p.sex!=='M'||!ready(p,ctx.ecology)||!facing(a,p,ctx.time)||!facing(p,a,ctx.time))continue;
  const d=hypot(p.x-a.x,p.z-a.z),width=a.width+p.width;
  if(d<.36*width||d>width||Math.abs(p.y-a.y)>.23*width||obscured(ctx.land,a,p.x,p.y,p.z))continue;
  a.stateLabel=p.stateLabel='facing a mate';
  const seconds=dt+(old?.id===p.id?old.seconds:0);
  if(seconds<3-1e-9)a.pairing={id:p.id,seconds};
  else{
   const c=a.shellCycle;
   c.incubation=0;c.broods++;c.loss=0;
  }
 }
}

// Early planktonic stages share a moving water parcel until they can
// support a complete first crab and its initial reserve. Timing and
// mortality are portunid estimates (development/ecology/SOURCES.md).
export const firstWidth=.002;
export const firstFill=.62;
const firstTissue=bodyMass(firstWidth)/PATCH_COUNT;
const firstMass=firstTissue*(1+firstFill*reserveFraction);
const growth=log(firstMass*PATCH_COUNT/eggKg)/(18*24);
const maintenance=.002;
const feeding=(eco,key)=>{
 const food=max(0,(localStock(eco,'plankton',key)??0)-reserve('plankton'));
 return food/(food+.08);
};

function hatch(a,eco,count,mass,serial=a.shellCycle.broods){
 const {inland,along}=eco.origins.rafts;
 const seed=(a.phase*1e8)^Math.imul(serial,1955371);
 return {id:'hatch/'+a.id+'/'+serial,seed,rank:randomSequence(seed)(),count,initial:count,
  mass,loss:0,x:a.x,z:a.z,inland,along};
}

function rates(air,food){
 // Lost feeding time slows growth and prolongs exposure. Use continuous
 // mortality with one persistent fractional rank for the last individual.
 const access=air*food;
 return {net:(growth+maintenance)*access-maintenance,loss:.018+.025*(1-food)+.12*(1-air)};
}

function survivors(q,h,loss){
 q.loss+=h*loss;
 return floor(q.initial*exp(-q.loss)+q.rank);
}

function release(a,rec,eco,b){
 const c=a.shellCycle,store=a.nutrition;
 const eggs=c.eggKg/PATCH_COUNT;
 const yolk=eggs*reserveFraction*store.fill;
 const n=Math.round(c.eggKg/eggKg),viable=Math.round(n*exp(-c.loss));
 b.tissue-=eggs;b.stored-=yolk;
 const mass=(eggs+yolk)*viable/n;
 if(viable){
  const q=hatch(a,eco,viable,mass);
  q.counted=true;
  (rec.crabLarvae??=[]).push(q);
  b.larvae+=mass;
 }
 if(viable<n)deposit(eco,b,a.foodSector,eggs+yolk-mass);
 c.eggKg=0;
 delete c.incubation;delete c.loss;
}

// The clutch travels as part of the parent's wet mass, so a departure,
// death or capture already has exactly one owner for the developing eggs.
export function ageBrood(a,ctx,rec,b,air,active){
 const c=a.shellCycle;
 if(a.sex!=='F'||a.stage!=='adult')return;
 if(c.incubation!=null){
  const h=ctx.elapsedHours*thermal(ctx.ecology);
  c.incubation+=h*air;
  c.loss+=h*(.0008+.15*(1-air));
  if(rec&&c.incubation>=incubation)release(a,rec,ctx.ecology,b);
  return;
 }
 if(!active||a.carried||a.releaseAlarm||a.state==='escaping')return;
 const target=clutch(a)*eggKg;
 const cap=capacity(a),store=a.nutrition;
 const surplus=cap*PATCH_COUNT*(store.fill-.45)/(1+.45*reserveFraction);
 const mass=min(surplus,target-c.eggKg,target*active/provision);
 if(!(mass>0))return;
 c.eggKg+=mass;
 const amount=mass/PATCH_COUNT;
 b.stored-=amount;b.tissue+=amount;
 store.fill=(cap*store.fill-amount)/capacity(a);
}

// Closed-form steps between events in a steady, well-fed source. A female
// can provision eggs while growing but the next molt waits while she broods.
// Track elapsed time to each hatch for siblings still in the same parcel.
export function broodInterval(s,width,available,growthLeft){
 const target=clutch({width})*eggKg;
 let grown=0;
 while(available>0){
  if(s.incubation!=null){
   const dt=min(available,incubation-s.incubation);
   s.incubation+=dt;available-=dt;
   if(s.incubation<incubation)break;
   s.hatches.push({hours:available,n:clutch({width}),serial:s.broods});
   s.eggKg=0;delete s.incubation;
  }else{
   const need=max(0,1-s.eggKg/target)*provision;
   const wait=-Math.log1p(-s.random())*6*24;
   const dt=min(available,growthLeft-grown,need+wait);
   s.eggKg=dt>=need?target:s.eggKg+dt*target/provision;
   available-=dt;grown+=dt;
   if(dt<need+wait||grown>=growthLeft)break;
   s.broods++;s.incubation=0;
  }
 }
 return {grown,remaining:available};
}

export function priorBrood(a,rec,eco,s,recruits){
 if(!s||!a.shellCycle)return;
 const c=a.shellCycle;
 c.broods=s.broods;c.eggKg=s.eggKg;
 if(s.incubation!=null){
  c.incubation=s.incubation;
  c.loss=.0008*c.incubation;
 }
 const {net,loss}=rates(oxygenAccess(eco,a.foodSector),feeding(eco,a.foodSector));
 for(const {n,hours,serial} of s.hatches){
  const unit=eggKg*(1+reserveFraction*a.nutrition.fill)/PATCH_COUNT;
  const duration=net>0?log(firstMass/unit)/net:Infinity;
  const viable=Math.round(n*exp(-.0008*incubation));
  const q=hatch(a,eco,viable,0,serial);
  q.count=survivors(q,min(hours,duration),loss);
  if(!q.count)continue;
  if(hours>=duration)recruits(q,hours-duration);
  else{
   q.mass=unit*exp(net*hours)*q.count;
   (rec.crabLarvae??=[]).push(q);
  }
 }
}

export function exportLarvae(rec,eco){
 if(!rec.crabLarvae?.length)return;
 const b=visitorAccount(eco,swimmer.id);
 for(const q of rec.crabLarvae)if(q.counted){
  b.larvae-=q.mass;
  b.departures+=q.mass;
 }
 rec.crabLarvae=[];
}

// All larvae in one hatch share a water history and grow at the same
// rate. Each living juvenile gets its own anatomy, motor and identity.
export function driftLarvae(rec,ctx,meals,locate,birth){
 if(!rec.crabLarvae?.length||!(ctx.elapsedHours>0))return;
 const eco=ctx.ecology,b=visitorAccount(eco,swimmer.id);
 const h=ctx.elapsedHours*thermal(eco);
 for(let i=rec.crabLarvae.length-1;i>=0;i--){
  const q=rec.crabLarvae[i];
  if(!q.counted){
   b.imports+=q.mass;b.larvae+=q.mass;
   q.counted=true;
  }
  const water=locate(q);
  if(!water){
   b.larvae-=q.mass;b.departures+=q.mass;
   rec.crabLarvae.splice(i,1);
   continue;
  }
  const {key,level,bed}=water;
  const air=level>bed?oxygenAccess(eco,key):0;
  if(q.mass>=q.count*firstMass*(1-1e-10)&&air&&level-bed>firstWidth){
   b.larvae-=q.mass;
   b.tissue+=q.count*firstTissue;
   b.stored+=q.mass-q.count*firstTissue;
   for(let n=0;n<q.count;n++){
    const a=birth(q,n,water);
    a.nutrition={counted:true,fill:(q.mass/q.count-firstTissue)/(firstTissue*reserveFraction)};
    a.shellCycle.counted=true;
   }
   rec.crabLarvae.splice(i,1);
   continue;
  }
  const {net,loss}=rates(air,feeding(eco,key));
  const live=survivors(q,h,loss);
  if(live<q.count){
   const lost=q.mass*(q.count-live)/q.count;
   b.larvae-=lost;
   deposit(eco,b,key,lost);
   q.mass-=lost;
   q.count=live;
   if(!live){rec.crabLarvae.splice(i,1);continue;}
  }
  const spent=q.mass*-expm1(-maintenance*h);
  const gain=max(0,spent+min(q.count*firstMass-q.mass,q.mass*expm1(net*h)));
  requestLarvalMeal(meals,eco,key,b,q,gain,spent);
 }
}
