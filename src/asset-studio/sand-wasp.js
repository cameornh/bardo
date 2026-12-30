import {randomSequence} from './family.js';
import {animalMass,dimensions} from './wildlife-anatomy.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {gulfSector} from './wildlife-presence.js';
import {localStock,reserve,changeFood,PATCH_COUNT} from './coastal-food.js';
import {fliesPerSector,gnatsPerSector} from './coastal-fliers.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {levelAt} from './swale-surface.js';
import {advanceGaze,notice,visibleTarget} from './animal-attention.js';
import {duneFlowers,flowerPatch,approachRate,canLift} from './dune-flight.js';
import {waspVisit,nectarDose} from './coastal-dunes.js';
import {flowerPoint} from './plant-sight.js';
import {quarry,moveHunter,stepHuntingVisits} from './flight-hunter.js';
import {bodySize,basketContact,hawkFrame,trackQuarry} from './pondhawk-body.js';

const {sin,cos,hypot,atan2,PI,min,max}=Math,tau=PI*2;
const sat=x=>max(0,min(1,x));
const forageRadius=32;

// Burrows need an exposed, drained surface with enough stability to
// hold a tunnel. Recheck the same conditions before handing off prey.
export function nestingSand(e,water){
 return sat((e.elevation-water-.07)/.26)*sat((.5-e.moisture)/.24)*
  sat((.42-e.slope)/.29)*sat((1.76-e.sandMobility)/.73)*
  sat((.7-e.duneCover-.42*e.pioneerCover)/.55)*sat((.28-e.organicMatter)/.21);
}
export function sandWaspSites(ctx,atShore,wrack,mid,key,rng){
 const {land,seaLevel}=ctx,sites=[];
 for(let i=0;i<3;i++){
  const along=mid+(i-1)*15+9*(rng()-.5);
  const d=wrack(land,along,seaLevel);
  const [x,z]=atShore(land,d,along);
  const [homeX,homeZ]=atShore(land,d+4+9*rng(),along);
  sites.push({kind:'american-sand-wasp',commonName:'American sand wasp',scientific:'Bembix americana',
   site:key+'/american-sand-wasp/'+i,seed:rng()*4294967296>>>0,interval:1.42+.94*rng(),
   homeX,homeZ,forage:{x,z,flowers:[]},offset:rng(),present:false});
 }
 // Survey flowering gaps halfway across the dry terrace. Neighbouring
 // nests can use the same patch even across a vegetation tile boundary.
 const plants=ctx.plantSites??(ctx.plantAssets&&((i,j)=>land.crowns(i,j,ctx.plantAssets)));
 if(plants){
  const blooms=[...duneFlowers(land,atShore,mid,randomSequence(sites[0].seed),plants,.5)].flat();
  for(const a of sites)a.forage.flowers=flowerPatch(blooms,a.homeX,a.homeZ,forageRadius,24);
 }
 return sites;
}

const food=(eco,id,key)=>max(0,localStock(eco,id,key)-reserve(id));
export function waspSupply(eco,key){
 const sugar=food(eco,'dune.nectar',key);
 const flies=food(eco,'kelpFlies',key)+food(eco,'sandGnats',key);
 return sugar/(sugar+.022)*flies/(flies+.22);
}

function arrival(site,ctx,cycle,age){
 const {homeX:x,homeZ:z}=site,foodSector=gulfSector({x,z});
 const rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1)),rank=rng();
 const e=ctx.land.environment(x,z),bed=e.elevation;
 const a={...site,id:site.site+'/'+cycle,rank,cycle,x,y:bed,z,bed,foodSector};
 const fit=nestingSand(e,levelAt(ctx,x,z));
 if(rank>=fit*waspSupply(ctx.ecology,foodSector))return a;
 const size=.016+.004*rng(),phase=tau*rng();
 Object.assign(a,{size,phase,wingSpan:size*1.57,adult:true,present:true,densityKgM3:620,
  strokeHz:124,strokeLength:.018,pace:2.32,vx:0,vy:0,vz:0,y:bed+.222*size,yaw:tau*rng(),
  stamina:1,energy:.28+.7*rng(),state:'resting',buzz:{feet:[],coupled:true,phase,
   amplitude:0,tilt:0,spin:0,swing:0,sideRate:0,elevation:.048,riseRate:0}});
 // Replay the entire elapsed portion of this staggered, finite visit
 // in the current habitat. Historical meals never debit today's census.
 advance(a,age/ecologyHoursPerSecond,ctx,true);
 return a;
}

function portable(a,p,ctx){
 // Sustained lift has to support both bodies. A large fly may exceed
 // the margin for a small or fatigued female.
 return canLift(a,animalMass(p))&&
  food(ctx.ecology,p.guild,p.foodSector??p.sectorKey??gulfSector(p))>0;
}

function collect(a,p,ctx,history){
 if(p.alive===false||p.carried||!portable(a,p,ctx))return false;
 const {ecology:eco}=ctx,key=p.foodSector??p.sectorKey??gulfSector(p);
 const {l,w,h}=dimensions(p),mass=animalMass(p),m=animalMass(a);
 const count=p.guild==='kelpFlies'?fliesPerSector:gnatsPerSector;
 // One representative from the local adult flight census. An open
 // visitor carries the catch out of the regional food inventory.
 const amount=food(eco,p.guild,key)/(count*PATCH_COUNT);
 if(!history){
  if(!eco?.flierBudgets?.[p.guild]||ctx.elapsedHours===0||ctx.paused)return false;
  const debit=-changeFood(eco,p.guild,key,-amount);
  if(!(debit>0))return false;
  const losses=eco.flierBudgets[p.guild].predators;
  losses.sandWasps=(losses.sandWasps??0)+debit;
  eco.energyFlow.stageExported+=debit;
  eco.energyFlow.captures++;
  p.alive=false;p.visibility=0;p.deathCause='predation';
 }
 // Perfectly inelastic capture. The wings now bear the extra mass.
 for(const k of ['vx','vy','vz'])a[k]=(m*a[k]+mass*(p[k]??0))/(m+mass);
 a.provision={mass,volume:PI/6*l*w*h,l,w,h,source:p.guild};
 return true;
}

function blossom(a,ctx,day){
 let best=forageRadius,flower;
 if(!ctx.plantAssets||a.energy>(a.refueling?.91:.51))return;
 for(const p of a.forage.flowers){
  const d=hypot(a.x-p.x,a.z-p.z);
  if(d>=best)continue;
  const q=flowerPoint(ctx,p,day);
  if(q&&food(ctx.ecology,'dune.nectar',gulfSector(q))>0&&visibleTarget(ctx.land,a,q)){
   best=d;flower=q;
  }
 }
 return flower;
}

export function waspMouth(a){
 return hawkFrame(a).head(.136,-.169);
}

function steer(a,ctx,t,dt,flight,prey,q,day,history,elapsed){
 const L=bodySize(a),b=a.buzz,alarm=a.releaseAlarm;
 const home=a.provision||!flight,water=levelAt(ctx,a.x,a.z);
 let aim=prey??q;
 if(home)aim={x:a.homeX,z:a.homeZ,y:ctx.land.height(a.homeX,a.homeZ)};
 else if(!aim){
  // Search along the old wrack line, where adult flies emerge.
  const offset=4.6*sin(a.phase+.43*t);
  const x=a.forage.x+ALONG_DIR_X*offset,z=a.forage.z+ALONG_DIR_Z*offset;
  aim={x,z,y:max(ctx.land.height(x,z),levelAt(ctx,x,z))+.18};
 }
 if(!alarm)notice(a,aim.id??(home?'nest':'strand'),home?'shelter':'food',aim.x,aim.y,aim.z,prey?.85:.5,t,.28);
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
 const tip=q&&range<2*L?waspMouth(a):null;
 const sx=tip?q.x-tip[0]:dx,sz=tip?q.z-tip[2]:dz;
 const reach=q?.68*q.r:.32*L;
 const landing=!alarm&&(home||q)&&hypot(sx,sz)<reach&&Math.abs(dy)<.12*L&&water<aim.y;
 moveHunter(a,ctx,dt,t,history,sx,dy,sz,alarm?.speed??a.pace*(home?1:flight),landing,water,q);
 a.energy=max(0,a.energy-dt*.054*b.amplitude**2);
 a.state=alarm?'evading':a.provision?'provisioning':!a.airborne?'resting':prey?'hunting':q?'foraging':home?'returning':'searching';
 if(alarm)return;
 if(history&&prey&&range<.8*L&&a.airborne&&basketContact(a,prey)&&collect(a,prey,ctx,true))return true;
 if(!landing||!b.feet.some(Boolean))return;
 if(a.provision&&nestingSand(ctx.land.environment(a.homeX,a.homeZ),levelAt(ctx,a.homeX,a.homeZ))>0){
  a.deliveredKg=(a.deliveredKg??0)+a.provision.mass;
  delete a.provision;
 }else if(q){
  const [x,y,z]=waspMouth(a);
  if(hypot(x-q.x,y-q.y,z-q.z)>q.r)return;
  a.state='visiting';
  if(ctx.elapsedHours===0||ctx.paused)return;
  const paid=waspVisit(ctx.ecology,gulfSector(q),day,dt,history);
  a.energy=min(1,a.energy+paid/nectarDose);
 }
}

function advance(a,seconds,ctx,history){
 if(!(seconds>0))return;
 const {solarHour=12,dayOfYear:day=155,airTemperature=26}=ctx.land.climate??{};
 const flight=sat(5*sin(PI*(solarHour-6)/12))*sat((airTemperature-13)/11)*sat((13-ctx.windSpeed)/5);
 // During reconstruction the full census can contain thousands of
 // unrelated bodies. Scan only the nearby adult flight grounds.
 if(history)delete a.buzz.track;
 if(history&&ctx.prey)ctx={...ctx,prey:ctx.prey.filter(p=>(p.guild==='kelpFlies'||p.guild==='sandGnats')&&
  hypot(p.x-a.homeX,p.z-a.homeZ)<22)};
 const steps=Math.ceil(60*seconds),dt=seconds/steps,taken=history?new Set():null;
 let prey,q;
 for(let i=0;i<steps;i++){
  const t=ctx.time-(steps-i-1)*dt;
  if(i%6===0){
   const free=flight&&!a.provision&&!a.releaseAlarm;
   q=free?blossom(a,ctx,day):null;
   a.refueling=!!q;
   prey=free&&!q?quarry(a,ctx,taken,portable):null;
  }
  if(!history&&i===0&&trackQuarry(a,prey,seconds,ctx.time-seconds)&&collect(a,prey,ctx,false)){
   delete a.buzz.track;
   prey=null;
  }
  if(steer(a,ctx,t,dt,flight,prey,q,day,history,i*dt)){taken?.add(prey);prey=null;}
 }
}

export function stepSandWasps(sites,dt,ctx){
 stepHuntingVisits(sites,dt,ctx,arrival,advance,ecologyHoursPerSecond);
}
