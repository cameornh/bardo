import {surveySite,visitDue} from './wildlife-presence.js';
import {levelAt,tideAt} from './swale-surface.js';
import {visibleTarget} from './animal-attention.js';
import {observeDanger,respondToCue} from './wildlife-defence.js';
import {watchHandler} from './island-shore/handling-memory.js';
const {sin,cos,PI,hypot,min,max}=Math;

// One survey position per separated pool sample. Each is an open
// succession of independent adult visits, with a staggered time origin.
// A held or recently displaced animal cannot be replaced by a new survey.
export function pondSites(swales,rng,key,kind,commonName,scientific,duration,spread){
 return swales.map(({x,z},i)=>{
  const d=.42*rng(),angle=2*PI*rng();
  return {kind,commonName,scientific,
   site:key+'/'+kind+'/'+i,seed:rng()*4294967296>>>0,offset:rng(),interval:duration+spread*rng(),
   homeX:x+d*cos(angle),homeZ:z+d*sin(angle),present:false};
 });
}

export function stepPondVisitors(sites,dt,ctx,arrival,replay,move){
 for(let i=0;i<sites.length;i++){
  let a=sites[i];
  if(a.carried){delete a.initialY;continue;}
  const due=visitDue(a,ctx);
  if(due){
   if(a.transferred){sites.splice(i--,1);continue;}
   sites[i]=a=arrival(surveySite(a),ctx,due.cycle,due.age);
  }
  // A vacant visit still identifies a point on the pond. Older saves
  // may retain its sampled surface but have no swimming pose.
  if(!a.present||a.alive===false){
   a.y??=a.surface;
   delete a.elapsedSurface;
   continue;
  }
  if(due)continue;
  if(a.initialY!=null&&(dt>0||a.elapsedSurface>0)){
   if(ctx.sea?.height&&a.y===a.initialY&&!a.handMemory&&!a.releaseAlarm){
    const offset=levelAt(ctx,a.x,a.z)-tideAt(ctx,a.x,a.z);
    if(a.surface+offset>a.bed){a.surface+=offset;a.y+=offset;}
   }
   delete a.initialY;
  }
  if(a.elapsedSurface!=null){
   const t=a.elapsedSurface;delete a.elapsedSurface;
   if(t>0)replay(a,t,ctx);
  }
  if(dt>0)move(a,dt,ctx,false);
 }
}

export function watchBank(a,ctx){
 const {time,land,stimuli}=ctx;
 if(a.handMemory&&stimuli)watchHandler(a,stimuli,ctx.seaLevel);
 const player=stimuli?.player;
 if(player){
  const p={x:player.x,y:max(player.y-1.62,min(a.y,player.y)),z:player.z};
  const risk=1-hypot(a.x-p.x,a.y-p.y,a.z-p.z)/.52;
  if(risk>0&&visibleTarget(land,a,p))respondToCue(a,observeDanger(a,'player','player',p,risk,time),time,.43);
 }
}
