import {FAUNA_SECTOR_M} from './coastal-food.js';
import {meadowSite,reefGround} from './submerged-cover.js';
import {surveySite,shoreSector} from './wildlife-presence.js';
import {randomSequence} from './family.js';
import {barLane,sweptWater,sweptExposure} from './gulf-menhaden.js';
import {shoalIntent} from './striped-mullet.js';
import {swimNearBed} from './bottom-swimming.js';
import {fishHead} from './fish-form.js';
import {advanceGaze,notice} from './animal-attention.js';
import {advanceAlarm,power} from './wildlife-defence.js';
import {meadowFood,grazeMeadow} from './bottom-forage.js';
import {levelAt} from './swale-surface.js';

const {hypot,cos,sin,atan2,min,max,PI}=Math;
const sat=x=>max(0,min(1,x));
const sardine={kind:'scaled-sardine',commonName:'Scaled sardine',scientific:'Harengula jaguana'};
const redhead={kind:'redhead',commonName:'Redhead duck',scientific:'Aythya americana'};

// The runner survey partitions an area of bottom among five grasses.
// Use that same partition for accessible roots at the bill.
export function shoalCover(land,x,z,h){
 const p=meadowSite(land,x,z,h);
 if(!p.cover)return 0;
 return p.cover*p.shoal/(p.shoal+p.turtle+p.manatee+(p.widgeon??0)+(p.star??0));
}

function group(spec,key,point,n,interval,random,habitat){
 const offset=random(),seed=random()*4294967296>>>0;
 return Array.from({length:n},(_,i)=>surveySite({...spec,homeX:point.x,homeZ:point.z,
  site:key+'/'+spec.kind+'/'+i,offset,interval,seed,forage:{key,i,...habitat}}));
}

export function meadowSites(key,flats,land,atShore,random,basins){
 const bay=key.startsWith('bay:'),start=FAUNA_SECTOR_M*Number(key.split(':')[1]);
 let station,roots,best=0,score=0;
 // Small survey of shelter, independent of the rendered stone and blade counts.
 for(let j=0;j<16;j++){
  let p;
  if(bay)p=flats[Math.floor(random()*flats.length)];
  else{
   const d=-8-47*random(),[x,z]=atShore(land,d,start+4+(FAUNA_SECTOR_M-8)*random());
   const bed=land.height(x,z);
   if(bed>-.35||bed<-3)continue;
   const reef=reefGround(x+land.x,z+land.z,d,-bed)&&land.slope(x,z,bed)<=.38;
   p={x,z,bed,patch:meadowSite(land,x,z,bed).cover,reef};
  }
  if(!p)continue;
  const rank=random()*(.12+p.patch+(p.reef?.91:0));
  if(rank>best){station=p;best=rank;}
  if(bay&&p.bed<-.32&&p.bed>-1.42){
   const r=shoalCover(land,p.x,p.z,p.bed);
   if(r>score){score=r;roots=p;}
  }
 }
 const sardines=station?group(sardine,key,station,9,.94+.49*random(),random,
  {patch:station.patch,reef:!!station.reef}):[];
 const redheads=roots?group(redhead,key,roots,5,6.4+1.4*random(),random,
  {shoal:score,pools:basins().map(({x,z})=>({x,z}))}):[];
 return {sardines,redheads};
}

// Cohorts arrive together. Blade cover is useful at small body lengths,
// larger swimmers gain more free space in the relief of a reef.
export function shelter(a,eco,len){
 const {patch,key,reef}=a.forage;
 const grass=patch*sat((eco.canopyAt(key,a.bed??a.y)-.15)/.6);
 const large=sat((len-.062)/.091);
 return sat(.09+grass*(1-.6*large)+(reef?.36+.52*large:0));
}

export function admitSchool(a,ctx,rank,yaw,rng,draw){
 const {i,key}=a.forage,cohort=.055+.116*rng(),n=5+Math.floor(5*rng());
 const cover=shelter(a,ctx.ecology,cohort);
 if(i>=n||rank>=cover*meadowFood(ctx.ecology,key,'sieving'))return;
 const len=cohort*(.92+.16*draw()),adult=len>=.116;
 const theta=yaw+i*2.4,sep=1.48*Math.sqrt(i)*cohort;
 a.x+=sep*cos(theta);a.z+=sep*sin(theta);
 const bed=ctx.land.height(a.x,a.z),surface=ctx.seaLevel;
 if(shoreSector(ctx.land,a)!==key||surface-bed<1.6*len)return;
 Object.assign(a,{bed,surface,foodSector:key,speciesId:a.kind,presence:1,present:true,bodyMaterial:'fish-scale',
  alive:true,emerged:true,visibility:1,stamina:1,schoolSize:n,route:2*PI*rng(),phase:2*PI*draw(),
  yaw,vx:0,vy:0,vz:0,pitch:0,gape:0,searchSeed:draw()*4294967296>>>0,
  encounter:-Math.log1p(-draw()),size:len/2,sizeScale:1,adult,lifeStage:adult?'adult':'juvenile',
  y:min(surface-.61*len,bed+.26+len*draw()),state:'schooling'});
 return a;
}

// A sardine pursues individual plankters. Model the unresolved prey
// as a Poisson field with at most one encounter per 45 mL searched.
// Store the unused search distance in expected encounters across saves.
// The forward search cone is wider than the jaw. A sighting can miss.
function hunt(a,dt,ctx,supply){
 if(!supply){a.pursuit=0;return;}
 const head=fishHead(a);
 if(!(a.pursuit>0)){
  const search=sweptWater(a,ctx,dt,{lip:head.lip,radius:.36*a.size},1);
  a.encounter-=supply*search/.000045;
  if(a.encounter<=0){
   const draw=randomSequence(a.searchSeed);
   a.encounter=-Math.log1p(-draw());
   a.searchSeed=draw()*4294967296>>>0;
   a.pursuit=.13+.11*draw();
  }
 }
 if(a.pursuit>0){
  const {lip}=head;
  notice(a,a.foodSector,'food',lip.x,lip.y,lip.z,.81,ctx.time,.19);
  a.pursuit-=dt;
 }
}

const pace=.076;
const lane=(a,lag)=>barLane(a,lag,pace,2.12,.78);
export function swimSardine(a,dt,ctx,history,school,day){
 a.route+=pace*dt;
 const alarm=a.releaseAlarm,aim=shoalIntent(a,school,lane);
 if(alarm){a.escapeX=alarm.x;a.escapeZ=alarm.z;}
 const supply=alarm?0:meadowFood(ctx.ecology,a.foodSector,'sieving');
 const refuge=shelter(a,ctx.ecology,2*a.size);
 const height=(.36+max(0,a.surface-a.bed-.48)*.81*(1-refuge)+.07*cos(a.phase))*(alarm?.6:1);
 hunt(a,dt,ctx,supply);
 const striking=a.pursuit>0;
 a.gape+=(Number(striking)-a.gape)*-Math.expm1(-dt*(striking?26:19));
 if(!alarm&&!striking)notice(a,a.foodSector,'shoal',aim.x,min(a.surface-a.size,a.bed+height),aim.z,.48,ctx.time,.48);
 advanceGaze(a,dt,ctx.time);
 swimNearBed(a,dt,ctx,!!alarm,aim,null,{trackBed:true,depth:height/(2*a.size),drive:striking?.92:.68,pitch:0});
 if(alarm)advanceAlarm(a,dt);
 a.state=a.y-.28*a.size>=a.surface?'stranded':alarm?'evading':'schooling';
 if(!supply||a.gape<.05)return;
 const head=fishHead(a),exposure=sweptExposure(a,ctx,dt,head);
 if(!(exposure>0))return;
 a.state='striking';
 if(!history)a.intake=(a.intake??0)+grazeMeadow(ctx.ecology,shoreSector(ctx.land,head.lip),'sieving',day,exposure);
}

const saltAt=(land,p,h)=>land.environment?.(p.x,p.z,h)?.salinity??1;
function drinkable(ctx,p){
 const bed=ctx.land.height(p.x,p.z);
 return levelAt(ctx,p.x,p.z)-bed>.09&&saltAt(ctx.land,p,bed)<.22;
}

// Salt burden is dimensionless. The chemical reservoir is the surrounding
// water. Only immersed bills can take in or dilute a load. A drying hole
// or storm surge can interrupt the trip before the duck is rehydrated.
export function saltBalance(a,dt,ctx,tip){
 if(a.bipedRig.neckPitch>.54&&tip.y<levelAt(ctx,tip.x,tip.z)){
  const h=ctx.land.height(tip.x,tip.z);
  if(h<=tip.y+.01){
   const salt=saltAt(ctx.land,tip,h);
   if(salt<.22)a.saltLoad=max(0,a.saltLoad-dt*(.22-salt)*4);
   else if(a.diving)a.saltLoad=sat(a.saltLoad+dt*(salt-.22)*.086);
  }
 }
 if(a.pool&&(a.saltLoad<.08||!drinkable(ctx,a.pool)))delete a.pool;
 if(!a.pool&&a.saltLoad>=.83){
  const pool=a.forage.pools.find(p=>drinkable(ctx,p));
  if(pool)a.pool=pool;
 }
}

export function commute(a,ctx,order,dx,dz,d){
 const L=a.len*a.sizeScale;
 order.heading=atan2(dz,dx);order.headYaw=0;
 const goal=a.pool??{x:a.patchX,z:a.patchZ};
 const level=levelAt(ctx,goal.x,goal.z);
 notice(a,a.pool?'fresh water':'shoal grass','food',goal.x,level,goal.z,.79,ctx.time,.4);
 if(d<2*L&&a.y-level<L){
  order.speed=min(d,.32*L);order.probing=!!a.pool;
  a.state='drinking';
  return;
 }
 const look=min(1,14/d),hill=ctx.land.height(a.x+look*dx,a.z+look*dz);
 const clearance=max(hill,a.bed,level)+4*L;
 const speed=power(a)*min(d*1.2,L*19);
 order.flight=true;order.speed=speed;
 order.vy=max(-2.4,min(2.4,1.75*(min(clearance,level+.29*d)-a.y)));
 order.vx=speed*cos(order.heading);order.vz=speed*sin(order.heading);
 a.state=a.pool?'seeking fresh water':'returning';
}
