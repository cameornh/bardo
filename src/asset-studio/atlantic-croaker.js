import {gulfPassages} from './gulf-cohorts.js';
import {probeTarget} from './bottom-probe.js';
import {notice,advanceGaze} from './animal-attention.js';
import {finStroke,swimNearBed} from './bottom-swimming.js';
export {finStroke};
import {canHunt} from './coastal-diets.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az} from './coastal-climate.js';

const {sin,cos,atan2,hypot,PI}=Math;
const id='atlantic-croaker';

export const croakerPace=.022;
// The patrol is a moving aim. Sample a small tracking lag for a survey,
// including the direction and speed along that part of the lane.
export function croakerLane(v,lag=0){
 const t=v.route-lag*croakerPace;
 const u=6*sin(t),w=1.9*cos(2*t);
 const du=6*cos(t)*croakerPace,dw=-3.8*sin(2*t)*croakerPace;
 return {x:v.homeX+u*ax-w*az,z:v.homeZ+u*az+w*ax,vx:du*ax-dw*az,vz:du*az+dw*ax};
}

export function seedCroakers(land,atShore,mid,rng,sites){
 const sea=land.climate?.seaLevelOffset??0;
 const plots=sites.filter(p=>sea-p.bed>.46&&sea-p.bed<4.8);
 const p=plots[Math.floor(rng()*plots.length)],angle=2*PI*rng();
 const count=1+Math.floor(3*rng()),rank=rng(),result=[];
 for(let i=0;i<count;i++){
  const [x,z]=atShore(land,(p?.d??-23)+rng()-.5,(p?.a??mid)+.53*i);
  const bed=land.height(x,z),size=.091+.054*rng();
  if(sea-bed<3*size)continue;
  const phase=rng()*2*PI;
  const v={speciesId:id,guild:id,commonName:'Atlantic croaker',scientific:'Micropogonias undulatus',
   homeX:x,homeZ:z,x,y:bed+size*(1.56+.42*cos(4*angle)),z,bed,surface:sea,rank,route:angle,phase,
   size,visibility:1,state:'searching',schoolSize:count};
  // The sampled patch describes where the school is now. Recover its
  // lane centre instead of starting each visit at the turnaround.
  const lane=croakerLane(v,1+2*rng());
  v.homeX+=x-lane.x;v.homeZ+=z-lane.z;
  v.vx=lane.vx;v.vz=lane.vz;v.yaw=atan2(v.vz,v.vx);
  // Warm the driven links at the sampled phase before the first encounter.
  for(let n=0;n<36;n++)finStroke(v,1/120,.49,0,0);
  result.push(v);
 }
 return result;
}

// Bottom-feeding drums share a pitched suction strike. A school member
// can leave its neighbours' heading while a target is in reach or memory.
export function swimCroaker(v,dt,ctx,escape,hunting,eat,shoal){
 const profile=gulfPassages[v.speciesId].probing;
 const L=2*v.size;
 let goal,prey,nearest=5*L;
 const home=hypot(v.x-v.homeX,v.z-v.homeZ);
 if(hunting&&home<9)for(const p of ctx.nearList?.('bedPrey',v)??ctx.bedPrey??[]){
  if(hypot(p.x-v.x,p.z-v.z)>nearest+L*.55||!canHunt(v,p,ctx.ecology))continue;
  const point=probeTarget(v,p,profile,ctx);
  if(point&&point.d<nearest){goal=point;prey=p;nearest=point.d;}
 }
 if(goal)notice(v,prey.id,'prey',goal.x,goal.y,goal.z,.77,ctx.time,.45);
 else if(shoal&&!escape)notice(v,v.foodSector,'school',shoal.x,v.y,shoal.z,.32,ctx.time,.38);
 advanceGaze(v,dt,ctx.time);
 const aim=goal??(v.attention?.kind==='prey'&&v.attention.until>ctx.time?v.attention:null);
 const destination=aim??shoal??croakerLane(v);
 // Ease the beat as the school catches its search point. Leave the
 // fine approach to a single prey to the paired fins.
 const pace=shoal&&!aim?Math.min(1,hypot(shoal.x-v.x,shoal.z-v.z)/(2*L)):undefined;
 swimNearBed(v,dt,ctx,escape,destination,goal,shoal&&{trackBed:true,pace});
 v.state=escape?'evading':goal?'probing':shoal?'schooling':'searching';
 if(prey&&probeTarget(v,prey,profile,ctx)?.contact&&eat(v,prey,.16,ctx))v.state='feeding';
}
