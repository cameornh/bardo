import {fishHead} from './fish-form.js';
import {gulfPassages} from './gulf-cohorts.js';
import {bottomEncounter,visitorStrike} from './coastal-migration.js';
import {gulfSector} from './wildlife-presence.js';
import {notice,advanceGaze} from './animal-attention.js';
import {swimNearBed,finStroke} from './bottom-swimming.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az} from './coastal-climate.js';

const {sin,cos,atan2,hypot,PI,min,max}=Math;
const species='striped-mullet',r=gulfPassages[species];
export const mulletPace=.031;

// A common search direction along the bar. The school samples different
// feeding lanes. The target moves independently of a fish's actual position.
export function mulletLane(a,lag=0){
 const t=a.route-lag*mulletPace;
 const u=5*sin(t),v=.94*cos(2*t),du=5*mulletPace*cos(t),dv=-1.88*mulletPace*sin(2*t);
 return {x:a.homeX+u*ax-v*az,z:a.homeZ+u*az+v*ax,vx:du*ax-dv*az,vz:du*az+dv*ax};
}

export function seedMullet(land,atShore,mid,rng){
 const sea=land.climate?.seaLevelOffset??0;
 const school=[],rank=rng(),route=rng()*2*PI,count=3+Math.floor(5*rng());
 const along=mid+(rng()-.5)*32;
 let d=-2-7*rng();
 for(;d>-25;d-=1.5){
  const [x,z]=atShore(land,d,along);
  if(sea-land.height(x,z)>.55)break;
 }
 for(let i=0;i<count;i++){
  const size=.119+.092*rng(),phase=rng()*2*PI;
  const [x,z]=atShore(land,d+1.8*(rng()-.5),along+(i-count*.5)*.58);
  const bed=land.height(x,z);
  if(sea-bed<2.5*size||sea-bed>2.7)continue;
  const a={speciesId:species,guild:species,commonName:'Striped mullet',scientific:'Mugil cephalus',
   size,homeX:x,homeZ:z,x,z,bed,surface:sea,rank,phase,route,schoolSize:count,visibility:1,
   state:'cruising',pitch:0,y:bed+1.24*size};
  const lane=mulletLane(a,2);
  a.homeX+=x-lane.x;a.homeZ+=z-lane.z;
  a.vx=lane.vx;a.vz=lane.vz;a.yaw=atan2(lane.vz,lane.vx);
  for(let n=0;n<36;n++)finStroke(a,1/120,.48,0,0);
  school.push(a);
 }
 return school;
}

// Steer away from neighbours inside one body length. Read the old poses
// together so reordering the swimmers cannot propagate a turn in one tick.
export function shoalIntent(a,school,lane=mulletLane){
 const aim=lane(a,-2),L=2*a.size;
 for(const b of school){
  if(b===a||b.carried||!b.presence)continue;
  const x=a.x-b.x,z=a.z-b.z,d=hypot(x,a.y-b.y,z);
  if(!d||d>4*L)continue;
  const avoid=max(0,(a.size+b.size)*1.38-d);
  aim.x+=x/d*avoid*2+.22*(b.vx??0);
  aim.z+=z/d*avoid*2+.22*(b.vz??0);
 }
 return aim;
}

// A mouth sweeps an area of the bed. Only a pitched head within one lip
// thickness of the wet sediment can crop a film. The survey resolves the
// mixture by 48 m stretch. Each fraction has its own prepaid meal receipt.
export function grazeBed(v,ctx){
 const {lip,radius}=fishHead(v);
 const floor=ctx.land.height(lip.x,lip.z),gap=lip.y-floor;
 const surface=ctx.sea?.height?.(lip.x,lip.z)??ctx.seaLevel??v.surface;
 if(gap< -radius||gap>2*v.size*r.grazing.reach||floor>=min(v.surface,surface)||v.pitch<.12)return 0;
 const key=gulfSector(lip);
 let paid=0;
 for(const source of [r.prey,r.benthos.prey]){
  paid+=visitorStrike(ctx.ecology,species,source,1,key);
 }
 if(paid>0)v.satiation+=.12;
 return paid;
}

export function swimMullet(v,dt,ctx,escape,hungry,aim,opening=false){
 const L=v.size*2,t=ctx.time;
 const {lip}=fishHead(v),bed=ctx.land.height(lip.x,lip.z);
 const key=gulfSector(lip);
 const food=hungry&&!escape&&ctx.ecology?.migration?.[species]?.mass&&
  bottomEncounter(ctx.ecology,r,r.benthos,key).total;
 const feeding=food>0&&v.surface-bed>.47*L&&v.surface-bed<2.7;
 let trim;
 if(feeding){
  notice(v,key,'food',lip.x,bed,lip.z,.59,t,.44);
  // Follow the bed tangent under the head. The clearance limit is the
  // actual distance from the pitched lip to the body centre.
  const grade=(bed-v.bed)/L;
  const pitch=max(.15,min(.61,.44-atan2(grade,.42)));
  const drop=(v.y-lip.y)/L;
  const clearance=max(.103,drop+grade);
  trim={pitch,pace:.61,clearance,depth:clearance+.009};
 }
 advanceGaze(v,dt,t);
 swimNearBed(v,dt,ctx,escape,aim,null,trim);
 v.state=escape?'evading':feeding?'skimming':'cruising';
 if(feeding&&!opening&&grazeBed(v,ctx)>0)v.state='grazing';
}

// Initialize the response to local relief and the current food supply
// before the first decision. The regional history has paid for prior meals.
export function surveyMullet(v,ctx){
 if(!v.presence)return;
 const span=1.7+.64*cos(v.phase),step=span/48,route=v.route;
 v.route-=span*mulletPace;
 for(let i=0;i<48;i++){
  v.route+=step*mulletPace;
  swimMullet(v,step,ctx,false,v.satiation<.8,mulletLane(v,-2),true);
 }
 v.route=route;
}
