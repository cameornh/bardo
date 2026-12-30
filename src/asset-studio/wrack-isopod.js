import {randomSequence} from './family.js';
import {localStock,reserve} from './coastal-food.js';
import {strandMouths} from './coastal-hoppers.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {sampleWrackEdges} from './coastal-detritus.js';
import {assignWrackSlot,wrackSize} from './coastal-props.js';
import {surveySite} from './wildlife-presence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {stepHuntingVisits} from './flight-hunter.js';
import {notice} from './animal-attention.js';
import {stepStride,sampleStride} from './ground-stride.js';
import {advanceAlarm,exert,power} from './wildlife-defence.js';
import {isopodFrame} from './hopper-frame.js';
import {isopodPose,isopodShape} from './wrack-isopod-form.js';
import {insectDisplayY} from './coastal-insects.js';

const {min,max,cos,sin,hypot,atan2,PI}=Math;
const sat=x=>min(1,max(0,x));
const guild='beachHoppers';
const exposure=hour=>.26+.74*sat(.5+1.4*cos(hour*PI/12));

// A damp, softening blade has more shelter and edible tissue than either
// a fresh landing or dry, spent stems. Flooded sand excludes air breathers.
export function isopodFit(age,moisture){
 return sat(6*age)*sat(2.6*(1-age))*sat((moisture-.045)*7)*sat((.83-moisture)*4);
}

export function isopodSites(land,start,end,center,key,rng){
 return sampleWrackEdges(land,start,end,center,rng,isopodFit,22).map(({x,z,edge,origin,age})=>{
  const forage=assignWrackSlot({x,z,edge,origin,age},x,z,false,land.seed);
  return surveySite({kind:'wrack-isopod',commonName:'Wrack isopod',scientific:'Tylos sp.',
   site:key+'/wrack-isopod/'+edge.id,seed:rng()*4294967296>>>0,interval:.24+.21*rng(),
   homeX:x,homeZ:z,offset:rng(),forage});
 });
}

function strand(f,ctx){
 const scale=wrackSize(f,ctx.ecology);
 if(!scale)return;
 const x=f.x+scale*(f.edge.x-f.x),z=f.z+scale*(f.edge.z-f.z);
 const bed=ctx.land.height(x,z);
 if(bed<=ctx.seaLevel)return;
 const q=isopodFit(f.age,ctx.land.environment(x,z,bed).moisture);
 if(q>0)return {x,y:bed+.001*scale,z,r:f.edge.r*scale,id:f.edge.id,quality:q*min(1,scale)};
}

// A visible visit samples the small wrack crustacean guild. Isopods
// and amphipods share its food, mortality and finite local meal ceiling.
function arrival(site,ctx,cycle,age){
 const {homeX:x,homeZ:z,forage}=site,key=forage.wrackSector;
 const rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1));
 const bed=ctx.land.height(x,z),a={...site,cycle,id:site.site+'/'+cycle,x,y:bed,z,bed,rank:rng()};
 const edge=strand(forage,ctx);
 const stock=max(0,localStock(ctx.ecology,guild,key)-reserve(guild));
 if(!edge||a.rank>=edge.quality*exposure(ctx.land.climate.solarHour)*stock/(stock+.06))return a;
 const size=.009+.005*rng(),yaw=rng()*2*PI,d=edge.r+size*(.64+2.36*rng());
 a.x=edge.x-d*cos(yaw);a.z=edge.z-d*sin(yaw);
 a.bed=ctx.land.height(a.x,a.z);
 if(a.bed<=ctx.seaLevel)return a;
 Object.assign(a,{guild,adult:true,size,width:.467*size,height:.30*size,yaw:yaw+1.6*(rng()-.5),phase:rng()*2*PI,
  pigment:rng(),stamina:1,present:true,emerged:true,alive:true,visibility:1,foodSector:key,pace:2.6*size});
 const frame=isopodFrame(a);
 a.y=a.bed+frame.base;
 stepStride(a,0,ctx,null,frame);
 advance(a,age/ecologyHoursPerSecond,ctx,true);
 return a;
}

function closest(a,ctx,L){
 const sites=ctx.sectors?.get(a.foodSector)?.isopods;
 let best,dist=9*L;
 function check(f){
  if(!f||f.wrackSector!==a.foodSector||hypot(f.x-a.x,f.z-a.z)>dist+.48)return;
  const p=strand(f,ctx);
  if(!p)return;
  const d=hypot(p.x-a.x,p.z-a.z);
  if(d<dist){best=p;dist=d;}
 }
 if(sites)for(const b of sites)check(b.forage);
 else check(a.forage);
 return best;
}

function advance(a,seconds,field,history){
 const ctx=history?{...field,stimuli:null,physics:null}:field;
 const frame=isopodFrame(a),L=frame.length;
 const steps=Math.ceil(30*seconds);
 if(!steps)return;
 const dt=seconds/steps;
 const active=exposure(ctx.land.climate.solarHour);
 for(let i=1;i<=steps;i++){
  if(history)ctx.time=field.time-(steps-i)*dt;
  if(a.releaseAlarm)advanceAlarm(a,dt);
  else if(a.stamina<1)exert(a,0,dt);
  const alarm=a.releaseAlarm;
  const p=!alarm&&closest(a,ctx,L);
  let contact=false,speed=0,heading=a.yaw;
  if(alarm){
   speed=3.4*L;heading=atan2(alarm.z,alarm.x);
  }else if(p){
   notice(a,p.id,'food',p.x,p.y,p.z,.68,ctx.time,.42);
   const [x,y,z]=isopodPose(a,L).jaw;
   contact=hypot(x-p.x,z-p.z)<=p.r+.05*L&&Math.abs(y-p.y)<.12*L;
   if(!contact){
    heading=atan2(p.z-a.z,p.x-a.x);
    const gap=hypot(p.x-a.x,p.z-a.z)-p.r-.415*L;
    speed=min(L*(.83+1.32*active),max(-L,gap*9));
   }
  }else{
   heading=a.yaw+.36*sin(a.phase+.66*ctx.time);
   speed=1.5*L*active;
  }
  // Supply is already charged for prior intervals. Only real-time bites
  // offset background grazing, in proportion to the time spent in contact.
  const effort=dt*ecologyHoursPerSecond*active/strandMouths[guild];
  const ate=contact&&(history||ctx.ecology.feedLocal(guild,'wrack',a.foodSector,dt*.000008,effort)>0);
  a.feeding=ate?'wrack':null;
  a.state=alarm?'evading':ate?'feeding':contact?'resting':'searching';
  const {x,y,z}=a;
  stepStride(a,dt,ctx,{heading,speed:speed*power(a),escaping:!!alarm},frame);
  if(history||a.confined)checkReturnStep(a,x,y,z,ctx.land,ctx.seaLevel,ctx.time);
  a.bedY=a.bed;
 }
}

export function stepIsopods(sites,dt,ctx){
 stepHuntingVisits(sites,dt,ctx,arrival,advance,ecologyHoursPerSecond);
}

export function drawIsopods(sites,camera,limit,out,span,record,bed,outside,lag){
 for(const original of sites){
  if(!original.present||original.alive===false||outside?.(original))continue;
  const a=sampleStride(original,lag);
  const d=camera?hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
  if(d>min(limit,9))continue;
  const start=out.length;
  isopodShape(a,out,span,insectDisplayY(a,bed)-a.y,d<2.4);
  record?.(original,start,out.length);
 }
}
