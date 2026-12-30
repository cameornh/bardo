import {randomSequence} from './family.js';
import {REED_TILE} from './wetland.js';
import {plantScreen,plantBlocks} from './plant-sight.js';
import {stemAxis} from './scrub-perch.js';
import {gulfSector} from './wildlife-presence.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {reserve,localStock} from './coastal-food.js';
import {pondDuration,emergingFrog} from './swale-emergence.js';
import {levelAt,surfaceHabitat} from './swale-surface.js';
import {advanceGaze,notice} from './animal-attention.js';
import {advanceAlarm} from './wildlife-defence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {captureFlier,quarry,stepHuntingVisits} from './flight-hunter.js';
import {frogLength,frogFrame,stepFrogBody,settleGrip} from './treefrog-body.js';

const {min,max,sin,hypot,PI}=Math;
const sat=x=>max(0,min(1,x));
const kind='green-treefrog',tile=x=>Math.floor(x/REED_TILE);

// Sample the same banks used by emerging midges. The plot remembers
// a search area, never a living stem or a particular individual prey.
export function treefrogSites(margins,basins,key,rng){
 const sites=[];
 for(const [i,{x,z}] of margins.entries()){
  const ponds=basins.map(p=>({x:p.x,z:p.z})).filter(p=>hypot(p.x-x,p.z-z)<24);
  if(!ponds.length)continue;
  for(let side=0;side<2;side++)sites.push({kind,commonName:'Green treefrog',scientific:'Hyla cinerea',
   seed:rng()*4294967296>>>0,site:key+'/'+kind+'/'+i+'/'+side,offset:rng(),interval:1.6+1.5*rng(),
   homeX:x,homeZ:z,present:false,forage:{ponds,side}});
 }
 return sites;
}

function pondFit(ctx,site){
 let best=0;
 for(const {x,z} of site.forage.ponds){
  const bed=ctx.land.height(x,z),salt=ctx.land.environment(x,z,bed).salinity;
  best=max(best,surfaceHabitat(bed,levelAt(ctx,x,z),salt)*sat((.23-salt)/.08));
 }
 return best;
}

// Tall basal axes offer purchase for the pads even if their roots are
// underwater. Compare usable length and distance, including tile seams.
function supportNear(ctx,x,z,reach,L,side){
 if(!ctx.plantAssets)return;
 let best=0,grip;
 const at=ctx.plantSites??((i,j)=>ctx.land.crowns(i,j,ctx.plantAssets));
 for(let i=tile(x-reach);i<=tile(x+reach);i++)for(let j=tile(z-reach);j<=tile(z+reach);j++){
  const key=i+','+j;
  const roots=ctx.tiles.get(key)??at(i,j,ctx.land);
  ctx.tiles.set(key,roots);
  for(const p of roots){
   if(hypot(p.x-x,p.z-z)>reach+.6)continue;
   const asset=ctx.plantAssets[p.variant];
   if(!asset)continue;
   const shape=plantScreen(asset);
   for(const s of shape.parts){
    const line=s.segments[0];
    if(!line||line.r*p.size*1.14<.05*L||line.b.y-line.a.y<.2/p.size)continue;
    const ref={id:p.id,part:s.id,x:p.x,y:p.y,z:p.z,yaw:p.yaw,size:p.size,variant:p.variant,
     placed:!!ctx.placedPlants?.some(q=>q.id===p.id)};
    const axis=stemAxis(ctx,ref);
    if(!axis||axis.radius<.05*L)continue;
    const {a,b}=axis;
    const height=b.y-max(a.y,levelAt(ctx,a.x,a.z));
    if(height<3*L||b.y-a.y<2*hypot(b.x-a.x,b.z-a.z))continue;
    if(side!=null&&(a.x-x)*(side?1:-1)<0)continue;
    const d=hypot(a.x-x,a.z-z);
    const score=sat(1-d/reach)*min(1,height/(12*L))*min(1,axis.radius/(.18*L));
    if(score>best){best=score;grip=ref;}
   }
  }
 }
 return grip;
}

function arrival(site,ctx,cycle,age){
 const {homeX:x,homeZ:z}=site,eco=ctx.ecology,key=gulfSector({x,z});
 const rand=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1));
 const a={...site,cycle,id:site.site+'/'+cycle,x,y:ctx.land.height(x,z),z,foodSector:key};
 const food=max(0,localStock(eco,'sandGnats',key)-reserve('sandGnats'))+
  max(0,localStock(eco,'kelpFlies',key)-reserve('kelpFlies'));
 const rank=rand(),day=ctx.land.climate.dayOfYear;
 const juvenile=rand()<.31;
 if(juvenile&&!emergingFrog(day,pondDuration(eco,0),52+23*rand()))return a;
 if(rank>=food/(food+.21)*pondFit(ctx,site))return a;
 const L=juvenile?.018+.009*rand():.034+.022*rand();
 const grip=supportNear(ctx,x,z,3.4,L,site.forage.side);
 if(!grip)return a;
 const stem=stemAxis(ctx,grip);
 const lo=max(stem.a.y,levelAt(ctx,stem.a.x,stem.a.z))+.8*L;
 const y=lo+(.22+.64*rand())*(stem.b.y-lo-.8*L);
 const phase=2*PI*rand(),yaw=2*PI*rand();
 Object.assign(a,{adult:!juvenile,lifeStage:juvenile?'froglet':'adult',speciesId:kind,present:true,
  alive:true,emerged:true,visibility:1,phase,len:L,size:L,width:.39*L,height:.34*L,densityKgM3:934,
  vx:0,vy:0,vz:0,stamina:1,pace:9*L,tint:rand(),stripe:rand(),state:'perched',
  frog:{feet:[null,null,null,null],phase:0,spin:0,turn:0,nod:0,push:0,recover:0,stretch:0,grip,perched:true}});
 settleGrip(a,stem,y,yaw);
 a.bed=ctx.land.height(a.x,a.z);
 stepFrogBody(a,0,ctx,stem,{dx:0,dz:0,drive:0,loft:0});
 advance(a,age/ecologyHoursPerSecond,ctx,true);
 return a;
}

function target(a,ctx,taken){
 const {mouth,L}=frogFrame(a);
 return quarry(a,ctx,taken,(_,p)=>p.len*(p.sizeScale??1)<=.34*L&&
  !(ctx.plantSites&&ctx.plantAssets&&plantBlocks(ctx,mouth,p)),mouth.toArray(),9*L);
}

// A short protrusible tongue follows the articulated snout. Never
// remove a target merely because it came within detection range.
export function tongueContact(a,p){
 const {mouth,head,L}=frogFrame(a);
 const delta=mouth.clone().sub(p).negate(),along=delta.dot(head.dir);
 const r=.067*L+.31*p.len*(p.sizeScale??1);
 return along>=-r&&along<=.48*L+r&&delta.addScaledVector(head.dir,-max(0,min(.48*L,along))).length()<=r;
}

function advance(a,seconds,ctx,history){
 const b=a.frog,L=frogLength(a),c=ctx.land.climate;
 const dark=sat(.22-3*sin(PI*((c.solarHour??12)-6)/12));
 const activity=dark*sat(((c.airTemperature??25)-12)/9);
 if(!(seconds>0))return;
 const n=max(1,Math.ceil(120*seconds-1e-9)),dt=seconds/n;
 const taken=history?new Set():null;
 let stem=stemAxis(ctx,b.grip);
 if(!stem)b.grip=null;
 let prey;
 for(let i=0;i<n;i++){
  const t=ctx.time-seconds+(i+1)*dt,alarm=a.releaseAlarm;
  if(i%8===0){
   prey=!alarm&&activity>0&&!(a.digestUntil>t)?target(a,ctx,taken):null;
   if(!b.perched&&!alarm&&t>=(b.searchAt??-Infinity)){
    b.searchAt=t+.24;
    b.grip=supportNear(ctx,a.x,a.z,.48,L)??null;
    stem=stemAxis(ctx,b.grip);
   }
  }
  const desired=prey??stem?.b;
  const dx=alarm?.x??((desired?.x??a.homeX)-a.x),dz=alarm?.z??((desired?.z??a.homeZ)-a.z);
  if(!alarm){
   if(prey)notice(a,prey.id,'food',prey.x,prey.y,prey.z,.98,t,.35);
   else if(b.perched)notice(a,'bank','shelter',a.homeX,a.y+.17+.2*sin(t*1.3+a.phase),a.homeZ,.34,t,.3);
   else notice(a,'cover','shelter',a.x+dx,stem?.b.y??a.y,a.z+dz,.55,t,.45);
  }
  advanceGaze(a,dt,t);
  const range=hypot(dx,dz);
  let drive=0,loft=.68;
  if(alarm)drive=1;
  else if(prey){
   const rise=prey.y-a.y;
   loft=min(.92,max(.21,.61+.46*rise/max(range,L)));
   drive=range>.8*L?min(1,.25+1.7*range):0;
  }else if(!b.perched&&range>.53*L){
   drive=b.swimming?.97:min(.82,.23+1.34*range);
  }else if(b.perched&&activity>.35&&sin(a.phase+.68*t)>.988){
   drive=.57*activity;
  }
  const {x,y,z}=a;
  // Adjacent substeps share the exact bed sample at their common
  // endpoint. Always re-read it after contact with a barrier or a new tick.
  const effort=stepFrogBody(a,dt,ctx,stem,{dx,dz,drive,loft},i?a.bed:undefined);
  if(history||a.confined){
   const endX=a.x,endZ=a.z;
   checkReturnStep(a,x,y,z,ctx.land,levelAt(ctx,x,z),t);
   if(a.x!==endX||a.z!==endZ)a.bed=ctx.land.height(a.x,a.z);
  }
  if(alarm)advanceAlarm(a,dt,effort);
  a.state=alarm?'escaping':prey?'hunting':b.perched?'perched':b.swimming?'swimming':a.airborne?'leaping':'crouching';
  if(prey&&tongueContact(a,prey)&&captureFlier(a,prey,ctx,history,'treefrogs')){
   a.digestUntil=t+1.5;a.state='feeding';taken?.add(prey);prey=null;
  }
 }
}

export function stepTreefrogs(sites,dt,field){
 // Multiple searches during replay share this instant's canopy only.
 stepHuntingVisits(sites,dt,{...field,tiles:new Map()},arrival,advance,ecologyHoursPerSecond);
}
