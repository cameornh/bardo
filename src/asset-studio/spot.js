import {ecologyHoursPerSecond} from './coastal-origins.js';
import {barLane} from './gulf-menhaden.js';
import {shoalIntent} from './striped-mullet.js';
import {swimCroaker} from './atlantic-croaker.js';

export const spotPace=.03;
export const spotLane=(a,lag=0)=>barLane(a,lag,spotPace,2.05,1.14);

// Each passing school samples one size class and the same stretch of
// bottom. Neighbours see one another's previous poses, including any
// members which have temporarily left the lane to take prey.
export function seedSpot(land,atShore,mid,rng,passage,sites=[]){
 const sea=land.climate?.seaLevelOffset??0;
 const plots=sites.filter(p=>sea-p.bed>.58&&sea-p.bed<4.3);
 const plot=plots[Math.floor(rng()*plots.length)];
 const range=plot?.d??(-14-19*rng()),along=plot?.a??(mid+21*(rng()-.5));
 const age=passage.mass?passage.age/ecologyHoursPerSecond:0;
 const route=(2*Math.PI*rng()+age*spotPace)%(2*Math.PI);
 const rank=rng(),size=.068+.044*rng(),count=4+Math.floor(5*rng()),school=[];
 for(let i=0;i<count;i++){
  const [homeX,homeZ]=atShore(land,range+.76*(rng()-.5),along+(i-.5*(count-1))*2.9*size);
  const a={speciesId:'spot',guild:'spot',commonName:'Spot',scientific:'Leiostomus xanthurus',
   homeX,homeZ,rank,size:size*(.92+.16*rng()),phase:2*Math.PI*rng(),route,surface:sea,
   state:'schooling',visibility:1};
  const lane=spotLane(a,2);
  const bed=land.height(lane.x,lane.z);
  if(sea-bed<4*a.size)continue;
  Object.assign(a,lane,{bed,y:bed+2*a.size*(.78+.21*Math.cos(4*route)),yaw:Math.atan2(lane.vz,lane.vx)});
  school.push(a);
 }
 for(const a of school)a.schoolSize=school.length;
 return school;
}

// Resolve steering, fin loads and gaze conditional on the current lane.
// Regional feeding has already been booked. No additional prey are taken
// while reconstructing short-time motion on an unobserved approach.
export function surveySpot(school,ctx){
 const span=10,dt=1/24;
 for(const a of school){
  const end=spotLane(a,2);
  a.route-=span*spotPace;
  const lane=spotLane(a,2);
  a.x+=lane.x-end.x;a.z+=lane.z-end.z;
  a.vx=lane.vx;a.vz=lane.vz;a.yaw=Math.atan2(lane.vz,lane.vx);
 }
 const history={...ctx};
 for(let i=0;i<span/dt;i++){
  history.time=ctx.time-span+(i+1)*dt;
  const aims=school.map(a=>shoalIntent(a,school,spotLane));
  for(const [j,a] of school.entries()){
   a.route+=dt*spotPace;
   swimCroaker(a,dt,history,false,false,null,aims[j]);
  }
 }
}
