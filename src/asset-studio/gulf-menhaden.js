import {ALONG_DIR_X as ax,ALONG_DIR_Z as az} from './coastal-climate.js';
import {gulfPassages} from './gulf-cohorts.js';
import {bottomEncounter,visitorStrike} from './coastal-migration.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {gulfSector} from './wildlife-presence.js';
import {fishHead} from './fish-form.js';
import {notice,advanceGaze} from './animal-attention.js';
import {finStroke,swimNearBed} from './bottom-swimming.js';

const {sin,cos,PI,min}=Math;
const id='gulf-menhaden',route=gulfPassages[id];
export const menhadenPace=.043;
const cruise=a=>1.47+.35*cos(a.phase)+.21*sin(a.route*2);

// Search in long arcs along the bar. These are aims for the steering
// controller, shared by the school and displaced by near neighbours.
export function menhadenLane(a,lag=0){
 return barLane(a,lag,menhadenPace,6,1.38);
}
export function barLane(a,lag,pace,along,across){
 const t=a.route-lag*pace;
 const u=along*sin(t),v=across*cos(t),du=along*pace*cos(t),dv=-across*pace*sin(t);
 return {x:a.homeX+u*ax-v*az,z:a.homeZ+u*az+v*ax,vx:du*ax-dv*az,vz:du*az+dv*ax};
}

export function seedMenhaden(land,atShore,mid,rng,passage){
 // The feeding lane belongs to the local bar. Its phase advances from
 // the passage's arrival even if this stretch is first visited mid-trip.
 const sea=land.climate?.seaLevelOffset??0;
 const rank=rng(),phase=2*PI*rng(),along=mid+18*(rng()-.5),range=13+32*rng();
 const elapsed=passage?.mass?passage.age/ecologyHoursPerSecond:0;
 const route=(phase+elapsed*menhadenPace)%(2*PI);
 const school=[],count=7+Math.floor(7*rng()),size=.074+.03*rng();
 for(let i=0;i<count;i++){
  const [x,z]=atShore(land,-range+(rng()-.5)*1.1,along+(i-count/2)*.235);
  const a={speciesId:id,guild:id,commonName:'Gulf menhaden',scientific:'Brevoortia patronus',
   homeX:x,homeZ:z,surface:sea,size:size*(.91+.18*rng()),rank,phase:2*PI*rng(),route,
   state:'schooling',pitch:0,gape:0,visibility:1};
  const lane=menhadenLane(a,2);
  a.x=lane.x;a.z=lane.z;a.bed=land.height(lane.x,lane.z);
  if(sea-a.bed<.63)continue;
  a.y=sea-2*a.size*cruise(a);
  a.yaw=Math.atan2(lane.vz,lane.vx);a.vx=lane.vx;a.vz=lane.vz;
  school.push(a);
 }
 for(const a of school)a.schoolSize=school.length;
 return school;
}

// Water (m³) crossing a forward-facing disk in the moving column.
// The same relative motion drives visual encounters and ingestion.
export function sweptWater(a,ctx,dt,{lip,radius},opening){
 const surface=ctx.sea?.height?.(lip.x,lip.z)??ctx.seaLevel;
 const bed=ctx.land.height(lip.x,lip.z);
 const wet=min(1,(surface-lip.y)/radius,(lip.y-bed)/radius);
 if(!(wet>0&&opening>0&&dt>0)||a.carried)return 0;
 const flow=ctx.sea?.flow?.(lip.x,lip.z);
 const water=ctx.exchange?.at(lip.x,lip.z,surface,bed,flow);
 const along=(a.vx-(water?.u??flow?.x??0))*cos(a.yaw)+(a.vz-(water?.w??flow?.z??0))*sin(a.yaw);
 const speed=along*cos(a.pitch)-((a.vy??0)-(water?.v??flow?.y??0))*sin(a.pitch);
 if(!(speed>0))return 0;
 const area=PI*radius*radius*opening*wet;
 return area*speed*dt;
}

// Normalise by the volume a reference fish samples in one body length,
// then by school size, since the stock represents an average school.
export function sweptExposure(a,ctx,dt,head){
 const volume=sweptWater(a,ctx,dt,head,a.gape),reference=PI*(.095*.09)**2*.18;
 if(!volume)return 0;
 return volume/reference*ecologyHoursPerSecond/a.schoolSize;
}

export function sweptRation(a,ctx,dt){
 const head=fishHead(a),exposure=sweptExposure(a,ctx,dt,head);
 if(!exposure)return 0;
 const key=gulfSector(head.lip),e=ctx.ecology;
 if(!e?.migration?.[id]?.mass)return 0;
 const before=e.migration[id].meals;
 for(const food of [route.prey,route.suspension.prey])visitorStrike(e,id,food,1,key,null,exposure);
 return e.migration[id].meals-before;
}

export function swimMenhaden(v,dt,ctx,escape,hungry,aim,survey=false){
 const key=gulfSector(v),e=ctx.ecology;
 const food=hungry&&!escape&&v.y<v.surface&&e?.migration?.[id]?.mass&&bottomEncounter(e,route,route.suspension,key).total;
 const open=food>0?food/(food+.16):0;
 v.gape+=(open-v.gape)*-Math.expm1(-dt*(open>v.gape?5:18));
 if(!escape)notice(v,key,food?'food':'shoal',aim.x,v.surface-cruise(v)*2*v.size,aim.z,.45,ctx.time,.44);
 advanceGaze(v,dt,ctx.time);
 swimNearBed(v,dt,ctx,escape,aim,null,{pitch:0,pace:.90,submergence:cruise(v)+(escape?.75:0)});
 if(v.y-.28*v.size>=v.surface){
  v.state='stranded';
  return;
 }
 v.state=escape?'evading':'schooling';
 if(!food||v.gape<.05)return;
 const meal=survey?0:sweptRation(v,ctx,dt);
 if(meal>0)v.satiation+=meal*v.schoolSize/route.size;
 if(meal>0||survey)v.state='filtering';
}

// The coast history already paid for the passage. Warm the stroke,
// approach and attention at the current search phase without charging it.
export function surveyMenhaden(a,ctx){
 // The travel solver has already found a reachable pose inside any
 // enclosure. Warm only the tail there, without moving through a wall.
 if(a.confined){
  for(let i=0;i<36;i++)finStroke(a,1/120,.5,0,0);
  return;
 }
 const span=1.8+.4*sin(a.phase),dt=span/48,phase=a.route;
 a.route-=span*menhadenPace;
 for(let i=0;i<48;i++){
  a.route+=dt*menhadenPace;
  swimMenhaden(a,dt,ctx,false,a.presence>0&&a.satiation<.8,menhadenLane(a,-2),true);
 }
 a.route=phase;
}
