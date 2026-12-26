// A crest is a continuous curve in alongshore material coordinates. Two
// neighbouring soundings describe the SAME swell cycle, including where it
// starts to peel. No individual breaker meshes or overlapping wave patches.
import {ALONG_DIR_X as ax,ALONG_DIR_Z as az,INLAND_DIR_X as nx,INLAND_DIR_Z as nz} from './coastal-climate.js';
import {shoreTop,shoreProfilePoint} from './shore-profile.js';
const tau=2*Math.PI;
export const SURF_STEP=2,SURF_COLUMNS=161,SURF_PARTICLES=1800;
const smooth=(lo,hi,v)=>{const t=Math.max(0,Math.min(1,(v-lo)/(hi-lo)));return t*t*(3-2*t);};
const along=(x,z)=>ax*x+az*z,cross=(x,z)=>nx*x+nz*z;
const jetQ=.38,jetTip=shoreProfilePoint(jetQ),crownQ=.12,crown=shoreProfilePoint(crownQ);
const hash=(k,n)=>{let v=Math.imul(k^n,0x45d9f3b);v=Math.imul(v^(v>>>16),0x45d9f3b);return ((v^(v>>>16))>>>0)/4294967296;};

// Average the breaking-depth crossings over one incident wavelength of crest.
// A raised cosine gives the central sounding most of the weight and tapers
// smoothly to zero at half a wavelength on either side.
function crestFootprint(wave){
 const radius=Math.PI/Math.hypot(wave.kx,wave.kz),width=Math.ceil(radius/SURF_STEP)-1;
 const weights=Array.from({length:2*width+1},(_,j)=>1+Math.cos(Math.PI*(j-width)*SURF_STEP/radius));
 const total=weights.reduce((a,b)=>a+b,0);
 return weights.map(w=>w/total);
}

// Integrate calming swash velocity. Both transported foam fragments and
// continuous surface coverage use this distance from their own impact.
export function foamTravel(speed,fan,age){
 return (.48*speed+fan)*Math.log1p(.48*age)/.48;
}

export class ShoreBreak{
 constructor(sea,land){
  this.sea=sea;this.land=land;this.sites=new Map();this.soundings=new Map();
 }
 sounding(i){
  const cached=this.soundings.get(i);
  if(cached)return cached;
  const sea=this.sea,band=sea.bands[1],amp=band.swellAmplitude,tide=sea.seaLevel;
  // Trace the Gulf-facing bed from offshore. A wave can plunge on the bar
  // before reaching the inner beach. A changing tide moves the break line.
  const a=i*SURF_STEP;
  const coast=-this.land.shoreDistance(ax*a,az*a);
  const bed=sea.bedHeight??((x,z)=>this.land.height(x,z));
  const target=tide-(.08+amp*1.48)/.78;
  // Each wave packet contains a band of breaking depths. Integrate the
  // first crossing for that band so a shoal taking up part of the load
  // moves the front continuously between the bar and the inner beach.
  const spread=.12+.34*amp,low=target-spread,bandwidth=2*spread;
  let last=bed(ax*a+nx*(coast-58),az*a+nz*(coast-58));
  let highest=last,mass=0,moment=0;
  for(let next=-55;next<=23;next+=3){
   const h=bed(ax*a+nx*(coast+next),az*a+nz*(coast+next));
   const lo=Math.max(low,highest),hi=Math.min(low+bandwidth,h);
   if(hi>lo){
    const u=(lo-low)/bandwidth,v=(hi-low)/bandwidth;
    // Integrals of the normalized density 6t(1-t) and its first moment.
    const weight=v*v*(3-2*v)-u*u*(3-2*u);
    const first=v**3*(2-1.5*v)-u**3*(2-1.5*u);
    moment+=(next-3)*weight+3*((low-last)*weight+bandwidth*first)/(h-last);
    mass+=weight;
   }
   highest=Math.max(h,highest);last=h;
   if(highest>=low+bandwidth)break;
  }
  const wet=mass>1e-6,d=wet?moment/mass:23;
  const start=coast+d,x=ax*a+nx*start,z=az*a+nz*start;
  const bedSlope=Math.max(.035,(bed(x+2*nx,z+2*nz)-bed(x-2*nx,z-2*nz))*.25);
  const result={start,mass,bedSlope};
  if(this.soundings.size>=544)this.soundings.delete(this.soundings.keys().next().value);
  this.soundings.set(i,result);return result;
 }
 site(i){
  const sea=this.sea,band=sea.bands[1],amp=band.swellAmplitude,tide=sea.seaLevel,w=band.swell[0];
  // Refresh the whole footprint together. A moving bar offshore can change
  // the first crossing even when the depth at yesterday's crest is identical.
  const epoch=sea.bedHeight?Math.floor(sea.time):0;
  if(this.epoch!==epoch||this.tide!==tide||this.amp!==amp||this.bed!==sea.bedHeight){
   this.soundings.clear();this.sites.clear();
   this.epoch=epoch;this.tide=tide;this.amp=amp;this.bed=sea.bedHeight;
  }
  const cached=this.sites.get(i);
  if(cached)return cached;
  const weights=this.weights??=crestFootprint(w),half=(weights.length-1)/2;
  let mass=0,moment=0,slope=0;
  for(let j=0;j<weights.length;j++){
   const probe=this.sounding(i+j-half),weight=weights[j]*probe.mass;
   mass+=weight;moment+=weight*probe.start;slope+=weight*probe.bedSlope;
  }
  const start=mass>1e-6?moment/mass:this.sounding(i).start;
  const bedSlope=mass>1e-6?slope/mass:.035,a=i*SURF_STEP,x=ax*a+nx*start,z=az*a+nz*start;
  const site={start,amp,bedSlope,breakingFraction:mass,time:NaN,phase:w.kx*x+w.kz*z+w.phase,omega:w.omega,
   group:band.swell.slice(1).map(v=>({phase:v.kx*x+v.kz*z+v.phase,omega:v.omega,weight:v.weight})),rows:[null,null]};
  if(this.sites.size>=512)this.sites.delete(this.sites.keys().next().value);
  this.sites.set(i,site);return site;
 }
 event(site,cycle){
  // The leading spectral train supplies the arrival time. Crossing trains
  // modulate plunge strength and where along the same front collapse starts.
  const arrival=(tau*cycle+site.phase)/site.omega;
  let group=1,phaseShift=0;
  for(const w of site.group){
   const phase=w.phase-w.omega*arrival;
   group+=w.weight*.7*Math.cos(phase);phaseShift+=w.weight*Math.sin(phase);
  }
  const speed=Math.sqrt(9.81*(.12+1.25*site.amp*group));
  // A larger wave meets its breaking depth farther out on the same bar.
  // Advance its breaking time by the corresponding travel time: the crest
  // stays continuous while its white front peels at different times.
  const reach=speed*.32;
  const shift=reach*Math.tanh(1.48*site.amp*(1-group)/(.78*site.bedSlope*reach));
  const peak=arrival+phaseShift/(site.omega*(.7+group))+shift/speed;
  const h=site.amp*group,width=.12+1.65*h;
  // A collapsed bore fans out more across a shallow foreshore than
  // against a steep bank. Estimate the shoreward spreading rate from
  // the shallow-water speed and the slope of the breaking-depth band.
  const fan=this.land.coastVersion===1 ? .43*speed/(1+9*site.bedSlope) : 0;
  return {peak,width,fan,start:site.start+shift,duration:1.85+.88*Math.sqrt(width),
   speed,strength:site.breakingFraction*1.17*smooth(.035,.34,h)*(.88+.13*group)};
 }
 at(e,time){
  const age=(time-e.peak)/e.duration+.46;
  const gain=e.strength*smooth(0,.43,age)*(1-smooth(.64,1,age));
  const collapse=smooth(.44,.80,age);
  const spread=1+Math.min(1.8,collapse*(e.fan??0)*Math.max(0,time-e.peak)/e.width);
  // Offset is in units of width. Divide the lift twice so broadening
  // alone gives no additional cross-sectional area. The plunging jet
  // loses its overhang as the sheet widens. CPU and GPU share this row.
  return [e.start+(time-e.peak)*e.speed,e.width*spread,gain/spread,
   gain*(1-.86*collapse)/(spread*spread)];
 }
 section(i,site=this.site(i)){
  const time=this.sea.time;
  if(site.time===time)return site;
  const cycle=Math.floor((site.omega*time-site.phase)/tau+.5),row=cycle&1;
  if(site.cycle!==cycle){
   site.cycle=cycle;site.event=this.event(site,cycle);
   site.history=[site.event,this.event(site,cycle-1),this.event(site,cycle-2)];
  }
  site.rows[row]=this.at(site.event,time);site.rows[1-row]=null;site.time=time;
  return site;
 }
 // Piecewise linear interpolation of *coefficients*, then evaluate the curve.
 // A disappearing cycle has zero gain at the join, never a jump in position.
 sample(a,row){
  const f=a/SURF_STEP,i=Math.floor(f),u=f-i,l=this.section(i).rows[row],r=this.section(i+1).rows[row];
  if(!l&&!r)return null;
  const x=l??r,y=r??l;
  return [x[0]+u*(y[0]-x[0]),x[1]+u*(y[1]-x[1]),(1-u)*(l?.[2]??0)+u*(r?.[2]??0),(1-u)*(l?.[3]??0)+u*(r?.[3]??0)];
 }
 height(x,z,base){
  if(this.sea.speed<.1)return 0;
  const f=along(x,z)/SURF_STEP,c=cross(x,z),i=Math.floor(f),u=f-i,site=this.site(i);
  if(Math.abs(c-site.start)>14)return 0;
  const left=this.section(i,site).rows,right=this.section(i+1).rows;
  let y=0;
  for(let row=0;row<2;row++){
   const l=left[row],r=right[row];
   if(!l&&!r)continue;
   const gain=(1-u)*(l?.[2]??0)+u*(r?.[2]??0);
   if(gain<1e-6)continue;
   const start=l??r,end=r??l;
   const mid=start[0]+u*(end[0]-start[0]),width=start[1]+u*(end[1]-start[1]);
   if(Math.abs(c-mid)>2.1*width)continue;
   const lift=(1-u)*(l?.[3]??0)+u*(r?.[3]??0);
   // Choose the upper intersection when the sheet has overturned.
   const q=(c-mid)/width,datum=base??this.sea.baseHeight(x,z);
   y+=shoreTop(q,gain,(ref,h)=>{
    const shift=(ref-q)*width;
    return this.sea.baseHeight(x+nx*shift,z+nz*shift)-datum+h*width*lift;
   });
  }
  return y;
 }
 // Deterministic emission sites along a material crest. Spray is ejected at
 // impact. Smaller droplets linger in wind; bubble rafts ride the backwash.
 particles(eye,visit,air){
  const sea=this.sea;if(sea.speed<.1||Math.abs(this.land.shoreDistance(eye.x,eye.z))>100)return;
  const center=along(eye.x,eye.z),step=1.6;
  let count=0;
  for(let j=Math.floor((center-57)/step);j<=Math.ceil((center+57)/step);j++){
   const key=Math.imul(j,73856093)^this.land.seed;
   const a=(j+.18+.64*hash(key,37))*step;
   const i=Math.floor(a/SURF_STEP),u=a/SURF_STEP-i,l=this.section(i),r=this.section(i+1);
   const cycle=Math.floor((l.omega*sea.time-l.phase)/tau+.5);
   for(let k=cycle-2;k<=cycle+1;k++){
    // Recover prior impacts analytically even on entering the coast after a long absence.
    const left=l.history[l.cycle-k]??this.event(l,k),right=r.history[r.cycle-k]??this.event(r,k);
    const mix=name=>left[name]+u*(right[name]-left[name]);
    const peak=mix('peak'),duration=mix('duration'),w=mix('width'),speed=mix('speed'),strength=mix('strength');
    const age=sea.time-peak;
    if(strength<.05||age<-.28*duration||age>7.5)continue;
    const id=key^Math.imul(k,19349663);
    if(air&&age>.16*duration&&Math.abs(a-center)<13){
     const c=mix('start')+.16*duration*speed+w*(jetQ+strength*jetTip[0]);
     air(id,ax*a+nx*c,az*a+nz*c,age-.16*duration,strength*Math.min(1.4,w*1.5),nx*speed*.46,nz*speed*.46,step);
    }
    for(let n=0;n<30&&count<SURF_PARTICLES;n++){
     const foam=n<5,mist=n>=21,spindrift=n>=25;
     const stripping=spindrift?smooth(6,17,sea.speed):1;
     if(!stripping)continue;
     const seed=id^Math.imul(n+1,83492791),r1=hash(seed,1),r2=hash(seed,2),r3=hash(seed,3);
     const birth=duration*((spindrift?-.28:mist?.09:foam?.13:-.08)+.29*r1);
     const t=age-birth,vy=(1.6+2.6*r3)*Math.sqrt(w);
     const life=foam?2.6+4.1*sea.organicLoad:mist?.85+1.25*r2:2*vy/9.81;
     if(t<=0||t>=life)continue;
     const launch=this.at({peak,start:mix('start'),duration,width:w,speed,strength,fan:mix('fan')},peak+birth);
     const tip=spindrift?crown:jetTip;
     const c=launch[0]+launch[1]*((spindrift?crownQ:jetQ)+launch[2]*tip[0]);
     const lipHeight=launch[1]*launch[3]*tip[1];
     // Surface foam inherits the bore's residual motion and slows
     // under bed friction. Airborne parcels keep their ballistic path.
     const wash=foam?mix('fan'):0;
     const shoreTravel=foam?(wash ? foamTravel(speed,wash,t) : .48*speed*t):mist?.27*speed*t:(.57+.72*r1)*speed*t;
     const windTime=mist?.24*t*t:foam?.025*t:.025*t*t;
     const lateral=a+step*(hash(seed,41)-.5)+(r3-.5)*(foam?1.1+.38*wash:.85)*t;
     const x=ax*lateral+nx*(c+shoreTravel)+sea.airX*windTime,z=az*lateral+nz*(c+shoreTravel)+sea.airZ*windTime;
     const fade=1-smooth(36,54,Math.hypot(x-eye.x,z-eye.z));if(!fade)continue;
     const airborne=mist||!foam,portion=t/life;
     // Return droplets to their local moving waterline. Fine aerosol stays
     // aloft after the heavier ballistic droplets fall back through the lip.
     const y=foam?.025:sea.baseHeight(x,z)+(mist?lipHeight+.12*w+(.45+.65*r3)*t:lipHeight*(1-portion)+vy*t-4.905*t*t);
     const size=foam?w*(.17+.24*r2)*(1+.7*portion):mist?(.075+.12*r1+.32*t)*Math.sqrt(w):(.018+.048*r2)*Math.sqrt(w);
     const alpha=stripping*strength*fade*smooth(0,.11,portion)*(1-smooth(.40,1,portion))*(foam?.72:mist?.16:.78);
     if(alpha<.006)continue;
     visit(x,y,z,size,foam?ax:mist?sea.airX+.001:nx*speed,foam?0:mist?.7:vy-9.81*t,
      foam?az:mist?sea.airZ:nz*speed,foam?2.5+2*r3:mist?1.65:1.6,alpha,airborne,foam?2+sea.organicLoad:0);
     if(++count===SURF_PARTICLES&&!air)return;
    }
   }
  }
 }
}
