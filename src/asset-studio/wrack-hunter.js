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

const {sin,cos,PI,hypot,atan2,min,max}=Math;
const sat=x=>min(1,max(0,x));

function catchFly(a,ctx,edge,hour,dt,history){
 if(!history)takeWrackPrey(ctx.ecology,a.foodSector,hour);
 return 'kelpFlies.young';
}

// A strand visitor searches with the same head and planted legs whether
// it is picking larvae out of weed or scavenging a stranded animal.
export function wrackHunter({kind,commonName,scientific,prefix,group,fit,limit,
 minSize,variation,pace,reach,traits,body,pose,shape,activity=nightActivity,
 supply=wrackPrey,findFood,consume=catchFly}){
 function sites(land,start,end,center,key,rng){
  return sampleWrackEdges(land,start,end,center,rng,fit,limit).map(({x,z,edge,origin,age})=>{
   const forage=assignWrackSlot({x,z,edge,origin,age},x,z,false,land.seed);
   return surveySite({kind,commonName,scientific,
    site:key+'/'+prefix+'/'+edge.id,seed:rng()*4294967296>>>0,interval:.25+.19*rng(),
    homeX:x,homeZ:z,offset:rng(),forage});
  });
 }

 function arrival(site,ctx,cycle,age){
  const {homeX:x,homeZ:z,forage}=site,key=forage.wrackSector,bed=ctx.land.height(x,z);
  const rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1));
  const a={...site,cycle,id:site.site+'/'+cycle,x,y:bed,z,bed,rank:rng()};
  const edge=exposedEdge(forage,ctx,fit);
  const hour=ctx.land.climate?.solarHour??12;
  if(!edge||a.rank>=edge.quality*activity(hour)*supply(ctx.ecology,key,hour))return a;
  const size=minSize+variation*rng(),angle=2*PI*rng(),d=edge.r+size*(.55+2.33*rng());
  a.x=edge.x-d*cos(angle);a.z=edge.z-d*sin(angle);
  a.bed=ctx.land.height(a.x,a.z);
  if(a.bed<=ctx.seaLevel||gulfSector(a)!==key)return a;
  Object.assign(a,{adult:true,size,pace:pace*size,yaw:angle+2.6*(rng()-.5),phase:2*PI*rng(),
   ...traits(rng),pigment:rng(),stamina:1,foodSector:key,present:true,alive:true,emerged:true,
   visibility:1,state:'searching'});
  const frame=body(a);
  a.y=a.bed+frame.base;
  stepStride(a,0,ctx,null,frame);
  advance(a,age/ecologyHoursPerSecond,ctx,true);
  return a;
 }

 function advance(a,seconds,field,history){
  // Reconstruct the partial visit with the same motor solver, without
  // replaying live feeding or applying reactions to the world again.
  const ctx=history?{...field,stimuli:null,physics:null}:field;
  const frame=body(a),L=frame.length;
  const hour=ctx.land.climate?.solarHour??12,active=activity(hour);
  for(let i=Math.ceil(seconds*30)-1;i>=0;i--){
   const dt=min(1/30,seconds-i/30);
   if(history)ctx.time=field.time-i/30;
   const alarm=a.releaseAlarm;
   const edge=!alarm&&active&&(findFood?.(a,ctx,L)??
    (supply(ctx.ecology,a.foodSector,hour)&&closestEdge(a,ctx,L,group,fit)));
   let heading=a.yaw,speed=0,contact=false;
   if(alarm){
    heading=atan2(alarm.z,alarm.x);
    speed=4.1*L;
   }else if(edge){
    notice(a,edge.id,'food',edge.x,edge.y,edge.z,.72,ctx.time,.35);
    const [x,y,z]=pose(a,L).jaw;
    const clearance=edge.gap?.(x,y,z);
    contact=clearance!=null?clearance<=0:hypot(x-edge.x,z-edge.z)<edge.r+.045*L&&Math.abs(y-edge.y)<.09*L+edge.halfHeight;
    heading=atan2(edge.z-a.z,edge.x-a.x);
    // Aim a jaw width into the food so slowing down still brings
    // the tip into contact. Once it meets tissue the drive stops.
    const gap=clearance!=null?clearance+.025*L:hypot(edge.x-a.x,edge.z-a.z)-edge.r-reach*L;
    if(!contact)speed=min(pace*L,max(-L,10*gap));
   }else{
    heading+=.52*sin(a.phase+1.3*ctx.time);
    speed=L*active;
   }
   // Feeding during reconstruction and between ecological ticks is
   // pose only. Live mouths share each patch's advance on consumption.
   a.feeding=contact?consume(a,ctx,edge,hour,dt,history||ctx.elapsedHours===0):null;
   a.state=alarm?'evading':a.feeding?'feeding':active?'searching':'resting';
   const {x,y,z}=a;
   stepStride(a,dt,ctx,{heading,speed:speed*power(a),escaping:!!alarm},frame);
   if(history||a.confined)checkReturnStep(a,x,y,z,ctx.land,ctx.seaLevel,ctx.time);
   a.bedY=a.bed;
   const effort=sat(Math.abs(speed)/(4.1*L));
   if(alarm)advanceAlarm(a,dt,effort);
   else exert(a,.28*effort,dt);
  }
 }

 function step(sites,dt,ctx){
  stepHuntingVisits(sites,dt,ctx,arrival,advance,ecologyHoursPerSecond);
 }
 function draw(...args){
  drawWrackWalkers(shape,...args);
 }
 return {sites,step,draw};
}
