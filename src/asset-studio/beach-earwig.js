import {randomSequence} from './family.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {sampleWrackEdges} from './coastal-detritus.js';
import {assignWrackSlot} from './coastal-props.js';
import {exposedEdge,closestEdge,drawWrackWalkers} from './wrack-edge.js';
import {nightActivity,wrackPrey,takeWrackPrey} from './wrack-hunt.js';
import {surveySite,gulfSector} from './wildlife-presence.js';
import {stepHuntingVisits} from './flight-hunter.js';
import {checkReturnStep} from './wildlife-travel.js';
import {advanceAlarm,exert,power} from './wildlife-defence.js';
import {notice} from './animal-attention.js';
import {stepStride} from './ground-stride.js';
import {earwigFrame} from './hopper-frame.js';
import {earwigShape,earwigPose} from './earwig-form.js';

const {sin,cos,PI,hypot,atan2,min,max}=Math;
const sat=x=>min(1,max(0,x));

// A thin dry husk offers little cover. Newly stranded leaves need
// time for fly eggs to accumulate, while flooded edges exclude walkers.
export function earwigFit(age,moisture){
 return sat(4.6*age)*sat(3.2*(1-age))*sat((moisture-.047)*9)*sat((.71-moisture)*4);
}

export function earwigSites(land,start,end,center,key,rng){
 return sampleWrackEdges(land,start,end,center,rng,earwigFit,16).map(({x,z,edge,origin,age})=>{
  const forage=assignWrackSlot({x,z,edge,origin,age},x,z,false,land.seed);
  return surveySite({kind:'beach-earwig',commonName:'Beach earwig',scientific:'Anisolabis maritima',
   site:key+'/earwig/'+edge.id,seed:rng()*4294967296>>>0,interval:.25+.19*rng(),
   homeX:x,homeZ:z,offset:rng(),forage});
 });
}

function arrival(site,ctx,cycle,age){
 const {homeX:x,homeZ:z,forage}=site,key=forage.wrackSector,bed=ctx.land.height(x,z);
 const rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1));
 const a={...site,cycle,id:site.site+'/'+cycle,x,y:bed,z,bed,rank:rng()};
 const edge=exposedEdge(forage,ctx,earwigFit);
 if(!edge||a.rank>=edge.quality*nightActivity(ctx.land.climate?.solarHour??12)*wrackPrey(ctx.ecology,key))return a;
 const size=.016+.010*rng(),angle=2*PI*rng(),d=edge.r+size*(.55+2.33*rng());
 a.x=edge.x-d*cos(angle);a.z=edge.z-d*sin(angle);
 a.bed=ctx.land.height(a.x,a.z);
 if(a.bed<=ctx.seaLevel||gulfSector(a)!==key)return a;
 Object.assign(a,{adult:true,size,pace:2.55*size,yaw:angle+2.6*(rng()-.5),phase:2*PI*rng(),
  curved:rng()<.5,pigment:rng(),stamina:1,foodSector:key,present:true,alive:true,emerged:true,
  visibility:1,state:'searching'});
 const frame=earwigFrame(a);
 a.y=a.bed+frame.base;
 stepStride(a,0,ctx,null,frame);
 advance(a,age/ecologyHoursPerSecond,ctx,true);
 return a;
}

function advance(a,seconds,field,history){
 // Reconstruct the partial visit with the same motor solver, without
 // replaying live feeding or applying reactions to the world again.
 const ctx=history?{...field,stimuli:null,physics:null}:field;
 const frame=earwigFrame(a),L=frame.length;
 const hour=ctx.land.climate?.solarHour??12,dark=nightActivity(hour);
 for(let i=Math.ceil(seconds*30)-1;i>=0;i--){
  const dt=min(1/30,seconds-i/30);
  if(history)ctx.time=field.time-i/30;
  const alarm=a.releaseAlarm;
  const prey=dark&&wrackPrey(ctx.ecology,a.foodSector);
  const edge=!alarm&&prey&&closestEdge(a,ctx,L,'earwigs',earwigFit);
  let heading=a.yaw,speed=0,contact=false;
  if(alarm){
   heading=atan2(alarm.z,alarm.x);
   speed=4.1*L;
  }else if(edge){
   notice(a,edge.id,'food',edge.x,edge.y,edge.z,.72,ctx.time,.35);
   const [x,y,z]=earwigPose(a,L).jaw;
   contact=hypot(x-edge.x,z-edge.z)<edge.r+.045*L&&Math.abs(y-edge.y)<.09*L;
   heading=atan2(edge.z-a.z,edge.x-a.x);
   const gap=hypot(edge.x-a.x,edge.z-a.z)-edge.r-.362*L;
   if(!contact)speed=min(2.55*L,max(-L,10*gap));
  }else{
   heading+=.52*sin(a.phase+1.3*ctx.time);
   speed=L*dark;
  }
  // Several motor steps can share a feeding interval. Only the first
  // contact during a live interval advances the nursery ledger.
  if(contact&&!history&&ctx.elapsedHours!==0)takeWrackPrey(ctx.ecology,a.foodSector,hour);
  a.feeding=contact?'kelpFlies.young':null;
  a.state=alarm?'evading':contact?'feeding':dark?'searching':'resting';
  const {x,y,z}=a;
  stepStride(a,dt,ctx,{heading,speed:speed*power(a),escaping:!!alarm},frame);
  if(history||a.confined)checkReturnStep(a,x,y,z,ctx.land,ctx.seaLevel,ctx.time);
  a.bedY=a.bed;
  const effort=sat(Math.abs(speed)/(4.1*L));
  if(alarm)advanceAlarm(a,dt,effort);
  else exert(a,.28*effort,dt);
 }
}

export function stepEarwigs(sites,dt,ctx){
 stepHuntingVisits(sites,dt,ctx,arrival,advance,ecologyHoursPerSecond);
}
export function drawEarwigs(...args){
 drawWrackWalkers(earwigShape,...args);
}
