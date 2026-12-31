import {randomSequence} from './family.js';
import {REED_TILE} from './wetland.js';
import {nectarGuilds,poreFlowers} from './coastal-phenology.js';
import {nectarDose,pollenVisit} from './coastal-dunes.js';
import {localStock,reserve} from './coastal-food.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {visibleTarget} from './animal-attention.js';
import {animalMass} from './wildlife-anatomy.js';
import {gulfSector} from './wildlife-presence.js';
import {levelAt} from './swale-surface.js';
import {flowerPoint} from './plant-sight.js';
import {flowerPatch,drainedSand} from './dune-flight.js';
import {hawkFrame,bodySize} from './pondhawk-body.js';
import {approach,stepHuntingVisits} from './flight-hunter.js';

const {min,max,hypot,sin,PI}=Math;
const sat=x=>max(0,min(1,x));
// Two regional flights. A generalist can collect loose pollen but does
// not sonicate a pore. Sizes, search radius and dates are model ranges.
const blueberry={kind:'southeastern-blueberry-bee',commonName:'Southeastern blueberry bee',
 scientific:'Habropoda laboriosa',from:62,span:89,length:.0155,spread:.001,strokeHz:182,pace:2.14,
 vibrate:true,consumer:'blueberryBees'};
const mining={kind:'mining-bee',commonName:'Mining bee',scientific:'Andrena spp.',
 from:17,span:49,length:.0107,spread:.0024,strokeHz:206,pace:1.72,
 vibrate:false,consumer:'miningBees',spring:[36,80,153,179]};
function traits(a){return a.kind===mining.kind?mining:blueberry;}

function adultFlight(profile,day){
 const s=profile.spring;
 return s?sat((day-s[0])/(s[1]-s[0]))*sat((s[3]-day)/(s[3]-s[2])):1;
}
const radius=10;

// Solitary ground nests. Low litter, drainage and a stable entrance
// matter even when the surrounding scrub is covered with flowers.
export function nestFit(e,water){
 return drainedSand(e,water)*sat((.58-e.organicMatter)/.34)*sat((.13-e.burial)/.1)*
  sat((.97-e.sandMobility)/.46);
}

// Survey the coast independently of the age or season of the
// visit. Store only crown references, never the open state of a flower.
export const blueberryBeeSites=(...args)=>sitesFor(blueberry,...args);
export const miningBeeSites=(...args)=>sitesFor(mining,...args);

function sitesFor(profile,ctx,atShore,mid,key,rng){
 const {kind,commonName,scientific}=profile;
 const {land,plantAssets}=ctx,sites=[],cache=new Map();
 for(let i=0;i<4;i++){
  const along=mid+12*(i-1.5)+8*(rng()-.5);
  // Compare exposed ground within each search strip. A patch of
  // flowers alone cannot turn a marsh or mobile dune into a burrow.
  let homeX,homeZ,best=-1;
  for(let j=0;j<3;j++){
   const [x,z]=atShore(land,profile.from+profile.span*(j+rng())/3,along);
   const fit=nestFit(land.environment(x,z),levelAt(ctx,x,z));
   if(fit>best){best=fit;homeX=x;homeZ=z;}
  }
  const patch=[];
  const tile=x=>Math.floor(x/REED_TILE);
  for(let tx=tile(homeX-radius);tx<=tile(homeX+radius);tx++){
   for(let tz=tile(homeZ-radius);tz<=tile(homeZ+radius);tz++){
    const id=tx+','+tz;
    if(!cache.has(id)){
     const crowns=ctx.plantSites?.(tx,tz,land)??(plantAssets?land.crowns(tx,tz,plantAssets):[]);
     cache.set(id,crowns.filter(p=>nectarGuilds[p.speciesId]));
    }
    for(const p of cache.get(id))if(hypot(p.x-homeX,p.z-homeZ)<radius)patch.push(p);
   }
  }
  const range=p=>hypot(p.x-homeX,p.z-homeZ);
  patch.sort((a,b)=>range(a)-range(b));
  // Bound each pollen source independently. Dormant stems with
  // exposed anthers must not crowd out all the pore-bearing shrubs
  // before the live survey can check season, damage and water level.
  let pores=0,loose=0;
  const nearby=patch.filter(p=>poreFlowers.has(p.speciesId)?++pores<=18:++loose<=18);
  sites.push({kind,commonName,scientific,
   site:key+'/'+kind+'/'+i,seed:rng()*4294967296>>>0,interval:1.72+.83*rng(),offset:rng(),
   homeX,homeZ,forage:{flowers:flowerPatch(nearby,homeX,homeZ,radius,nearby.length)},present:false});
 }
 return sites;
}

function arrival(site,ctx,cycle,age){
 const {homeX:x,homeZ:z}=site,foodSector=gulfSector({x,z});
 const rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1)),rank=rng();
 const e=ctx.land.environment(x,z),bed=e.elevation;
 const a={...site,id:site.site+'/'+cycle,rank,cycle,x,y:bed,z,bed,foodSector};
 const fit=nestFit(e,levelAt(ctx,x,z));
 if(rank>=fit)return a;
 // Adult visits overlap the local spring crop. No invented pollinators
 // or food in a survey with absent, flooded or cut flowering shoots.
 const day=ctx.land.climate?.dayOfYear??155,profile=traits(a);
 let resource=0;
 for(const p of a.forage.flowers){
  if(poreFlowers.has(p.speciesId)!==profile.vibrate)continue;
  const q=flowerPoint(ctx,p,day,profile.vibrate?.6:0);
  if(!q||q.y<=levelAt(ctx,q.x,q.z))continue;
  const sugar=max(0,localStock(ctx.ecology,'dune.nectar',gulfSector(q))-reserve('dune.nectar'));
  resource+=sugar/(sugar+.035)*sat(1-hypot(x-q.x,z-q.z)/radius);
 }
 if(rank>=fit*adultFlight(profile,day)*-Math.expm1(-resource))return a;
 const size=profile.length+profile.spread*(rng()-.5),phase=2*PI*rng();
 Object.assign(a,{size,phase,wingSpan:size*1.55,adult:true,present:true,densityKgM3:610,
  strokeHz:profile.strokeHz,strokeLength:profile.length,pace:profile.pace,vx:0,vy:0,vz:0,y:bed+.222*size,yaw:2*PI*rng(),
  stamina:1,energy:.73+.24*rng(),state:'resting',buzz:{feet:[],coupled:true,phase,
   amplitude:0,tilt:0,spin:0,swing:0,sideRate:0,elevation:.048,riseRate:0,vibration:0}});
 // Warm the elapsed part of this visit with exactly the live motor and
 // handling law. Do not withdraw its ration from the census a second time.
 advance(a,age/ecologyHoursPerSecond,ctx,true);
 return a;
}

export function beeMouth(a){return hawkFrame(a).head(.142,-.207);}

function findFlower(a,ctx,day,t){
 // Pay for a full survey at 10 Hz regardless of the caller's step.
 // Revalidate the current stem, contact and reward on every substep.
 const scan=t+1e-8>=(a.nextScan??-Infinity);
 if(scan)a.nextScan=t+.1;
 const [x,y,z]=hawkFrame(a).head(.04,.03);
 let score=0,flower;
 for(const p of a.forage.flowers){
  if(!scan&&a.focusId!==p.id)continue;
  const pore=poreFlowers.has(p.speciesId);
  const preferred=pore===traits(a).vibrate;
  if(!preferred&&a.energy>.45)continue;
  const d=hypot(p.x-x,p.z-z);
  if(d>radius)continue;
  const q=flowerPoint(ctx,p,day,pore?.6:0);
  if(!q||q.y<=levelAt(ctx,q.x,q.z)||localStock(ctx.ecology,'dune.nectar',gulfSector(q))<=reserve('dune.nectar'))continue;
  // Recently worked flowers offer less pollen. Retain the donor identity
  // separately from this short-lived estimate of the remaining reward.
  const used=a.drain?.[p.id];
  const reward=used?1-used.share*Math.exp(-max(0,t-used.at)/9):1;
  const gain=reward*(preferred?1:.34)/(1+.19*d);
  if(gain<=score||!visibleTarget(ctx.land,{x,y,z},q))continue;
  score=gain;
  flower={...q,pore,species:p.speciesId,reward};
 }
 a.focusId=flower?.id??null;
 return flower;
}

function gather(a,q,ctx,day,t,dt,history){
 const b=a.buzz;
 a.state=q.pore?'buzzing':'visiting';
 if(!history&&(ctx.elapsedHours===0||ctx.paused))return;
 const prior=a.dust;
 const incoming=prior&&prior.species===q.species&&prior.id!==q.id?prior.cover:0;
 // Vibration frees pollen from pores. Stigma contact remixes the surface
 // dust. Compact pollen on the legs is carried away from the flowering
 // stand and contributes to inertia, drag and displaced water.
 const release=q.pore?b.vibration**2:1;
 const profile=traits(a),capacity=(profile.length/blueberry.length)**3;
 const dose=nectarDose*capacity,effort=dt*capacity;
 const {sugar,pollen}=pollenVisit(ctx.ecology,gulfSector(q),day,effort,history,release*q.reward,incoming,q.species,
  profile.consumer,ctx.land.climate?.solarHour);
 a.energy=sat(a.energy+sugar/dose);
 a.drain??={};
 a.drain[q.id]={at:t,share:sat(1-q.reward+2.6*pollen/dose)};
 if(!(pollen>0))return;
 const coat=sat(4*pollen/dose);
 if(!prior||prior.id===q.id||prior.cover<=coat){
  a.dust={id:q.id,species:q.species,cover:sat((prior?.id===q.id?prior.cover:0)+coat)};
 }else prior.cover-=coat;
 // Relative food units have no universal kg conversion. Calibrate a
 // full pair of brushes to 18% of unloaded mass at this size.
 const mass=animalMass(a)-(a.provision?.mass??0);
 const load=(a.provision?.mass??0)+pollen/dose*.18*mass;
 const volume=load/740;
 const w=Math.sqrt(2*volume/(PI*.17*bodySize(a)));
 const share=animalMass(a)/(mass+load);
 a.vx*=share;a.vy*=share;a.vz*=share;
 a.provision={mass:load,volume,w,brushes:true};
}

function advance(a,seconds,ctx,history){
 if(!(seconds>0))return;
 const {solarHour=12,dayOfYear:day=155,airTemperature=24}=ctx.land.climate??{};
 const flight=sat(5*sin(PI*(solarHour-6)/12))*sat((airTemperature-10)/10)*sat((12-ctx.windSpeed)/5);
 const steps=Math.ceil(60*seconds-1e-10),b=a.buzz;
 for(let i=0;i<steps;i++){
  const dt=min(1/60,seconds-i/60);
  const t=ctx.time-seconds+i/60+dt;
  const alarm=a.releaseAlarm,water=levelAt(ctx,a.x,a.z);
  const full=a.provision&&a.provision.mass>=.18*(animalMass(a)-a.provision.mass);
  const q=alarm||!flight||full?null:findFlower(a,ctx,day,t);
  const aim=q??{x:a.homeX,z:a.homeZ,y:ctx.land.height(a.homeX,a.homeZ)};
  const {landing}=approach(a,ctx,t,dt,flight,null,q,history,0,aim,!q,water,beeMouth);
  const planted=!alarm&&landing&&b.feet.some(Boolean);
  const [x,y,z]=beeMouth(a);
  // A small gust may restart the wings before the legs let go.
  const touch=q&&b.feet.some(Boolean)&&hypot(x-q.x,y-q.y,z-q.z)<=q.r;
  // The flight muscles vibrate against a flower with the wings folded.
  b.vibration+=((touch&&q.pore&&traits(a).vibrate?1:0)-b.vibration)*-Math.expm1(-dt*23);
  a.energy=max(0,a.energy-dt*(.041*b.amplitude**2+.018*b.vibration**2));
  a.state=alarm?'evading':!a.airborne?'resting':q?'foraging':a.provision?'provisioning':'returning';
  if(touch)gather(a,q,ctx,day,t,dt,history);
  else if(planted&&!q&&a.provision&&nestFit(ctx.land.environment(a.homeX,a.homeZ),levelAt(ctx,a.homeX,a.homeZ))>0){
   a.deliveredKg=(a.deliveredKg??0)+a.provision.mass;
   delete a.provision;
  }
 }
}

export function stepFlowerBees(sites,dt,ctx){
 stepHuntingVisits(sites,dt,ctx,arrival,advance,ecologyHoursPerSecond);
}
export {stepFlowerBees as stepBlueberryBees};
