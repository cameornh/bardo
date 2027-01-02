import {walkUrchin,settleUrchin} from './urchins.js';
import {urchinHabitat,urchinPlots} from './urchin-bed.js';
import {browseMeadow,settleBrowser,grazerExposure} from './meadow-grazers.js';
import {bedScour,suitableBottom,sustainable} from './bed-gallery.js';
import {settleGallery,workGallery} from './gallery-residents.js';
import {workAmphipod,settleAmphipod} from './amphipod.js';
import {buildSlot,rakeBed} from './animal-earthwork.js';
import {relief,patchAt} from './sediment-work.js';
import {occupiedPocket,nearestPocket,pocketCover} from './sediment-pocket.js';
import {swimPipefish} from './gulf-pipefish.js';
import {surveyBrood,spawningIntent} from './horseshoe-life.js';
import {withinStrike} from './shelter-traits.js';
import {notice,obscured} from './animal-attention.js';
import {createWalker,horseshoe,walkerPoint,walkBottom,suspendWalker} from './benthic-walker.js';
import {stepAxial} from './axial-motion.js';
import {swaleLarva,pipefish,seahorse,tubeAmphipod,ventilators,meadowGrazers,urchins,bedAnimals,bedById,bedPrey,bedPlots,meadowPlots,aerobicScope,handlingTime,mealInterval,mealGain} from './coastal-bed-stocks.js';
import {changeFood,FAUNA_SECTOR_M} from './coastal-food.js';
import {bedExposure} from './coastal-bed-life.js';
import {floorBelow,stableSlope} from './wildlife-routes.js';
import {bedPassable} from './coastal-bed-travel.js';
import {advanceAlarm,power,respondToCue} from './wildlife-defence.js';

const {hypot,cos,sin,atan2,min,max}=Math;
const tau=2*Math.PI,stillWater={x:0,z:0};

// Reuse the sector's surveyed bottom. Keep mobile settlers out of the
// camera's microscopic sample grid, including when looking through a lens.
export function seedBedAnimals(land,rec,random,create,ecology,key,fresh,liveSwales=false,separateAdults=false,firstPockets=fresh,gallerySurvey=false,firstGalleries=fresh,firstBrowsers=fresh,bladeCuts,firstUrchins=fresh){
 const level=land.climate?.seaLevelOffset??0;
 const sand=rec.seagrass.filter(p=>level-p.bed>.16&&level-p.bed<4.8);
 let amphipod;
 // Keep every former survey's random stream, including the swale.
 const survey=liveSwales?[...bedAnimals,swaleLarva]:[...bedAnimals];
 if(land.barrierRunup&&ecology?.origins){
  rec.pipeSurvey=true;
  survey.push(pipefish);
  if(ecology.barrierWildlife){
   rec.horseSurvey=true;
   survey.push(seahorse,tubeAmphipod);
   rec.pockets=[];
   if(gallerySurvey){
    survey.push(...ventilators,...meadowGrazers,...urchins);
    rec.urchinSurvey=true;
    rec.browserSurvey=true;
    rec.galleries??=[];
   }
  }
 }
 for(const s of survey){
  const preferred=s.urchin?urchinPlots(s,land,sand):s.duct?
   bedPlots(s,sand.filter(p=>suitableBottom(s,land,p.x,p.z,p.bed)),level):null;
  // Keep a vacant survey point even if this whole sector is covered
  // or bare. A later cut or deposit can make it habitable in place.
  const plots=preferred?(preferred.length?preferred:sand):
   s.swale?rec.swales.filter(p=>p.h<level-.055):s.meadow?meadowPlots(s,sand,level):bedPlots(s,sand,level);
  if(!plots.length)continue;
  const site=plots[Math.floor(random()*plots.length)];
  // Some patches have a hunter near an amphipod. Keep separate refuges
  // elsewhere so the starting population is not one guaranteed meal.
  const pair=s.food==='sandAmphipods'&&rec.sectorIdx%3===0&&amphipod;
  const angle=tau*random(),offset=pair?.085:.09+.34*random();
  const x=(pair||site).x+offset*cos(angle),z=(pair||site).z+offset*sin(angle);
  const bed=land.height(x,z);
  if(bed>level-(s.upright?1.12*s.span:s.swale?.055:.09))continue;
  if(s.duct&&!suitableBottom(s,land,x,z,bed))continue;
  const len=s.span*(.86+.26*random()),height=len*s.height;
  const spec={speciesId:s.id,commonName:s.name,scientific:s.scientific,guild:s.pool,
   bedAnimal:true,skipNursery:true,lifeStage:s.swale?'larva':'adult',rank:0,len,width:len*s.width,height,wingSpan:0,
   x,y:bed+.5*height,z,homeX:x,homeZ:z,homeAlong:(pair||site).homeAlong??site.a,bedY:bed,
   gait:tau*random(),state:'foraging',stateLabel:s.form};
  if(s.swimmer){
   const blades=Math.max(0,ecology.canopyAt(key,bed,site.a)-.15);
   spec.y=Math.min(level-.5*len,bed+len*Math.min(1.25,Math.max(.32,blades*2.1)));
  }
  if(s.pool==='sandAmphipods')amphipod=spec;
  if(s.duct)spec.scour=bedScour(land,x,z);
  spec.vacant=!canSettle(s,ecology,key,s.duct?spec:site);
  if(s.urchin)spec.vacant||=!urchinHabitat(s,land,x,z,bed);
  const resident=s.browse??s.urchin;
  if(resident){
   // A site waits 18 ecological hours for immigration after death.
   // Condition the founding lifetime on finding a living resident.
   const life=24*resident.lifeDays;
   spec.vacant=random()<18/(life+18)||spec.vacant;
   spec.maxAge=life*Math.sqrt(.64+.8*random());
   spec.age=spec.maxAge*random();
  }
  if(s.walker)surveyBrood(spec,plots,land,level,random,create,fresh?ecology:null,separateAdults);
  else{
   const animal=create(spec);
   if(s.urchin&&animal&&firstUrchins)settleUrchin(animal,s,land,ecology,level);
   if(s.browse&&animal&&firstBrowsers)settleBrowser(animal,s,land,ecology,level,bladeCuts);
   if(s.duct&&animal&&firstGalleries)settleGallery(animal,s,rec,land,ecology,key,level);
   if(s.builder&&animal&&firstPockets){
    const p=occupiedPocket(animal,ecology,key);
    if(p.bound>0){
     rec.pockets.push(p);
     if(gallerySurvey){
      rec.earth??=[];
      if(!patchAt(rec,p.x,p.z))buildSlot(rec,p,land,Infinity);
     }
     settleAmphipod(animal,s,p,land,ecology,key,level,rec);
    }
   }
  }
 }
}

export function canSettle(s,e,key,site){
 return (e?.foodAt?.(s.pool,key)??1)>.02001 &&
  (s.swale?(e?.cycles?.swaleDO??1):(e?.foodAt?.('marineOxygen',key)??1))>.075 &&
  (!(s.browse||s.urchin)||e.foodAt(s.food,key)>.02) &&
  (!s.duct||sustainable(s.duct,site.scour,e,key,site.bedY)) &&
  (!(s.builder||s.duct)||(e?.foodAt?.('sedimentFood',key)??0)>.02) &&
  (!s.meadow||(e?.canopyAt?.(key,site?.bed??site?.bedY,site?.a??site?.homeAlong)??1)>.15);
}

// Small, explicit bites move tissue between the same finite pools as the
// background consumers. The next regional step sees only the remainder.
function transfer(e,key,source,target,want,efficiency){
 const eaten=-changeFood(e,source,key,-want);
 if(!(eaten>0))return 0;
 const kept=changeFood(e,target,key,eaten*efficiency);
 const residue=changeFood(e,'sedimentFood',key,eaten-kept);
 if(kept+residue<eaten)changeFood(e,source,key,eaten-kept-residue);
 return kept+residue;
}
export function recycleBedAnimal(e,a){
 if(e?.marineBudget)transfer(e,a.foodSector??a.sectorKey,a.guild,bedById.get(a.speciesId)?.swale?'swaleNutrients':'sedimentFood',mealMass(a),1);
}
const mealMass=a=>(1e-7+min(3e-6,a.len*a.width*a.height*.065))*(a.sizeScale??1)**3;
const underShield=(a,p,prey)=>hypot(p.x-prey.x,p.z-prey.z,p.y-prey.y)<=.092*a.len*a.sizeScale;
function feed(a,s,ctx,prey,ration=1){
 const e=ctx.ecology,key=a.foodSector??a.sectorKey;
 if(!e?.marineBudget||s.swale)return;
 // Hidden prey filtered out of the pursuit list must not turn
 // into a credit against the regional stock at the end of the stride.
 if(s.walker&&a.lifeStage==='larva')return;
 // A sweep samples sediment in proportion to area. The same microscopic
 // food is worth less per unit body mass as the animal gets larger.
 const sifting=s.walker&&!prey&&a.energy<1.18-.55*a.sizeScale;
 if(!sifting&&(ctx.shelters||s.walker||a.worm)&&bedPrey.has(s.food)&&!prey)return;
 if(prey){
  const p=s.walker?walkerPoint(a,...horseshoe.mouth):a.worm?a.spine.body.nodes[0]:a;
  const strike=s.walker?underShield(a,p,prey):
   a.worm?hypot(p.x-prey.x,p.z-prey.z,p.y-prey.y)<=p.r+.5*prey.width+.065*a.len:
   hypot(p.x-prey.x,p.z-prey.z)<=.52*a.len;
  if((a.worm||s.walker)&&(!strike||obscured(ctx.land,p,prey.x,prey.y,prey.z)))return;
  if(!withinStrike(a,prey,ctx,strike))return;
 }
 const bite=sifting?mealMass(a)*.12/a.sizeScale:mealMass(prey||a);
 const source=sifting?'meiofauna':prey?.guild??s.food;
 const intake=transfer(e,prey?.foodSector??key,source,s.pool,bite*ration,s.yield);
 a.feedTimer=mealInterval(a);
 if(!intake)return;
 e.marineBudget[s.flux]=(e.marineBudget[s.flux]??0)+intake;
 if(prey){
  prey.alive=false;prey.visibility=0;prey.deathCause='predation';
 }
 const gain=sifting?min(.047,.009/a.sizeScale):mealGain;
 a.satiation=min(1,a.satiation+gain*intake/bite);
 a.state='feeding';a.stateLabel=sifting?'sifting microscopic prey':s.form;
}

export function stepBedAnimal(a,dt,ctx){
 if(!(dt>0))return;
 const s=bedById.get(a.speciesId),{land,time,seaLevel,ecology}=ctx;
 if(s.swimmer){
  const ration=swimPipefish(a,dt,ctx);
  if(ration>0)feed(a,s,ctx,null,ration);
  return;
 }
 const work=s.urchin?walkUrchin:s.browse?browseMeadow:s.duct?workGallery:s.builder?workAmphipod:null;
 const floor=floorBelow(land,a.x,a.z,a.y),clearance=.5*a.height*a.sizeScale;
 const water=ctx.waterHeightAtFn?.(ctx.sea,land,a.x,a.z)??seaLevel;
 a.ashore=water<floor+clearance;
 const flow=s.walker?ctx.sea?.flow?.(a.x,a.z)??stillWater:undefined;
 if(s.walker)a.walk??=createWalker(a);
 let alarm=a.releaseAlarm;
 if(!alarm)a.fear=max(0,a.fear-dt*.45);
 if(!a.worm&&!work&&a.y>floor+clearance+.0003){
  // A hand can release a bottom dweller metres above its substrate.
  const wet=a.y<water;
  a.vy=max(wet?-.13:-9,a.vy-dt*(wet?1.1:9.81));
  a.y=max(floor+clearance,a.y+dt*a.vy);
  a.falling=a.y>floor+clearance;
  a.state=a.stateLabel=wet?'sinking':'falling';
  if(a.walk)suspendWalker(a,dt,land,water,flow);
  return;
 }
 // Even a long descent leaves a short escape response on landing.
 if(!a.worm&&!work){a.falling=false;a.vy=0;}
 const sense=ctx.stimuli?.senseThreat(a,null,seaLevel);
 if(ctx.habitatTravel&&sense?.threat>.24){
  respondToCue(a,a.attention,time,.24);
  alarm=a.releaseAlarm;
 }
 if(alarm&&(!work||(a.worm?a.contacts:a.stride.contacts)))advanceAlarm(a,dt);
 const startled=alarm||(sense?.threat??0)>.24;
 let heading=a.yaw,prey;
 const sensory=a.worm?a.spine.body.nodes[0]:a;
 const spawning=!startled&&s.walker&&a.lifeStage==='adult'&&spawningIntent(a,dt,ctx,floor,water);
 if(startled){
  if(a.walk)a.pairing=null;
  heading=alarm?atan2(alarm.z,alarm.x):atan2(a.z-sense.threatZ,a.x-sense.threatX);
  a.fear=1;
 }else if(spawning)heading=spawning.heading;
 if(work){
  const ration=work(a,dt,ctx,s,water,startled?heading:null);
  if(ration&&a.feedTimer<=0&&a.satiation<=.72)feed(a,s,ctx,null,ration);
  return;
 }
 // An unpaired traveler can gather prey already under the shield without
 // leaving its course. An animal attending a mate stops foraging.
 if(!startled&&(!spawning||spawning.transit)&&a.lifeStage!=='larva'&&bedPrey.has(s.food)&&a.satiation<.72){
  // Eyes fixed into the front shield. Closing the distance requires
  // stepping and steering the helmet until the mouth is above the prey.
  const eye=spawning?walkerPoint(a,...horseshoe.mouth):
   s.walker?walkerPoint(a,horseshoe.eye[0],horseshoe.eye[1],0):sensory;
  let range=s.walker?1.6*a.len*a.sizeScale:.19;
  for(const p of ctx.nearList?.('bedPrey',a)??[]){
   const preference=s.prey?s.prey[p.guild]:Number(p.guild===s.food);
   if(!preference||p.carried||p.alive===false||p.falling||p.refuge?.gap!=null&&!ctx.shelters?.canReach(a,p))continue;
   // Only an animal small enough for the leg bases to manipulate will fit.
   if(s.walker&&max(p.width,p.height)*(p.sizeScale??1)>.132*a.len*a.sizeScale)continue;
   if(spawning&&!underShield(a,eye,p))continue;
   const exposure=p.browse?grazerExposure(p,ctx):bedById.get(p.speciesId)?.meadow?bedExposure(ecology?.canopyAt?.(p.foodSector,p.bedY)??0):1;
   const rec=ctx.sectors?.get(p.sectorKey);
   const hidden=pocketCover(nearestPocket(rec?.pockets,p,rec),p,rec);
   const d=hypot(p.x-eye.x,p.z-eye.z,p.y-eye.y)/(preference*exposure*(1-hidden));
   if(d<range&&(!a.worm||!obscured(land,eye,p.x,p.y,p.z))){prey=p;range=d;}
  }
  if(prey&&!spawning){
   heading=atan2(prey.z-a.z,prey.x-a.x);
   if(s.walker||a.worm)notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.7,time,.85);
  }
 }
 // Persistent turns and a phased gait on the simulation clock. Probe
 // downhill on exposure instead of steering back to the spawn point.
 a.stateTimer-=dt;
 if(a.stateTimer<=0){
  const wave=sin(a.phase*7+time*.74);
  a.stateTimer=2.1+1.55*wave;
  a.bearing=a.yaw+1.4*sin(time*1.31+5*a.phase);
  if(a.ashore||land.height(a.x+.09*cos(a.bearing),a.z+.09*sin(a.bearing))>water-.02){
   let best=Infinity;
   for(let j=0;j<8;j++){
    const h=a.yaw+j*tau/8,y=land.height(a.x+.17*cos(h),a.z+.17*sin(h));
    if(y<best){best=y;a.bearing=h;}
   }
  }
 }
 if(!prey&&!startled&&!spawning)heading=(a.bearing??a.yaw)+.22*sin(time*2+a.phase);
 if((s.walker||a.worm)&&!spawning&&!prey&&!startled&&a.attention?.until>time&&a.attention.kind==='prey')
  heading=atan2(a.attention.z-a.z,a.attention.x-a.x);
 const pulse=.5+.5*sin(time*2.7+a.phase);
 const burst=s.pool==='sandAmphipods'||s.pool==='grassIsopods';
 const pace=spawning?spawning.pace:startled?3.6:prey?2.4:burst?.13+2.6*pulse**4:.45+.55*pulse;
 const grazing=s.meadow&&ecology?.origins&&!startled&&!a.ashore;
 let search=a.feedTimer>1.4&&!startled?.14:1,ration=1;
 if(grazing){
  const key=a.foodSector??a.sectorKey;
  const air=aerobicScope(max(0,ecology.foodAt('marineOxygen',key)-.02));
  const grass=max(0,ecology.canopyAt(key,a.bedY,ctx.alongWorldFn?.(land,a.x,a.z))-.15);
  const film=max(0,ecology.foodAt('epiphytes',key)-.02);
  ration=a.satiation<=.72?air*handlingTime(s,grass,film):0;
  search=air-ration;
 }
 // Sand sorters rake with the loaded limbs while processing each
 // mouthful. The work site follows the body, including a turned head.
 const rec=s.rake&&ctx.sectors?.get(a.sectorKey);
 const digging=rec?.earth&&a.feedTimer>1.4&&!startled&&!a.ashore;
 if(digging)rakeBed(a,rec,land,s.rake,dt);
 const speed=s.speed*pace*(s.walker?a.sizeScale**.8:1)*(alarm?power(a):1)*(a.ashore?.24:1)*search;
 a.gait+=dt*(.65+speed/a.len*6);
 if(a.worm){
  const medium=rec?.earth?{...ctx,footingSurface:{
   floor:(x,z)=>floorBelow(land,x,z,a.y)+relief(rec,x,z),height:()=>-Infinity
  }}:ctx;
  stepAxial(a,dt,medium,{heading,speed});
 }
 else if(s.walker)walkBottom(a,dt,land,water,floor,heading,speed,flow,horseshoe,true,
  a.lifeStage==='adult'&&ctx.shieldSteps?{steps:ctx.shieldSteps}:null);
 else{
  const delta=atan2(sin(heading-a.yaw),cos(heading-a.yaw));
  a.yaw+=max(-dt*5,min(dt*5,delta));
  a.vx=speed*cos(a.yaw);a.vz=speed*sin(a.yaw);
  const x=a.x+a.vx*dt,z=a.z+a.vz*dt,next=floorBelow(land,x,z,a.y);
  if(bedPassable(floor,next,speed*dt,water-clearance)&&stableSlope(land,a.x,a.z,a.y,x,z,floor,next,speed*dt,1)){
   a.x=x;a.z=z;a.bedY=next;
  }else{
   a.vx=a.vz=0;a.bedY=floor;
   a.bearing=a.yaw+Math.PI;a.stateTimer=1.2;
  }
  a.y=a.bedY+clearance;
  if(rec?.earth){
   const h=relief(rec,a.x,a.z);
   a.y+=h;
   a.burrowDepth=max(0,-h);
  }
 }
 a.state=a.stateLabel=spawning?spawning.state:startled?'escaping':a.ashore?'seeking water':prey?'tracking prey':'foraging';
 if((!spawning||prey)&&!startled&&!a.ashore&&(!a.worm||sensory.normal>0||prey)&&a.feedTimer<=0&&a.satiation<=.72){
  if(grazing){
   if(ration>0)feed(a,s,ctx,prey,ration);
  }else{
   const canopy=!s.meadow||(ecology?.canopyAt?.(a.foodSector,a.bedY,ctx.alongWorldFn(land,a.x,a.z))??1)>.15;
   if(canopy&&(ecology?.foodAt?.('marineOxygen',a.foodSector)??1)>.075)feed(a,s,ctx,prey);
  }
 }
 if(a.ashore)a.energy=max(0,a.energy-dt*.002);
}

// Move ownership with a crossing animal. Unloaded neighbours are never
// created from a decision tick. A held animal retains its hand-sector pin.
export function moveBedResident(a,sim,index,land){
 if(a.carried)return;
 const band=land.shoreDistance(a.x,a.z)>225?'bay':'gulf';
 if(a.sectorIdx===index&&a.band===band)return;
 const key=band+':'+index;
 if(!sim.sectorRecords.has(key))return;
 a.sectorIdx=index;a.band=band;a.sectorKey=key;
 a.homeAlong=(index+.5)*FAUNA_SECTOR_M;
}
