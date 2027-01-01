import {solarGeometry} from './coastal-climate.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {randomSequence} from './family.js';
import {REED_TILE} from './wetland.js';
import {createBipedRig} from './coastal-kinematics.js';
import {beginBird,finishBird,initBird} from './shorebird-motion.js';
import {billLandmarks} from './beach-birds.js';
import {dimensions} from './wildlife-anatomy.js';
import {notice,visibleTarget,advanceGaze} from './animal-attention.js';
import {plantBlocks} from './plant-sight.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {advanceAlarm,respondToCue,exert,power} from './wildlife-defence.js';
import {gulfSector,surveySite} from './wildlife-presence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {scrubAccess,smallPrey,catchInsect,warblerPassage} from './scrub-foraging.js';
import {scrubPlot,perchSurface,stemFooting} from './scrub-perch.js';
import {windfallSource,exposeFruit,scrubFruit} from './woodland-edge.js';

const {min,max,sin,cos,atan2,hypot,PI,floor}=Math;
const limit=(x,m)=>min(m,max(-m,x));

// Visit open ground near cover, including the borders of established
// insect colonies. A plot can have neither an occupant nor any food.
export function woodlandSites(ctx,atShore,mid,key,rng){
 const {land,sector}=ctx;
 const shrubs=new Map(),open=[];
 for(let i=0;i<6;i++){
  const [x,z]=atShore(land,58+17*i,mid+36*(rng()-.5));
  if(ctx.plantSites)for(const p of ctx.plantSites(floor(x/REED_TILE),floor(z/REED_TILE),land)){
   if(p.pollen>0&&gulfSector(p)===key)shrubs.set(p.id,p);
  }
  const plot=scrubPlot(ctx,x,z,key);
  if(plot)open.push(plot);
 }
 const sources=sector.windfalls=[];
 const visits=[];
 function add(plot){
  if(!plot||visits.length>=3)return;
  visits.push({kind:'northern-mockingbird',commonName:'Northern mockingbird',scientific:'Mimus polyglottos',
   site:key+'/mockingbird/'+visits.length,seed:rng()*4294967296>>>0,offset:rng(),interval:.8+.92*rng(),...plot,present:false});
 }
 for(const p of shrubs.values()){
  const source=windfallSource(p,rng()*4294967296>>>0);
  if(!source)continue;
  sources.push(source);
  if(!visits.length){
   const t=2*PI*rng();
   add(scrubPlot(ctx,p.x+cos(t),p.z+sin(t),key));
  }
 }
 const edge=[...sector.callSites??[],...sector.grasshoppers??[]].filter(p=>!p.perch&&
  Number.isFinite(p.homeX+p.homeZ)&&land.shoreDistance(p.homeX,p.homeZ)>39);
 if(edge.length){
  const p=edge[floor(edge.length*rng())],angle=2*PI*rng();
  add(scrubPlot(ctx,p.homeX+cos(angle),p.homeZ+sin(angle),key));
 }
 for(const p of open.reverse())add(p);
 return visits;
}

// The winter flyway samples the same fruiting edges as resident birds.
// Keep the survey through summer and apply passage when a visit starts.
export function warblerSites(ctx,atShore,mid,key,rng){
 const {land,sector}=ctx,visits=[];
 function visit(x,z){
  const plot=scrubPlot(ctx,x,z,key);
  if(!plot||visits.some(p=>hypot(p.homeX-x,p.homeZ-z)<.6))return;
  visits.push({kind:'yellow-rumped-warbler',commonName:'Yellow-rumped warbler',scientific:'Setophaga coronata',
   site:key+'/warbler/'+visits.length,seed:rng()*4294967296>>>0,offset:rng(),interval:.64+.82*rng(),...plot,present:false});
 }
 for(const tree of sector.windfalls??[]){
  if(visits.length>=2)break;
  const t=2*PI*rng(),r=.4+.6*tree.size;
  visit(tree.x+r*cos(t),tree.z+r*sin(t));
 }
 for(let i=0;i<6&&visits.length<3;i++)visit(...atShore(land,65+14*i,mid+36*(rng()-.5)));
 return visits;
}

export function standSongbird(a,land){
 const rig=createBipedRig(a,land);
 a.y=a.bedY+(rig.legH+.38*a.height)*(a.sizeScale??1);
 initBird(a);
}

function arrival(slot,ctx,cycle){
 const p=surveySite(slot),rng=randomSequence(p.seed^Math.imul(cycle,0x9e3779b1));
 const {homeX:x,homeZ:z}=p,bed=ctx.land.height(x,z);
 const a={...p,cycle,id:p.site+'/'+cycle,x,y:bed,z,bed,bedY:bed};
 const access=scrubAccess(ctx.ecology,gulfSector(a));
 const migrant=p.kind==='yellow-rumped-warbler';
 const presence=migrant?.68*warblerPassage(ctx.land.climate.dayOfYear):.71;
 if(bed<=ctx.seaLevel||rng()>=presence*Math.sqrt(access))return a;
 const len=migrant?.125+.026*rng():.218+.046*rng();
 Object.assign(a,{speciesId:p.kind,adult:true,lifeStage:'adult',present:true,alive:true,emerged:true,
  len,size:len,width:(migrant?.236:.205)*len,height:(migrant?.236:.214)*len,wingSpan:(migrant?1.62:1.42)*len,visibility:1,stamina:1,
  yaw:rng()*2*PI,phase:rng()*2*PI,tint:rng(),scan:2*PI*rng(),state:'watching'});
 const perch=perchSurface(ctx,p.branch);
 const perched=perch&&perch.radius>.075*len&&rng()<(migrant?.65:.42);
 if(perched){
  Object.assign(a,perch.point(.28+.37*rng()));
  // A survey locates the patch. The bird searches from its landing
  // place, which can be many body lengths from the survey point.
  a.landing={x:a.x,z:a.z};
  a.bedY=a.bed=perch.height(a.x,a.z);
  a.yaw=perch.yaw+PI*(rng()<.5);
 }
 standSongbird(a,perched?null:ctx.land);
 return a;
}

function seek(a,ctx,history){
 const eye=billLandmarks(a).eye,L=a.len*(a.sizeScale??1);
 let best=10*L,target;
 function consider(p,worth){
  const cost=hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z)/worth;
  if(cost>=best||p.y>eye.y||!visibleTarget(ctx.land,eye,p)||
     (ctx.plantSites&&ctx.plantAssets&&plantBlocks(ctx,eye,p)))return;
  best=cost;target=p;
 }
 for(const fruit of ctx.fruit)if(!fruit.eaten)consider(fruit,1.12);
 if(!history)for(const group of [ctx.sector?.grasshoppers,ctx.sector?.callSites]){
  for(const p of group??[]){
   if(!p.present||p.alive===false||p.carried||p.hidden>0||p.sheltered||p.perch||!smallPrey(p,L))continue;
   consider(p,1-.69*ctx.ripe);
  }
 }
 return target;
}

function feed(a,p,ctx){
 const {tip,radius}=billLandmarks(a);
 const fruit=ctx.fruit.includes(p),reach=fruit?p.radius:.5*dimensions(p).w;
 if(hypot(p.x-tip.x,p.y-tip.y,p.z-tip.z)>radius+reach)return;
 if(fruit){
  if(p.eaten)return;
  p.eaten=true;p.exposed=false;
  a.fruitKg=(a.fruitKg??0)+4*PI/3*790*p.radius**3;
 }else if(!catchInsect(ctx.ecology,a,p,p.foodSector??gulfSector(p),ctx.bioHours,'songbird'))return;
 a.rest=1.65;
 a.state='feeding';
 a.lastMeal=p.kind??'fruit';
}

function move(a,dt,ctx,history=false){
 const {time,land}=ctx;
 const L=a.len*(a.sizeScale??1),above=a.y-land.height(a.x,a.z);
 const elevated=above>.48*L;
 const perch=elevated&&(history?perchSurface(ctx,a.branch):stemFooting(ctx,a));
 if(a.handMemory&&ctx.stimuli)watchHandler(a,ctx.stimuli,ctx.seaLevel);
 respondToCue(a,a.attention,time);
 a.rest=max(0,(a.rest??0)-dt);
 const prey=!a.rest&&!a.releaseAlarm&&ctx.light>.09&&seek(a,ctx,history);
 const speed=power(a);
 const landing=a.branch&&a.landing;
 const dx=(landing?.x??a.homeX)-a.x,dz=(landing?.z??a.homeZ)-a.z;
 const order={heading:a.yaw,speed:0,flight:false,headYaw:.5*sin(time*2.4+a.phase)};
 a.state=a.rest?'swallowing':ctx.light<=.09?'resting':a.airborne?'landing':elevated?'perched':'watching';
 if(a.releaseAlarm){
  const r=a.releaseAlarm;
  const heading=atan2(r.z,r.x);
  Object.assign(order,{heading,speed:speed*r.speed,flight:true,vy:limit(2.2-(a.y-a.bed),1.95)*speed});
  a.state='flushing';
 }else if(prey){
  notice(a,prey.id??prey.kind,'food',prey.x,prey.y,prey.z,.94,time,.52);
  // Use the reach of the lowered bill to set the stopping distance.
  // Only the tip after the neck and stance solve can take the meal.
  const {tip}=billLandmarks(a,.78);
  const gap=hypot(prey.x-a.x,prey.z-a.z)-hypot(tip.x-a.x,tip.z-a.z);
  order.heading=atan2(prey.z-a.z,prey.x-a.x);
  const facing=cos(order.heading-a.yaw);
  order.speed=limit(7*gap,2.3*L)*max(0,facing)*speed;
  order.probing=Math.abs(gap)<.12*L&&facing>.963&&!elevated;
  order.headYaw=0;
  a.state=order.probing?'pecking':'pursuing';
 }else if(!a.rest&&ctx.light>.09){
  // Short runs interspersed with scans. A long displacement can
  // justify flight back toward cover, including after a disturbance.
  const d=hypot(dx,dz),phase=a.scan+2.63*time;
  if(d>9*L||a.airborne&&d>5*L){
   Object.assign(order,{heading:atan2(dz,dx),speed:min(2.65,d)*speed,flight:true,vy:limit(.86-above,1.24)});
   a.state='returning';
  }else if(!elevated&&sin(phase)>.36){
   order.heading=d>4*L?atan2(dz,dx):a.scan+2.9*sin(.41*phase);
   order.speed=1.78*L*speed*max(0,cos(order.heading-a.yaw));
   a.state='searching';
  }
 }
 advanceGaze(a,dt,time);
 beginBird(a);
 if(order.flight){
  order.vx=order.speed*cos(order.heading);
  order.vz=order.speed*sin(order.heading);
 }
 a.bipedRig.intent.order=order;
 finishBird(a,dt,perch?{...ctx,footingSurface:perch}:ctx);
 if(a.releaseAlarm)advanceAlarm(a,dt);
 else exert(a,a.bipedRig.motion.effort+.23*Math.abs(order.speed)/L,dt);
 if(order.probing)feed(a,prey,ctx);
}

// Advance visits in chronological order on a common clock so that
// competing visitors see the same litter. Only the interval of a
// visit and the lifetime of exposed fruit can affect this survey.
// Earlier insect catches already belong to the regional prey history.
function replay(jobs,ctx){
 const local={...ctx,stimuli:null,physics:null,fruit:[]};
 const hz=24;
 const steps=Math.ceil(max(...jobs.map(j=>j.start))*hz);
 for(let i=steps;i>0;i--){
  const age=i/hz,next=(i-1)/hz;
  local.time=ctx.time-next;
  local.bioHours=ctx.bioHours-next*ecologyHoursPerSecond;
  local.fruit=ctx.fruit.filter(q=>q.fell<=local.bioHours&&!q.eaten);
  for(const {a,start,end} of jobs){
   // Clip only the two partial steps. A full tick has a fixed
   // duration so rounding cannot insert an extra physics substep.
   const dt=min(1/hz,start-next,age-end,start-end);
   if(dt<=1e-9)continue;
   const {x,y,z}=a;
   move(a,dt,local,true);
   checkReturnStep(a,x,y,z,ctx.land,ctx.seaLevel,local.time);
  }
 }
}

export function stepSongbirds(residents,dt,field,visitors=[]){
 const c=field.land.climate;
 const light=solarGeometry(c,field.weather).globalWm2/820;
 const ctx={...field,fruit:[],light,ripe:scrubFruit(c.dayOfYear)};
 let earliest=ctx.bioHours;
 for(const plot of ctx.sector?.windfalls??[]){
  const fruit=exposeFruit(plot,ctx);
  if(fruit){
   ctx.fruit.push(fruit);
   earliest=min(earliest,fruit.fell);
  }
 }
 const jobs=[],live=[];
 for(const sites of [residents,visitors])for(let i=0;i<sites.length;i++){
  const a=sites[i];
  if(a.carried)continue;
  if(a.handMemory?.until<=ctx.time)delete a.handMemory;
  const visit=ctx.bioHours/a.interval+a.offset,cycle=floor(visit);
  const duration=a.interval/ecologyHoursPerSecond;
  if(cycle!==a.cycle&&!a.releaseAlarm&&!a.handMemory&&!a.confined){
   if(a.transferred){sites.splice(i--,1);continue;}
   // A berry can have fallen before the present visitor arrived. The
   // previous visitor can have eaten it, even in an unseen sector.
   const first=max(a.cycle??-Infinity,floor(earliest/a.interval+a.offset));
   for(let k=first;k<cycle;k++){
    const end=(visit-k-1)*duration;
    const start=k===a.cycle?min(end+duration,a.elapsedVisit??0):end+duration;
    if(!(start>end))continue;
    const earlier=k===a.cycle?a:arrival(a,ctx,k);
    if(earlier.present&&earlier.alive!==false)jobs.push({a:earlier,start,end});
   }
   const current=sites[i]=arrival(a,ctx,cycle);
   if(current.present)jobs.push({a:current,start:(visit-cycle)*duration,end:0});
   continue;
  }
  if(!a.present||a.alive===false)continue;
  if(a.elapsedVisit!=null){
   jobs.push({a,start:min(duration,a.elapsedVisit),end:0});
   delete a.elapsedVisit;
  }
  if(dt>0)live.push(a);
 }
 if(jobs.length)replay(jobs,ctx);
 for(const a of live)move(a,dt,ctx);
}
export {stepSongbirds as stepMockingbirds};
