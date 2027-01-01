import {notice,obscured} from './animal-attention.js';
import {fishers,fishingBill,preyWidth,surfaceAt} from './fishing-bill.js';
import {stepBird,initBird} from './shorebird-motion.js';
import {fishingLight,waders} from './coastal-waders.js';
import {nightFraction,solarGeometry} from './coastal-climate.js';

const {cos,sin,min,max,hypot,atan2}=Math;
const clamp=(x,lo,hi)=>min(hi,max(lo,x));
const fish=(ctx,a)=>ctx.nearList?.('forageFish',a)??ctx.forageFish??[];
function daylight(land,p){
 if(p.tactile)return 1;
 const sun=solarGeometry(land.climate);
 return fishingLight(p,max(.08,sun.globalWm2/820),nightFraction(sun.elevationDeg));
}

// Prospect along the same transect on either coast. The bed sets the
// shallow fishing ground and a separate dry patch for resting.
export function surveyFisher(bird,land,point,along,rng,add,sea,bay){
 const axis=along+12*(rng()-.5),p=waders[bird.guild];
 let feeding,bank;
 for(let d=bay?203:-36;d<=(bay?296:42);d++){
  const [x,z]=point(land,d,axis),h=land.height(x,z);
  const err=Math.abs(h-sea-p.flat);
  if(h<sea-p.minDepth&&(!feeding||err<feeding.err))feeding={x,z,d,err};
  if(h>sea+.22&&(!bank||h<bank.h))bank={x,z,h};
 }
 if(!feeding||!bank)return;
 const [x,z]=point(land,feeding.d,axis+6);
 const yaw=atan2(z-feeding.z,x-feeding.x);
 const [lo,hi]=bird.scaleRangeCm,L=.01*(lo+rng()*(hi-lo)),height=bird.bodyHeight*L;
 add({speciesId:bird.id,guild:bird.guild,commonName:bird.commonName,scientific:bird.scientific,
  len:L,height,width:bird.width*L,wingSpan:bird.span*L,color:bird.color.slice(),accent:bird.accent.slice(),
  rank:rng(),lifeStage:'adult',sex:rng()<.5?'F':'M',maxAge:16*365*24,
  homeX:feeding.x,homeZ:feeding.z,homeAlong:axis,bankX:bank.x,bankZ:bank.z,
  x:bank.x,z:bank.z,bedY:bank.h,y:bank.h+bird.legs*L+.38*height,yaw,
  patrol:{yaw,phase:2*Math.PI*rng(),sign:rng()<.5?-1:1,reach:10+6*rng()}});
}

// Search both edges of a shallow lane. This is an aim point and a
// desired velocity only. Bank, wind, lift and drag determine the path.
function lane(a,time,bird){
 const {yaw,phase,sign,reach}=a.patrol;
 const rate=bird.cruise/reach,t=phase+time*rate;
 const x=cos(yaw),z=sin(yaw),f=reach*sin(t),w=sign*4*cos(t);
 return {x:a.homeX+x*f-z*w,z:a.homeZ+z*f+x*w,
  vx:rate*(x*reach*cos(t)+z*sign*4*sin(t)),vz:rate*(z*reach*cos(t)-x*sign*4*sin(t))};
}
function sight(a,ctx,L,light){
 const {eye,length}=fishingBill(a);
 const range=light*24*L;
 const haze=ctx.ecology?.cycles?.waterTurbidity??0;
 let best=range,prey;
 for(const p of fish(ctx,a)){
  if(!p.emerged||p.guild!=='baitfish'||p.alive===false||p.isPlaced||p.carried||p.visibility<=.05||!preyWidth(p,length))continue;
  const gap=hypot(p.x-eye.x,p.z-eye.z,p.y-eye.y);
  if(gap>=best)continue;
  const depth=surfaceAt(ctx,p.x,p.z)-p.y;
  if(depth<0||depth>L*.8||p.y<ctx.land.height(p.x,p.z))continue;
  const cost=gap*Math.exp((.75+6*haze)*depth/L);
  if(cost>=best||obscured(ctx.land,eye,p.x,p.y,p.z))continue;
  best=cost;prey=p;
 }
 return prey;
}

export function fishingOrder(a,ctx){
 const {time,land}=ctx,bird=fishers[a.guild],L=a.len*(a.sizeScale??1);
 const p=waders[a.guild],light=ctx.searchLight??daylight(land,p),tactile=p.tactile;
 const alarm=ctx.stimuli?.senseThreat(a,null,ctx.seaLevel);
 const flightRisk=alarm?.threat>.18;
 const resting=!flightRisk&&((!tactile&&light<.07)||a.satiation>.86||a.stamina<.13);
 const digest=a.digestUntil>time||a.feedTimer>0;
 const motion=a.bipedRig.motion,water=surfaceAt(ctx,a.x,a.z);
 // Reverse a plunge when the water has arrested it, or there is
 // no room left above the bed. Regain a clear view before trying again.
 if(motion.diving&&((a.y<water+.14*L&&a.vy>-.24)||a.y-land.height(a.x,a.z)<.27*L))
  motion.recovering=true;
 if(a.y>water+3*L)motion.recovering=false;
 const hunt=!resting&&!flightRisk&&!digest&&!a.isPlaced&&!motion.recovering;
 const prey=hunt&&!tactile&&sight(a,ctx,L,light);
 const route=lane(a,time,bird),speed=bird.cruise;
 let vx=route.vx+1.4*(route.x-a.x),vz=route.vz+1.4*(route.z-a.z);
 let heading=atan2(vz,vx),flight=true,dip=0,gape=0,pitch=0;
 let height=1.3+L;
 let state=digest?'swallowing':motion.recovering?'pulling up':'searching the shallows';
 if(flightRisk){
  heading=atan2(a.z-(alarm.threatZ??a.z),a.x-(alarm.threatX??a.x));
  vx=speed*cos(heading);vz=speed*sin(heading);height=2.7;
  state='flushing';
 }else if(resting){
  const dx=a.bankX-a.x,dz=a.bankZ-a.z,r=hypot(dx,dz);
  flight=r>(a.airborne?.47:3)||land.height(a.x,a.z)<ctx.seaLevel;
  if(r>.05)heading=atan2(dz,dx);
  else heading=a.yaw;
  const k=min(flight?1.55:.62,flight?speed/(r||1):.8*L/(r||1));
  vx=k*dx;vz=k*dz;height=min(1.1,.22*r);
  state=flight?'returning to the bank':'roosting';
 }else if(prey){
  const dx=prey.x-a.x,dz=prey.z-a.z,r=hypot(dx,dz);
  notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.92,time,.55);
  if(r>.12*L)heading=atan2(dz,dx);
  else heading=a.yaw;
  const aim=cos(heading-a.yaw);
  const bill=fishingBill({...a,pitch:.52,bipedRig:{neckPitch:1,gape:.57,spread:1}});
  const ahead=hypot(bill.tip.x-a.x,bill.tip.z-a.z);
  const aligned=motion.diving||aim>.96&&Math.abs(r-ahead)<.11*L&&
   hypot(a.vx-(prey.vx||0),a.vz-(prey.vz||0))<.14;
  dip=aligned?1:0;
  pitch=.52*dip;
  gape=.57*dip;
  vx=2.35*(dx-ahead*cos(heading))+(prey.vx||0);
  vz=2.35*(dz-ahead*sin(heading))+(prey.vz||0);
  // Aim through the prey plane by the stopping distance of the moving
  // torso. The actual descent still encounters lift, buoyancy and drag.
  height=aligned?prey.y-water+a.y-bill.tip.y-.15*Math.max(0,-a.vy):.95;
  state=aligned?'plunging':r<2*L?'hovering':'following a school';
 }else if(tactile&&hunt){
  // No fish coordinates enter steering. Set flight height by how much
  // of the lower blade can trail below the surface with the upper jaw free.
  const wet=surfaceAt(ctx,a.x,a.z)-land.height(a.x,a.z);
  const straight=hypot(a.vx,a.vz)>.47*speed&&cos(a.yaw-heading)>.8;
  if(wet>0&&straight){
   dip=.85;gape=1;
   const {tip,upper}=fishingBill(a);
   height=max(.158*L,a.y-tip.y-.87*max(0,upper.y-tip.y));
   state='skimming';
  }else height=.65;
 }
 motion.diving=!!(prey&&dip);
 const k=min(1,1.25*speed/(hypot(vx,vz)||1));
 const floor=max(land.height(a.x,a.z),surfaceAt(ctx,a.x,a.z));
 const obstacle=land.height(a.x+.31*a.vx,a.z+.31*a.vz);
 const altitude=max(floor+height,obstacle+.21*L);
 const vy=clamp((motion.diving?7:3.3)*(altitude-a.y),-2.7,2.5);
 a.state=a.stateLabel=state;
 return {heading,flight,vx:vx*k,vz:vz*k,vy,speed:k*hypot(vx,vz),pitch,neckPitch:dip,gape,fishing:hunt&&dip>0};
}

export function fishPass(a,ctx,consume){
 // Cull distant schools before querying water height or the swept bill.
 const prev=a.bipedRig.motion.previous;
 const travel=prev?hypot(prev.x-a.x,prev.y-a.y,prev.z-a.z):0;
 const bound=travel+a.len*(a.sizeScale??1);
 for(const p of fish(ctx,a)){
  if(p.guild!=='baitfish'||!p.emerged||p.alive===false||
   Math.abs(p.x-a.x)>bound||Math.abs(p.z-a.z)>bound||!consume(a,p,.18,ctx))continue;
  notice(a,p.id,'prey',p.x,p.y,p.z,1,ctx.time,.38);
  a.state=a.stateLabel='swallowing';
  break;
 }
}

// Integrate recent wing and tail history on the surveyed coast with
// constant tide. No phantom fish meals, disturbances or wake deposits.
export function startFisher(a,land,seaLevel,time){
 const bird=fishers[a.guild],t=time-2.4,q=lane(a,t,bird);
 const searchLight=daylight(land,waders[a.guild]);
 if(searchLight>=.07&&a.satiation<=.86&&a.stamina>=.13){
  const y=max(seaLevel,land.height(q.x,q.z))+(waders[a.guild].tactile?.21:1.3+a.len);
  Object.assign(a,{x:q.x,y,z:q.z,vx:q.vx,vy:0,vz:q.vz,yaw:atan2(q.vz,q.vx),airborne:true});
  initBird(a);
 }
 const ctx={land,seaLevel,time:t,searchLight};
 for(let i=1;i<=72;i++){
  ctx.time=t+i/30;
  stepBird(a,1/30,ctx,fishingOrder(a,ctx));
 }
}
