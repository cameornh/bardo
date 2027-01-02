import {buildSlot} from './animal-earthwork.js';
import {gulfTideState} from './coastal-climate.js';
import {tideAt} from './swale-surface.js';
import {randomSequence} from './family.js';
import {ecologyHoursPerSecond as clock} from './coastal-origins.js';
import {localStock,reserve} from './coastal-food.js';
import {bankStem} from './bank-grazing.js';
import {stemIntact,marshCover} from './coastal-periwinkles.js';
import {takeBankLitter} from './bank-litter.js';
import {nightActivity} from './wrack-hunt.js';
import {shoreSector,surveySite} from './wildlife-presence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {stepHuntingVisits} from './flight-hunter.js';
import {advanceAlarm,exert,power} from './wildlife-defence.js';
import {notice} from './animal-attention.js';
import {stepStride} from './ground-stride.js';
import {consolidate,pocketBed,pocketCover,pocketRates,rimHeight} from './sediment-pocket.js';
import {bean,burrower,bankFrame,bankPose,bankShape} from './bank-form.js';
import {drawWrackWalkers} from './wrack-edge.js';

const {min,max,abs,hypot,cos,sin,atan2,PI}=Math;
const sat=x=>max(0,min(1,x)),still={x:0,z:0};
const stock=(eco,key)=>max(0,localStock(eco,'detritusPool',key)-reserve('detritusPool'));

// A fixed survey of the intertidal band. A tide changes access and
// exposure within it, never the location of a survey or of an opening.
export function bankSites(sim,land,key,start,end,at,rng){
 const coffeeSnails=[],marshIsopods=[],bankPockets=[],cache=new Map(),used=new Set();
 function add(list,kind,x,z,forage){
  const snail=kind===bean;
  list.push(surveySite({site:key+'/'+kind+'/'+list.length,kind,homeX:x,homeZ:z,forage,
   commonName:snail?'Coffee bean snail':'Saltmarsh isopod',scientific:snail?'Melampus bidentatus':'Cyathura polita',
   interval:.62+.41*rng(),offset:rng(),seed:rng()*4294967296>>>0}));
 }
 for(let i=0;i<20;i++){
  const [x,z]=at(land,220+44*rng(),start+1+(end-start-2)*(i+rng())/20);
  const bed=land.height(x,z);
  if(bed<-.27||bed>.44)continue;
  if(coffeeSnails.length<5&&bed>-.08&&rng()<.68){
   const stem=bankStem(sim,land,cache,x,z,.83);
   if(stem&&!used.has(stem.id)){
    used.add(stem.id);
    add(coffeeSnails,bean,stem.x,stem.z,{key,stem});
   }
  }
  if(marshIsopods.length<5&&bed<.23&&rng()<.51){
   const yaw=rng()*2*PI;
   add(marshIsopods,burrower,x,z,{key,yaw});
   const site=marshIsopods.at(-1);
   const p=pocketBed({len:.014+.006*rng(),sizeScale:1,x,z,bedY:bed,yaw});
   p.site=site.site;
   bankPockets.push(p);
  }
 }
 return {coffeeSnails,marshIsopods,bankPockets};
}

// Moisture and organic content stand in for a cohesive surface layer.
// Slopes, recently deposited clean sand and saline extremes reduce it.
export function bankFit(e){
 return sat((e.moisture-.45)*2.5)*sat((e.organicMatter-.12)*2.7)*sat((e.salinity-.055)*5)*
  sat((1-e.salinity)*3.3)*sat(1-2.4*e.slope)*sat(1-(e.burial??0)/.062);
}

function supply(eco,key,fit){
 const food=stock(eco,key),cover=marshCover(eco,key);
 return fit*sat(cover/.45)*food/(food+.22);
}

// The same rank and body length also determine past repair opportunities.
function encounter(site,cycle){
 const rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1));
 return {rng,rank:rng(),length:site.kind===bean?.011+.005*rng():.012+.008*rng(),search:2*PI*randomSequence(site.seed^Math.imul(cycle+1,0xc2b2ae35))()};
}

// Reconstruct relative tide at the bank with the current surge held
// fixed. Share one harmonic sample per simulated second across all sites.
function priorLevel(ctx){
 const now=ctx.ecology.liveCalendar?0:ctx.ecology.ecoHours;
 const delta=[0],height=t=>gulfTideState(ctx.land.climate,now-t*clock).tideHeightM;
 const start=height(0);
 const at=t=>delta[t]??=height(t)-start;
 return age=>{
  if(!(age>0)||ctx.ecology.tide?.tideHeightM==null)return ctx.seaLevel;
  const i=Math.floor(age);
  return ctx.seaLevel+at(i)+(age-i)*(at(i+1)-at(i));
 };
}

function arrival(site,ctx,cycle,age){
 const {homeX:x,homeZ:z,forage}=site,{key,stem}=forage;
 const {rng,rank,length:L,search}=encounter(site,cycle);
 const bed=ctx.land.height(x,z),snail=site.kind===bean;
 const a={...site,cycle,id:site.site+'/'+cycle,x,y:bed,z,bed,rank,search};
 const fit=bankFit(ctx.land.environment(x,z,bed));
 if(a.rank>=supply(ctx.ecology,key,fit)||snail&&!stemIntact(stem,ctx.marshStand))return a;
 const yaw=snail?2*PI*rng():forage.yaw;
 // A visit begins on the bank, in reach of a short trip to cover.
 const d=snail?stem.radius+L*(.4+.86*rng()):L*.1;
 a.x=x-d*cos(yaw);a.z=z-d*sin(yaw);
 a.bed=a.bedY=ctx.land.height(a.x,a.z);
 Object.assign(a,{size:L,sizeScale:1,width:(snail?.46:.14)*L,height:(snail?.56:.16)*L,yaw,phase:rng()*2*PI,
  densityKgM3:snail?1410:1105,bodyMaterial:snail?'shell-calc':'crab-chitin',
  pigment:rng(),stamina:1,present:true,alive:true,emerged:true,adult:true,visibility:1,foodSector:key,pace:(snail?.36:1.54)*L});
 const frame=bankFrame(a);
 a.y=a.bed+frame.base;
 a.state='searching';
 stepStride(a,0,ctx,null,frame);
 advance(a,age/clock,ctx,true);
 return a;
}

function stemOrder(a,ctx,L,level){
 const axis=a.forage.stem,bed=ctx.land.height(axis.x,axis.z);
 if(!stemIntact(axis,ctx.marshStand)||!marshCover(ctx.ecology,a.foodSector))return;
 const t=sat((a.y-bed)/axis.height);
 const x=axis.x+axis.dx*t,z=axis.z+axis.dz*t;
 const dx=x-a.x,dz=z-a.z,r=hypot(dx,dz)-axis.radius;
 if(abs(r)>5*L)return;
 const flood=level>bed-.18*L;
 const target=min(bed+axis.height-.5*L,level+.65*L);
 if(flood||a.y-a.bed>.31*L){
  notice(a,axis.id,'shelter',x,target,z,.66,ctx.time,.5);
  const drive=max(-a.pace,min(a.pace,(target-a.y)*4));
  return {heading:atan2(dz,dx),speed:min(a.pace,6*(r-.28*L)),climb:{axis,bed,speed:drive*power(a)}};
 }
 // A short circuit about the root, contracting under daylight cover.
 const range=L*(.56+.92*nightActivity(ctx.land.climate.solarHour));
 return {heading:atan2(dz,dx)+1.57-1.3*Math.atan((r-range)/L),speed:a.pace*.61};
}

function excursion(L,depth,flow,phase){
 const water=sat(depth/(.85*L)),calm=sat(1-hypot(flow.x,flow.z)/.126);
 return water*calm*L*(.81+.64*sin(phase));
}
function pocketOrder(a,p,ctx,L,level,flow){
 if(!p||hypot(p.x-a.x,p.z-a.z)>5*L)return;
 // Emerging sediment or stronger shear shortens the feeding excursion.
 const reach=excursion(L,level-p.bed,flow,a.search);
 const x=p.x+reach*cos(p.yaw),z=p.z+reach*sin(p.yaw);
 const dx=x-a.x,dz=z-a.z,d=hypot(dx,dz);
 const reverse=dx*cos(a.yaw)+dz*sin(a.yaw)<0;
 const heading=d<.054*L?p.yaw:atan2(dz,dx)+(reverse?PI:0);
 notice(a,p.site,reach<.32*L?'shelter':'food',x,p.bed,z,.55,ctx.time,.48);
 return {heading,speed:d<.054*L?0:min(a.pace,5*d)*(reverse?-1:1)};
}

function advance(a,seconds,field,history){
 if(!(seconds>0))return;
 const ctx={...field},steps=Math.ceil(seconds*24),dt=seconds/steps;
 if(history){ctx.stimuli=null;ctx.physics=null;ctx.exchange=null;}
 const snail=a.kind===bean,frame=bankFrame(a),L=frame.length;
 const p=ctx.bankPockets?.find(q=>q.site===a.site);
 const frontal=frame.frontalArea,factor=tideAt({land:ctx.land,seaLevel:1},a.x,a.z);
 if(p)ctx.footingSurface={height:(x,z)=>ctx.land.height(x,z)+rimHeight(p,x,z,history?null:ctx.rec)};
 for(let i=1;i<=steps;i++){
  ctx.time=field.time-(steps-i)*dt;
  const level=ctx.seaLevel=factor*(history?ctx.prior(seconds-i*dt):field.seaLevel);
  a.search=(a.search+.93*dt)%(2*PI);
  a.foodSector=shoreSector(ctx.land,a);
  if(a.releaseAlarm)advanceAlarm(a,dt);
  else if(a.stamina<1)exert(a,0,dt);
  const flow=field.flow??ctx.sea?.flow?.(a.x,a.z)??still;
  const cover=pocketCover(p,a,history?null:ctx.rec);
  // A rim reduces the area exposed to current. Neighbouring animals
  // still experience the same water velocity in the shared fluid cell.
  frame.frontalArea=frontal*(1-cover);
  ctx.flow=flow;
  const alarm=a.releaseAlarm;
  const order=alarm?{heading:atan2(alarm.z,alarm.x),speed:a.pace*1.43,escaping:true}:
   (snail?stemOrder(a,ctx,L,level):pocketOrder(a,p,ctx,L,level,flow))??
    {heading:a.yaw+.42*sin(a.phase+ctx.time),speed:.45*a.pace};
  order.speed*=power(a);
  const {x,y,z}=a;
  stepStride(a,dt,ctx,order,frame);
  if(history||a.confined)checkReturnStep(a,x,y,z,ctx.land,level,ctx.time);
  a.bedY=ctx.land.height(a.x,a.z);
  const [u,v,w]=bankPose(a).jaw,ground=ctx.land.height(u,w);
  const contact=!alarm&&!a.stride.onAxis&&a.stride.contacts>0&&abs(v-ground)<.084*L&&(!snail||level<=ground);
  const mouth=contact&&a.foodSector.startsWith('bay:')&&bankFit(ctx.land.environment(u,w,ground));
  const ate=mouth&&(history?stock(ctx.ecology,a.foodSector)>0:
   takeBankLitter(ctx.ecology,a.foodSector,snail?'bankRasp':'bankShred',ctx.land.climate.solarHour,level,dt*clock*mouth)>0);
  a.feeding=ate?'detritusPool':null;
  a.state=alarm?'evading':a.stride.onAxis?(a.vy<-.0001?'descending':a.vy>.0001?'climbing':'sheltering'):
   cover>.35?'sheltering':ate?'feeding':'searching';
 }
}

// Reconstruct up to six erosion time constants (older contributions
// below 0.25%). Replay occupation and reach at two samples per second.
// Offscreen the body is approximated at the intended foraging distance,
// with current sediment quality and flow. Live repair requires real feet.
function priorPocket(p,site,ctx,seconds,work,cover,flow,factor){
 const erosion=pocketRates(cover,still,0);
 const history=min(seconds,6/erosion.rate);
 const n=Math.ceil(history*2),dt=history/n;
 if(seconds>history)p.bound=0;
 let visit,cycle;
 const current=(ctx.bioHours??0)/site.interval+site.offset;
 for(let i=n;i>0;i--){
  const age=(i-.5)*dt,at=current-age*clock/site.interval;
  if(cycle!==Math.floor(at)){
   cycle=Math.floor(at);
   visit=encounter(site,cycle);
  }
  const depth=ctx.prior(age)*factor-p.bed;
  const phase=visit.search+.93*(at-cycle)*site.interval/clock;
  const near=excursion(visit.length,depth,flow,phase)<.32*p.length;
  // A recorded vacancy (including a transferred visitor's old slot)
  // overrides the predicted occupancy of that visit, even on a long trip.
  const occupied=site.cycle===cycle?site.present&&site.alive&&!site.releaseAlarm:visit.rank<work;
  const tending=near&&occupied&&!site.transferred&&!site.carried;
  consolidate(p,pocketRates(cover,depth>0?flow:still,tending?work:0),dt);
 }
}

export function stepBank(rec,dt,ctx,away=0){
 const {coffeeSnails,marshIsopods,bankPockets}=rec;
 const field={...ctx,bankPockets,rec};
 let levels;
 field.prior=age=>(levels??=priorLevel(ctx))(age);
 for(const p of bankPockets??[]){
  const site=marshIsopods?.find(a=>a.site===p.site&&!a.transferred);
  const bed=ctx.land.height(p.x,p.z),disturbed=abs(bed-p.bed)>p.width;
  p.bed=bed;
  const key=shoreSector(ctx.land,p),cover=marshCover(ctx.ecology,key);
  const work=supply(ctx.ecology,key,bankFit(ctx.land.environment(p.x,p.z,bed)));
  const flow=ctx.flow??ctx.sea?.flow?.(p.x,p.z)??still;
  const factor=tideAt({land:ctx.land,seaLevel:1},p.x,p.z);
  // Fresh deposition or excavation removes the old entrance. Never
  // replay previous repair on a new surface discovered on return.
  if(disturbed){
   p.bound=0;
   p.established=true;
  }else if(!p.established||away>0){
   if(site)priorPocket(p,site,field,p.established?away:Infinity,work,cover,flow,factor);
   else consolidate(p,pocketRates(cover,ctx.seaLevel*factor>bed?flow:still,0),away);
   p.established=true;
  }
  if(dt>0){
   const tending=site?.present&&site.alive&&!site.carried&&!site.releaseAlarm&&site.stride.contacts&&
    hypot(site.x-p.x,site.z-p.z)<.32*p.length&&abs(site.y-bed)<.24*p.length;
   consolidate(p,pocketRates(cover,ctx.seaLevel*factor>bed?flow:still,tending?work:0),dt);
   if(tending)buildSlot(rec,p,ctx.land,dt);
  }
 }
 for(const sites of [coffeeSnails,marshIsopods])if(sites?.length)
  stepHuntingVisits(sites,dt,field,arrival,advance,clock);
}

export function drawBank(...args){
 drawWrackWalkers(bankShape,...args);
}
