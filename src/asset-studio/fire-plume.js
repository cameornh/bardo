import {AshFall} from './fire-front.js';
import {clamp} from './material-air.js';
import {sizeFlames,sourcePoint} from './combustion-plume.js';

// Heskestad mean luminous length (kW, m) and Cetegen & Ahmed puffing
// frequency. Bounds keep a shallow reaction zone on a broad weak fire.
// Neither pool-fire fit is an absolute calibration of burning dune plants.
export function flameProfile(watts,area){
 const diameter=Math.sqrt(4*area/Math.PI);
 const height=watts>0?clamp(.235*(watts/1000)**.4-1.02*diameter,Math.min(.18,.22*diameter),5):0;
 return {height,hz:clamp(1.5/Math.sqrt(Math.max(.01,diameter)),.6,10),rise:Math.sqrt(9.81*height)};
}
const tick=.025,tau=2*Math.PI;
export class FirePlume{
 constructor(brands){
  this.ash=new AshFall();this.drift=[0,0,0];
  this.brands=brands;this.version=0;this.time=0;this.clock=0;this.seed=7213;
  this.sources=[];this.totals=[0,0];this.credit=[0,0];this.particles=[];
  this.height=this.puffHz=this.glowW=0;
 }
 random(){this.seed=(Math.imul(1664525,this.seed)+1013904223)>>>0;return this.seed/4294967296;}
 setSources(nodes){
  this.sources.length=0;this.totals.fill(0);this.height=this.puffHz=this.glowW=0;
  for(const site of nodes){
   if(site.submerged||!(site.burning>0||site.smokeRate>0))continue;
   const power=site.flameW||0;
   this.glowW+=site.glowW||0;this.totals[0]+=power;this.totals[1]+=site.smokeRate;
   this.sources.push({site,power,end:[...this.totals]});
  }
  if(this.sources.length)sizeFlames(this.sources,(source,w,area)=>{
   const s=source.site,profile=flameProfile(w,area);
   Object.assign(source,profile);
   source.size=clamp(Math.sqrt(area/Math.PI)*.48,.016,s.stock?s.radius*.95:.39);
   if(profile.height>this.height){this.height=profile.height;this.puffHz=profile.hz;}
   s.puffPhase??=s.position.x*.7+s.position.z*.48;
   source.flicker=s.flicker??1;
  });
  if(!this.totals[0])this.credit[0]=0;
  if(!this.totals[1])this.credit[1]=0;
  this.version++;
 }
 emit(kind,sim){
  const pick=this.random()*this.totals[kind];
  const src=this.sources.find(s=>s.end[kind]>pick);
  if(!src)return;
  const {site,size,height,rise,flicker}=src;
  if(site.record&&(!site.record.body.isValid()||!site.record.field.sites.includes(site)))return;
  const [x,y,z]=sourcePoint(site,()=>this.random(),sim,this.time);
  const phase=site.puffPhase+this.random()*.8;
  const spread=.76+.45*this.random(),speed=Math.max(.34,rise);
  this.particles.push({x,y,z,kind,prev:[x,y,z],tail:[x,y,z],age:0,
   life:kind?2.2+this.random()*1.3:Math.max(.105,height/speed*spread*1.13),
   size:size*spread,phase,rise:speed,origin:site,vy:speed*(kind?.45:.92),vx:0,vz:0,
   fire:true,spectrum:kind?null:site.spectrum,brightness:flicker,soot:site.smokeRate/Math.max(1e-8,site.burning)});
  if(site.stock)site.fireAnchor=site.position.toArray();
  else if(!site.fireAnchor||site.record||site.group)site.fireAnchor=[site.position.x,y,site.position.z];
 }
 step(dt,wind,sim){
  if(!this.sources.length&&!this.particles.length&&!this.brands.list.length&&!this.ash.grains.length){this.clock=0;return;}
  this.clock+=dt;
  const a=wind.heading*Math.PI/180,wx=Math.cos(a),wz=Math.sin(a);
  while(this.clock+1e-9>=tick){
   this.clock-=tick;this.time+=tick;const t=this.time;
   this.brands.step(tick,sim);
   const gust=wind.speed*Math.max(0,1+(wind.turbulence??0)*(.45*Math.sin(3.3*t)+.2*Math.sin(8.2*t)));
   this.ash.step(tick,sim,wx*gust,wz*gust);
   this.drift[0]+=tick*wx*gust*.51;
   this.drift[1]+=tick*(.27+.42*Math.sqrt(9.81*this.height));
   this.drift[2]+=tick*wz*gust*.51;
   for(const src of this.sources){
    const s=src.site;
    s.puffPhase+=tau*src.hz*tick*(1+.08*Math.sin(2.6*t+s.position.z));
    src.flicker=s.flicker=1+.22*Math.sin(s.puffPhase)+.095*Math.sin(1.73*s.puffPhase+.8)+.07*Math.cos(13*t+s.position.x);
   }
   for(let k=0;k<2;k++){
    const f=this.totals[k],rate=k?57*f/(f+.000065):245*f/(f+2300);
    this.credit[k]+=rate*tick;
    while(this.credit[k]>=1){
     this.credit[k]--;
     if(this.particles.length<310)this.emit(k,sim);
    }
   }
   let n=0;
   for(const p of this.particles){
    p.age+=tick;
    if(p.age>=p.life||(!p.kind&&(!p.origin.flameW||p.origin.submerged)))continue;
    const smoke=p.kind,u=p.age/p.life;
    const wave=p.phase+u*3.6,eddy=Math.sin(4*p.y-5*t+2*p.z)+.63*Math.cos(p.x*5+3*t+p.y);
    // The head of each puff rolls outward as the hot column entrains
    // cooler air. Keep the motion coherent across adjacent tracers.
    const drift=gust*(smoke?.52:.055+.32*u*u)+p.rise*(.14*Math.cos(wave)+.13*eddy*u);
    const roll=(smoke?.39:.51)*p.rise*(.65*eddy+.65*Math.sin(wave)+.27*Math.sin(8*p.x+5*p.z-9*t));
    const response=-Math.expm1(-tick*(smoke?2:8));
    p.vx+=(wx*drift-wz*roll-p.vx)*response;
    p.vz+=(wz*drift+wx*roll-p.vz)*response;
    const vy=smoke?.27+p.rise*(.75-.58*u):p.rise*(.86+.20*Math.sin(wave)+.09*eddy)*Math.sqrt(p.brightness);
    p.vy+=(vy-p.vy)*response;
    if(!smoke){
     // Entrainment folds the reaction sheet. A small lateral wave
     // travels upwards along each flame instead of stretching its tip.
     const curl=.31*p.rise*u*Math.sin(17*p.y-13*t+9*p.z+5*p.x);
     p.vx-=wz*curl*response;p.vz+=wx*curl*response;
    }
    const trail=smoke?.30:.68;
    for(let i=0;i<3;i++){
     p.tail[i]+=(p.prev[i]-p.tail[i])*trail;
     p.prev[i]+=((i===0?p.x:i===1?p.y:p.z)-p.prev[i])*trail;
    }
    p.x+=p.vx*tick;p.y+=p.vy*tick;p.z+=p.vz*tick;
    this.particles[n++]=p;
   }
   this.particles.length=n;this.version++;
  }
 }
}
