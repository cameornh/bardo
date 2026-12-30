import {resolvedFraction} from './island-shore/hydraulic-grid.js';
import {entrain} from './coastal-bubbles.js';
import {LOCAL_IMPULSE_REACH} from './ground-tools.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';
import {windAt} from './wind.js';
import {crestFrame,crestLevel,lipPoint} from './breaking-wave.js';
import {breakerHeave} from './wave-support.js';
import {ShoreBreak} from './shore-break.js';
import {Whitewater,foamLifetime} from './whitewater.js';
import {ShoreDeposits} from './shore-deposits.js';
import {FoamHistory} from './coastal-sea.js';
// A multiscale deep-water wind sea. Authoring units are metres and seconds.
export const OCEAN_SIZE = 32, TILE_METRES = 40, WAVE_HZ = 20;
const N = OCEAN_SIZE, TAU = Math.PI * 2, cell = TILE_METRES / N;
// FFT lattice indices are integers and its side is a power of two.
const wrap = x => x & (N - 1);
const BREAK_WIND=7;
const modulo=(i,n)=>i<0?(i%n+n)%n:i%n;
const reverse = Array.from({length:N}, (_,i) => parseInt(i.toString(2).padStart(5,'0').split('').reverse().join(''),2));
const cosine = Array.from({length:N}, (_,i)=>Math.cos(TAU*i/N));
const sine = Array.from({length:N}, (_,i)=>Math.sin(TAU*i/N));

// Incoming Gulf wave groups. Bound harmonics travel with their parent crest,
// giving it a steeper leading face and a longer, flatter trough. All terms
// are non-DC Fourier coefficients, so wave shape cannot change the tide.
const swellTrains=[[3,2,.56,.2],[3,3,.32,2.4],[4,2,.24,4.1]];
export const swellAmplitude=speed=>.82*(1-Math.exp(-speed/10));
export const swellProfile=phase=>Math.cos(phase)+.27*Math.cos(2*phase+.62);
export function gulfWaves(band,seed){
 return swellTrains.map(([x,z,weight,phase])=>{
  const k=TAU*Math.hypot(x,z)/band.metres,dx=x*band.cos-z*band.sin,dz=x*band.sin+z*band.cos;
  return {x,z,weight,phase:phase+TAU*((Math.imul(seed+1,x*12983+z*7447)>>>0)%65521)/65521,
   kx:dx*TAU/band.metres,kz:dz*TAU/band.metres,dx:dx/Math.hypot(x,z),dz:dz/Math.hypot(x,z),omega:Math.sqrt(9.81*k)};
 });
}

export function shoreExposure(d,decayLen){
 const tBay=Math.max(0,Math.min(1,(d-225)/45)),smoothBay=tBay*tBay*(3-2*tBay);
 const tBayWave=Math.max(0,Math.min(1,(d-225)/40)),smoothBayWave=tBayWave*tBayWave*(3-2*tBayWave);
 const decay=Math.max(1,decayLen||10.5);
 return {
  waveFactor:Math.max(.22,Math.exp(-Math.max(0,d)/decay),smoothBayWave*.65),
  tideFactor:Math.max(.74+.26*Math.exp(-Math.max(0,d)/24),smoothBay)
 };
}

// Unnormalised inverse transform: coefficients below are amplitudes in metres.
function inverseLine(real, imag, offset, stride) {
 for (let i=0;i<N;i++) {
  const a=offset+i*stride,b=offset+reverse[i]*stride;
  if(i<reverse[i]){[real[a],real[b]]=[real[b],real[a]];[imag[a],imag[b]]=[imag[b],imag[a]];}
 }
 for(let span=2;span<=N;span*=2)for(let base=0;base<N;base+=span)for(let j=0;j<span/2;j++){
  const a=offset+(base+j)*stride,b=a+stride*span/2,k=j*N/span;
  const r=real[b]*cosine[k]-imag[b]*sine[k], im=real[b]*sine[k]+imag[b]*cosine[k];
  real[b]=real[a]-r;imag[b]=imag[a]-im;real[a]+=r;imag[a]+=im;
 }
}

// Independent, differently oriented wave bands. World positions map to all three
// grids, so crossing a wrap in one band leaves the physical surface continuous.
export const WAVE_BANDS=[
 {metres:TILE_METRES,angle:0,amplitude:.56,hz:WAVE_HZ,seed:1701},
 {metres:96.7,angle:.483,amplitude:.96,hz:12,seed:3097},
 {metres:318.3,angle:-.732,amplitude:1.13,hz:6,seed:7331},
];
// Stationary probes keep one lattice address and two fractional weights
// per band. All probes on a patch can share the same contiguous allocation.
const tapSize=3;
// Keep spatial interpolation before the blend in time, including where
// a column or a moving probe straddles either end of the periodic grid.
function spectralHeight(band,a,u,v,flow){
 const p=band.frames[0],q=band.frames[1];
 const b=a-wrap(a)+wrap(a+1),c=(a+N)&(N*N-1),d=(b+N)&(N*N-1);
 const first=(p[a]*(1-u)+p[b]*u)*(1-v)+(p[c]*(1-u)+p[d]*u)*v;
 const last=(q[a]*(1-u)+q[b]*u)*(1-v)+(q[c]*(1-u)+q[d]*u)*v;
 if(flow)flow.y+=(last-first)*band.hz;
 return first+(last-first)*band.mix;
}
export class SpectralBand {
 constructor(config){
  Object.assign(this,config);this.cos=Math.cos(this.angle);this.sin=Math.sin(this.angle);
  this.frames=[new Float32Array(N*N),new Float32Array(N*N)];this.imag=new Float32Array(N*N);
  this.orbitalGain=1.65*Math.sqrt(TILE_METRES/this.metres);
  this.frame=-Infinity;this.time=0;this.version=0;
 }
 setWind(speed,heading){
  this.speed=speed;this.frame=-Infinity;
  const angle=heading*Math.PI/180-this.angle, wx=Math.cos(angle),wz=Math.sin(angle),L=speed*speed/9.81;
  this.modes=[];let energy=0,seed=this.seed;
  const random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)+.5)/4294967296;
  // Sample one half-plane, add its conjugate explicitly, and use deep-water dispersion.
  for(let iz=0;iz<N/2;iz++)for(let ix=1-N/2;ix<N/2;ix++){
   if(!iz&&ix<=0)continue;
   const k=TAU/this.metres*Math.hypot(ix,iz),aligned=(ix*wx+iz*wz)/Math.hypot(ix,iz);
   const a=Math.sqrt(-2*Math.log(random()))*Math.exp(-.5/(k*k*L*L)-.07*k*k)*aligned*aligned/(k*k);
   const phase=TAU*random(),omega=Math.sqrt(9.81*k)*(aligned>=0?-1:1);
   this.modes.push({a,phase,omega,index:wrap(ix)+N*iz,mirror:wrap(-ix)+N*wrap(-iz)});
   energy+=2*a*a;
  }
  const rms=.0028*speed*speed/(1+(speed/21)**3)**(2/3)*this.amplitude;
  for(const m of this.modes)m.a=energy>1e-20?m.a*rms/Math.sqrt(energy):0;
  this.sampleTime(this.time);
 }
 // Reconstruct only the incident part of this band for a line of shoals.
 // A conjugate pair has twice the stored amplitude. Use positive frequencies
 // here so phases have the same sign convention as the incoming swell.
 incidentModes(nx,nz,spacing){
  const modes=[];
  for(const m of this.modes){
   if(!m.a)continue;
   const i=m.index%N,j=Math.floor(m.index/N),sign=-Math.sign(m.omega);
   const x=(i>N/2?i-N:i)*sign*TAU/this.metres,z=j*sign*TAU/this.metres;
   const kx=x*this.cos-z*this.sin,kz=x*this.sin+z*this.cos;
   const normal=kx*nx+kz*nz,lateral=kx*nz-kz*nx;
   if(normal<=0||Math.abs(lateral)*spacing>=Math.PI)continue;
   // Alongshore box average across a sounding. Grazing waves carry
   // little normal flux into the face.
   const t=.5*lateral*spacing;
   const weight=2*m.a*normal/Math.hypot(kx,kz)*(t?Math.sin(t)/t:1);
   modes.push({kx,kz,phase:sign*m.phase,omega:Math.abs(m.omega),weight});
  }
  return modes;
 }
 fill(out,time){
  out.fill(0);this.imag.fill(0);
  if(!this.speed)return;
  for(const {a,phase,omega,index,mirror} of this.modes){
   const t=phase+omega*time,r=a*Math.cos(t),i=a*Math.sin(t);
   out[index]=out[mirror]=r;this.imag[index]=i;this.imag[mirror]=-i;
  }
  if(this.swell)for(const w of this.swell){
   const phase=w.phase-w.omega*time,base=this.swellAmplitude*w.weight*.5;
   for(let harmonic=1;harmonic<=2;harmonic++){
    const i=wrap(harmonic*w.x)+N*wrap(harmonic*w.z),j=wrap(-harmonic*w.x)+N*wrap(-harmonic*w.z);
    const a=harmonic===1?base:base*.27,p=harmonic===1?phase:2*phase+.62;
    const re=a*Math.cos(p),im=a*Math.sin(p);
    out[i]+=re;out[j]+=re;this.imag[i]+=im;this.imag[j]-=im;
   }
  }
  for(let i=0;i<N;i++)inverseLine(out,this.imag,N*i,1);
  for(let i=0;i<N;i++)inverseLine(out,this.imag,i,N);
 }
 sampleTime(t){
  this.time=t;const frame=Math.floor(t*this.hz);this.mix=t*this.hz-frame;
  if(frame===this.frame||(!this.speed&&Number.isFinite(this.frame)))return;
  if(frame===this.frame+1)this.frames.reverse();else this.fill(this.frames[0],frame/this.hz);
  this.fill(this.frames[1],(frame+1)/this.hz);this.frame=frame;this.version++;
 }
 sample(x,z,flow){
  const cell=this.metres/N;
  const gx=(this.cos*x+this.sin*z)/cell,gz=(-this.sin*x+this.cos*z)/cell,i=Math.floor(gx),j=Math.floor(gz),u=gx-i,v=gz-j;
  return spectralHeight(this,wrap(i)+N*wrap(j),u,v,flow);
 }
}

export const MAX_PARCELS=96;
function scoopWidth2(r,time){return (r.initialWidth2??.44**2)+.8*(time-r.t)**2;}
export function scoopProfile(r,time){
 // A spreading depression of fixed integral. Its deficit decreases as the lifted water returns.
 const width2=scoopWidth2(r,time);
 return {width2,depth:3*r.volume/(Math.PI*width2)};
}
export class WindSea {
 constructor(speed=0,heading=0,turbulence=0){
  this.bands=WAVE_BANDS.map(b=>new SpectralBand(b));this.driftX=0;this.driftZ=0;
  this.seaLevel=0;this.coastal=null;this.whitewater=new Whitewater();this.organicLoad=0;this.crests=[];this.ripples=[];this.drops=[];this.serial=0;this.breakTick=-1;this.time=0;this.setWind(speed,heading,turbulence);
 }
 setWind(speed,heading,turbulence=0){
  const meanChanged=this.speed!==speed||this.heading!==heading;
  this.speed=speed;this.heading=heading;this.turbulence=turbulence;
  this.wx=Math.cos(heading*Math.PI/180);this.wz=Math.sin(heading*Math.PI/180);
  if(meanChanged)for(const band of this.bands){
   band.swellAmplitude=swellAmplitude(speed);
   band.setWind(speed,heading);
  }
  this.updateAir();
 }
 get coastal(){return this.coast;}
 set coastal(value){
  this.coast=value;
  const land=value?.land;
  if(this.shoreBreak?.land!==land)this.shoreBreak=typeof land?.height==='function'?new ShoreBreak(this,land):null;
  const band=this.bands[1],seed=value?.land?.seed??(value?.land?0:null);
  if(seed===(band.swellSeed??null))return;
  band.swellSeed=seed;band.swell=seed===null?null:gulfWaves(band,seed);
  this.shoreDeposits=band.swell?new ShoreDeposits(band):null;
  this.foamHistory=band.swell?new FoamHistory(N,band):null;
  band.frame=-Infinity;band.sampleTime(this.time??0);
 }
 updateAir(){
  const air=windAt(this,this.time,0,0,this.gust??={}),angle=air.heading*Math.PI/180;
  this.airX=air.speed*Math.cos(angle);this.airZ=air.speed*Math.sin(angle);
 }
 sampleTime(t){
  const elapsed=t-this.time;
  this.time=t;this.updateAir();for(const band of this.bands)band.sampleTime(t);
  this.shoreDeposits?.advance(t,this.seaLevel);
  if(this.foamHistory){
   this.driftX+=.019*this.airX*elapsed;this.driftZ+=.019*this.airZ*elapsed;
   this.foamHistory.step(this,t);
  }
  for(const c of this.crests)c.frame=crestFrame(c,t-c.t);
 }
 coastalAttenuation(x,z){
  if(!this.coastal?.land)return {waveFactor:1,tideFactor:1};
  return shoreExposure(this.coastal.land.shoreDistance(x,z),this.coastal.waveDecayLen);
 }
 bulk(x,z,point){
  let h=0;
  if(point)h=this.surveyWaves(point);
  else for(const band of this.bands)h+=band.sample(x,z);
  const {waveFactor,tideFactor}=this.coastalAttenuation(x,z);
  return this.seaLevel*tideFactor+h*waveFactor;
 }
 flow(x,z,y,box){
  // The transport quadrature supplies a cached column and the resolved
  // circulation at this sample. Other callers gather from sparse faces.
  if(box){
   box.x+=box.mean.x;box.y+=box.mean.y;box.z+=box.mean.z;
   return box;
  }
  const local=this.pools?.get(x,z);
  // In an entirely resolved column the orbital and tide terms have
  // zero weight. Keep the vertical wake even in that case.
  if(local?.vx!=null&&resolvedFraction(local)===1){
   const flow={x:local.vx,y:0,z:local.vz};
   if(Number.isFinite(y)&&this.pools.wake?.rows.size)
    this.pools.wake.sample(x,y,z,flow,local.surface??this.height(x,z));
   return flow;
  }
  const flow={x:0,y:0,z:0};let along=0;
  for(const band of this.bands)along+=band.sample(x,z,flow)*band.orbitalGain;
  const {waveFactor}=this.coastalAttenuation(x,z);
  flow.x=this.wx*along;flow.z=this.wz*along;
  const band=this.bands[1];
  if(band.swell&&band.swellAmplitude>0)for(const w of band.swell){
   const phase=x*w.kx+z*w.kz+w.phase-w.omega*this.time;
   const displacement=band.swellAmplitude*w.weight*swellProfile(phase);
   flow.x+=displacement*(w.omega*w.dx-band.orbitalGain*this.wx);
   flow.z+=displacement*(w.omega*w.dz-band.orbitalGain*this.wz);
  }
  flow.x*=waveFactor;flow.z*=waveFactor;flow.y*=waveFactor;
  if(this.tideRate)this.coastal?.land?.addTidalCurrent?.(flow,x,z,this.tideRate);
  if(local?.vx!=null){
   const native=1-(local.finite??0);
   flow.x=flow.x*native+local.vx;flow.z=flow.z*native+local.vz;flow.y*=native;
  }
  // Without a depth this remains the background for column transport.
  if(Number.isFinite(y)&&this.pools?.wake?.rows.size)
   this.pools.wake.sample(x,y,z,flow,local?.surface??this.height(x,z));
  return flow;
 }
 // For stationary surveys only the geometry of the spectral samples
 // and local attenuation are constant. Both time slices, breakers,
 // disturbances and sparse hydraulics remain live at every evaluation.
 surveyStorage(count){
  return new Float64Array(count*this.bands.length*tapSize);
 }
 survey(x,z,taps=this.surveyStorage(1),index=0){
  const offset=index*this.bands.length*tapSize;
  let k=offset;
  for(const b of this.bands){
   const cell=b.metres/N,gx=(b.cos*x+b.sin*z)/cell,gz=(-b.sin*x+b.cos*z)/cell;
   const i=Math.floor(gx),j=Math.floor(gz);
   taps[k++]=wrap(i)+N*wrap(j);taps[k++]=gx-i;taps[k++]=gz-j;
  }
  const {waveFactor,tideFactor}=this.coastalAttenuation(x,z);
  return {x,z,basins:null,pan:null,waveFactor,tideFactor,taps,offset};
 }
 surveyWaves(point){
  const {taps}=point;
  let h=0,k=point.offset;
  for(let i=0;i<this.bands.length;i++){
   h+=spectralHeight(this.bands[i],taps[k++],taps[k++],taps[k++]);
  }
  return h;
 }
 surveyHeight(point,rings=this.ripples,batch){
  const base=this.seaLevel*point.tideFactor+this.surveyWaves(point)*point.waveFactor;
  return this.resolveHeight(point.x,point.z,base,this.ringHeight(point.x,point.z,base,rings),point,undefined,batch);
 }
 height(x,z){
  if(!this.pools?.cells.size){
   const open=this.openHeight(x,z);
   return (this.pools?.basins??this.restingWater)?.surface(x,z,open)??open;
  }
  // The breaker chooses its upper crossing from the ring-displaced sea.
  // A distant scoop must not change that choice. Only the underlying
  // level is blended, so contact ripples can also run across puddles.
  const base=this.bulk(x,z),wave=this.ringHeight(x,z,base);
  return this.resolveHeight(x,z,base,wave);
 }
 // The long swell transports the surrounding water. The extra load
 // of a short breaker acts on a float with its own response time.
 supportHeight(x,z,tau,body){
  const base=this.bulk(x,z),wave=this.ringHeight(x,z,base);
  return this.resolveHeight(x,z,base,wave,null,breakerHeave(this,x,z,tau,body));
 }
 resolveHeight(x,z,base,wave,point,lift,batch){
  const p=this.pools;
  if(!p?.cells.size||p.outside?.(x,z)){
   const open=lift==null?this.withCrests(x,z,wave,wave,batch):wave+lift;
   return (p?.basins??this.restingWater)?.surface(x,z,open,point)??open;
  }
  return p.surface(x,z,lift==null?this.withCrests(x,z,base,wave,batch):base+lift,point,batch?.empty)+(wave-base);
 }
 openHeight(x,z,rings=true,point,batch){
  const base=rings?this.baseHeight(x,z):this.bulk(x,z,point);
  return this.withCrests(x,z,base,base,batch);
 }
 withCrests(x,z,y,reference=y,batch){
  if(this.shoreBreak)y+=this.shoreBreak.height(x,z,reference,batch?.sites);
  const crests=batch?.crests??this.crests;
  for(let i=0;i<crests.length;i++)y+=crestLevel(crests[i],x,z);
  return y;
 }
 baseHeight(x,z){
  return this.ringHeight(x,z,this.bulk(x,z));
 }
 ringHeight(x,z,y=0,rings=this.ripples){
  for(let i=0;i<rings.length;i++){
   const p=rings[i],dx=x-p.x,dz=z-p.z,age=this.time-p.t,r2=dx*dx+dz*dz;
   if(p.scoop){
    const width2=scoopWidth2(p,this.time);
    if(r2>width2*(1+1e-14))continue;
    const dist=Math.hypot(dx,dz),depth=3*p.volume/(Math.PI*width2);
    y-=depth*Math.max(0,1-dist*dist/width2)**2;continue;
   }
   if(age>=0&&p.attenuation>=0){
    // Four metres past the ring, exp(-3*q*q) is below 1.43e-21.
    // If that cannot change even the last bit of y, skip the transcendental
    // functions. Near a zero crossing use the full underflow radius.
    const extent=Math.abs(y)>5e-5*Math.abs(p.a)?4:16,outer=2*age+extent,inner=2*age-extent;
    if(r2>outer*outer||inner>0&&r2<inner*inner)continue;
   }
   const dist=Math.hypot(dx,dz),q=dist-2*age;
   y+=p.a*Math.cos(6*q)*Math.exp(-3*q*q-1.3*age-dist*p.attenuation);
  }
  return y;
 }
 ripple(x,z,a,scoop=false,reach=LOCAL_IMPULSE_REACH){
  if(this.ripples.length>=12){
   const oldestWave=this.ripples.findIndex(p=>!p.scoop||p.volume<=1e-8);
   if(oldestWave<0&&!scoop)return;
   this.ripples.splice(Math.max(0,oldestWave),1);
  }
  const ring={x,z,t:this.time,a,scoop,attenuation:1/reach,volume:0};this.ripples.push(ring);return ring;
 }
 reset(){
  this.mergedVolume=0;this.impactAir=this.dropAir=null;this.breakOrigin=null;
  this.crests.length=0;this.pastCrests=undefined;this.whitewater.reset();this.release();this.breakTick=-1;this.serial=0;this.ripples.length=0;this.drops.length=0;
  if(this.shoreDeposits)this.shoreDeposits.tick=null;
  if(this.foamHistory)this.foamHistory.last=-Infinity;
  this.sampleTime(0);this.driftX=0;this.driftZ=0;
 }
 appendDrop(drop){
  if(this.drops.length>=MAX_PARCELS){
   const index=this.drops.findIndex(p=>!p.held&&!p.flow&&!this.cavities?.at(p));
   if(index<0)return;
   this.returnDrop(this.drops[index]);this.drops.splice(index,1);
  }
  this.drops.push(drop);return true;
 }
 random(crest){
  const sequence=crest?.serial==null?this:crest;
  const a=Math.sin(++sequence.serial*127.1)*43758.5453;
  return a-Math.floor(a);
 }
 splash(x,z,strength=1,dx=0,dz=0,reach=LOCAL_IMPULSE_REACH,measure=false){
  if(!(strength>0))return;
  entrain(this,x,z,strength,.24*dx,.24*dz);
  const y=this.height(x,z);this.ripple(x,z,.14*Math.min(1.8,strength),false,reach);
  let volume=0,work=0;
  for(let i=0;i<8;i++){
   const a=this.random()*TAU,spread=(.16+.7*this.random())*Math.sqrt(strength);
   const vx=spread*Math.cos(a)+dx,vz=spread*Math.sin(a)+dz;
   const vy=(1.35+2*this.random())*Math.sqrt(strength),r=(.029+.058*this.random())*Math.sqrt(strength);
   if(this.appendDrop({x:x+vx*.018,y:y+.035,z:z+vz*.018,vx,vz,vy,r,foam:.25})&&measure){
    const v=4*Math.PI/3*r**3;
    volume+=v;work+=v*(vx*vx+vy*vy+vz*vz);
   }
  }
  if(volume>0)return {volume,speed:Math.sqrt(work/volume)};
 }
 breakCrest(x,z,energy,dx,dz,windCrest=false,radius=Infinity){
  if(this.bedHeight&&this.bedHeight(x,z)>=this.height(x,z))return;
  const norm=Math.hypot(dx,dz);if(norm<.01||energy<=0||this.crests.length>=16)return;
  dx/=norm;dz/=norm;
  const width=Math.min(.74,.12+energy*.23,radius*.63);
  if(width<.035)return;
  const span=Math.min(width*(windCrest?5.3:3.5),radius*1.35);
  // Several contacts on the same front reinforce one rolling wave.
  if(this.crests.some(c=>{
   const rx=x-c.frame.x,rz=z-c.frame.z;
   return c.dx*dx+c.dz*dz>.25&&Math.abs(rx*dx+rz*dz)<(width+c.width)*.9&&Math.abs(rz*dx-rx*dz)<.8*(span+c.span);
  }))return;
  const speed=Math.min(3.2,Math.sqrt(9.81*width)*(.7+.14*energy));
  const c={x,z,dx,dz,t:this.time,width,speed,span,curvature:.24,travelSpeed:speed*.46,windCrest,emitted:-1};
  // One candidate per wind survey. Scatter belongs to that event,
  // independent of how far back replay started or when a hand splashed.
  if(windCrest&&this.breakOrigin)c.serial=Math.imul(this.breakTick,0x9e3779b1)^this.breakOrigin.seed;
  c.skew=(this.random(c)-.5)*.28;
  c.phase=this.random(c)*TAU;
  c.duration=.66+.22*Math.sqrt(width)+.12*this.random(c);
  if(windCrest){
   // Follow the existing spectral ridge on both sides of the breaking point.
   // Its path and phase speed come from the water which is already moving here.
   const ridge=s=>{
    const px=x-dz*span*s,pz=z+dx*span*s;
    const back=this.bulk(px-dx*cell,pz-dz*cell),mid=this.bulk(px,pz),front=this.bulk(px+dx*cell,pz+dz*cell);
    return Math.max(-.54,Math.min(.54,(front-back)*cell/(2*Math.max(.04,2*mid-front-back)*width)));
   };
   const left=ridge(-1),right=ridge(1);
   c.curvature=(left+right)*.5;c.skew=(right-left)*.5;
   const slope=(this.bulk(x,z)-this.bulk(x+dx*cell,z+dz*cell))/cell;
   const rise=this.flow(x+.6*dx*cell,z+.6*dz*cell).y;
   c.travelSpeed=Math.max(.5,Math.min(6,rise/Math.max(.08,slope)));
  }
  c.frame=crestFrame(c,0);this.crests.push(c);
  // The root is a contact marker. The visible lip is a single continuous surface.
  this.appendDrop({x,y:this.height(x,z)-.03,z,vx:0,vy:0,vz:0,r:.02,crest:c,u:0,lateral:0,windCrest});
 }
 // Fixed physical patch on the exposed side of the coast. The survey
 // origin can be an inland pond. Resolve wind breakers offshore, including
 // when initially calm water is later exposed to a gust.
 prepareWindSea(){
  const land=this.coastal?.land;
  if(!land||this.breakOrigin||this.time!==0||this.breakTick!==-1||
     this.crests.length||this.drops.length||this.ripples.length)return;
  const distance=Math.max(0,land.shoreDistance(0,0)+.8*TILE_METRES);
  this.breakOrigin={x:-distance*INLAND_DIR_X,z:-distance*INLAND_DIR_Z,seed:land.seed};
  if(this.speed<BREAK_WIND)return;
  // Replay only the finite-lived particles and crests. A separate sea
  // keeps the independent shore, foam and sediment clocks at their real
  // phase and cannot disturb live pools, grips, sounds or collision events.
  const prior=new WindSea(this.speed,this.heading,this.turbulence);
  prior.seaLevel=this.seaLevel;prior.tideRate=this.tideRate;
  prior.coastal=this.coastal;prior.bedHeight=this.bedHeight;
  prior.foamHistory=prior.shoreDeposits=null;
  if(prior.shoreBreak)prior.shoreBreak.fixedBed=true;
  prior.breakOrigin=this.breakOrigin;prior.organicLoad=this.organicLoad;
  // Less than a second on the lip, then spray, a possible secondary
  // bubble plume (5 s) or long-lived organic foam.
  const seconds=Math.ceil(2+Math.max(5,foamLifetime(this.organicLoad,1)));
  prior.time=-seconds;
  for(let i=1-120*seconds;i<=0;i++)prior.advance(i/120-prior.time);
  this.crests=prior.crests;this.pastCrests=prior.pastCrests;this.drops=prior.drops;this.dropAir=prior.dropAir;
  this.whitewater=prior.whitewater;this.breakTick=prior.breakTick;
 }
 advanceBreakers(){
  const tick=Math.floor(this.time*8);if(this.breakTick===tick)return;this.breakTick=tick;
  if(this.speed<BREAK_WIND)return;
  // Wind searches a physical patch independently of tool and contact events.
  const threshold=.13/(1+.23*this.turbulence*Math.sin(this.time*1.31));
  let best=threshold,bx=0,bz=0,sideSlope=0;
  for(let j=0;j<24;j++){
   const index=modulo(tick*73+j*137,N*N);
   const x=(this.breakOrigin?.x??0)+(index%N-N/2+modulo(tick*31+j*13,53)/53)*cell*1.6;
   const z=(this.breakOrigin?.z??0)+(Math.floor(index/N)-N/2+modulo(tick*23+j*29,61)/61)*cell*1.6;
   const crest=this.bulk(x,z),front=this.bulk(x+this.wx*cell,z+this.wz*cell);
   const back=this.bulk(x-this.wx*cell,z-this.wz*cell);
   const steepness=(crest-front)/cell;
   if(crest>0&&crest>=back&&steepness>best){
    const peak=cell*.5*(front-back)/Math.max(.001,2*crest-front-back);
    best=steepness;bx=x+peak*this.wx;bz=z+peak*this.wz;
    sideSlope=(this.bulk(x-this.wz*cell,z+this.wx*cell)-this.bulk(x+this.wz*cell,z-this.wx*cell))/(2*cell);}
  }
  if(best>threshold)this.breakCrest(bx,bz,Math.min(2.5,best*4),this.wx*best+this.wz*sideSlope,this.wz*best-this.wx*sideSlope,true);
 }
 returnDrop(d){
  if(d.poolVolume)this.pools?.land(d);
  if(d.scoop){d.scoop.volume=Math.max(0,d.scoop.volume-4*Math.PI*d.r**3/3);d.scoop=null;}
 }
 lift(x,z,radius=.35){
  this.release();
  if(this.pools)return this.pools.lift({x,y:this.height(x,z),z},radius);
  const y=this.height(x,z),scoop=this.ripple(x,z,0,true);
  this.held=[];this.grip={x,y,z,t:this.time,vx:0,vy:0,vz:0};
  for(let i=0;i<10;i++){
   const a=i*2.3999632,r=radius*.20*Math.sqrt(i),offset=[Math.cos(a)*r,radius*.17*Math.sin(a),Math.sin(a)*r];
   const drop={x:x+offset[0],y:y+offset[1],z:z+offset[2],r:radius*(.30+.15*this.random()),vx:0,vy:0,vz:0,held:true};
   drop.scoop=scoop;scoop.volume+=4*Math.PI*drop.r**3/3;
   this.held.push({drop,offset});this.appendDrop(drop);
  }
 }
 // Integrate ten horizontal slices of the actual grab sphere. On level beds
 // and water the slice volumes are exact, including a thin cap or a submerged hand.
 // One horizontal sample per slice follows local variations in the shore and waves.
 liftSphere(point,radius,bedHeight){
  if(this.pools)return this.pools.lift(point,radius,bedHeight);
  let scoop,removed=0,maxDepth=0;
  const slices=10;
  for(let i=0;i<slices;i++){
   const lo=radius*(2*i/slices-1),hi=radius*(2*(i+1)/slices-1);
   const angle=i*2.39996323;
   const radial=Math.sqrt(((i*.618034+.5)%1)*(radius*radius-Math.max(lo*lo,hi*hi)));
   const dx=Math.cos(angle)*radial,dz=Math.sin(angle)*radial,x=point.x+dx,z=point.z+dz;
   const bed=bedHeight?.(x,z)??-Infinity,surface=this.height(x,z);
   const bottom=Math.max(lo,bed-point.y),top=Math.min(hi,surface-point.y);
   if(top<=bottom)continue;
   const volume=Math.PI*(top-bottom)*(radius*radius-(top*top+top*bottom+bottom*bottom)/3);
   const y=(bottom+top)/2;
   const drop={x,y:point.y+y,z,r:Math.cbrt(3*volume/(4*Math.PI)),vx:0,vy:0,vz:0,held:true};
   if(!this.appendDrop(drop)){
    // All parcel slots are held. Combine two with the same source deficit
    // so the hand can still withdraw the whole intersected water volume.
    if(!this.mergeHeldDrops())break;
    this.appendDrop(drop);
   }
   if(!scoop){
    if(!this.held){this.held=[];this.grip={x:point.x,y:point.y,z:point.z,t:this.time,vx:0,vy:0,vz:0};}
    scoop=this.ripple(point.x,point.z,0,true);
   }
   this.held.push({drop,offset:[dx,y,dz]});drop.scoop=scoop;
   removed+=volume;maxDepth=Math.max(maxDepth,surface-bed);
  }
  if(!scoop)return false;
  // All columns sample the surface before applying this withdrawal.
  scoop.volume=removed;
  // Spread a large withdrawal across enough surface area to fit in the
  // sampled water column. Its integrated deficit still equals the held volume.
  scoop.initialWidth2=Math.max(.44**2,3*removed/(Math.PI*Math.min(radius,maxDepth)));
  return true;
 }
 mergeHeldDrops(){
  const sources=new Map();
  for(const [i,entry] of (this.held??[]).entries()){
   const d=entry.drop,source=this.ripples.includes(d.scoop)?d.scoop:null;
   const other=sources.get(source);
   if(!other){sources.set(source,entry);continue;}
   const kept=other.drop,combined=kept.r**3+d.r**3,share=d.r**3/combined;
   // An expired surface depression no longer contributes a visible deficit.
   if(!source){this.returnDrop(kept);this.returnDrop(d);}
   for(const [index,axis] of ['x','y','z'].entries()){
    kept[axis]+=(d[axis]-kept[axis])*share;
    other.offset[index]+=(entry.offset[index]-other.offset[index])*share;
   }
   if(d.poolVolume)kept.poolVolume=(kept.poolVolume??0)+d.poolVolume;
   kept.r=Math.cbrt(combined);
   this.held.splice(i,1);this.drops.splice(this.drops.indexOf(d),1);
   return true;
  }
  return false;
 }
 grabDrops(point,radius){
  const candidates=this.drops.filter(d=>!d.held&&!d.crest&&Math.hypot(d.x-point.x,d.y-point.y,d.z-point.z)<radius+d.r);
  if(!candidates.length)return false;
  if(!this.held){this.held=[];this.grip={x:point.x,y:point.y,z:point.z,t:this.time,vx:0,vy:0,vz:0};}
  for(const drop of candidates){
   this.shoreWater?.release(drop);
   drop.held=true;this.held.push({drop,offset:[drop.x-point.x,drop.y-point.y,drop.z-point.z]});
  }
  return true;
 }
 moveLift(p,collide){
  if(!this.held)return;
  const g=this.grip,dt=Math.max(1/60,this.time-g.t);
  for(const axis of ['x','y','z'])g['v'+axis]=Math.max(-3,Math.min(3,(p[axis]-g[axis])/dt));
  Object.assign(g,{x:p.x,y:p.y,z:p.z,t:this.time});
  for(const {drop,offset} of this.held){
   const from={x:drop.x,y:drop.y,z:drop.z},lag=Math.max(0,.16-drop.r)*.46;
   drop.x=p.x+offset[0]-g.vx*lag;drop.y=p.y+offset[1]-g.vy*lag;drop.z=p.z+offset[2]-g.vz*lag;collide?.(drop,from);
  }
 }
 release(){
  if(this.held?.length)this.releaseSerial=(this.releaseSerial??0)+1;
  for(const {drop} of this.held||[]){drop.releaseId=this.releaseSerial;drop.held=false;drop.vx=this.grip.vx;drop.vy=this.grip.vy;drop.vz=this.grip.vz;}
  this.held=null;this.grip=null;
 }
 advance(dt,collide,onHit,air){
  this.sampleTime(this.time+dt);
  this.advanceBreakers();
  // Retain spent impulses for the heave tail (8 tau < 1.5 s for
  // half-metre crowns). They no longer produce foam or collisions.
  if(this.pastCrests)for(let i=this.pastCrests.length-1;i>=0;i--){
   const c=this.pastCrests[i];
   if(this.time-c.t-c.duration>1.5)this.pastCrests.splice(i,1);
  }
  for(let k=this.crests.length-1;k>=0;k--){
   const c=this.crests[k],age=this.time-c.t;
   if(age>=c.duration){
    (this.pastCrests??=[]).push(c);
    this.crests.splice(k,1);continue;
   }
   const emission=Math.floor(age/(.063+.015*Math.cos(c.phase)));
   if(emission!==c.emitted){c.emitted=emission;this.whitewater.emit(this,c,age);}
  }
  this.whitewater.advance(this,dt);
  this.ripples=this.ripples.filter(p=>p.scoop?p.volume>1e-8&&scoopProfile(p,this.time).depth>.0002:this.time-p.t<3);
  const relaxHeld=hand=>{
   if(!hand?.held)return;
   const relax=1-Math.exp(-12*dt),g=hand.grip;
   for(const axis of ['vx','vy','vz'])g[axis]*=1-relax;
   for(const {drop,offset} of hand.held){
    const from={x:drop.x,y:drop.y,z:drop.z};
    drop.x+=(g.x+offset[0]-drop.x)*relax;drop.y+=(g.y+offset[1]-drop.y)*relax;drop.z+=(g.z+offset[2]-drop.z)*relax;collide?.(drop,from);
   }
  };
  relaxHeld(this);relaxHeld(this.parkedHand);
  for(let i=this.drops.length-1;i>=0;i--){
   const d=this.drops[i];
   if(d.held||this.shoreWater?.contacts.has(d))continue;
   if(d.crest){
    const c=d.crest,age=this.time-c.t;
    if(age<c.duration*.57){const p=lipPoint(c,0,0,age);d.x=p.x;d.z=p.z;d.y=this.height(p.x,p.z)-.03;continue;}
    // A single irregular liquid fragment can peel away behind the thinner spray.
    const p=lipPoint(c,.45*Math.sin(c.phase),.70,age);
    d.x=p.x;d.z=p.z;d.y=this.baseHeight(p.baseX,p.baseZ)+p.y;d.r=Math.min(.055,c.width*.09)*(.6+.65*this.random(c));
    d.vx=c.dx*c.speed;d.vz=c.dz*c.speed;d.vy=c.speed*1.15;d.foam=.28;d.crest=null;
   }
   const local=air?.sample(d.x,d.y,d.z);
   const speed=local?Math.hypot(local.x,local.y,local.z):this.speed;
   const drag=1-Math.exp(-dt*.009*speed/Math.max(.05,d.r));
   d.vx+=((local?.x??this.airX*.26)-d.vx)*drag;
   d.vz+=((local?.z??this.airZ*.26)-d.vz)*drag;
   if(local)d.vy+=(local.y-d.vy)*drag;
   const finite=this.shoreWater&&(d.poolVolume||d.flow||d.releaseId);
   const from=collide||finite?{x:d.x,y:d.y,z:d.z}:null;
   d.vy-=9.81*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.z+=d.vz*dt;
   if(finite){
    if(this.shoreWater.collide(d,from)){this.drops.splice(i,1);continue;}
    if(this.shoreWater.contacts.has(d))continue;
   }
   if(collide)collide(d,from,onHit);
   if(this.cavities?.at(d))continue;
   if(this.bedHeight&&d.vy<0&&d.y-d.r<=this.bedHeight(d.x,d.z)&&this.bedHeight(d.x,d.z)>this.height(d.x,d.z)){
    onHit?.(d,-d.vy,true);this.drops.splice(i,1);this.returnDrop(d);continue;}
   if(d.vy<0&&d.y+d.r<=this.height(d.x,d.z)){
    if(d.r>.045)entrain(this,d.x,d.z,Math.min(.24,-d.vy*d.r*.45),.14*d.vx,.14*d.vz,true);
    onHit?.({x:d.x,y:this.height(d.x,d.z)+.006,z:d.z,r:d.r,releaseId:d.releaseId},-d.vy,false);this.returnDrop(d);this.drops.splice(i,1);if(d.r>.065&&!d.windCrest&&i%3===0)this.ripple(d.x,d.z,Math.min(.023,d.r*.12));}
  }
 }
}
