import {solarGeometry} from './coastal-climate.js';
import {ecologyHoursPerSecond} from './coastal-origins.js';
import {randomSequence} from './family.js';
import {dimensions} from './wildlife-anatomy.js';
import {driveReptile} from './ground-stride.js';
import {reptileFrame,reptileHead,mouthContact} from './reptile-anatomy.js';
import {notice,visibleTarget} from './animal-attention.js';
import {plantBlocks} from './plant-sight.js';
import {watchHandler} from './island-shore/handling-memory.js';
import {stepEscape} from './island-shore/release-response.js';
import {respondToCue,exert,power} from './wildlife-defence.js';
import {gulfSector,surveySite} from './wildlife-presence.js';
import {checkReturnStep} from './wildlife-travel.js';
import {baskingTemperature,huntingWindow,scrubAccess,smallPrey,catchInsect} from './scrub-foraging.js';
import {scrubPlot,perchSurface,stemFooting} from './scrub-perch.js';

const {min,max,hypot,cos,sin,atan2,PI}=Math;

// Sample visits from the adjoining scrub. Each plot keeps its own arrival
// clock even when the previous occupant was carried to another sector.
export function anoleSites(ctx,atShore,mid,key,rng){
 const sites=[];
 // Edge visitors search the same dry grass patches as the insects.
 // Use colony habitat even when vacant, never the location of a meal.
 const edges=[...ctx.sector?.callSites??[],...ctx.sector?.grasshoppers??[]]
  .filter(p=>!p.perch&&Number.isFinite(p.homeX+p.homeZ));
 for(let i=0;i<6;i++){
  let [x,z]=atShore(ctx.land,29+19*i+15*rng(),mid+44*(rng()-.5));
  if(i<2&&edges.length){
   const q=edges.splice(Math.floor(rng()*edges.length),1)[0];
   const yaw=2*PI*rng(),r=.4+1.5*rng();
   x=q.homeX+r*cos(yaw);z=q.homeZ+r*sin(yaw);
  }
  const plot=scrubPlot(ctx,x,z,key);
  const seed=rng()*4294967296>>>0,offset=rng(),interval=1.5+2.5*rng();
  if(!plot)continue;
  sites.push({kind:'green-anole',commonName:'Green anole',scientific:'Anolis carolinensis',
   site:key+'/green-anole/'+i,seed,offset,interval,...plot,present:false});
 }
 return sites;
}

function arrival(slot,ctx,cycle,age){
 const site=surveySite(slot),rng=randomSequence(site.seed^Math.imul(cycle,0x9e3779b1));
 const {homeX:x,homeZ:z}=site;
 const a={...site,x,z,cycle,id:site.site+'/'+cycle,bed:ctx.land.height(x,z)};
 a.y=a.bed;
 if(a.bed<=ctx.seaLevel||rng()>=Math.sqrt(scrubAccess(ctx.ecology,gulfSector(a))))return a;
 const len=.133+.065*rng(),perch=perchSurface(ctx,site.branch);
 Object.assign(a,{speciesId:site.kind,adult:true,lifeStage:'adult',alive:true,present:true,visibility:1,
  emerged:true,len,size:len,width:.095*len,height:.081*len,densityKgM3:970,
  yaw:2*PI*rng(),phase:2*PI*rng(),pace:len*2.9,stamina:1,tint:rng(),scan:2*PI*rng()});
 if(perch&&perch.radius>=.071*len){
  Object.assign(a,perch.point(.19+.53*rng()));
  a.bed=perch.height(a.x,a.z);
  a.yaw=perch.yaw+(rng()<.5?PI:0);
 }
 a.bedY=a.bed;
 a.y=a.bed+reptileFrame(a).base;
 driveReptile(a,0,ctx);
 // Integrate from this visitor's actual arrival. A single search pause
 // brings speed into balance but leaves positions clustered at the root.
 // Historical kills belong to the regional law.
 replay(a,age/ecologyHoursPerSecond,ctx);
 return a;
}

function target(a,ctx){
 const eye=reptileHead(a).head;
 let best=6.8*a.len,prey;
 for(const group of [ctx.sector?.callSites,ctx.sector?.grasshoppers]){
  for(const p of group??[]){
   if(!p.present||p.carried||p.alive===false||p.sheltered||p.hidden>0||p.perch||!smallPrey(p,a.len*(a.sizeScale??1)))continue;
   const d=hypot(p.x-eye.x,p.y-eye.y,p.z-eye.z);
   if(d>=best||!visibleTarget(ctx.land,eye,p)||(ctx.plantSites&&ctx.plantAssets&&plantBlocks(ctx,eye,p)))continue;
   best=d;prey=p;
  }
 }
 return prey;
}

function move(a,dt,ctx,historical=false){
 const {time,stimuli,land,light,heat}=ctx;
 const perch=stemFooting(ctx,a);
 const space=perch?{...ctx,footingSurface:perch}:ctx;
 if(a.handMemory&&stimuli)watchHandler(a,stimuli,ctx.seaLevel);
 respondToCue(a,a.attention,time);
 if(a.releaseAlarm){stepEscape(a,dt,space);return;}
 const activity=huntingWindow(heat,light);
 a.rest=max(0,(a.rest??0)-dt);
 const prey=!historical&&activity>.05&&!a.rest&&target(a,ctx);
 let heading=a.yaw,speed=0;
 const high=a.y-land.height(a.x,a.z)>.15*a.len;
 a.state=light<.1?'resting':heat>38?'resting in heat':'basking';
 if(prey){
  const dx=prey.x-a.x,dz=prey.z-a.z;
  notice(a,prey.id??prey.kind,'food',prey.x,prey.y,prey.z,.89,time,.55);
  heading=atan2(dz,dx);
  // Reduce approach speed at the reach of the snout and turn before
  // accelerating. Contact is checked on the solved head after the step.
  speed=min(a.pace,max(0,(hypot(dx,dz)-.239*a.len)*10))*max(0,cos(heading-a.yaw));
  a.state='stalking';
 }else if(!high&&!a.rest&&activity>.05){
  // Independent pauses and short searches around the patch of cover.
  const dx=a.homeX-a.x,dz=a.homeZ-a.z;
  const phase=1.67*time+a.scan;
  if(sin(phase)>.72){
   heading=hypot(dx,dz)>4*a.len?atan2(dz,dx):a.scan+2.4*sin(.53*phase);
   speed=.36*a.pace;
   a.state='searching';
  }
 }
 speed*=activity*power(a);
 driveReptile(a,dt,space,{heading,speed});
 exert(a,speed/a.pace,dt);
 if(prey&&mouthContact(a,prey,dimensions(prey).l)&&catchInsect(ctx.ecology,a,prey,prey.foodSector??gulfSector(prey),ctx.bioHours)){
  a.rest=1.8;
  a.state='feeding';
 }
}

function replay(a,elapsed,ctx){
 const seconds=min(elapsed,a.interval/ecologyHoursPerSecond),n=Math.ceil(seconds*24);
 if(!n)return;
 const dt=seconds/n,local={...ctx,stimuli:null};
 for(let i=1;i<=n;i++){
  local.time=ctx.time-(n-i)*dt;
  const {x,y,z}=a;
  move(a,dt,local,true);
  checkReturnStep(a,x,y,z,ctx.land,ctx.seaLevel,local.time);
 }
}

export function stepAnoles(sites,dt,field){
 if(!sites.length)return;
 const c=field.land.climate;
 const light=min(1.35,max(.08,solarGeometry(c,field.weather).globalWm2/820))*(1-.35*(field.weather?.stormDarkness??0));
 const heat=baskingTemperature(c.airTemperature,light,field.windSpeed??c.prevailingWindSpeed??0);
 const ctx={...field,light,heat};
 for(let i=0;i<sites.length;i++){
  const a=sites[i];
  if(a.carried)continue;
  if(a.handMemory?.until<=ctx.time)delete a.handMemory;
  const visit=(ctx.bioHours??0)/a.interval+a.offset,cycle=Math.floor(visit);
  if(cycle!==a.cycle&&!a.releaseAlarm&&!a.handMemory&&!a.confined){
   if(a.transferred)sites.splice(i--,1);
   else sites[i]=arrival(a,ctx,cycle,(visit-cycle)*a.interval);
   continue;
  }
  if(!a.present||a.alive===false)continue;
  if(a.elapsedScrub!=null){
   const elapsed=a.elapsedScrub;delete a.elapsedScrub;
   replay(a,elapsed,ctx);
  }
  if(dt>0)move(a,dt,ctx);
 }
}
