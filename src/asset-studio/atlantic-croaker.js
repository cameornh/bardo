import {gulfPassages} from './gulf-cohorts.js';
import {probeTarget} from './bottom-probe.js';
import {notice,advanceGaze} from './animal-attention.js';
import {power,exert} from './wildlife-defence.js';
import {canHunt} from './coastal-diets.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az} from './coastal-climate.js';

const {sin,cos,atan2,hypot,PI,min,max,exp}=Math;
const id='atlantic-croaker',profile=gulfPassages[id].probing;
const clamp=(x,l,h)=>min(h,max(l,x));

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

// A driven posterior wave against water. Local transverse drag is normal
// to the bent tail. Its forward projection, not the beat clock, propels
// the body. Velocities and link offsets survive pauses and a held stroke.
export function finStroke(a,h,effort,across,turn){
 const L=2*a.size;
 const s=a.fishSpine??={driven:true,swimPhase:a.phase??0,nodes:[0,1,2,3].map(()=>({offset:0,velocity:0}))};
 s.swimPhase=(s.swimPhase+h*2*PI*(1.5+3.2*effort))%(2*PI);
 let thrust=0,side=0;
 for(let i=1;i<=3;i++){
  const q=s.nodes[i],limit=L*[0,.015,.056,.135][i];
  const demand=limit*(effort*sin(s.swimPhase-1.54*i)-.17*turn);
  const lateral=q.velocity+across;
  const drag=-2.4*lateral*Math.abs(lateral)/L;
  q.velocity+=h*(2850*(demand-q.offset)-48*q.velocity+drag);
  const offset=q.offset+q.velocity*h;
  q.offset=clamp(offset,-limit,limit);
  if(offset!==q.offset)q.velocity=0;
  const slope=3*(q.offset-s.nodes[i-1].offset)/L;
  // The narrow peduncle drives a broad fin, adding effective area
  // behind the last joint. Most of the resistance acts there.
  const reaction=drag*(i===3?2.7:1)/(1+slope*slope);
  thrust+=slope*reaction;
  side+=reaction;
 }
 return {thrust,side};
}

export function swimCroaker(v,dt,ctx,escape,hunting,eat){
 const L=2*v.size;
 let goal,prey,nearest=5*L;
 const home=hypot(v.x-v.homeX,v.z-v.homeZ);
 if(hunting&&home<9)for(const p of ctx.nearList?.('bedPrey',v)??ctx.bedPrey??[]){
  if(hypot(p.x-v.x,p.z-v.z)>nearest+L*.55||!canHunt(v,p,ctx.ecology))continue;
  const point=probeTarget(v,p,profile,ctx);
  if(point&&point.d<nearest){goal=point;prey=p;nearest=point.d;}
 }
 if(goal)notice(v,prey.id,'prey',goal.x,goal.y,goal.z,.77,ctx.time,.45);
 advanceGaze(v,dt,ctx.time);
 const aim=goal??(v.attention?.kind==='prey'&&v.attention.until>ctx.time?v.attention:null);
 const destination=aim??croakerLane(v);
 const dx=escape?v.escapeX:destination.x-v.x;
 const dz=escape?v.escapeZ:destination.z-v.z;
 const heading=atan2(dz,dx),distance=hypot(dx,dz);
 const approach=goal?clamp((distance/L-.47)*3,0,1):1;
 const dive=goal?clamp(1.5-distance/L,0,1):0;
 const flow=ctx.sea?.flow?.(v.x,v.z);
 const ticks=Math.ceil(dt*120),h=dt/ticks;
 v.vx??=0;v.vz??=0;v.vy??=0;v.turn??=0;v.pitch??=0;
 v.surface=ctx.sea?.height?.(v.x,v.z)??ctx.seaLevel;
 v.bed=ctx.land.height(v.x,v.z);
 const wet=clamp((v.surface-v.bed)/(.32*L),0,1);
 const effort=wet*power(v)*(escape?1:.07+.51*approach);
 if(!escape)exert(v,.085*effort*effort,dt);
 for(let i=0;i<ticks;i++){
  const c=cos(v.yaw),s=sin(v.yaw);
  const error=atan2(sin(heading-v.yaw),cos(heading-v.yaw));
  const turn=clamp(error*2,-1,1);
  const vx=v.vx-(flow?.x??0)*.45,vz=v.vz-(flow?.z??0)*.45;
  const along=c*vx+s*vz,across=c*vz-s*vx;
  const fin=finStroke(v,h,effort,across,turn);
  // Bilateral steering torque and braking from spread pectorals.
  const brake=goal?1-approach:0;
  // At low speed the paired fins can scull in either direction.
  // Trim the snout over the prey, up to the fins' available force.
  const trim=wet*brake*power(v);
  const surge=clamp(16*(dx*c+dz*s-.402*L)-7*along,-.4,.4);
  const sway=clamp(16*(dz*c-dx*s)-7*across,-.4,.4);
  const forward=wet*fin.thrust+trim*surge-(.54+.74*Math.abs(along)/L)*along;
  const lateral=.16*wet*fin.side+trim*sway-3.2*across;
  v.turn+=h*(wet*(turn*(escape?42:22)-.14*fin.side/L)-7*v.turn);
  v.yaw+=h*v.turn;
  v.vx+=h*(forward*c-lateral*s);v.vz+=h*(forward*s+lateral*c);
  const x=v.x+v.vx*h,z=v.z+v.vz*h;
  const floor=ctx.land.height(x,z);
  if(floor+.29*L<v.surface&&floor<v.y){v.x=x;v.z=z;v.bed=floor;}
  else v.vx=v.vz=0;
  v.pitch+=(1-exp(-6*h))*(.226*dive-v.pitch);
  const clearance=.124+.024*dive;
  const depth=escape?.93:goal?.151+.44*(1-dive):.78+.21*cos(v.route*4);
  const target=min(v.surface-.21*L,v.bed+depth*L);
  v.vy+=h*(wet*clamp(54*(target-v.y),-3,3)-11*v.vy-(1-wet)*9.81);
  const y=v.y+h*v.vy;
  v.y=max(v.bed+clearance*L,min(v.surface-.15*L,y));
  if(y!==v.y)v.vy=0;
 }
 v.speed=hypot(v.vx,v.vz);
 v.visibility=wet;
 v.state=escape?'evading':goal?'probing':'searching';
 if(prey&&probeTarget(v,prey,profile,ctx)?.contact&&eat(v,prey,.16,ctx))v.state='feeding';
}
