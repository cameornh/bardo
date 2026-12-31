import {gulfPassages} from './gulf-cohorts.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {barLane} from './gulf-menhaden.js';
import {shoalIntent} from './striped-mullet.js';
import {notice,advanceGaze} from './animal-attention.js';
import {finStroke,swimNearBed} from './bottom-swimming.js';
import {sightPrey} from './gulf-hunting.js';

const {max,min,PI,sin,cos,atan2,hypot}=Math;
const id='bluefish',profile=gulfPassages[id].pursuit;
export const bluefishPace=2*PI/180,bluefishLeadIn=9;
export const bluefishLane=(a,lag=0)=>barLane(a,lag,bluefishPace,6.5,1.75);
const cruise=a=>1.25+.32*cos(a.phase)+.24*sin(a.route*2);

export function seedBluefish(land,atShore,mid,rng,passage){
 const surface=land.climate?.seaLevelOffset??0;
 const age=passage.mass?passage.age/ecologyHoursPerSecond:0;
 const route=(2*PI*rng()+age*bluefishPace)%(2*PI);
 const along=mid+20*(rng()-.5),rank=rng(),length=profile.length*(.74+.58*rng());
 // Find the near bar with room to turn. Schoolmates share a size class
 // and search direction, each with its own spacing, depth and stroke.
 const school=[],count=4+Math.floor(4*rng());
 let range=5+6*rng();
 for(;range<30;range+=2){
  const [x,z]=atShore(land,-range,along);
  if(surface-land.height(x,z)>2.15*length)break;
 }
 for(let i=0;i<count;i++){
  const [homeX,homeZ]=atShore(land,-range+4*length*(rng()-.5),along+(i-count/2)*1.75*length);
  const a={speciesId:id,guild:id,commonName:'Bluefish',scientific:'Pomatomus saltatrix',
   size:length*(.46+.08*rng()),homeX,homeZ,rank,phase:2*PI*rng(),route,surface,
   visibility:1,state:'schooling',pitch:0};
  const {x,z,vx,vz}=bluefishLane(a,bluefishLeadIn),bed=land.height(x,z);
  if(surface-bed<1.7*length||surface-bed>3.6)continue;
  Object.assign(a,{x,z,bed,vx,vz,yaw:atan2(vz,vx),y:surface-cruise(a)*2*a.size});
  school.push(a);
 }
 for(const a of school)a.schoolSize=school.length;
 return school;
}

export function chaseSchool(a,dt,ctx,escape,hunting,eat,aim){
 const L=2*a.size;
 const prey=hunting&&sightPrey(a,ctx,L*(10-5*min(1,ctx.ecology?.cycles?.waterTurbidity??0)));
 const memory=a.attention;
 const target=prey||(hunting&&memory?.kind==='prey'&&memory.until>ctx.time?memory:null);
 const distance=target?hypot(target.x-a.x,target.z-a.z):0;
 // Lead moving prey by a short swim. Close to the snout the lead tends
 // to zero so only contact with the actual prey can fund a meal.
 const lead=min(.32,max(0,distance/L-.45)*.18);
 const goal=target?{x:target.x+lead*(prey?.vx??0),z:target.z+lead*(prey?.vz??0)}:aim;
 const depth=target?max(.18,(a.surface-target.y)/L):cruise(a)+(escape?.68:0);
 if(prey)notice(a,prey.id,'prey',prey.x,prey.y,prey.z,.93,ctx.time,.32);
 else if(!escape&&!target)notice(a,id,'shoal',aim.x,a.surface-depth*L,aim.z,.4,ctx.time,.25);
 advanceGaze(a,dt,ctx.time);
 const pace=target?min(1,max(0,3*(distance/L-.423))):1;
 const pitch=target?max(-.42,min(.42,atan2(a.y-target.y,max(distance,.45*L)))):0;
 // Ease off as the school rounds the bar. The goal moves fastest in
 // the straight section, where a trailing fish has to work harder.
 const gap=hypot(goal.x-a.x,goal.z-a.z);
 const drive=target?.11+.89*pace:min(.82,.16+1.15*gap);
 swimNearBed(a,dt,ctx,escape,goal,target,{submergence:depth,halfHeight:.106,lip:.423,drive,pace,pitch});
 a.state=escape?'evading':target?'pursuing baitfish':'schooling';
 if(prey&&eat(a,prey,.21,ctx))a.state='feeding';
}

// Run the short motor history together at the dated passage phase.
// The regional history has already charged the observed school's meals.
export function surveyBluefish(school,ctx){
 const dt=1/30,ticks=bluefishLeadIn/dt;
 for(const a of school){
  if(a.confined){
   for(let i=0;i<48;i++)finStroke(a,1/120,.63,0,0);
  }else a.route-=ticks*dt*bluefishPace;
 }
 for(let i=ticks;i>0;i--){
  const aims=school.map(a=>shoalIntent(a,school,bluefishLane));
  const past={...ctx,time:ctx.time-(i-1)*dt};
  for(const [j,a] of school.entries())if(!a.confined){
   a.route+=dt*bluefishPace;
   chaseSchool(a,dt,past,false,false,null,aims[j]);
  }
 }
}
