import {duneFlowers,flowerPatch,beatWings,wingFlight} from './dune-flight.js';
import {buckeyePassage,butterflyVisit} from './coastal-dunes.js';
import {flowerPoint} from './plant-sight.js';
import {localStock} from './coastal-food.js';
import {gulfSector} from './wildlife-presence.js';
import {nectarGuilds} from './coastal-phenology.js';
import {REED_TILE} from './wetland.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {advanceAlarm,exert,observeDanger,respondToCue} from './wildlife-defence.js';
import {advanceGaze,notice} from './animal-attention.js';

const {sin,cos,atan2,hypot,min,max,PI}=Math,tau=2*PI;
const sat=x=>min(1,max(0,x)),length=a=>a.size*(a.sizeScale??1);
const spread=2.64;
const mix=(p,q,f)=>p.map((x,i)=>x+(q[i]-x)*f);

// A sample of passing adults. Unlike nesting bees the open sand is a
// basking site, and availability follows the regional migration pressure.
export function seedBuckeyes(land,atShore,mid,rng,plants){
 const sites=[];
 for(const flowers of duneFlowers(land,atShore,mid,rng,plants)){
  const start=Math.floor(flowers.length*rng());
  let n=0;
  for(let i=0;i<flowers.length&&n<2;i++){
   const p=flowers[(start+i)%flowers.length],yaw=tau*rng(),d=.27+.56*rng();
   const x=p.x-d*cos(yaw),z=p.z-d*sin(yaw),bed=land.height(x,z);
   if(bed<(land.climate?.seaLevelOffset??0)+.15||sites.some(q=>hypot(q.x-x,q.z-z)<.48))continue;
   const patch=flowerPatch(flowers,x,z,2,10);
   const size=.018+.007*rng(),perch=.26*size;
   sites.push({kind:'common-buckeye',commonName:'Common buckeye',scientific:'Junonia coenia',
    size,perch,wingSpan:size*spread,strokeHz:14,strokeLength:.021,pace:.68,phase:tau*rng(),rank:rng(),
    x,y:bed+perch,z,bed,yaw,homeX:x,homeZ:z,vx:0,vy:0,vz:0,flowers:patch,
    present:false,vacantUntil:0,visits:0});
   n++;
  }
 }
 return sites;
}

function frame(a){
 const L=length(a),b=a.buzz,c=cos(a.yaw),s=sin(a.yaw);
 const pitch=Math.atan(b.tilt+(b.slopeX??0)*c+(b.slopeZ??0)*s);
 const roll=Math.atan(((b.slopeZ??0)*c-(b.slopeX??0)*s)*cos(pitch));
 const point=(f,y,r=0)=>{
  const v=y*cos(roll)+r*sin(roll),across=r*cos(roll)-y*sin(roll),u=f*cos(pitch)-v*sin(pitch);
  return [a.x+L*(u*c-across*s),a.y+L*(v*cos(pitch)+f*sin(pitch)),a.z+L*(u*s+across*c)];
 };
 const turn=(a.gazeYaw??0)*(a.gazeWeight??0)*.55;
 const head=(f,y,r=0)=>point(.26+f*cos(turn)-r*sin(turn),y+f*(a.gazePitch??0)*.32,f*sin(turn)+r*cos(turn));
 const angle=min(1.48,(b.fold??0)*1.43+b.amplitude*(.32+1.04*sin(b.phase)));
 const wing=(sign,f,w,y=0)=>point(f,.065+w*sin(angle)+y*cos(angle),sign*(.046+w*cos(angle)-y*sin(angle)));
 return {point,head,wing};
}

// Four walking legs. The reduced front pair stays folded under the head.
// Each planted tip has a fixed world position until it slips or lifts.
function stepFoot(point,i,tuck){
 const side=i<2?-1:1,front=i%2;
 return point((front?.24:-.22)-.09*tuck,-.26+.15*tuck,side*(.19-.08*tuck));
}
export function buckeyePose(a){
 const f=frame(a),{point,head}=f,L=length(a),b=a.buzz,legs=[];
 for(let i=0;i<4;i++){
  const side=i<2?-1:1;
  const root=point(i%2?.145:-.03,-.04,side*.055);
  const foot=b.feet?.[i]??stepFoot(point,i,min(1,b.amplitude*1.4));
  const [dx,dy,dz]=foot.map((v,j)=>v-root[j]),d=hypot(dx,dy,dz),r=hypot(dx,dz)||1e-9;
  const k=Math.sqrt(max(0,(L*.215)**2-.25*d*d))/(d||1);
  const knee=[root[0]+dx*(.5-k*dy/r),root[1]+dy*.5+k*r,root[2]+dz*(.5-k*dy/r)];
  legs.push({root,knee,foot});
 }
 const base=head(.125,-.05),q=b.flower;
 const unroll=q&&a.state!=='evading'?[q.x,q.y,q.z]:head(.09,-.12);
 const d=hypot(...unroll.map((v,j)=>v-base[j]));
 return {...f,legs,base,tip:mix(base,unroll,min(1,.56*L/(d||1)))};
}

// Small inflorescences can support only feet within their disk. Resolve
// an inelastic normal impulse and Coulomb friction on the supporting tips.
// A clipped stalk, strong crosswind or lift can release the contact.
function support(a,q,land,dt){
 const b=a.buzz,L=length(a),feet=b.feet;
 const close=a.y-a.bed<.48*L,relax=-Math.expm1(-dt*32);
 // The ground tangent sets body pitch and roll through the spread feet.
 for(const k of ['x','z']){
  const key=k==='x'?'slopeX':'slopeZ',dx=k==='x'?L:0,dz=k==='z'?L:0;
  const slope=close?(land.height(a.x+dx,a.z+dz)-land.height(a.x-dx,a.z-dz))/(2*L):0;
  b[key]=(b[key]??slope)*(1-relax)+relax*slope;
 }
 const p=frame(a).point;
 let n=0,height=-Infinity;
 for(let i=0;i<4;i++){
  const tip=stepFoot(p,i,0),old=feet[i];
  const dist=q?hypot(tip[0]-q.x,tip[2]-q.z):Infinity;
  const petal=q&&dist<=q.r+.25*L&&a.y>q.y;
  const top=petal?q.y:a.bed+(tip[0]-a.x)*b.slopeX+(tip[2]-a.z)*b.slopeZ;
  if(petal&&dist>q.r){
   tip[0]=q.x+(tip[0]-q.x)*q.r/dist;
   tip[2]=q.z+(tip[2]-q.z)*q.r/dist;
  }
  if(tip[1]>top+.006*L||a.vy>.08){feet[i]=null;continue;}
  if(!old||Math.abs(old[1]-top)>.02*L||hypot(old[0]-tip[0],old[2]-tip[2])>.082*L)feet[i]=[tip[0],top,tip[2]];
  height=max(height,top+a.y-tip[1]);n++;
 }
 if(!n)return;
 const impulse=max(0,-a.vy),friction=min(1,.69*impulse/(hypot(a.vx,a.vz)||1));
 a.vx*=1-friction;a.vz*=1-friction;a.vy+=impulse;
 a.y=max(a.y,height);
}

// A displaced visitor has no nest to return to. Search for blossoms
// within flight range at the new landing site, including the next tile.
function resurvey(a,ctx){
 const {land,plantSites}=ctx,r=2;
 if(!plantSites&&!land.crowns)return;
 if(hypot(a.homeX-a.x,a.homeZ-a.z)<=r||land.height(a.x,a.z)<=ctx.seaLevel)return;
 const patch=[];
 for(let i=Math.floor((a.x-r)/REED_TILE);i<=Math.floor((a.x+r)/REED_TILE);i++){
  for(let j=Math.floor((a.z-r)/REED_TILE);j<=Math.floor((a.z+r)/REED_TILE);j++){
   const crowns=plantSites?.(i,j,land)??land.crowns(i,j,ctx.plantAssets);
   for(const p of crowns)if(nectarGuilds[p.speciesId])patch.push(p);
  }
 }
 a.flowers=flowerPatch(patch,a.x,a.z,r,10);
 a.homeX=a.x;a.homeZ=a.z;
 if(a.buzz){a.buzz.flower=null;a.buzz.scan=0;a.buzz.dwell=0;}
}

function scan(a,ctx,day,time){
 const b=a.buzz;
 let nearest=Infinity;
 b.flower=null;
 for(const p of a.flowers){
  if(p.id===b.sampled&&b.retry>time)continue;
  const q=flowerPoint(ctx,p,day);
  if(!q)continue;
  const d=hypot(q.x-a.x,q.y-a.y,q.z-a.z);
  if(d<nearest){b.flower=q;nearest=d;}
 }
 b.scan=time+.18+.15*a.rank;
}

function fly(a,dt,ctx,t,flight,alarm){
 const b=a.buzz,L=length(a),q=b.flower;
 const target=q??{x:a.homeX,y:ctx.land.height(a.homeX,a.homeZ),z:a.homeZ};
 if(!alarm)notice(a,q?q.id:'sand',q?'food':'shelter',target.x,target.y,target.z,.57,t,.42);
 advanceGaze(a,dt,t);
 const dx=alarm?alarm.x:target.x-a.x,dz=alarm?alarm.z:target.z-a.z;
 const dy=alarm ? .25 : target.y+.26*L-a.y;
 const distance=hypot(dx,dz),delta=atan2(dz,dx)-a.yaw;
 const turn=distance>L*.66?atan2(sin(delta),cos(delta)):0;
 b.turnRate+=(turn*10-b.turnRate)*-Math.expm1(-dt*18);
 a.yaw+=b.turnRate*dt;
 const land=!alarm&&distance<.26*L&&Math.abs(dy)<.08*L;
 const resting=land||(!flight&&!alarm&&a.y-a.bed<.29*L);
 wingFlight(a,dt,ctx,dx,dy,dz,alarm?.speed||a.pace,resting);
 support(a,q,ctx.land,dt);
 b.fold+=((!flight&&resting?1:0)-b.fold)*-Math.expm1(-dt*5);
 a.state=alarm?'evading':q?'foraging':b.amplitude<.09?'resting':'returning';
 if(!land||!q||!b.feet.some(Boolean))return;
 const tip=buckeyePose(a).tip;
 if(hypot(tip[0]-q.x,tip[1]-q.y,tip[2]-q.z)>q.r)return;
 a.state='visiting';
 return q;
}

function forage(a,dt,ctx,t,day,flight,alarm,history){
 const b=a.buzz;
 if(!flight||alarm){b.flower=null;b.scan=0;}
 else if(!b.scan||t>=b.scan)scan(a,ctx,day,t);
 const q=fly(a,dt,ctx,t,flight,alarm);
 if(q){
  if(!history){
   const stem=a.flowers.find(p=>p.id===q.id);
   const live=stem&&flowerPoint(ctx,stem,day);
   if(!live||hypot(q.x-live.x,q.y-live.y,q.z-live.z)>live.r){
    b.flower=null;b.scan=0;b.feet=[];b.dwell=0;return;
   }
  }
  if(!b.dwell&&!history&&butterflyVisit(ctx.ecology,gulfSector(q),day,flight)>0){
   a.visits++;a.lastVisit=t;
  }
  b.dwell+=dt;
  // After probing a composite, search a different head while it refills.
  if(b.dwell>1.8){
   b.sampled=q.id;b.retry=t+2.4;b.scan=0;b.dwell=0;
  }
 }else b.dwell=0;
}

function advanceFlight(a,span,ctx,day,flight,history){
 const steps=Math.ceil(span*120),dt=span/steps;
 for(let j=steps-1;j>=0;j--){
  const alarm=a.releaseAlarm;
  if(alarm)advanceAlarm(a,dt);
  else exert(a,.56*a.buzz.amplitude**2,dt);
  forage(a,dt,ctx,ctx.time-j*dt,day,flight,alarm,history);
 }
}

export function stepBuckeyes(sites,dt,ctx,firstSurvey=false){
 // Use the same 12.5 cm terrain interpolation as the wildlife physics
 // proxy on unedited dunes. Never bypass an edited height provider.
 const base=ctx.land;
 if(base.faunaHeight&&!Object.hasOwn(base,'height')){
  const land=Object.create(base);
  land.height=base.faunaHeight.bind(base);
  ctx={...ctx,land};
 }
 const {land,ecology,time,seaLevel}=ctx;
 const {dayOfYear:day=155,solarHour:hour=12,airTemperature:temp=23}=land.climate??{};
 const light=sat(4*sin(PI*(hour-6)/12));
 const flight=light*sat((temp-10)/15)*sat((12-(ctx.windSpeed??0))/7)*sat(1-(ecology.externalState?.overwashFlux??0));
 const passage=buckeyePassage(day);
 for(const a of sites){
  if(a.carried||(!dt&&a.buzz&&(!firstSurvey||a.elapsedFlight===0))){
   if(a.elapsedFlight===0)delete a.elapsedFlight;
   continue;
  }
  let elapsed=a.elapsedFlight??0;
  delete a.elapsedFlight;
  if(a.handMemory&&!a.releaseAlarm&&!a.confined)resurvey(a,ctx);
  const key=a.foodSector=gulfSector(a);
  const sugar=localStock(ecology,'dune.nectar',key);
  const pressure=passage*sugar/(sugar+.075);
  const funded=a.rank<pressure&&land.height(a.homeX,a.homeZ)>seaLevel;
  a.present=!!(a.releaseAlarm||a.confined||a.handMemory||funded&&(ctx.bioHours??0)>=a.vacantUntil);
  if(!a.present)continue;
  if(a.alive===false){a.alive=true;a.visibility=1;delete a.deathCause;delete a.buzz;}
  if(!a.buzz){
   beatWings(a,0,0);
   Object.assign(a.buzz,{turnRate:0,feet:[],fold:0,dwell:0});
   // Survey samples a foraging phase under current conditions. Regional
   // flux already paid for this interval. Never run this on a loaded pose.
   if(firstSurvey&&!a.confined)elapsed=4+.85*a.phase;
  }
  if(elapsed>0){
   // Resolve the short flight from the last known state. For longer
   // absences sample only the most recent 12 seconds under local weather.
   const b=a.buzz;
   // With no reachable bloom, zero wing drive and static friction
   // already balance gravity and the sheltered wind at a resting site.
   const atRest=!a.releaseAlarm&&!b.amplitude&&!a.vx&&!a.vy&&!a.vz&&
    a.x===a.homeX&&a.z===a.homeZ&&Math.abs(a.y-a.bed)<.4*length(a);
   if(atRest&&flight)scan(a,ctx,day,time-elapsed);
   if(atRest&&(!b.flower||!flight)){
    b.fold=flight?0:1;
    advanceFlight(a,1/120,ctx,day,flight,true);
   }else advanceFlight(a,min(12,elapsed),ctx,day,sugar>0?flight:0,true);
  }
  if(!dt)continue;
  if(a.handMemory)watchHandler(a,ctx.stimuli,seaLevel);
  const player=ctx.stimuli?.player;
  if(player){
   const risk=1-hypot(player.x-a.x,player.y-a.y,player.z-a.z)/.53;
   respondToCue(a,observeDanger(a,'player','player',player,risk,time),time,.3);
  }
  advanceFlight(a,dt,ctx,day,sugar>0?flight:0,false);
 }
}
