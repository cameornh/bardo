import {randomSequence} from './family.js';
import {REED_TILE} from './wetland.js';
import {nectarGuilds,poreFlowers,mothHosts} from './coastal-phenology.js';
import {visibleTarget} from './animal-attention.js';
import {duneFlowers,flowerPatch,mixPollen} from './dune-flight.js';
import {flowerPoint,leafPoint} from './plant-sight.js';
import {pollenVisit,nectarDose} from './coastal-dunes.js';
import {localStock,reserve} from './coastal-food.js';
import {gulfSector} from './wildlife-presence.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {levelAt} from './swale-surface.js';
import {approach,stepHuntingVisits} from './flight-hunter.js';
import {hawkFrame,bodySize,pondhawkPose} from './pondhawk-body.js';

const {sin,cos,hypot,min,max,PI,exp}=Math;
const sat=x=>min(1,max(0,x)),radius=6;
// Regional adults. No passionflower is currently in the dune flora.
// The three local herbs are candidate hosts from recorded host genera,
// not evidence of egg laying on any particular island plant.
const nectar=id=>nectarGuilds[id]&&!poreFlowers.has(id);
export const wingVisitors=[
 {kind:'gulf-fritillary',commonName:'Gulf fritillary',scientific:'Agraulis vanillae',
  span:[.063,.095],aspect:3.12,chord:.93,hz:13,pace:1.16,probe:.61,brush:true,
  suitable:nectar,passage:day=>.035+.52*peak(day,131,47)+.92*peak(day,274,44)},
 {kind:'saltmarsh-moth',commonName:'Saltmarsh caterpillar moth',scientific:'Estigmene acrea',
  span:[.035,.045],aspect:2.14,chord:.78,hz:27,pace:.78,probe:0,nocturnal:true,
  suitable:id=>mothHosts.has(id),passage:day=>.86*peak(day,194,83)}
];
const profiles=new Map(wingVisitors.map(p=>[p.kind,p]));
function peak(day,center,width){
 const d=((day-center+547.5)%365)-182.5;
 return exp(-.5*(d/width)**2);
}

function patch(plants,x,z,p){
 const d=q=>(q.x-x)**2+(q.z-z)**2;
 return flowerPatch(plants.filter(q=>p.suitable(q.speciesId)).sort((a,b)=>d(a)-d(b)),x,z,radius,18);
}
export function duneWingSites(ctx,atShore,mid,key,rng){
 const sites=[];
 const accept=id=>mothHosts.has(id)||nectar(id);
 for(const plants of duneFlowers(ctx.land,atShore,mid,rng,ctx.plantSites,1,accept)){
  for(const p of wingVisitors){
   const candidates=plants.filter(q=>p.suitable(q.speciesId));
   if(!candidates.length)continue;
   const start=Math.floor(candidates.length*rng());
   for(let i=0;i<candidates.length;i++){
    const root=candidates[(start+i)%candidates.length],theta=2*PI*rng(),r=.27+.94*rng();
    const x=root.x+r*cos(theta),z=root.z+r*sin(theta);
    if(ctx.land.height(x,z)<=levelAt(ctx,x,z)||gulfSector({x,z})!==key)continue;
    const {kind,commonName,scientific}=p;
    sites.push({kind,commonName,scientific,site:key+'/'+kind+'/'+sites.length,homeX:x,homeZ:z,
     seed:rng()*4294967296>>>0,offset:rng(),interval:1.3+.65*rng(),present:false,
     forage:{plants:patch(plants,x,z,p)}});
    break;
   }
  }
 }
 return sites;
}

// The survey slot stays in its original sector. Only the carried animal
// learns the new patch, so later visitors keep the original food sources.
function resurvey(a,ctx,p){
 if(!ctx.plantSites||hypot(a.x-a.originX,a.z-a.originZ)<radius*.66)return;
 const roots=[],tile=v=>Math.floor(v/REED_TILE);
 for(let i=tile(a.x-radius);i<=tile(a.x+radius);i++)for(let j=tile(a.z-radius);j<=tile(a.z+radius);j++)
  roots.push(...ctx.plantSites(i,j,ctx.land));
 a.originX=a.x;a.originZ=a.z;
 a.patch=patch(roots,a.x,a.z,p);
 a.nextScan=0;a.focus=null;a.sampled=[];
}

function organ(ctx,stem,p,day){
 const q=p.probe?flowerPoint(ctx,stem,day,.32):leafPoint(ctx,stem,day);
 if(!q||q.y<=levelAt(ctx,q.x,q.z))return;
 q.species=stem.speciesId;q.shelter=!p.probe;
 if(p.probe){
  const sugar=max(0,localStock(ctx.ecology,'dune.nectar',gulfSector(q))-reserve('dune.nectar'));
  if(!sugar)return;
  q.reward=sugar/(sugar+.05);
 }else q.reward=sat(q.r/.008);
 return q;
}
function arrival(site,ctx,cycle,age){
 const {homeX:x,homeZ:z}=site,bed=ctx.land.height(x,z),p=profiles.get(site.kind);
 const rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1)),rank=rng();
 const a={...site,id:site.site+'/'+cycle,cycle,x,y:bed,z,bed,rank};
 const day=ctx.land.climate?.dayOfYear??155;
 if(bed<=levelAt(ctx,x,z)||rank>=p.passage(day))return a;
 let supply=0;
 for(const stem of site.forage.plants){
  const q=organ(ctx,stem,p,day);
  if(q)supply+=q.reward*sat(1-hypot(x-q.x,z-q.z)/radius);
 }
 if(rank>=p.passage(day)*-Math.expm1(-supply))return a;
 const span=p.span[0]+(p.span[1]-p.span[0])*rng(),size=span/p.aspect,phase=2*PI*rng();
 Object.assign(a,{size,phase,wingSpan:span,adult:true,present:true,male:rng()<.5,densityKgM3:575,
  strokeHz:p.hz,strokeLength:(p.span[1]+p.span[0])/(2*p.aspect),pace:p.pace,
  originX:x,originZ:z,foodSector:gulfSector(a),y:bed+.222*size,vx:0,vy:0,vz:0,yaw:2*PI*rng(),
  stamina:1,energy:.72+.28*rng(),visits:0,sampled:[],pattern:rng(),state:'resting',
  buzz:{coupled:true,brushFeet:!!p.brush,phase,amplitude:0,tilt:0,feet:[],spin:0,
   swing:0,sideRate:0,elevation:.048,riseRate:0,fold:0,extension:0,scaleWings:true}});
 // Integrate the elapsed part of this exact visit without charging the
 // current crop for feeding that happened before the survey.
 advance(a,age/ecologyHoursPerSecond,ctx,true);
 return a;
}

function choose(a,ctx,p,t,day){
 const plants=a.patch??a.forage.plants;
 // The insect remembers time spent inspecting a leaf or the amount
 // taken at a flower. Only the shared sector stock pays for actual food.
 const inspect=i=>{
  const q=organ(ctx,plants[i],p,day);
  if(!q)return;
  const prior=a.sampled[i];
  q.remaining=prior?1-prior.share*exp(-max(0,t-prior.at)/9):1;
  return q;
 };
 if(t+1e-8<a.nextScan){
  if(a.focus==null)return;
  const q=inspect(a.focus);
  if(q)return q;
 }
 let best=0,target;
 const [x,y,z]=hawkFrame(a).head(.04,.03);
 a.focus=null;a.nextScan=t+.18;
 for(let i=0;i<plants.length;i++){
  const q=inspect(i);
  if(!q)continue;
  const d=hypot(q.x-x,q.y-y,q.z-z);
  const value=q.reward*q.remaining*sat(1-d/radius)/(.55+d);
  if(value<=best||!visibleTarget(ctx.land,{x,y,z},q))continue;
  best=value;target=q;a.focus=i;
 }
 return target;
}

function probe(a,head){
 const base=head(.146,-.034),q=a.buzz.target;
 const target=q?[q.x,q.y,q.z]:head(.097,-.103);
 const d=hypot(...target.map((v,i)=>v-base[i]));
 const f=min(1,a.buzz.extension*bodySize(a)/(d||1));
 return {base,tip:base.map((v,i)=>v+(target[i]-v)*f)};
}

function contact(a,p,q,ctx,dt,t,day,history){
 if(!a.buzz.feet.some(v=>v&&Math.abs(v[1]-q.y)<.0001&&hypot(v[0]-q.x,v[2]-q.z)<=q.r+1e-7))return false;
 if(!p.probe){
  a.sampled[a.focus]={at:t,share:sat(1-q.remaining+.54*dt)};
  return true;
 }
 const {tip}=probe(a,hawkFrame(a).head);
 if(hypot(tip[0]-q.x,tip[1]-q.y,tip[2]-q.z)>q.r)return false;
 if(!history&&(ctx.paused||ctx.elapsedHours===0))return false;
 const prior=a.dust,compatible=prior&&prior.species===q.species&&prior.id!==q.id;
 const area=(bodySize(a)/.025)**2,effort=dt*area*q.remaining;
 const {sugar,pollen}=pollenVisit(ctx.ecology,gulfSector(q),day,effort,history,.18,
  compatible?prior.cover:0,q.species,'gulfFritillaries',ctx.land.climate?.solarHour);
 if(!(sugar>0))return false;
 a.energy=sat(a.energy+sugar/nectarDose);
 a.sampled[a.focus]={at:t,share:sat(1-q.remaining+.72*sugar/nectarDose)};
 mixPollen(a,q,sat(6*pollen/nectarDose));
 return true;
}

function advance(a,span,ctx,history){
 const p=profiles.get(a.kind),b=a.buzz;
 const {dayOfYear:day=155,solarHour=12,airTemperature=24}=ctx.land.climate??{};
 const light=sat(.5+4*sin(PI*(solarHour-6)/12));
 const active=(p.nocturnal?1-light:light)*sat((airTemperature-10)/12)*sat((12-ctx.windSpeed)/6);
 if(a.handMemory||a.transferred)resurvey(a,ctx,p);
 const steps=Math.ceil(span*60-1e-9);
 for(let i=0;i<steps;i++){
  const dt=min(1/60,span-i/60),t=ctx.time-span+i/60+dt;
  const water=levelAt(ctx,a.x,a.z);
  const flight=active*sat(a.energy*6),alarm=a.releaseAlarm;
  const q=flight&&!alarm?choose(a,ctx,p,t,day):null;
  const aim=q??{id:'sand',x:a.originX,y:ctx.land.height(a.originX,a.originZ),z:a.originZ};
  // Land astride the support. The proboscis can unroll only as far as
  // its own length and the feet must carry the insect before it feeds.
  const near=q&&hypot(q.x-a.x,q.y-a.y,q.z-a.z)<bodySize(a);
  b.target=q??null;
  b.extension+=((near?p.probe:.07)-b.extension)*-Math.expm1(-dt*9);
  approach(a,ctx,t,dt,flight,null,q,history,0,aim,!q,water,bodyCenter);
  a.energy=max(0,a.energy-dt*.046*b.amplitude**2);
  const landed=q&&contact(a,p,q,ctx,dt,t,day,history);
  if(landed){
   if(a.lastContact!==q.id)a.visits++;
   a.lastContact=q.id;
  }else if(!near)a.lastContact=null;
  const resting=!a.airborne&&!alarm;
  const fold=resting?(p.nocturnal?1:flight?.11:1):0;
  b.fold+=(fold-b.fold)*-Math.expm1(-dt*6);
  a.state=alarm?'evading':landed?p.probe?'feeding':'inspecting':resting?'resting':q?'searching':'returning';
 }
}
const bodyCenter=a=>[a.x,a.y,a.z];
export function stepDuneWings(sites,dt,ctx){
 stepHuntingVisits(sites,dt,ctx,arrival,advance,ecologyHoursPerSecond);
}

// Transform the same fore and hind contours for drawing, picking and
// collision. Fritillaries close upright. Moths roof the folded wings.
export function duneWingPose(a){
 const frame=pondhawkPose(a),b=a.buzz,p=profiles.get(a.kind);
 // Unfold into the stroke even under restraint. Full stroke and
 // full rest angles cannot be added at the same hinge.
 const fold=b.fold*(1-b.amplitude);
 const sweep=p.nocturnal?1.03*fold:.06;
 const angle=b.amplitude*(.28+1.02*sin(b.phase))+(p.nocturnal?-.13:1.43)*fold;
 const scale=(p.aspect/2-.053)/1.28;
 const wing=(sign,x,z,h=0)=>{
  const chord=p.chord*x,span=scale*z;
  const across=chord*sin(sweep)+span*cos(sweep);
  return frame.point(chord*cos(sweep)-span*sin(sweep),.091+h*cos(angle)+across*sin(angle),
   sign*(.053+across*cos(angle)-h*sin(angle)));
 };
 return {...frame,wing,...(p.probe?probe(a,frame.head):{})};
}
