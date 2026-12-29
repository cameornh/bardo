import {depositCast} from './crab-development.js';
import {changeFood} from './coastal-food.js';
import {bedById} from './coastal-bed-stocks.js';
import {barriers,blocked} from './wildlife-barriers.js';
import {notice} from './animal-attention.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {samplePocket} from './coastal-bed-travel.js';
import {horseshoe,walkerPoint} from './benthic-walker.js';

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

export function adultTraits(land,random,sex,x,z){
  const len=species.span*(sex==='F'?1.12:.89)*(.92+.16*random());
  const age=24*(moltDays(terminal(sex))+random()*2450);
  const bedY=land.height(x,z);
  return {x,z,homeX:x,homeZ:z,bedY,len,width:len*species.width,height:len*species.height,
   sex,age,maxAge:24*(6800+1800*random()),instar:terminal(sex),y:bedY+.5*len*species.height};
}

// Newly surveyed nursery flats contain more than one age class. Keep the
// sexes, ages and progress through the present molt on their own RNG stream.
export function surveyBrood(spec,plots,land,level,random,create,history,separateAdults=false){
 const flat=plots.filter(p=>level-p.bed<.5);
 const adult=(sex,x,z)=>({...spec,...adultTraits(land,random,sex,x,z)});
 // Standalone bottom surveys share their adult and nursery stream. Retain
 // its draw order for the young even with a separate intertidal survey.
 const first=adult(random()<.5?'F':'M',spec.x,spec.z);
 if(!separateAdults)create(first);
 if(!flat.length)return;
 if(random()<.82){
  const q=2*PI*random(),d=.42+.47*random();
  const next=adult(random()<.5?'F':'M',first.x+d*cos(q),first.z+d*sin(q));
  if(!separateAdults&&next.bedY<level-.07)create(next);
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
export const broodState=()=>({clutches:[],casts:[],cuticle:0,embryos:0,hatched:0,failed:0,eaten:0});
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
 depositCast(life,{x,z,yaw,len,stage,tailScale,hinge,tilt,sweep});
 return true;
}

function breedingDrive(ctx,a,floor,tide,level){
 const {ecology:e,land}=ctx;
 if(!tide||!e?.benthicBrood)return 0;
 const day=land.climate?.dayOfYear??e.season?.day??155;
 const season=.19+.81*max(exp(-(((day-96)/47)**2)),exp(-(((day-276)/46)**2)));
 const rising=sat(.5+(tide.tideRateMPerHr??0)*12);
 const spring=.62+.38*(tide.springNeap??0);
 const exposure=land.barrierRunup?land.windExposure?.(a.x,a.z,floor)??1:1;
 return season*spring*warmth(e)*sat(1.32-3.3*exposure*(tide.waveRunupM??.09))*
  sat(.46+.4*rising+2.8*level);
}
const ready=(a,hour)=>a.lifeStage==='adult'&&a.energy>.48&&a.alive!==false&&
 !a.carried&&!a.falling&&!a.releaseAlarm&&!(a.spawnAfter>hour);

// Score the local bottom in the direction of the tide line. Only the
// ordinary foot contacts can get the animal there. No snap or pairing joint.
function followDepth(a,land,level,depth){
 const rise=level-depth-land.height(a.x,a.z);
 let best=abs(rise),angle=a.yaw;
 const d=min(1.2,2.7*a.len,max(.25,best*7));
 // A smooth slope has one direction of steepest ascent regardless of
 // which way an animal happened to face when the tide started moving.
 const dx=land.height(a.x+d,a.z)-land.height(a.x-d,a.z);
 const dz=land.height(a.x,a.z+d)-land.height(a.x,a.z-d);
 if(hypot(dx,dz)>1e-6){
  const q=atan2(rise*dz,rise*dx);
  if(abs(land.height(a.x+d*cos(q),a.z+d*sin(q))-level+depth)<best)return q;
 }
 for(let i=0;i<8;i++){
  const q=a.yaw+i*PI/4;
  const err=abs(land.height(a.x+d*cos(q),a.z+d*sin(q))-level+depth);
  if(err<best){best=err;angle=q;}
 }
 return angle;
}

// Match the speed of the flooding contour on a gentle slope. A flat or
// rapidly flooding beach can outrun the animal's available walking pace.
function shoreward(a,ctx,tide,floor,target){
 const heading=followDepth(a,ctx.land,ctx.seaLevel,target);
 const rise=max(0,tide.tideRateMPerHr??0)*.08;
 const slope=(ctx.land.height(a.x+a.len*cos(heading),a.z+a.len*sin(heading))-floor)/a.len;
 const pace=1.28+rise/(species.speed*max(.025,slope));
 return {heading,pace:min(3.4,pace),state:'approaching shore'};
}

// Both lateral eyes are fixed to the helmet. A bank can screen an animal
// even in the absence of player-built obstacles.
function sees(a,b,land,d){
 const [x,y,z]=horseshoe.eye;
 const field=barriers(land),top=b.y+.32*b.height;
 for(const side of [z,-z]){
  const eye=walkerPoint(a,x,y,side);
  if(blocked(field,eye.x,eye.y,eye.z,b.x,top,b.z,.002))continue;
  let clear=true;
  for(let i=.12;i<d;i+=.12){
   const t=i/d;
   if(land.height(eye.x+(b.x-eye.x)*t,eye.z+(b.z-eye.z)*t)>eye.y+(top-eye.y)*t){clear=false;break;}
  }
  if(clear)return true;
 }
 return false;
}

// Approach the other animal directly and leave room around an existing
// pair. The walker turns and stops on its own feet, even at close range.
function approach(a,mate,neighbors,range){
 const waiting=mate.pairing?.id!==a.id&&neighbors.some(b=>b!==a&&b.sex===a.sex&&b.alive!==false&&!b.carried&&!b.falling&&
  hypot(b.x-mate.x,b.z-mate.z)<min(range,.5*(b.len+mate.len)));
 // Each shell projects 0.313 body lengths ahead. Stop short of the rims.
 const gap=range-(waiting ? .60 : .34)*(a.len+mate.len);
 const paired=mate.pairing?.id===a.id&&mate.pairing.seconds>0;
 return {heading:atan2(mate.z-a.z,mate.x-a.x),pace:min(3.6,max(0,1.6*gap/species.speed)),
  state:paired?'facing mate':waiting?'attending pair':'following mate'};
}

// Pairing is only a brief mutual orientation. Measure the actual headings,
// not the requested turns. Losing the partner interrupts the encounter.
const facing=(a,b)=>cos(atan2(b.z-a.z,b.x-a.x)-a.yaw)>=cos(PI/6);
const attending=(a,b,time)=>a.attention?.kind==='mate'&&a.attention.id===b.id&&a.attention.until>time;

// Reduce closing speed and turn around a neighbor within one stride.
// This changes the requested gait only. Feet still need purchase.
function makeRoom(a,aim,neighbors){
 if(!aim||!aim.pace)return aim;
 let dx=species.speed*aim.pace*cos(aim.heading),dz=species.speed*aim.pace*sin(aim.heading);
 for(const b of neighbors){
  if(b===a||b.carried||b.falling||b.alive===false)continue;
  const u=b.x-a.x,v=b.z-a.z,d=hypot(u,v);
  if(d<.001||d>.8*(a.width+b.width))continue;
  const close=((dx-(b.vx??0))*u+(dz-(b.vz??0))*v)/d,limit=1.4*(d-.51*(a.width+b.width));
  if(close<=limit)continue;
  const side=close>.055?.045*Math.sign(u*dz-v*dx||1):0;
  dx-=((close-limit)*u+side*v)/d;
  dz-=((close-limit)*v-side*u)/d;
  aim.pace=min(3.6,hypot(dx,dz)/species.speed);
  if(aim.pace>.05)aim.heading=atan2(dz,dx);
 }
 return aim;
}

export function spawningIntent(a,dt,ctx,floor,water){
 const neighbors=ctx.nearList?.('spawners',a)??[];
 return makeRoom(a,tidalGoal(a,dt,ctx,floor,water,neighbors),neighbors);
}

function tidalGoal(a,dt,ctx,floor,water,neighbors){
 const tide=ctx.tide??ctx.ecology?.tide,hour=ctx.bioHours??0;
 const previous=a.pairing;
 a.pairing=null;
 const level=tide?.effectiveDatumM!=null?tide.effectiveDatumM-(ctx.land.climate?.seaLevelOffset??0):tide?.astroTideM??0;
 const depth=ctx.seaLevel-floor,target=.12*a.len;
 const drive=breedingDrive(ctx,a,floor,tide,level);
 const ebb=tide?.tideRateMPerHr<-.035;
 if(drive<.125||!ready(a,hour)||ebb){
  if(ctx.land.barrierRunup&&tide&&(ebb||tide.tideRateMPerHr<=0||a.spawnAfter>hour)&&
     depth<a.len*.76&&!a.carried&&!a.falling&&!a.releaseAlarm)
   return {heading:followDepth(a,ctx.land,ctx.seaLevel,a.len),pace:1.22,transit:true,state:'returning to flats'};
  return;
 }
 let mate,range,score=0;
 for(const other of neighbors){
  if(other.sex===a.sex||!ready(other,hour))continue;
  const d=hypot(other.x-a.x,other.z-a.z,other.y-a.y);
  if(d>=2.65)continue;
  const watching=attending(a,other,ctx.time);
  const apparent=(watching?1.16:1)*other.width/max(.05,d);
  if(apparent>score&&sees(a,other,ctx.land,d)){mate=other;range=d;score=apparent;}
 }
 if(!mate){
  if(drive>.24&&depth>target+.07)return {...shoreward(a,ctx,tide,floor,target),transit:true};
  return;
 }
 notice(a,mate.id,'mate',mate.x,mate.y,mate.z,.66,ctx.time,1.2);
 if(a.sex==='M')return approach(a,mate,neighbors,range);
 // A rising tide moves the contour while the animal turns. Once it
 // pauses on the shallow side, stay within the full nesting depth band.
 const waiting=previous?.id===mate.id;
 if(abs(depth-target)>=.048||(!waiting&&depth>target+.021))return shoreward(a,ctx,tide,floor,target);
 a.pairing={id:mate.id,seconds:0};
 const heading=atan2(mate.z-a.z,mate.x-a.x);
 if(level>.035&&tide.tideRateMPerHr>-.035&&water>floor+.015&&a.walk.contacts>=3&&mate.walk.contacts>=3&&
    range<.36*(a.len+mate.len)&&attending(a,mate,ctx.time)&&attending(mate,a,ctx.time)&&
    facing(a,mate)&&facing(mate,a)&&!blocked(barriers(ctx.land),a.x,a.y,a.z,mate.x,mate.y,mate.z,.015)){
  a.pairing.seconds=(waiting?previous.seconds:0)+dt;
  if(a.pairing.seconds>=3-1e-9)layClutch(a,mate,ctx,floor);
 }
 return {heading,pace:0,state:a.pairing?.seconds?'facing mate':'waiting at tideline'};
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
 const nest={key,x,z,y:bed-.105,mass,laid:bioHours};
 distribute(nest,eco.seed);
 life.clutches.push(nest);
 life.embryos+=mass;
 a.energy-=.13;mate.energy-=.032;
 a.pairing=null;a.spawnAfter=bioHours+6*24;mate.spawnAfter=bioHours+8;
}

// A sample represents a small patch of eggs in the refilled pit, not a
// literal wild egg count. Preserve the paid mass even for a partial clutch.
// Draw independent tolerances once, so retries, frame rate and camera changes
// cannot reroll survival. Legacy saves still have the centre, mass and heat.
const sampleMass=1.5e-7;
function distribute(nest,seed){
 if(nest.patches)return nest.patches;
 const {x,y,z,mass,laid=0}=nest;
 let state=(seed^Math.round(x*1e4)^Math.imul(Math.round(z*1e4),65537)^Math.round(laid*3600))>>>0;
 function draw(){
  state=(Math.imul(1664525,state)+1013904223)>>>0;
  return (state+.5)/4294967296;
 }
 const count=max(1,Math.floor(mass/sampleMass+draw()));
 const patches=[];
 for(let i=0;i<count;i++){
  const r=.085*Math.sqrt(draw()),theta=2*PI*draw();
  // Most eggs settle in the lower fill, a few are returned with the spoil.
  const depth=.16*Math.sqrt(draw());
  patches.push({x:x+r*cos(theta),y:y+.105-depth,z:z+r*sin(theta),mass:mass/count,
   heat:nest.heat??0,required:24*(16+5*draw()),stress:(nest.exposure??0)/24,
   tolerance:-Math.log(draw()),mix:-Math.log(draw()),age:nest.heat??0});
 }
 return nest.patches=patches;
}

function removeMass(life,nest,p,amount){
 life.embryos=max(0,life.embryos-amount);
 nest.mass=max(0,nest.mass-amount);
 p.mass-=amount;
}

// Consumers take already sequestered nutrients. A second bird in the same
// tick has to find a different patch. Never take a second meal from adults.
export function takeEggs(eco,nest,p){
 const life=eco.benthicBrood;
 if(!life?.clutches.includes(nest)||!nest.patches.includes(p)||p.outcome||!(p.mass>0))return 0;
 const amount=p.mass;
 removeMass(life,nest,p,amount);
 life.eaten=(life.eaten??0)+1;
 eco.marineBudget.bedMeals+=amount;
 nest.patches.splice(nest.patches.indexOf(p),1);
 if(!nest.patches.length)life.clutches.splice(life.clutches.indexOf(nest),1);
 return amount/sampleMass;
}

function develop(p,ctx,air,hours){
 const {ecology:eco,land,sea,seaLevel}=ctx;
 const bed=land.height(p.x,p.z);
 const water=(sea?.height?.(p.x,p.z)??seaLevel)-bed;
 const wet=water>.004;
 const wash=(ctx.tide??eco.tide)?.waveRunupM??0;
 // Shallow oscillating wash can turn over the top layer. A deeper
 // excavation can uncover eggs directly. Loose eggs settle onto the bed.
 let cover=bed-p.y;
 const stirring=max(0,wash*.48-abs(water)*.24);
 if(cover>0&&cover<stirring&&water>-wash)
  p.mix-=hours*(1-cover/stirring)**2*wash;
 if(cover<-.001||p.mix<=0&&cover>0){
  p.y=bed+.001;
  p.mix=1;
  cover=-.001;
 }
 const ventilation=air*sat((.31-cover)/.12);
 const heat=warmth(eco);
 // Dose is cumulative log mortality. Cool or oxygen-poor water also
 // slows development. A transient ebb is harmless under moist sand.
 const drying=wet?0:sat((.04-cover)/.04)**2*(.07+.11*heat);
 const hypoxia=.012*(1-ventilation)**2;
 const stress=.0006+drying+hypoxia+.004*max(0,(eco.waterTempC??24)-31)**2;
 const rate=heat*ventilation;
 const delay=rate>0?max(0,p.required-p.heat)/rate:Infinity;
 const elapsed=wet?min(hours,delay):hours;
 p.age+=elapsed;
 p.heat+=elapsed*rate;
 p.stress+=elapsed*stress;
 if(p.stress>=p.tolerance||p.age>24*60)return 'failed';
 if(wet&&delay<=hours&&ventilation>0)return 'hatched';
}

export function incubate(sim,ctx,hours,first=0){
 const eco=ctx.ecology,life=eco?.benthicBrood;
 if(!(hours>0)||!life?.clutches.length)return;
 for(let i=life.clutches.length-1;i>=first;i--){
  const nest=life.clutches[i],key=nest.key,air=oxygen(eco,key);
  const patches=distribute(nest,eco.seed);
  for(let j=patches.length-1;j>=0;j--){
   const p=patches[j];
   const outcome=p.outcome??develop(p,ctx,air,hours);
   if(!outcome)continue;
   p.outcome=outcome;
   const failed=p.outcome==='failed';
   const returned=changeFood(eco,failed?'sedimentFood':species.pool,key,p.mass);
   if(returned>0)removeMass(life,nest,p,returned);
   if(p.mass>0)continue; // Keep pending credit if the destination was full.
   patches.splice(j,1);
   life[p.outcome]++;
   if(failed)continue;
   const rec=sim.sectorRecords.get(key),{x,z}=p;
   if(rec?.create)recruit(rec,ctx.land,x,z);
   else{
    const saved=sim.archive.get(key)??sim.tidalFlats?.get(key);
    if(saved)(saved.bedHatches??=[]).push({x,z,hour:sim.bioHours});
   }
  }
  if(!patches.length)life.clutches.splice(i,1);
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
