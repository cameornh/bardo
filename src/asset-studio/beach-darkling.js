import {visitWrack,wrackEdge} from './coastal-detritus.js';
import {darkling,insectDisplayY} from './coastal-insects.js';
import {localStock,reserve} from './coastal-food.js';
import {gulfSector} from './wildlife-presence.js';
import {stepStride,sampleStride} from './ground-stride.js';
import {beetleFrame} from './hopper-frame.js';
import {notice} from './animal-attention.js';
import {advanceAlarm,observeDanger,respondToCue,power,exert} from './wildlife-defence.js';
import {watchHandler} from './island-shore/handling-memory.js';

const {sin,cos,atan2,hypot,min,max}=Math;
const sat=x=>max(0,min(1,x));

// Use the grounded end of a strand. An aged but still damp leaf offers
// more shelter than a fresh landing in the swash or a bleached dry blade.
export function wrackSuitability(age,moisture){
 return sat(age*5)*sat(2.5*(1-age))*sat(moisture*7)*sat((.85-moisture)*4);
}
export function seedDarklings(land,start,end,center,rand){
 const sea=land.climate?.seaLevelOffset??0,sites=[];
 if(!land.environment||!land.shoreDistance)return sites;
 visitWrack(land,start,end,false,sea,center,(along,x,z,form,yaw,scale,age,seed)=>{
  if(along<start||along>=end)return;
  const h=land.height(x,z);
  if(h<sea+.025||h>sea+1.45)return;
  const patch=wrackEdge(x,z,form,yaw,scale);
  const y=land.height(patch.x,patch.z);
  if(y<=sea)return;
  const quality=wrackSuitability(age,land.environment(patch.x,patch.z,y).moisture);
  if(!quality)return;
  // Weighted sampling without replacement. Retain a finite number of
  // encounter sites per 48 m rather than one actor for every blade.
  sites.push({edge:{...patch,y,id:'wrack/'+seed},quality,priority:-Math.log1p(-rand())/quality});
 });
 sites.sort((a,b)=>a.priority-b.priority);
 return sites.slice(0,12).map(({edge,quality},i)=>{
  const size=.005+.0028*rand(),yaw=rand()*2*Math.PI,d=edge.r+.48*size;
  const x=edge.x-d*cos(yaw),z=edge.z-d*sin(yaw),bed=land.height(x,z);
  const perch=.234*size;
  return {kind:darkling,commonName:'Beach darkling beetle',scientific:'Phaleria testacea',
   size,adult:true,edge,quality,yaw,phase:rand()*2*Math.PI,rank:(i+rand())/12,
   homeX:x,homeZ:z,x,y:bed+perch,z,bed,perch,pace:size*3.45,
   present:false,vacantUntil:0,alarm:0,rest:rand(),pigment:rand()};
 });
}

// The head pivots under the front edge of the thorax. Eyes and mouth
// travel with it. The mandible tip is also the food contact point.
export function darklingPose(a,L,dy=0){
 const c=cos(a.yaw),s=sin(a.yaw),pitch=sin(a.stride?.pitch??0);
 const point=(u,h,w=0)=>[a.x+L*(c*u-s*w),a.y+dy+L*(h+pitch*u),a.z+L*(s*u+c*w)];
 const turn=.55*(a.gazeYaw??0)*(a.gazeWeight??0),ct=cos(turn),st=sin(turn);
 const head=(u,h,w=0)=>point(.305+u*ct-w*st,h+u*((a.gazePitch??0)*.45-.26),u*st+w*ct);
 return {point,head};
}

export function stepDarklings(sites,dt,ctx){
 const {ecology:eco,sectors,land,time=0,seaLevel=0,bioHours=0,stimuli}=ctx;
 if(!eco?.insects?.[darkling])return;
 const paid=eco.insectBudgets[darkling].rations;
 const hour=land.climate?.solarHour??12;
 const activity=.31+.69*sat(.5+.83*cos(hour*Math.PI/12));
 for(const a of sites){
  if(a.carried)continue;
  if(bioHours<a.vacantUntil){a.present=false;continue;}
  // Keep the survey identity when carried away. Adult supply and the
  // last paid ration come from the stretch the beetle actually occupies.
  const key=a.foodSector=gulfSector(a);
  const adults=localStock(eco,darkling+'.adults',key);
  const wrack=max(0,localStock(eco,'wrack',key)-reserve('wrack'));
  const meal=paid?.[key]??paid?.rest;
  const bed=land.height(a.x,a.z);
  const funded=bed>seaLevel&&a.rank<adults*Math.sqrt(a.quality)*(a.present?1:sat(5*wrack));
  a.present=!!(funded||a.releaseAlarm||a.y>bed+a.size);
  if(!a.present)continue;
  if(a.alive===false){a.alive=true;a.visibility=1;delete a.deathCause;delete a.stride;}
  const frame=beetleFrame(a),L=frame.length;
  if(!a.stride){
   a.bed=bed;
   stepStride(a,0,ctx,null,frame);
  }
  if(dt>0){
   if(a.handMemory)watchHandler(a,stimuli,seaLevel);
   const player=stimuli?.player;
   if(player&&Math.abs(player.y-a.y)<1.6){
    const risk=1-hypot(player.x-a.x,player.z-a.z)/(.23+.1*(player.speed??0));
    respondToCue(a,observeDanger(a,'player','player',player,risk,time),time,.46);
   }
   if(a.releaseAlarm)advanceAlarm(a,dt);
   else if(a.stamina<1)exert(a,0,dt);
  }
  const alarm=a.releaseAlarm;
  let p=null,d=.19;
  if(wrack>0&&!alarm)for(const {edge} of sectors?.get(key)?.darklings??sites){
   const dist=hypot(edge.x-a.x,edge.z-a.z);
   if(dist<d&&land.height(edge.x,edge.z)>seaLevel){p=edge;d=dist;}
  }
  if(p)notice(a,p.id,'food',p.x,land.height(p.x,p.z),p.z,.55,time,.46);
  const [x,y,z]=darklingPose(a,L).head(.22,-.055);
  const contact=p&&hypot(x-p.x,z-p.z)<=p.r+.09*L&&Math.abs(y-land.height(x,z))<.31*L;
  // Rations are withdrawn once for the entire inhabited patch. Contact
  // resolves the corresponding feeding fraction among individual adults.
  const eating=contact&&!alarm&&meal?.adult&&(time*.22+a.rest)%1<activity*meal.fraction;
  a.feeding=eating?'wrack':null;
  const walking=alarm||(p?!contact:sin(.82*time+a.phase)>1-activity);
  a.state=alarm?'evading':eating?'feeding':walking?'searching':'resting';
  if(!dt)continue;
  const heading=alarm?atan2(alarm.z,alarm.x):p?atan2(p.z-a.z,p.x-a.x):a.phase;
  const speed=alarm?L*4.6:walking?min(L*2.4,p?max(0,d-p.r-.44*L)*8:Infinity):0;
  stepStride(a,dt,ctx,{heading:walking?heading:a.yaw,speed:speed*power(a),escaping:!!alarm},frame);
 }
}

export function drawDarklings(sites,camera,limit,out,span,record,bed,outside,lag){
 for(const original of sites){
  if(!original.present||outside?.(original))continue;
  const a=sampleStride(original,lag);
  const d=camera?hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
  if(d>min(limit,8))continue;
  const first=out.length,L=a.size*(a.sizeScale??1),dy=insectDisplayY(a,bed)-a.y;
  const {point:p,head}=darklingPose(a,L,dy);
  const line=(u,v,r,col,h=1,rough=.38)=>span(out,...u,...v,L*r,...col,1,.02,0,h,rough);
  const k=.66+.34*a.pigment;
  const amber=[.47*k,.245*k,.079*k],ochre=[.61*k,.35*k,.128*k];
  const umber=[.165*k,.061*k,.02*k],leg=[.34*k,.152*k,.04*k];
  line(p(-.43,0),p(.16,0),.256,amber,.58);
  line(p(.068,.028),p(.322,.021),.239,amber,.76);
  line(head(.013,0),head(.175,0),.148,umber,.76);
  if(d<1.65){
   for(const side of [-1,1]){
    line(p(-.434,.061,side*.106),p(.06,.074,side*.111),.154,ochre,.95);
    line(head(.056,.045,.128*side),head(.121,.03,.124*side),.049,[.018,.012,.008],1,.25);
    line(head(.12,-.04,.047*side),head(.22,-.055,.033*side),.031,leg);
    const bend=head(.24,.02,.21*side),tip=head(.33,.065,.32*side);
    line(head(.125,0,.096*side),bend,.014,leg);
    line(bend,tip,.017,leg);
    line(tip,head(.36,.076,.368*side),.026,umber);
   }
   for(const f of a.stride?.feet??[]){
    const foot=[f.x,f.y+dy,f.z],knee=[f.kx,f.ky+dy,f.kz];
    line([f.hx,f.hy+dy,f.hz],knee,.036,leg);
    line(knee,foot,.022,leg);
    line(foot,[f.x+.084*L*cos(f.yaw),foot[1],f.z+.084*L*sin(f.yaw)],.014,umber);
   }
  }
  record?.(original,first,out.length);
 }
}
