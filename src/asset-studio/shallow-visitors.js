import {FAUNA_SECTOR_M} from './coastal-food.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {randomSequence} from './family.js';
import {createBipedRig} from './coastal-kinematics.js';
import {beginBird,finishBird,floatBird} from './shorebird-motion.js';
import {billLandmarks} from './beach-birds.js';
import {startArrow,swimArrow} from './arrow-shrimp.js';
import {notice,advanceGaze,visibleTarget} from './animal-attention.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {advanceAlarm,exert,power,respondToCue,observeDanger} from './wildlife-defence.js';
import {shoreSector as sector,surveySite,visitDue} from './wildlife-presence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {bottomPrey,takeBottomPrey,winterPassage} from './bottom-forage.js';
import {admitSchool,swimSardine,shoalCover,saltBalance,commute} from './meadow-visitors.js';
import {grazeMeadow,meadowFood} from './bottom-forage.js';
import {levelAt} from './swale-surface.js';
import {nightActivity} from './wrack-hunt.js';

const {sin,cos,hypot,atan2,min,max,abs,PI}=Math;
const sat=x=>min(1,max(0,x));
const dayOf=ctx=>ctx.land.climate?.dayOfYear??ctx.ecology.season?.day??155;
const hourOf=ctx=>ctx.land.climate?.solarHour??12;
const water=(ctx,a)=>ctx.waterHeightAtFn?.(ctx.sea,ctx.land,a.x,a.z)??ctx.seaLevel;
const shrimp={kind:'pink-shrimp',commonName:'Pink shrimp',scientific:'Farfantepenaeus duorarum'};
const duck={kind:'lesser-scaup',commonName:'Lesser scaup',scientific:'Aythya affinis'};

// Juveniles use the sheltered meadow. The offshore end of this open
// migration is a sample of larger animals on shallow Gulf sand.
export function bottomSites(key,flats,land,worldAtShore,random){
 const bay=key.startsWith('bay:'),pinks=[],scaup=[];
 const start=FAUNA_SECTOR_M*Number(key.split(':')[1]);
 for(let i=0;i<5;i++){
  let pt;
  if(bay)pt=flats[Math.floor(random()*flats.length)];
  else{
   const [x,z]=worldAtShore(land,-24-42*random(),start+2+(FAUNA_SECTOR_M-4)*random());
   pt={x,z,patch:0};
  }
  if(!pt)continue;
  pinks.push(surveySite({...shrimp,homeX:pt.x,homeZ:pt.z,site:key+'/pink/'+i,
   offset:random(),interval:.82+.44*random(),seed:random()*4294967296>>>0,forage:{key,bay,patch:pt.patch}}));
 }
 if(bay){
  const shallows=flats.filter(p=>p.bed<-.38&&p.bed>-1.52);
  if(shallows.length){
   const pt=shallows[Math.floor(random()*shallows.length)];
   const offset=random(),interval=1.59+.73*random(),seed=random()*4294967296>>>0;
   for(let i=0;i<4;i++)scaup.push(surveySite({...duck,homeX:pt.x,homeZ:pt.z,site:key+'/scaup/'+i,
    offset,interval,seed,forage:{key,i}}));
  }
 }
 return {pinks,scaup};
}

function arrival(slot,ctx,cycle){
 const p=surveySite(slot),{key,bay,patch,i}=p.forage;
 const rng=randomSequence(p.seed^Math.imul(cycle,0x9e3779b1));
 const {land,ecology,seaLevel}=ctx;
 const a={...p,cycle,id:p.site+'/'+cycle,x:p.homeX,z:p.homeZ,y:land.height(p.homeX,p.homeZ)};
 const rank=rng(),yaw=2*PI*rng();
 const draw=randomSequence(p.seed^Math.imul(cycle,0x85ebca6b)^Math.imul(1+(i??0),0x517cc1b7));
 if(p.kind==='scaled-sardine')return admitSchool(a,ctx,rank,yaw,rng,draw)??a;
 const rooting=p.kind==='redhead';
 const supply=rooting?meadowFood(ecology,key,'rooting')*sat(p.forage.shoal/.16):bottomPrey(ecology,key);
 const bird=i!=null;
 if(bird){
  // A single flock crosses the sector. Within it each bird has its
  // own limits, dive cycle and start position.
  if(rank>=winterPassage(dayOf(ctx))*supply||i>=2+Math.floor((rooting?4:3)*rng()))return a;
  const theta=yaw+i*2.4;
  a.x+=.75*Math.sqrt(i)*cos(theta);a.z+=.75*Math.sqrt(i)*sin(theta);
  if(sector(land,a)!==key)return a;
 }else{
  const cover=bay?patch*(ecology.canopyAt?.(key,a.y)??1):0;
  const suitable=bay?sat((cover-.15*patch)/.16):sat((-a.y-.23)/.72);
  if(!(ecology.foodAt('seagrassShrimp',key)>.02))return a;
  if(rank>=supply*suitable)return a;
 }
 const bed=land.height(a.x,a.z),depth=seaLevel-bed;
 if(depth<(bird?.29:.09)||depth>(bird?1.93:5.4))return a;
 const sex=draw()<.5?'F':'M';
 Object.assign(a,{bed,bedY:bed,surface:seaLevel,foodSector:key,speciesId:p.kind,
  present:true,alive:true,emerged:true,visibility:1,sex,tint:draw(),stamina:1,
  phase:2*PI*draw(),yaw,vx:0,vy:0,vz:0,sizeScale:1,state:'searching'});
 if(bird){
  const len=rooting?.437+.091*draw():.392+.071*draw();
  // An incoming flock shares a brackish feeding history, with
  // individual differences in intake since last drinking.
  if(rooting)a.saltLoad=(.71*rng()+.29*draw())*land.environment(a.x,a.z,bed).salinity;
  Object.assign(a,{adult:true,lifeStage:'adult',len,size:len,width:.328*len,height:.29*len,
   wingSpan:1.74*len,y:seaLevel,drake:sex==='M',headYaw:0,air:draw(),
   endurance:6+4*draw(),patchX:a.x,patchZ:a.z});
  createBipedRig(a,land);
  floatBird(a,seaLevel);
 }else{
  const len=bay?.041+.05*draw():.109+.062*draw();
  const t=a.tint;
  Object.assign(a,{len,size:len,width:.104*len,height:.125*len,y:bed+.11*len,
   siftsBed:true,adult:!bay,lifeStage:bay?'juvenile':'adult',guild:'seagrassShrimp',
   bodyMaterial:'crab-chitin',color:[.57+.19*t,.37+.075*t,.258+.094*t],accent:[.47+.12*t,.152+.09*t,.078+.05*t]});
  startArrow(a,land,seaLevel,ecology,ctx.time,false);
 }
 return a;
}

export function rakeAtBill(a,ctx){
 if(a.airborne||a.carried||a.bipedRig.neckPitch<.56)return 0;
 const {tip,radius}=billLandmarks(a);
 const bed=ctx.land.height(tip.x,tip.z);
 if(tip.y>=water(ctx,tip)||abs(tip.y-bed)>radius*2)return 0;
 if(a.kind==='redhead'){
  const roots=shoalCover(ctx.land,tip.x,tip.z,bed);
  return grazeMeadow(ctx.ecology,sector(ctx.land,tip),'rooting',dayOf(ctx),.1*roots);
 }
 return takeBottomPrey(ctx.ecology,sector(ctx.land,tip),'diving',dayOf(ctx),hourOf(ctx));
}

function paddle(a,dt,ctx,history,flock){
 const {time,land}=ctx,L=a.len*a.sizeScale;
 const {eye,tip}=billLandmarks(a);
 const alarm=a.releaseAlarm,breathing=eye.y+.46*(tip.y-eye.y)>a.surface;
 a.air=sat(a.air+dt*(breathing?.32:-1/a.endurance));
 const rooting=a.kind==='redhead';
 if(rooting)saltBalance(a,dt,ctx,tip);
 const food=rooting?meadowFood(ctx.ecology,a.foodSector,'rooting'):bottomPrey(ctx.ecology,a.foodSector);
 const cx=(a.pool?.x??a.patchX)-a.x,cz=(a.pool?.z??a.patchZ)-a.z,range=hypot(cx,cz);
 const above=a.y-a.surface;
 // Allow for the return trip at the approximate buoyant rise speed.
 const returnTime=max(0,a.surface-a.y)/.22;
 if(a.air*a.endurance<=returnTime||a.pool||!food||alarm||range>9*L)a.diving=false;
 else if(a.air>=1&&above<L*.2&&a.surface-a.bed>.26)a.diving=true;
 const order={heading:a.yaw,speed:.42*L,flight:false,headYaw:.4*sin(time*1.67+a.phase)};
 if(rooting&&!alarm&&(breathing||a.pool&&range<2*L)&&(a.pool||range>9*L)){
  commute(a,ctx,order,cx,cz,range);
 }else if((alarm||range>9*L)&&breathing){
  const speed=power(a)*min(3,alarm?.speed??range);
  Object.assign(order,{heading:alarm?atan2(alarm.z,alarm.x):atan2(cz,cx),speed,flight:true,vy:min(2,1.2-above)});
  order.vx=speed*cos(order.heading);order.vz=speed*sin(order.heading);
  a.state=alarm?'flushing':'returning';
 }else{
  // Paddle toward the feeding patch, leaving clearance for neighbours.
  let dx=cx+.84*L*cos(a.phase+time*.38),dz=cz+.84*L*sin(a.phase+time*.38);
  for(const q of flock){
   if(q===a||q.kind!==a.kind||!q.present||q.carried||q.alive===false)continue;
   const d=hypot(q.x-a.x,q.y-a.y,q.z-a.z);
   if(d<1.8*L){
    const gain=(1.8*L-d)/max(d,.01);
    dx+=gain*(a.x-q.x);dz+=gain*(a.z-q.z);
   }
  }
  order.heading=atan2(dz,dx);
  if(a.diving){
   const tip=billLandmarks(a,.78).tip;
   const bed=land.height(tip.x,tip.z);
   notice(a,rooting?'shoal grass':'amphipods','food',tip.x,bed,tip.z,.65,time,.42);
   order.depthGoal=bed;order.brakingDistance=.39*L;order.probing=a.y-bed<.46*L;
   order.headYaw=0;order.speed=L*(order.probing?.13:.38);
   a.state=order.probing?'probing':'diving';
  }else a.state=breathing?'paddling':'surfacing';
 }
 advanceGaze(a,dt,time);
 beginBird(a);a.bipedRig.intent.order=order;finishBird(a,dt,ctx);
 if(alarm)advanceAlarm(a,dt);
 // Wing work scales with the cube of stroke speed. Cruise speed
 // itself is not a sprint demand. Feet supply propulsion in the water.
 else if(order.flight)exert(a,a.bipedRig.motion.effort**3,dt);
 else exert(a,.12*abs(order.speed)/L+(a.diving?.22:0),dt);
 if(order.probing&&a.diving&&!history)a.intake=(a.intake??0)+rakeAtBill(a,ctx);
}

function move(a,dt,ctx,history,sites){
 const {land,stimuli,time}=ctx;
 if(a.kind==='redhead'&&!ctx.waterHeightAtFn)ctx={...ctx,waterHeightAtFn:(_s,_l,x,z)=>levelAt(ctx,x,z)};
 a.surface=water(ctx,a);a.foodSector=sector(land,a);
 if(a.handMemory&&stimuli)watchHandler(a,stimuli,a.surface);
 const actor=stimuli?.player;
 if(actor){
  const target={x:actor.x,y:max(actor.y-1.62,min(actor.y,a.y)),z:actor.z};
  const risk=1-hypot(target.x-a.x,target.y-a.y,target.z-a.z)/(9*(a.len??2*a.size)*a.sizeScale);
  if(risk>0&&visibleTarget(land,a,target))observeDanger(a,'player','player',target,risk,time);
 }
 respondToCue(a,a.attention,time);
 if(a.kind==='scaled-sardine')return swimSardine(a,dt,ctx,history,sites,dayOf(ctx));
 if(a.bipedRig)return paddle(a,dt,ctx,history,sites);
 const hour=hourOf(ctx);
 const cover=ctx.ecology.canopyAt?.(a.foodSector,a.bedY)??.15;
 a.bedCanopy=.15+max(0,cover-.15)*(a.foodSector.startsWith('bay:')?a.forage.patch:0);
 const foraging=nightActivity(hour)>0&&bottomPrey(ctx.ecology,a.foodSector)>0;
 swimArrow(a,dt,{...ctx,foraging},history?null:()=>{
  a.intake=(a.intake??0)+takeBottomPrey(ctx.ecology,a.foodSector,'sifting',dayOf(ctx),hour);
 });
 a.bed=a.bedY;
 advanceGaze(a,dt,time);
}

export function stepBottomSites(sites,dt,ctx){
 let history,ticks=0;
 for(let i=0;i<sites.length;i++){
  let a=sites[i];
  if(a.carried)continue;
  const due=visitDue(a,ctx);
  if(due){
   if(a.transferred){sites.splice(i--,1);continue;}
   a=sites[i]=arrival(a,ctx,due.cycle);
  }
  if(!a.present||a.alive===false)continue;
  const past=due?due.age/ecologyHoursPerSecond:a.elapsedVisit;
  delete a.elapsedVisit;
  if(past>0){
   // Count whole ticks first. Subtracting two long durations in
   // seconds can turn an exact wingbeat step into a partial step.
   const age=24*min(a.interval/ecologyHoursPerSecond,past),whole=Math.round(age);
   const count=abs(age-whole)<1e-8?whole:age;
   (history??=new Map()).set(a,count);
   ticks=max(ticks,Math.ceil(count));
  }else if(!due&&dt>0)move(a,dt,ctx,false,sites);
 }
 if(!history)return;
 // Reconstruct the current visit under the local tide. The regional
 // history already paid for its food and water has moved on. Advance
 // flock members together so they see their neighbours at the same age.
 const still={...ctx,stimuli:null,physics:null,exchange:null,sea:null,waterHeightAtFn:null};
 const flock=[];
 for(let j=ticks-1;j>=0;j--){
  still.time=ctx.time-j/24;
  flock.length=0;
  for(const [a,count] of history)if(count>j)flock.push(a);
  for(const a of flock){
   const {x,y,z}=a;
   move(a,min(1,history.get(a)-j)/24,still,true,flock);
   checkReturnStep(a,x,y,z,ctx.land,a.surface,still.time);
  }
 }
}
