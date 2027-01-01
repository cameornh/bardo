import {sampleWrackEdges} from './coastal-detritus.js';
import {assignWrackSlot} from './coastal-props.js';
import {exposedEdge} from './wrack-edge.js';
import {fliesPerSector} from './coastal-fliers.js';
import {moveHunter} from './flight-hunter.js';
import {hawkFrame,bodySize} from './pondhawk-body.js';
import {notice,advanceGaze} from './animal-attention.js';

const {sin,cos,min,max,atan2,hypot}=Math;
const sat=x=>min(1,max(0,x));
export const shoreFly={id:'shore-fly',guild:'kelpFlies',commonName:'Shore fly',scientific:'Scatella spp.',
 group:'Wrack shore fly',scaleRangeCm:[.26,.39],medium:'air'};

// The damp film on exposed plant debris reaches its greatest extent
// after stranding and dwindles as the blade decays. No extra food pool.
export function filmFit(age,moisture){
 return sat((moisture-.045)*8)*sat(age*7)*sat((1-age)*2);
}

// Partition the original dipteran survey. Keep the two species in one
// emergence budget and retain the family of an occupied or vacant slot
// across return tides, including older all-Coelopa censuses.
export function flySurvey(ctx,start,end,center,key,count,rng,previous){
 const {land}=ctx;
 const patches=sampleWrackEdges(land,start,end,center,rng,filmFit,count*4)
  .map(f=>assignWrackSlot(f,f.x,f.z,false,land.seed))
  .filter(f=>f.wrackSector===key);
 const open=[];
 let cover=0;
 for(const f of patches){
  const edge=exposedEdge(f,ctx,filmFit);
  if(edge){open.push(f);cover+=edge.quality;}
 }
 const share=cover/(count+cover);
 return i=>{
  const draw=rng(),size=.0026+.0013*rng(),offset=rng();
  const shore=previous?previous[i]?.speciesId===shoreFly.id:draw<share;
  const sites=open.length?open:patches;
  const forage=sites.length?sites[i%sites.length]:undefined;
  if(!shore)return {flyIndex:i};
  return {flyIndex:i,speciesId:shoreFly.id,commonName:shoreFly.commonName,scientific:shoreFly.scientific,
   len:size,width:.315*size,height:.304*size,wingSpan:1.66*size,forage,offset,
   color:[.062,.058,.049],accent:[.177,.036,.014]};
 };
}

// Alternate search between the exposed tip and a point farther along
// the same washed-up blade. Both shrink with the fragment and draw from
// one stock. If one end dries out, only the other remains a target.
export function flyPatch(a,ctx,rest=false){
 const f=a.forage;
 if(!f||f.wrackSector!==(a.foodSector??a.sectorKey))return;
 const interval=1.8+240*bodySize(a);
 const inside=Math.floor(ctx.time/interval+2*a.offset)&1;
 const tip=exposedEdge(f,ctx,filmFit);
 if(!inside&&!rest&&tip)return tip;
 const {x,z,edge}=f;
 const base=exposedEdge({...f,edge:{...edge,id:edge.id+'/base',
  x:x+.36*(edge.x-x),z:z+.36*(edge.z-z)}},ctx,filmFit);
 if(!base||!tip)return base??tip;
 if(rest)return hypot(tip.x-a.x,tip.z-a.z)<hypot(base.x-a.x,base.z-a.z)?tip:base;
 return inside?base:tip;
}

export function startShoreFly(a,ctx,arriving){
 const L=a.len;
 a.size=L;a.pace=.56;a.strokeHz=198;a.strokeLength=.0032;a.densityKgM3=650;
 if(a.buzz)return;
 a.buzz={coupled:true,feet:[],phase:a.phase,amplitude:0,tilt:0,spin:0,swing:0,sideRate:0,elevation:0,riseRate:0};
 a.bed=a.bedY;
 if(a.isPlaced)return;
 // Reconstruct the last approach at a random phase of the ongoing
 // search. A newly emerged adult starts at the nursery instead.
 const steps=arriving?0:72;
 const field={...ctx,paused:true,time:ctx.time-steps/60};
 const edge=flyPatch(a,field);
 if(edge){a.x=edge.x;a.z=edge.z;}
 a.homeX=a.x;a.homeZ=a.z;
 a.bed=a.bedY=ctx.land.height(a.x,a.z);
 a.y=edge?edge.y+.222*L:max(ctx.seaLevel,a.bed)+.044;
 a.airborne=!edge;
 a.buzz.amplitude=edge?0:.71;
 for(let i=steps;i>0;i--){
  field.time=ctx.time-(i-1)/60;
  stepShoreFly(a,1/60,field);
  advanceGaze(a,1/60,field.time);
 }
}

export function flyMouth(a){return hawkFrame(a).head(.15,-.24);}

export function stepShoreFly(a,dt,ctx,placed=false){
 if(!(dt>0))return;
 const {land,ecology,seaLevel,time}=ctx,L=bodySize(a);
 const key=a.foodSector??a.sectorKey;
 const water=(x,z)=>ctx.waterHeightAtFn?.(ctx.sea,land,x,z)??seaLevel;
 const cue=ctx.stimuli?.senseThreat(a,null,seaLevel);
 const alarm=a.releaseAlarm;
 const flee=alarm||cue?.threat>.3;
 const storm=ctx.windSpd>8.8||ctx.weather?.rainIntensity>.30;
 const dark=land.climate.solarHour<5.5||land.climate.solarHour>19.5;
 const rest=storm||dark||a.satiation>.8;
 const film=!flee&&!placed&&flyPatch(a,ctx,rest);
 const edge=film&&water(film.x,film.z)<film.y-film.halfHeight?film:null;
 const theta=time*1.8+a.phase;
 const x=edge?edge.x:(a.homeX??a.x)+.16*cos(theta);
 const z=edge?edge.z:(a.homeZ??a.z)+.13*sin(theta);
 const bed=land.height(x,z),dry=water(x,z)<bed;
 const target=edge?edge.y:rest&&dry?bed:max(water(x,z),bed)+.044+.021*sin(theta*2);
 if(edge)notice(a,edge.id,rest?'shelter':'food',x,target,z,.68,time,.35);
 const n=Math.ceil(dt*60),h=dt/n;
 for(let i=0;i<n;i++){
  const dx=flee?alarm?.x??a.x-cue.threatX:x-a.x;
  const dz=flee?alarm?.z??a.z-cue.threatZ:z-a.z;
  const range=hypot(dx,dz),angle=atan2(dz,dx)-a.yaw;
  const b=a.buzz;
  b.spin+=((range>.4*L?atan2(sin(angle),cos(angle))*11:0)-b.spin)*-Math.expm1(-h*19);
  a.yaw+=h*b.spin;
  const surface=water(a.x,a.z);
  const dy=flee?.18:max(target+.222*L,a.bed+min(.05,.4*range),surface+min(.06,range))-a.y;
  const landing=!flee&&dry&&(edge||rest)&&range<(edge?.r??L)*.66&&Math.abs(dy)<.18*L;
  moveHunter(a,ctx,h,time-dt+(i+1)*h,false,dx,dy,dz,flee?alarm?.speed??1.15:a.pace,landing,surface,edge||null);
 }
 a.yawRate=a.buzz.spin;a.speed=hypot(a.vx,a.vz);a.bedY=a.bed;
 const planted=a.buzz.feet.some(Boolean);
 a.state=planted?(storm?'sheltering':'alighted'):flee?'flushing':'hovering';
 a.stateLabel=planted?'resting on the strand':flee?'darting away':'searching the wrack';
 if(!planted||!edge||rest||ctx.paused)return;
 const [u,y,v]=flyMouth(a);
 if(hypot(u-x,v-z)>edge.r||Math.abs(y-edge.y)>edge.halfHeight+.055*L)return;
 const bite=min(1-a.satiation,dt*.035*edge.quality);
 const effort=(ctx.elapsedHours??dt*.08)*(a.activity??1)/fliesPerSector;
 const paid=ecology?.feedFlier?.(a.guild,'wrack',key,bite*.001,effort)??0;
 a.satiation+=bite*paid;
 if(paid>0)a.stateLabel='grazing the damp wrack film';
}
