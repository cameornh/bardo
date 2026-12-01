import {Vector3} from 'three';
import {ALONG_DIR_X,ALONG_DIR_Z,INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';

const spacing=12;
const saturate=x=>Math.max(0,x)/(1+Math.max(0,x));
const reach=(distance,metres)=>1/Math.hypot(1,distance/metres);
const relax=(current,target,dt,tau)=>current+(target-current)*-Math.expm1(-dt/tau);

// Two adjacent stationary stretches of shore. Moving the listener crossfades between
// them without interpreting camera motion as the arrival or withdrawal of water.
export class ShoreSurf {
 constructor(){this.strips=[{},{}];}
 sample(land,bed,sea,ear){
  const along=(ear.x*ALONG_DIR_X+ear.z*ALONG_DIR_Z)/spacing;
  const first=Math.floor(along),fraction=along-first;
  const bay=land.shoreDistance(ear.x,ear.z)>135,sign=bay?-1:1;
  for(let i=0;i<2;i++){
   const id=first+i,strip=this.strips[id&1];
   const fresh=strip.id!==id||strip.land!==land||strip.sea!==sea||strip.bay!==bay||sea.time<strip.time;
   if(fresh){
    const d=bay?262:0;
    let x=id*spacing*ALONG_DIR_X+d*INLAND_DIR_X,z=id*spacing*ALONG_DIR_Z+d*INLAND_DIR_Z;
    const correction=d-land.shoreDistance(x,z);
    x+=correction*INLAND_DIR_X;z+=correction*INLAND_DIR_Z;
    Object.assign(strip,{id,land,sea,bay,x,z,roller:0,sheet:0,drain:0,bubbles:0,background:0});
   }
   const at=s=>new Vector3(strip.x+s*sign*INLAND_DIR_X,0,strip.z+s*sign*INLAND_DIR_Z);
   const depth=s=>{const p=at(s);return sea.height(p.x,p.z)-bed.height(p.x,p.z);};
   let lo=-24,hi=24;
   const crossing=depth(lo)>0&&depth(hi)<=0;
   if(crossing)for(let step=0;step<7;step++){
    const mid=(lo+hi)*.5;
    if(depth(mid)>0)lo=mid;else hi=mid;
   }
   const edge=at((lo+hi)*.5);
   // A wave overturns offshore of the thin sheet. Estimate the local slope
   // to place that band in roughly half a metre of water on a sandy beach.
   const outside=at(lo-3),edgeBed=bed.height(edge.x,edge.z);
   const slope=Math.max(.035,(edgeBed-bed.height(outside.x,outside.z))/3);
   const toe=at(lo-Math.max(3,Math.min(14,.55/slope)));
   const seaY=sea.height(edge.x,edge.z);
   edge.y=Math.max(edgeBed,seaY)+.12;
   const h=sea.height(toe.x,toe.z),bottom=bed.height(toe.x,toe.z);
   toe.y=Math.max(h,bottom)+.22;
   strip.cloud=toe.clone();strip.cloud.y=h-Math.min(.24,.5*Math.max(0,h-bottom));
   const dt=fresh?.25:Math.min(2,Math.max(0,sea.time-strip.time));
   const rise=sea.flow(toe.x,toe.z).y;
   // The short crest excites a lower roller. Water running over sand gives a
   // brighter sheet; only a previously wetted sheet can leave a draining tail.
   const edgeRise=sea.flow(edge.x,edge.z).y;
   const rising=saturate(2.8*rise),falling=saturate(-3*edgeRise);
   const crest=crossing?saturate(.52*Math.max(0,h-sea.seaLevel)+2*rising)*rising:0;
   const advance=crossing?saturate(3*edgeRise):0;
   strip.roller=relax(strip.roller,crest,dt,crest>strip.roller?.075:.65);
   strip.sheet=relax(strip.sheet,advance,dt,advance>strip.sheet?.48:1.35);
   strip.drain=relax(strip.drain,crossing?falling*strip.sheet:0,dt,.38);
   strip.bubbles=relax(strip.bubbles,strip.roller,dt,strip.roller>strip.bubbles?.14:1.1);
   strip.background=relax(strip.background,strip.roller+.38*strip.sheet,dt,3.5);
   strip.time=sea.time;strip.edge=edge;strip.toe=toe;
   const weight=Math.sqrt(i?fraction:1-fraction),dtBreak=ear.distanceTo(toe),dtWash=ear.distanceTo(edge);
   // An extended line of overlapping rollers loses its individual onsets with distance.
   const detail=reach(dtBreak,12);
   strip.breakLevel=weight*.92*(detail*strip.roller+(1-.82*detail)*strip.background)*reach(dtBreak,15);
   strip.washLevel=weight*.26*strip.sheet*(1-.72*falling)*reach(dtWash,5);
   strip.returnLevel=weight*.60*strip.drain*reach(dtWash,3);
   strip.bubbleLevel=h>bottom?weight*.81*(.80*strip.bubbles+.20*strip.background)*reach(dtBreak,10):0;
   strip.breakHz=105+490*reach(dtBreak,12);
   strip.washHz=400+1650*reach(dtWash,10);
   strip.returnHz=680+3050*reach(dtWash,7);
  }
  return this.strips;
 }
}

// Three independent noise carriers share a single looping source. Modulate the
// fine backwash on millisecond scales as small pockets of foam disintegrate.
export function surfCarrier(ctx,rate,random){
 const buf=ctx.createBuffer(3,rate*4,rate);
 const roll=buf.getChannelData(0),wash=buf.getChannelData(1),drain=buf.getChannelData(2);
 let froth=0;
 for(let i=0;i<buf.length;i++){
  roll[i]=random();wash[i]=random();
  froth*=.991;
  if(random()>.996)froth=Math.min(1.8,froth+.6+.4*random());
  drain[i]=random()*(.13+1.35*froth);
 }
 return buf;
}

export function createShoreVoices(ctx,splitter,bus){
 const makeBand=(channel,pan,lag)=>{
  const delay=ctx.createDelay(.5);delay.delayTime.value=lag;
  const band=ctx.createBiquadFilter();band.type=channel===0?'lowpass':'bandpass';band.Q.value=.55;
  const gain=ctx.createGain();gain.gain.value=0;
  splitter.connect(delay,channel);delay.connect(band).connect(gain).connect(pan);
  return {band,gain};
 };
 const pan=()=>{const p=ctx.createPanner();p.panningModel='equalpower';p.rolloffFactor=0;p.connect(bus);return p;};
 return [0,1].map(i=>{
  const toe=pan(),edge=pan();
  return {toe,edge,roll:makeBand(0,toe,i*.157),wash:makeBand(1,edge,i*.091),drain:makeBand(2,edge,i*.063)};
 });
}
