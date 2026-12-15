// Times in seconds, positions in metres, peak currents in amperes. See
// development/environment/SOURCES.md for the measurements and proxy choices.
import {condensationBaseKm} from './coastal-air.js';
import {moistureAt} from './coastal-cloud-field.js';
import {upperPulses} from './upper-atmosphere.js';

const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v));
const normal=rng=>Math.sqrt(-2*Math.log(Math.max(1e-12,rng())))*Math.cos(2*Math.PI*rng());
const logNormal=(rng,median,sigma)=>median*Math.exp(sigma*normal(rng));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t});

// Gainesville LOG sample, 478 negative CG flashes. Fit moments, not a
// digitized histogram. A shifted geometric tail gives ~4.6 strokes overall.
export function returnTrain(rng,attachment){
 let count=1;
 if(rng()>=.12){
  count=2;
  while(count<24&&rng()<.756)count++;
 }
 const strokes=[];
 let time=attachment;
 for(let i=0;i<count;i++){
  if(i)time+=clamp(logNormal(rng,.052,.93),.006,.6);
  const peak=clamp(logNormal(rng,i?12000:30000,.61),2000,180000);
  // Triangular front + exponential decay. Integrate I and I² analytically
  // so a sub-millisecond pulse cannot be skipped by the thermal clock.
  const front=i?1.1e-6:5.5e-6,tail=(i?32e-6:75e-6)/Math.LN2;
  strokes.push({time,peak,charge:peak*(front/2+tail),action:peak*peak*(front/3+tail/2)});
 }
 return strokes;
}

// Recursive displacement keeps the large bends coherent, with fine changes
// of direction near attachment. Side leaders never enter the return path.
function path(a,b,span,rng,points,rough=.16){
 const d=distance(a,b);
 if(d<=span){points.push(b);return;}
 const m=mix(a,b,.5),j=Math.min(span*1.2,d*rough);
 m.x+=(2*rng()-1)*j;m.z+=(2*rng()-1)*j;m.y+=(rng()-.5)*j;
 path(a,m,span,rng,points,rough);path(m,b,span,rng,points,rough);
}

function channels(start,end,ground,rng){
 const points=[start],segments=[];
 const join=ground?{x:end.x+20*rng()-10,y:end.y+18+20*rng(),z:end.z+20*rng()-10}:end;
 path(start,join,ground?65:110,rng,points);
 const last=points.length-1;
 if(ground)path(join,end,4,rng,points,.12);
 let length=0;
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i];
  length+=distance(a,b);
  segments.push({a,b,at:length,kind:i>last?'streamer':'main'});
 }
 const trunk=segments.length,down=segments[last-1].at;
 for(let i=0;i<trunk;i++){
  const s=segments[i];
  // The upward connector grows from the target as the leader approaches.
  s.growth=i<last ? .96*s.at/down : 1-.06*(s.at-down)/(length-down);
  s.returnDelay=ground?(length-s.at)/9e7:s.at/1.4e6;
  if(i>=last-1||rng()>.19||segments.length>=480)continue;
  const a=s.b,extent=ground?Math.min(.72*(a.y-end.y),70+480*rng()):100+780*rng();
  const angle=rng()*Math.PI*2,branch=[a];
  path(a,{x:a.x+Math.sin(angle)*extent,y:a.y+(ground?-.72:2*rng()-1)*extent,
    z:a.z+Math.cos(angle)*extent},ground?46:90,rng,branch,.22);
  for(let j=1;j<branch.length;j++){
   const t=j/(branch.length-1);
   segments.push({a:branch[j-1],b:branch[j],kind:'fork',taper:1-.75*t,
    growth:s.growth+Math.min(.13,1-s.growth)*t});
  }
 }
 return {segments,length,trunk,points};
}

export function makeDischarge(rng,x,z,y,cloudBase,kind='ground'){
 const ground=kind==='ground',azimuth=2*Math.PI*rng();
 const height=Math.max(cloudBase+800,3700+rng()*1800,y+500);
 const span=ground?420+950*rng():2200+4800*rng();
 const dx=Math.cos(azimuth)*span,dz=Math.sin(azimuth)*span;
 const start={x:x+dx*(ground?1:.5),y:height,z:z+dz*(ground?1:.5)};
 const end=ground?{x,y,z}:{x:x-.5*dx,y:height+600+1800*rng(),z:z-.5*dz};
 const {segments,length,trunk,points}=channels(start,end,ground,rng);
 const attachment=length/(ground?95000:160000);
 // Intracloud pulses are optical proxies for a spreading discharge. They
 // have no ground return, ground charge, or ground energy allocation.
 const strokes=ground?returnTrain(rng,attachment):[{time:attachment,peak:0},{time:attachment+.035+.14*rng(),peak:0}];
 const last=strokes.at(-1).time;
 const continuing=ground&&rng()<.24?{amps:65+210*rng(),duration:.041+.165*rng()}:null;
 const endTime=last+(continuing?.duration??0);
 const action=strokes.reduce((v,s)=>v+(s.action??0),0)+(continuing?continuing.amps**2*continuing.duration:0);
 const charge=strokes.reduce((v,s)=>v+(s.charge??0),0)+(continuing?continuing.amps*continuing.duration:0);
 // Effective local coupling only. The rest of the channel energy is remote.
 // Resistive dissipation scales with action, arc heating with charge.
 const budget=ground?Math.min(7e6,32*action+85000*charge):0;
 const taps=ground?[end,points.find(p=>p.y<y+180),points[Math.floor(trunk*.72)],points[Math.floor(trunk*.25)]]
  :[start,points[Math.floor(trunk*.5)],end];
 return {kind,x,z,groundY:end.y,cloudY:height,cloudBase,start,end,segments,trunk,length,taps,
  attachment,strokes,continuing,charge,action,budget,duration:endTime+.14,age:0,from:0,
  wetted:new WeakSet(),delivered:0,arrivals:0,heatJ:0,airJ:0,electricalJ:0,transferredC:0};
}

const overlap=(a,b,t,end)=>Math.max(0,Math.min(b,end)-Math.max(a,t));
// Average radiance during a shutter interval. The visible afterglow is much
// longer than the current impulse. Return propagation runs up the trunk.
export function exposure(bolt,a,b,segment=null){
 const {attachment,strokes,continuing}=bolt,dt=Math.max(b-a,1e-9);
 const growth=segment?.growth??1;
 const leader=segment?.kind==='streamer' ? .24 : .12;
 let light=leader*overlap(a,b,growth*attachment,attachment);
 const fork=segment?.kind==='fork';
 const cloud=bolt.kind==='cloud';
 for(let i=0;i<strokes.length;i++){
  const s=strokes[i],t=s.time+(segment?.returnDelay??0);
  if(t>=b)break;
  if(fork&&i>0)break;
  const tau=fork ? .009 : cloud ? .035 : .016;
  const peak=cloud?(i ? .55 : 1.2):clamp(Math.sqrt(s.peak/30000),.24,1.9)*1.75;
  const integral=tau*Math.exp(-Math.max(0,a-t)/tau)*-Math.expm1(-(b-Math.max(a,t))/tau);
  light+=integral*peak*(fork ? .23 : 1);
 }
 if(continuing&&!fork){
  const t=strokes.at(-1).time;
  light+=.16*Math.sqrt(continuing.amps/170)*overlap(a,b,t,t+continuing.duration);
 }
 return light/dt;
}

export function advanceDischarge(bolt,dt,deposit){
 const a=bolt.age,b=a+dt;
 bolt.from=a;bolt.age=b;
 // Preserve each peak and its loss limit even when a single frame
 // includes several return strokes and the start of a long current.
 function deliver(charge,action,peak){
  const share=(32*action+85000*charge)/(32*bolt.action+85000*bolt.charge);
  const joules=Math.min(bolt.budget-bolt.delivered,share*bolt.budget);
  bolt.delivered+=joules;bolt.transferredC+=charge;
  deposit?.(bolt,joules,action,peak);
 }
 for(const stroke of bolt.strokes){
  if(stroke.time<=a||stroke.time>b)continue;
  bolt.arrivals++;
  if(stroke.charge)deliver(stroke.charge,stroke.action,stroke.peak);
 }
 const c=bolt.continuing;
 if(c){
  const t=bolt.strokes.at(-1).time,seconds=overlap(a,b,t,t+c.duration);
  if(seconds>0)deliver(c.amps*seconds,c.amps*c.amps*seconds,c.amps);
 }
 bolt.currentEnvelope=exposure(bolt,a,b);
}

export function channelTransmission(bolt,p,eye,weather){
 const range=distance(p,eye);
 // Path inside the low cloud, with extra extinction in rain and sea fog.
 const cloudPath=range*clamp((Math.max(p.y,eye.y)-bolt.cloudBase)/Math.max(1,Math.abs(p.y-eye.y)));
 return Math.exp(-1.6*range/Math.max(65,weather.visibilityM)-.0045*weather.cloudCover*cloudPath);
}

export const soundSpeed=tempC=>331.3*Math.sqrt((273.15+tempC)/273.15);
export function acousticArrival(tap,ear){return distance(tap,ear)/tap.speed;}

// World-space activity is independent of the listener and of render LOD.
export class StormElectricity{
 constructor(rng){
  this.rng=rng;this.charge=0;this.threshold=.24;this.count=0;this.groundCount=0;
  this.elapsed=0;this.upper=[];
 }
 trigger(w,x,z,y=0,kind='ground'){
  const rng=this.rng;
  if(!Number.isFinite(x)||!Number.isFinite(z)){
   // Prefer humid air in the advected regional field. Sample a minority of
   // local strikes among distant cells. Never relocate them with the camera.
   let best=-Infinity;
   const radius=rng()<.35?240:5000;
   for(let i=0;i<5;i++){
    const a=rng()*Math.PI*2,r=radius*Math.sqrt(rng());
    const px=r*Math.cos(a),pz=r*Math.sin(a);
    const score=moistureAt(w.moisture,px*.001-w.airXKm,pz*.001-w.airZKm)+.035*rng();
    if(score>best){best=score;x=px;z=pz;}
   }
   // Only natural flashes compete for nearby elevated attachment points.
   if(kind==='ground'&&w.seekAttachment)({x,z}=w.seekAttachment(x,z));
  }
  if(kind==='ground')y=w.attachmentHeight?.(x,z)??y;
  // Use the same lifting condensation level and low layer as the sky.
  const t=w.targetAirTemp,g=Math.log(Math.max(.01,w.targetRH))+17.625*t/(243.04+t);
  const frontal=clamp((1013.25-w.pressureHpa)/21),rain=clamp(w.rainRateMmHr/12);
  const base=1000*condensationBaseKm(t,243.04*g/(17.625-g),frontal,rain);
  const bolt=makeDischarge(rng,x,z,y,base,kind);
  bolt.speed=soundSpeed(w.targetAirTemp);
  w.bolts.push(bolt);
  this.last=bolt;bolt.id=++this.count;
  bolt.upper=upperPulses(bolt,w);
  for(const p of bolt.upper)this.upper.push({...p,time:p.time+this.elapsed});
  if(this.upper.length>24)this.upper.splice(0,this.upper.length-24);
  if(kind==='ground'){w._lastBoltPos=[x,z];this.groundCount++;}
  return bolt;
 }
 step(w,dt){
  const rng=this.rng;
  const rate=w.lightningRatePerMin;
  if(rate>0&&w.mode!=='steady'){
   // Normalized mixed-phase charging proxy, not resolved graupel fluxes.
   const up=clamp(.3+w.windTurbulence),ice=clamp(.75*w.rainIntensity+.35*(w.cloudLayers?.ice??0));
   this.charge+=dt*rate/60*up*(.32+.9*ice)*(1-w.eyeClarity);
   if(this.charge>=this.threshold){
    this.charge-=this.threshold;this.threshold=.55+.9*rng();
    this.trigger(w,null,null,0,rng()<1/7?'ground':'cloud');
   }
  }else this.charge*=Math.exp(-dt/4);
  this.elapsed+=dt;
  // Retain a short exposure history across substeps and slow display frames.
  if(this.upper.length)this.upper=this.upper.filter(p=>p.time+p.duration+.5>this.elapsed);
  for(let i=w.pendingThunder.length-1;i>=0;i--){
   const tap=w.pendingThunder[i];tap.age+=dt;
   if(tap.age*tap.speed>16000)w.pendingThunder.splice(i,1);
  }
  w.lightningFlash=0;
  for(let i=w.bolts.length-1;i>=0;i--){
   const bolt=w.bolts[i];
   if(bolt.age>=bolt.duration){w.bolts.splice(i,1);continue;}
   const first=bolt.arrivals===0;
   advanceDischarge(bolt,dt,w.depositLightning);
   if(first&&bolt.arrivals){
    const speed=bolt.speed,age=bolt.age-bolt.attachment;
    const intensity=bolt.kind==='ground'?clamp(Math.sqrt(bolt.strokes[0].peak/30000),.45,1.6):.72;
    bolt.taps.forEach((p,j)=>w.pendingThunder.push({...p,age,speed,intensity:intensity/(1+.4*j),index:j}));
    if(w.pendingThunder.length>192)w.pendingThunder.splice(0,w.pendingThunder.length-192);
    if(bolt.kind==='ground')w.thunderEvents.push({...bolt.end,intensity:1.55*intensity,radius:240,speed});
   }
   w.lightningFlash=Math.max(w.lightningFlash,clamp(bolt.currentEnvelope));
  }
 }
 snapshot(){
  const b=this.last;
  return {backend:'CPU · discharge and resistive network',chargeFraction:this.charge/this.threshold,
   flashes:this.count,groundFlashes:this.groundCount,last:b?{kind:b.kind,strokeCount:b.strokes.length,arrivals:b.arrivals,
    peakKA:b.strokes[0].peak/1000,continuingMs:(b.continuing?.duration??0)*1000,
    intervalsMs:b.strokes.slice(1).map((s,i)=>1000*(s.time-b.strokes[i].time)),
    chargeC:b.transferredC,energyJ:b.delivered,budgetJ:b.budget,heatJ:b.heatJ,airJ:b.airJ,electricalJ:b.electricalJ,pathSites:b.pathSites??0,
    untrackedJ:Math.max(0,b.delivered-b.heatJ-b.airJ-b.electricalJ),target:b.kind==='ground'?b.end:null}:null};
 }
}
