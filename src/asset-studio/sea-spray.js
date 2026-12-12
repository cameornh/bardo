// Reconstruct a few seconds of launch sites from the coast's wave spectrum.
// Only the visible window is enumerated. Each source is keyed to world space.
import {windAt} from './wind.js';
import {SURF_STEP} from './shore-break.js';
import {shoreProfilePoint} from './shore-profile.js';
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from './coastal-climate.js';

const interval=.55, history=7, cell=12, radius=9, shoreSpacing=3.5;
export const sprayRange=96, packetsPerSource=32;
// Each site fires once per four ticks, at most twice within the launch history.
export const maxSpraySources=2*((2*radius+1)**2+2*Math.ceil((sprayRange+cell)/shoreSpacing)+3);
const crown=shoreProfilePoint(.10);
const smooth=x=>{const t=Math.max(0,Math.min(1,x));return t*t*(3-2*t);};
export const sprayStrength=speed=>smooth((speed-8)/18);

function hash(value){
 let n=Math.imul(value^(value>>>16),0x21f0aaad);
 n=Math.imul(n^(n>>>15),0x735a2d97);
 return ((n^(n>>>15))>>>0)/4294967296;
}

export class SeaSprayField{
 constructor(){this.frames=new Map();}

 frame(sea,tick){
  let frame=this.frames.get(tick);
  if(!frame){
   // Use private FFT scratch. Visiting an old crest must not advance the sea.
   const bands=sea.bands.map(live=>{
    const band=Object.create(live),height=new Float32Array(live.imag.length);
    band.imag=new Float32Array(height.length);
    band.fill(height,tick*interval);
    band.frames=[height,height];band.mix=0;
    return band;
   });
   frame={bands,seaLevel:sea.seaLevel,wind:{speed:sea.speed,heading:sea.heading,turbulence:sea.turbulence},wx:sea.wx,wz:sea.wz};
   this.frames.set(tick,frame);
  }
  return frame;
 }

 update(sea,eye,emit){
  const land=sea.coastal?.land,wind=sea.speed,tick=Math.floor(sea.time/interval);
  const cx=Math.floor(eye.x/cell),cz=Math.floor(eye.z/cell);
  const along=ax*eye.x+az*eye.z,shoreCell=Math.floor(along/shoreSpacing);
  const active=!!sea.shoreBreak&&sprayStrength(wind)>0&&eye.y>sea.seaLevel-4&&eye.y<sea.seaLevel+100;
  if(!active){this.active=false;this.frames.clear();return 0;}
  const reset=!this.active||this.sea!==sea||this.land!==land||this.tick>tick;
  if(reset)this.frames.clear();
  const editAtRest=this.time===sea.time&&(wind!==this.wind||sea.heading!==this.heading||sea.seaLevel!==this.tide);
  this.time=sea.time;
  if(!reset&&!editAtRest&&this.tick===tick&&this.cx===cx&&this.cz===cz&&this.shoreCell===shoreCell)return null;
  // Wind controls can change while paused. Reconstruct from the newly authored spectrum.
  if(editAtRest)this.frames.clear();
  Object.assign(this,{active:true,sea,land,tick,cx,cz,shoreCell,wind,heading:sea.heading,tide:sea.seaLevel});
  for(const old of this.frames.keys())if(old<=tick-history)this.frames.delete(old);
  const onCoast=Math.abs(land.shoreDistance(eye.x,eye.z))<160;
  const terrain=sea.bedHeight??((x,z)=>land.height(x,z));
  const shoreRadius=Math.ceil((sprayRange+cell)/shoreSpacing);
  let count=0;
  for(let birth=tick-history+1;birth<=tick;birth++){
   const time=birth*interval,frame=this.frame(sea,birth),{bands,seaLevel}=frame,gain=sprayStrength(frame.wind.speed);
   const height=(x,z)=>{
    const {waveFactor,tideFactor}=sea.coastalAttenuation(x,z);
    return seaLevel*tideFactor+waveFactor*(bands[0].sample(x,z)+bands[1].sample(x,z)+bands[2].sample(x,z));
   };
   const add=(x,y,z,exposure,key)=>{
    const gust=windAt(frame.wind,time,x,z),speed=gust.speed,angle=gust.heading*Math.PI/180;
    const strength=sprayStrength(speed)*exposure;
    if(strength<.015)return;
    emit(count++,x,y,z,time,speed*Math.cos(angle),speed*Math.sin(angle),strength,hash(key^907));
   };
   // Open water: sample across the wind and select the high, breaking side
   // of a wave. Sample the water and the edited bed at the actual launch site.
   for(let j=cz-radius;j<=cz+radius;j++)for(let i=cx-radius;i<=cx+radius;i++){
    const site=Math.imul(i,73856093)^Math.imul(j,19349663)^land.seed;
    if(((site^birth)&3)!==0)continue;
    const key=site^Math.imul(birth,83492791);
    if(hash(key^573)>.18+.82*gain)continue;
    let x=(i+.1+.8*hash(key^71))*cell,z=(j+.1+.8*hash(key^307))*cell;
    const shore=land.shoreDistance(x,z);
    if(shore>-3&&shore<235)continue;
    const dx=2.2*frame.wx,dz=2.2*frame.wz;
    const h=height(x,z),up=height(x-dx,z-dz),down=height(x+dx,z+dz);
    const crest=Math.max(h,up,down);
    if(up>h&&up>=down){x-=dx;z-=dz;}else if(down>h){x+=dx;z+=dz;}
    if(crest<=seaLevel+.035||terrain(x,z)>crest-.09)continue;
    const face=(crest-Math.min(up,h,down))/2.2;
    add(x,crest,z,smooth((crest-seaLevel)*2+face)*(.55+.45*smooth(face*3)),key);
   }
   if(!onCoast)continue;
   // The same peeling breaker that folds the ocean mesh supplies the lip
   // position, time and launch height. Previous impacts remain visible.
   for(let j=shoreCell-shoreRadius;j<=shoreCell+shoreRadius;j++){
    const site=Math.imul(j,73856093)^land.seed;
    if(((site^birth)&3)!==0)continue;
    const key=site^Math.imul(birth,19349663),a=(j+.15+.70*hash(key))*shoreSpacing;
    const s=sea.shoreBreak.site(Math.round(a/SURF_STEP));
    const cycle=Math.round((s.omega*time-s.phase)/(2*Math.PI));
    const event=sea.shoreBreak.event(s,cycle);
    const [front,w,fold,lift]=sea.shoreBreak.at(event,time);
    if(fold<.10)continue;
    const c=front+w*(.10+fold*crown[0]),x=ax*a+nx*c,z=az*a+nz*c;
    const y=height(x,z)+w*lift*crown[1];
    if(terrain(x,z)>y-.02)continue;
    add(x,y,z,Math.min(1.35,1.5*fold),key);
   }
  }
  return count;
 }
}
