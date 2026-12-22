import {changeFood} from './coastal-food.js';
import {bedById} from './coastal-bed-stocks.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {notice} from './animal-attention.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {samplePocket} from './coastal-bed-travel.js';

const {min,max,abs,exp,hypot,cos,sin,atan2,PI}=Math;
const sat=x=>max(0,min(1,x));
const species=bedById.get('horseshoe-crab');
// Approximate warm, well-fed intermolt periods, in days. The first
// (trilobite) instar lives on yolk. Later molts become roughly annual.
// Length is the adult-equivalent dimension, including the future telson.
export const instarDays=[14,16,21,31,50,80,136,165,200,245,300,345,365,365,365,365,365,365];
const hatchSize=.014;
const terminal=sex=>instarDays.length-(sex==='M'?1:0);
const scale=(stage,sex)=>Math.pow(hatchSize,max(0,1-stage/terminal(sex)));
const moltDays=stage=>instarDays.slice(0,stage).reduce((a,b)=>a+b,0);
export function setInstar(a,stage=terminal(a.sex)){
 const mature=stage>=terminal(a.sex);
 a.instar=stage;
 a.lifeStage=mature?'adult':stage?'juvenile':'larva';
 a.growth=a.sizeScale=scale(stage,a.sex);
 a.yolkHours=stage===0?instarDays[0]*24:0;
 if(a.walk)a.walk.tailScale=tailFraction(stage);
}
export const tailFraction=stage=>stage==null?1:min(1,.44*stage);

// Newly surveyed nursery flats contain more than one age class. Keep the
// sexes, ages and progress through the present molt on their own RNG stream.
export function surveyBrood(spec,plots,land,level,random,create,history){
 const flat=plots.filter(p=>level-p.bed<.5);
 const nursery=flat.length>0;
 const adult=(sex,x,z)=>{
  const len=species.span*(sex==='F'?1.12:.89)*(.92+.16*random());
  const age=24*(moltDays(terminal(sex))+random()*2450);
  const bedY=land.height(x,z);
  return {...spec,x,z,homeX:x,homeZ:z,bedY,len,width:len*species.width,height:len*species.height,
   sex,age,maxAge:24*(6800+1800*random()),instar:terminal(sex),y:bedY+.5*len*species.height};
 };
 const first=adult(random()<.5?'F':'M',spec.x,spec.z);
 create(first);
 if(!nursery)return;
 // Independent samples of a loose aggregation. A second arrival may
 // be the same sex. Neither settling together nor crowding fertilizes eggs.
 if(random()<.82){
  const q=2*PI*random(),d=.42+.47*random();
  const next=adult(random()<.5?'F':'M',first.x+d*cos(q),first.z+d*sin(q));
  if(next.bedY<level-.07)create(next);
 }
 const site=flat[Math.floor(random()*flat.length)];
 const juvenile=adult(random()<.5?'F':'M',site.x,site.z);
 const stage=1+Math.floor(15*random());
 setInstar(juvenile,stage);
 juvenile.moltProgress=random();
 juvenile.age=24*(moltDays(stage)+juvenile.moltProgress*instarDays[stage]);
 juvenile.y=juvenile.bedY+.5*juvenile.height*juvenile.sizeScale;
 juvenile.homeAlong=site.a;
 const settled=create(juvenile);
 if(!settled||!history?.benthicBrood)return;
 const days=juvenile.moltProgress*instarDays[stage];
 settled.softHours=max(0,18-days*24);
 // Reconstruct the last shed skin of a recently molted juvenile when
 // first surveying a flat. Older, dispersed casts are outside this sample.
 if(days>21)return;
 const yaw=2*PI*random(),d=juvenile.len*juvenile.sizeScale*(1+Math.sqrt(days));
 const x=juvenile.x-d*cos(yaw),z=juvenile.z-d*sin(yaw),bed=land.height(x,z);
 if(bed>level||abs(bed-juvenile.bedY)>d)return;
 recordCast(history,settled.sectorKey,stage-1,juvenile.len*scale(stage-1,juvenile.sex),x,z,yaw,
  {hinge:0,sweep:0,tilt:0,tailScale:tailFraction(stage-1)});
}

// Live animals are samples of the local biomass. A cuticle and a clutch
// leave that stock and stay in separate accounts until deposited or hatched.
export const broodState=()=>({clutches:[],casts:[],cuticle:0,embryos:0,hatched:0,failed:0});
const oxygen=(eco,key)=>sat(((eco.foodAt?.('marineOxygen',key)??1)-.055)/.34);
const warmth=eco=>sat(((eco.waterTempC??24)-10)/15)*1.08;

export function advanceMolt(a,eco,hours){
 const key=a.foodSector??a.sectorKey;
 const nourishment=a.instar===0?1:sat((a.energy-.32)*2.25);
 const gain=hours*warmth(eco)*oxygen(eco,key)*nourishment/(24*instarDays[a.instar]);
 a.moltProgress=min(1,(a.moltProgress??0)+gain);
 return gain;
}

export function growCuticle(a,eco,hours,floor,water,land){
 const life=eco?.benthicBrood;
 if(a.softHours>0)a.softHours=max(0,a.softHours-hours);
 if(!life||!hours||a.lifeStage==='adult'||a.carried||a.falling||a.y>water||a.y<floor-.001)return;
 const key=a.foodSector??a.sectorKey,stage=a.instar;
 const progress=advanceMolt(a,eco,hours);
 if(a.moltProgress<1||!progress||a.releaseAlarm||a.y>floor+a.height*a.sizeScale)return;
 // Leave the old casing at the point of emergence. Expanding the new
 // cuticle needs water and space, and consumes the accumulated reserves.
 const len=a.len*a.sizeScale,next=scale(stage+1,a.sex);
 if(water-floor<a.height*next||blocked(barriers(land),a.x,a.y,a.z,a.x,floor+a.height*next,a.z,.5*a.width*next))return;
 if(!recordCast(eco,key,stage,len,a.x,a.z,a.yaw,a.walk))return;
 setInstar(a,stage+1);
 a.y=floor+.5*a.height*next;
 a.moltProgress=0;
 a.energy=max(.05,a.energy-.095);
 a.softHours=18;
}

function recordCast(eco,key,stage,len,x,z,yaw,{tailScale,hinge,tilt,sweep}){
 const life=eco.benthicBrood;
 const want=2.4e-7*(len/species.span)**2;
 const paid=-changeFood(eco,species.pool,key,-want);
 if(paid<want*.999){
  if(paid>0)changeFood(eco,species.pool,key,paid);
  return;
 }
 life.cuticle+=paid;
 const events=life.casts;
 events.push({serial:(events.at(-1)?.serial??0)+1,x,z,yaw,len,stage,tailScale,hinge,tilt,sweep});
 if(events.length>128)events.shift();
 return true;
}

function breedingDrive(ctx){
 const {ecology:e,land}=ctx;
 const tide=e?.tide;
 if(!tide||!e.benthicBrood)return 0;
 const day=land.climate?.dayOfYear??e.season?.day??155;
 const season=.19+.81*max(exp(-(((day-96)/47)**2)),exp(-(((day-276)/46)**2)));
 const rising=sat(.5+(tide.tideRateMPerHr??0)*12);
 const spring=.62+.38*(tide.springNeap??0);
 return season*spring*warmth(e)*sat(1.32-3.3*(tide.waveRunupM??.09))*
  sat(.46+.4*rising+2.8*(tide.astroTideM??0));
}
const ready=(a,hour)=>a.lifeStage==='adult'&&a.energy>.48&&a.alive!==false&&
 !a.carried&&!a.falling&&!a.releaseAlarm&&!(a.spawnAfter>hour);

// Score the local bottom in the direction of the tide line. Only the
// ordinary foot contacts can get the animal there. No snap or pairing joint.
function followDepth(a,land,level,depth){
 let best=abs(land.height(a.x,a.z)-level+depth),angle=a.yaw;
 const d=min(1.2,2.7*a.len);
 for(let i=0;i<8;i++){
  const q=a.yaw+i*PI/4;
  const err=abs(land.height(a.x+d*cos(q),a.z+d*sin(q))-level+depth);
  if(err<best){best=err;angle=q;}
 }
 return angle;
}
export function spawningIntent(a,dt,ctx,floor,water){
 const drive=breedingDrive(ctx),hour=ctx.bioHours??0;
 if(drive<.125||!ready(a,hour)){a.dig=0;return;}
 let mate,range=2.65;
 for(const other of ctx.nearList?.('spawners',a)??[]){
  if(other.sex===a.sex||!ready(other,hour))continue;
  const d=hypot(other.x-a.x,other.z-a.z,other.y-a.y);
  if(d<range){mate=other;range=d;}
 }
 const target=.12*a.len,depth=ctx.seaLevel-floor;
 let heading=followDepth(a,ctx.land,ctx.seaLevel,target);
 if(!mate){
  a.dig=0;
  if(drive>.24&&depth>target+.07)return {heading,pace:1.28,state:'approaching shore'};
  return;
 }
 notice(a,mate.id,'mate',mate.x,mate.y,mate.z,.66,ctx.time,1.2);
 if(a.sex==='M'){
  const back=.265*mate.len+.265*a.len;
  const dx=mate.x-back*cos(mate.yaw)-a.x,dz=mate.z-back*sin(mate.yaw)-a.z;
  const gap=hypot(dx,dz);
  return {heading:gap<.043?mate.yaw:atan2(dz,dx),pace:min(2.45,gap*6),state:'following mate'};
 }
 const tide=ctx.ecology.tide;
 const near=abs(depth-target)<.048;
 const high=tide.astroTideM>.035&&tide.tideRateMPerHr>-.035;
 const paired=range<.36*(a.len+mate.len)&&!blocked(barriers(ctx.land),a.x,a.y,a.z,mate.x,mate.y,mate.z,.015);
 const contact=paired&&near&&high&&water>floor+.015&&a.walk.contacts>=3&&mate.walk.contacts>=3;
 a.dig=contact?(a.dig??0)+dt*drive:0;
 if(a.dig>1.5)layClutch(a,mate,ctx,floor);
 return {heading:near?a.yaw:heading,pace:near?0:range>.62?.32:1.12,
  state:contact?'digging nest':near?'waiting at tideline':'approaching shore'};
}

function layClutch(a,mate,ctx,floor){
 const {ecology:eco,bioHours,land}=ctx;
 const key=a.sectorKey,life=eco.benthicBrood;
 const reach=.23*a.len,dx=reach*cos(a.yaw),dz=reach*sin(a.yaw);
 // The eggs pass under the posterior shield. Steep ledges, concrete
 // supports, exposed dry banks and low-oxygen mud preclude a nest.
 const x=a.x-dx,z=a.z-dz,bed=land.height(x,z);
 if(abs(bed-floor)>.036||oxygen(eco,key)<.32||
   blocked(barriers(land),x,bed+.01,z,x,bed-.11,z,.035))return;
 const mass=-changeFood(eco,species.pool,key,-1.1e-6*(a.len/species.span)**3);
 if(!(mass>0))return;
 life.clutches.push({key,x,z,y:bed-.105,heat:0,mass,exposure:0});
 life.embryos+=mass;
 a.energy-=.13;mate.energy-=.032;
 a.dig=0;a.spawnAfter=bioHours+6*24;mate.spawnAfter=bioHours+8;
}

// A clutch is one localized cohort. After incubation, immersion releases
// one independently simulated survivor. It stays buried between tides.
export function incubate(sim,ctx,hours){
 const eco=ctx.ecology,life=eco?.benthicBrood;
 if(!hours||!life?.clutches.length)return;
 for(let i=life.clutches.length-1;i>=0;i--){
  const clutch=life.clutches[i],{key,x,y,z}=clutch;
  const rec=sim.sectorRecords.get(key),floor=ctx.land.height(x,z),cover=floor-y;
  const air=oxygen(eco,key);
  const wet=(ctx.sea?.height?.(x,z)??ctx.seaLevel)>floor+.004;
  const viable=cover>.018&&cover<.29&&air>.12;
  clutch.heat+=viable?hours*warmth(eco)*air:0;
  clutch.exposure+=viable?0:hours;
  const failed=clutch.exposure>=24||clutch.heat>24*50;
  if(!failed&&(!viable||clutch.heat<24*19||!wet))continue;
  const returned=changeFood(eco,failed?'sedimentFood':species.pool,key,clutch.mass);
  life.embryos-=returned;clutch.mass-=returned;
  if(clutch.mass>1e-14)continue;
  life.clutches.splice(i,1);
  if(failed){life.failed++;continue;}
  life.hatched++;
  if(rec?.create)recruit(rec,ctx.land,x,z);
  else{
   // The shell bed is outside the active simulation. Keep the emergence
   // site and time, without freezing an animal's pose in distant water.
   const saved=sim.archive.get(key);
   if(saved)(saved.bedHatches??=[]).push({x,z,hour:sim.bioHours});
  }
 }
}

function recruit(rec,land,x,z,age=0){
 const sex=rec.random()<.5?'F':'M';
 const len=species.span*(sex==='F'?1.12:.89)*(.92+.16*rec.random());
 const floor=land.height(x,z),maxAge=24*(6800+1800*rec.random());
 if(age>=maxAge)return;
 return rec.create({speciesId:species.id,commonName:species.name,scientific:species.scientific,guild:species.pool,
  x,z,homeX:x,homeZ:z,homeAlong:x*ALONG_DIR_X+z*ALONG_DIR_Z,bedY:floor,
  y:floor+.5*len*species.height*hatchSize,age,sex,len,width:len*species.width,height:len*species.height,
  bedAnimal:true,skipNursery:true,instar:0,lifeStage:'larva',moltProgress:0,rank:0,
  maxAge,wingSpan:0,gait:0,satiation:1},true);
}

export function restoreHatches(sim,rec,hatches,level,random){
 for(const {x,z,hour} of hatches){
  const age=max(0,sim.bioHours-hour);
  const speed=species.speed*hatchSize**.8;
  const [u,v]=samplePocket(sim.land,[x,z],level,speed,age/.08,random);
  const a=recruit(rec,sim.land,u,v,age);
  if(a)advanceMolt(a,sim.ecology,age);
 }
}
