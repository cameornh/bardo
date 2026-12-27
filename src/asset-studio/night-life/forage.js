import {swimBell} from './bell.js';
import {carrionAxes} from '../immersed-body.js';
import {driveWalker} from '../ground-stride.js';
import {notice,obscured,perceivePlayer} from '../animal-attention.js';
import {stepEscape} from '../island-shore/release-response.js';
import {power,exert,advanceAlarm} from '../wildlife-defence.js';
import {PATCH_COUNT} from '../coastal-food.js';
import {nightCommunity,microhabitat,excitation,growthConditions,bedActivity} from './residents.js';
import {bedSupply,loss,extension,feedingArea} from './subtidal.js';
import {posture,stanceHeight} from './anatomy.js';

const {max,min,hypot,sin,cos,atan2,exp}=Math;
const clamp=x=>max(0,min(1,x));
const detectionRange=s=>s.hip?18:3.5;
const label=(a,state,description)=>{a.state=state;a.stateLabel=description;};

// Accumulate time, not a bite count per rendered frame. The ledger
// returns the actual mass, including a partial last ration.
function meal(a,ctx,dt,rate,car){
 if(!(rate>0)||!ctx.ecology?.decompose)return 0;
 const mass=ctx.ecology.decompose(car?.foodSector??a.foodSector,rate*dt,car,a.subtidal);
 a.mealMass=(a.mealMass??0)+mass;
 return mass;
}

// A scent changes the chance of emergence near the source. Once
// active the actual feeding target still needs a clear path and reach.
export function localActivity(a,night,sim){
 if(!night)return 0;
 const d2=(a.x-a.shadeX)**2+(a.z-a.shadeZ)**2;
 // Stagger the more expensive soil and shelter survey. Moving
 // animals cross into a new patch before the timeout if necessary.
 if(!(d2<1.44)||sim.time>=(a.surveyAt??a.rank*2)){
  Object.assign(a,microhabitat(sim.land,a.x,a.z,sim.land.height(a.x,a.z)));
  a.surveyAt=sim.time+1.35+.65*a.rank;
 }
 let scent=0;
 const range=detectionRange(nightCommunity.get(a.speciesId));
 for(const list of [sim.carcasses,sim.hiddenRemains])for(const car of list){
  if(!!a.subtidal!==!!car.subtidal)continue;
  const d=(car.x-a.x)**2+(car.z-a.z)**2+(car.subtidal?(car.y-a.y)**2:0);
  if(d<range*range&&car.nutrition>0)
   scent+=Math.sqrt(car.nutrition)*(1-Math.sqrt(d)/range);
 }
 if(a.subtidal){
  const level=sim.swaleLevel??sim.land.climate.seaLevelOffset;
  const bed=sim.land.height(a.x,a.z);
  const base=a.sessile?bed:max(bed,a.y-.5*a.height);
  return bedActivity(a,night,level-base,min(1,scent));
 }
 return excitation(a,night,min(1,scent));
}

export function lightResponse(a,night,dt){
 const tissue=a.nightGrowth??0;
 if(!night){
  // Light shuts down feeding before the last visible tissue recedes.
  a.nightGrowth=tissue*exp(-dt*(a.sessile?.27:.42));
  label(a,'dormant',a.sessile?'withering':'retreating into dormancy');
  if(!a.jet&&!a.carried&&!(a.subtidal&&a.releaseAlarm))a.vx=a.vy=a.vz=0;
 }else if(!a.sessile){
  a.nightGrowth=tissue+(night-tissue)*(-Math.expm1(-dt*.62));
 }
 a.activity=night;
 a.visibility=a.nightGrowth;
 a.emerged=!!(night&&a.visibility>.035);
}

function fruit(a,s,dt,ctx){
 const {land,seaLevel}=ctx;
 const bed=a.bedY=land.height(a.x,a.z);
 a.y=bed+a.height*.5;
 const film=a.onFilm?ctx.films?.get(a.onFilm)??0:undefined;
 const exposed=s.subtidal?bedSupply(ctx.ecology,a.foodSector):growthConditions(a,bed,seaLevel,land.climate,film);
 // Crop area controls access. A dormant inoculum can start a new
 // flush. Saturation limits display height, depleted patches regress.
 const area=a.len*a.width;
 const sizeCost=Math.max(.54,a.height/s.height);
 // The food ledger stores the regional share of a local withdrawal.
 const rate=.00065*area*Math.pow(sizeCost,2/3)/PATCH_COUNT;
 const feed=meal(a,ctx,dt,rate*a.activity*exposed*feedingArea(a.nightGrowth));
 // Larger fruiting bodies cost more per unit of rooted area.
 const gross=feed/rate/Math.cbrt(sizeCost);
 a.nightGrowth=clamp(a.nightGrowth+gross*extension*(1-a.nightGrowth)-dt*loss*a.nightGrowth);
 a.visibility=a.nightGrowth;
 a.emerged=!!(a.activity&&a.visibility>.035);
 const feeding=s.subtidal?'mineralizing sediment':s.aggregate?'mineralizing litter':'fruiting on damp litter';
 label(a,gross?'feeding':'dormant',gross?feeding:'resting spores');
}

export function failing(a){
 return a.alive!==false&&!a.carried&&!a.isPlaced&&!a.decomposer&&!a.sessile&&!a.bedAnimal&&a.emerged&&
  !a.airborne&&a.energy<.055&&a.energy>=0&&a.len*(a.sizeScale??1)>=.19;
}

function seek(a,s,ctx){
 const range=detectionRange(s);
 let head;
 let best=0,goal;
 function consider(t,live){
  if(live?!failing(t):!(t.nutrition>0))return;
  const size=live?t.len*(t.sizeScale??1):t.len??t.radius*2;
  if(s.hip&&size<.19)return;
  const d=hypot(t.x-a.x,t.z-a.z);
  if(d>range+a.len)return;
  head??=posture(a,s).head;
  const sensed=hypot(t.x-head.x,t.z-head.z,s.subtidal&&!live?t.y-head.y:0);
  if(sensed>range)return;
  const bed=ctx.land.height(t.x,t.z);
  if(live&&t.y>bed+t.height+.08)return;
  if(!live&&!!s.subtidal!==!!t.subtidal)return;
  if(s.subtidal?ctx.seaLevel<=bed||live&&t.y>=ctx.seaLevel:bed<ctx.seaLevel-.03)return;
  const y=live||t.subtidal?t.y:bed+min(.12,(t.height??.04)*.25);
  if(t.subtidal&&!live){
   const {r}=carrionAxes(t);
   if(y-r>=ctx.seaLevel||!a.jet&&y-r>bed+a.height) return;
  }
  const score=(live?1-t.energy/.055:1)*min(1,size*6)/(1+sensed);
  if(score<=best||obscured(ctx.land,head,t.x,y,t.z))return;
  goal={x:t.x,y,z:t.z,d,r:min(.15,size*.32),live,source:t};best=score;
 }
 for(const car of ctx.remains??ctx.carcasses)consider(car,false);
 if(ctx.hiddenRemains)for(const car of ctx.hiddenRemains)consider(car,false);
 if(s.hip)for(const other of ctx.failing)consider(other,true);
 return goal;
}

// Find the bend that positions the mouth at the target height, then
// walk to its horizontal reach. A high or occluded target can be missed.
function reach(a,s,goal){
 if(!s.hip&&!s.pedal){
  const {mouth}=posture(a,s);
  return {r:hypot(mouth.x-a.x,mouth.z-a.z),bend:0};
 }
 const probe={x:a.x,y:a.y,z:a.z,height:a.height,rank:a.rank,yaw:a.yaw,gazeYaw:a.gazeYaw,gazePitch:a.gazePitch,gazeWeight:a.gazeWeight};
 if(s.pedal)Object.assign(probe,{len:a.len,stride:a.stride});
 let lo=0,hi=s.pedal?1.02:2.65;
 for(let i=0;i<8;i++){
  probe.stoop=(lo+hi)*.5;
  probe.y=a.y-stanceHeight(a,s,a.stoop??0)+stanceHeight(a,s,probe.stoop);
  if(posture(probe,s).mouth.y>goal.y)lo=probe.stoop;
  else hi=probe.stoop;
 }
 const p=posture(probe,s).mouth;
 return {bend:probe.stoop,r:hypot(p.x-a.x,p.z-a.z)};
}

function waterMeal(a,dt,ctx,s){
 const searching=a.emerged&&!a.carried&&!a.releaseAlarm&&a.activity>0;
 if(searching&&ctx.stimuli?.player&&!a.handMemory)perceivePlayer(a,ctx.stimuli,ctx.seaLevel);
 const appetite=clamp((1-a.energy)*5);
 const target=searching&&appetite>.05?seek(a,s,ctx):null;
 if(target)notice(a,'carrion','food',target.x,target.y,target.z,1,ctx.time,1.5);
 swimBell(a,dt,ctx,target);
 if(a.carried||!a.emerged)return;
 a.energy=max(0,a.energy-dt*(.0003+.0005*a.bell.effort));
 if(a.releaseAlarm){label(a,'fleeing','jetting away');return;}
 if(!target){label(a,'searching','searching the water column');return;}
 label(a,'approaching','intercepting carrion');
 const mouth=posture(a).mouth;
 if(mouth.y>=ctx.seaLevel||obscured(ctx.land,mouth,target.x,target.y,target.z))return;
 const car=target.source,{l,w,r}=carrionAxes(car),lip=.08*a.height;
 const dx=mouth.x-car.x,dz=mouth.z-car.z,c=cos(car.yaw??0),t=sin(car.yaw??0);
 if(hypot((dx*c+dz*t)/(l+lip),(dz*c-dx*t)/(w+lip),(mouth.y-car.y)/(r+lip))>1)return;
 const fed=meal(a,ctx,dt,a.activity*appetite*.000003,car);
 if(fed){
  a.energy=min(1,a.energy+fed*.094/.000003);
  label(a,'feeding','feeding on carrion');
 }
}

export function stepNight(a,dt,ctx){
 const s=nightCommunity.get(a.speciesId);
 if(!dt)return;
 if(a.jet)return waterMeal(a,dt,ctx,s);
 if(a.carried){
  if(a.subtidal&&!a.sessile)driveWalker(a,dt,ctx);
  if(a.axial)driveWalker(a,dt,ctx,{heading:a.yaw,speed:s.pace*a.activity*(a.spine?.body?.pin?.drive??0)});
  return;
 }
 // The motor goes quiet when lifted clear of the water or at dawn.
 // A displaced body still falls, drifts and makes contact on release.
 if(!a.activity||!a.emerged){
  if(a.subtidal&&a.stride&&a.releaseAlarm){
   driveWalker(a,dt,ctx);
   if(a.stride.contacts)advanceAlarm(a,dt,0);
  }
  if(!a.activity)return;
 }
 if(a.sessile){fruit(a,s,dt,ctx);return;}
 if(!a.emerged)return;
 if(a.releaseAlarm){stepEscape(a,dt,ctx);return;}
 if(ctx.stimuli?.player&&!a.handMemory)perceivePlayer(a,ctx.stimuli,ctx.seaLevel);
 // Feeding effort falls off as the animal fills. Settle the acquired
 // mass once, then convert it to a dimensionless satiety response.
 const appetite=clamp((1-a.energy)*5);
 const target=appetite>.05?seek(a,s,ctx):null;
 let speed=s.pace,heading=a.yaw,stoop=0;
 if(target){
  const {x,y,z,d,live}=target;
  notice(a,live?target.source.id:'carrion','food',x,y,z,1,ctx.time,1.5);
  heading=atan2(z-a.z,x-a.x);
  const {r,bend}=reach(a,s,target);
  const aligned=cos(heading-a.yaw)>.88;
  const gap=d-r;
  if(aligned)stoop=bend*clamp(1-gap/(a.height*.46));
  // A dying animal can still move. Walking up to remains costs less.
  const pursuit=live&&d>r+.1;
  speed=min(s.pace*(pursuit?4.5:1.12),max(-.55*s.pace,2.5*gap));
  label(a,pursuit?'pursuing':'approaching',pursuit?'pursuing a failing animal':'approaching carrion');
 }else{
  // Alternate searching and inspecting nearby litter. Return toward
  // the occupied strand after wandering inland or reaching the surf.
  a.roam=(a.roam??a.rank*12)+dt;
  const dist=hypot(a.x-a.homeX,a.z-a.homeZ);
  const home=dist>(s.hip?8:1.3)||(s.subtidal?ctx.seaLevel-a.bedY<a.height+.04:a.bedY<ctx.seaLevel+.06);
  heading=home?atan2(a.homeZ-a.z,a.homeX-a.x):(a.spine?.course??a.yaw)+.54*sin(.71*a.roam)+.31*sin(1.35*a.roam);
  if(s.form==='fork'){
   // Footfall bursts alternate with casting the head in place.
   const cast=posture(a,s).head;
   const rise=ctx.land.height(cast.x,cast.z)-a.bedY;
   if(rise>a.height*.43)heading+=sin(a.stride?.scan??0)>0?-1.1:1.1;
   speed*=1.33*clamp(2.7*(sin(7.7*a.roam)+.37+.36*sin(3*a.roam)));
  }else if(!home&&cos(.69*a.roam)>.57)speed=0;
  const search=s.subtidal?'searching the seabed':'searching the strand';
  label(a,speed?'searching':'listening',speed?search:s.subtidal?'inspecting sediment':'inspecting litter');
  if(!speed)notice(a,'litter','food',a.x+cos(a.yaw+.72)*a.len,a.bedY,a.z+sin(a.yaw+.72)*a.len,.46,ctx.time,.7);
 }
 speed*=power(a)*a.activity;
 driveWalker(a,dt,ctx,{speed,heading,stoop});
 exert(a,Math.abs(speed)/(4.5*s.pace),dt);
 a.energy=max(0,a.energy-dt*(.0003+.0005*Math.abs(speed)/s.pace));
 let fed=0;
 if(target){
  const mouth=posture(a,s).mouth;
  const distance=hypot(mouth.x-target.x,mouth.y-target.y,mouth.z-target.z);
  if(distance<target.r+.07*a.height&&!obscured(ctx.land,mouth,target.x,target.y,target.z)){
   if(target.live){
    const prey=target.source;
    // Tissue enters the normal mortality ledger once, on death.
    // A survivor can pull away or recover before another bite.
    prey.energy=max(0,prey.energy-dt*.09*a.activity);
    if(prey.energy<=0&&prey.alive!==false){
     prey.alive=false;prey.deathCause='wounds';ctx.onDeath(prey,'wounds');
    }
   }else fed=meal(a,ctx,dt,a.activity*appetite*(s.hip?.00016:.000003),target.source);
   label(a,'feeding',target.live?'biting weakened prey':'feeding on carrion');
  }
 }else if(!s.hip&&(a.stride?.contacts||a.contacts)&&
  (s.subtidal?posture(a,s).mouth.y<=a.bedY+.036*a.height:a.bedY>=ctx.seaLevel)){
  fed=meal(a,ctx,dt,.00000034*a.activity*appetite);
 }
 if(fed)a.energy=min(1,a.energy+fed*.094/(s.hip?.00016:.000003));
}
