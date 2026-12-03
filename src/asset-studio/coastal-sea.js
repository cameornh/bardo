import {INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';

// An event calendar for one procedural coast. The Florida Panhandle has confirmed
// Noctiluca events, but no local census of nights with visible luminous surf.
function random(seed,salt){
 let n=Math.imul(seed^salt,0x85ebca6b);
 n=Math.imul(n^(n>>>13),0xc2b2ae35);
 return ((n^(n>>>16))>>>0)/4294967296;
}
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
// The two unused channels of the foam-history texture carry a periodic sample
// of bubble walls and discrete cells. The GPU filters both by projected area.
export function fillFoamDetail(bytes,n){
 const cells=4;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){
  const u=(x+.5)*cells/n,v=(y+.5)*cells/n;
  let closest=10,second=10,flash=0;
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   const a=Math.floor(u)+i,b=Math.floor(v)+j,key=(a&3)+4*(b&3);
   const dx=a+.14+.72*random(key,117)-u,dy=b+.14+.72*random(key,311)-v;
   const d=dx*dx+dy*dy;
   if(d<closest){second=closest;closest=d;}else if(d<second)second=d;
   flash=Math.max(flash,Math.exp(-d*(28+32*random(key,73))));
  }
  const k=4*(x+y*n);
  bytes[k+2]=Math.round(255*Math.exp(-10*(Math.sqrt(second)-Math.sqrt(closest))));
  bytes[k+3]=Math.round(255*flash);
 }
}
export function bloomConcentration(seed,day,hour=12){
 // A late-winter opportunity and an independent all-season incursion.
 // Gaps between events are as important as their duration.
 seed^=0x4e4f4354; // Independent survey stream for Noctiluca.
 const date=day-1+hour/24;
 let concentration=0;
 for(let i=0;i<2;i++){
  const salt=i*8219;
  if(random(seed,salt+137)>(i===0?.28:.19))continue;
  const peak=i===0?40+random(seed,salt+311)*45:random(seed,salt+311)*366;
  const distance=Math.abs(((date-peak+549)%366+366)%366-183);
  const duration=2+3*random(seed,salt+173);
  concentration=Math.max(concentration,smooth(1-distance/duration));
 }
 return concentration;
}

// One capped, advected foam memory per coastal spectrum. Its material lifetime
// depends on organic load. White tips at currently overturning crests are separate.
export class FoamHistory{
 constructor(n,band){
  this.n=n;this.band=band;this.last=-Infinity;this.mix=1;this.version=0;
  this.previous=new Float32Array(n*n);this.current=new Float32Array(n*n);
  // Two bracketing frames, each with an open-water and shallow-water fraction.
  // Mipmaps then average already breaking crests, including subpixel ones.
  this.breaking=new Uint8Array(4*n*n);
 }
 step(sea,t,band=this.band){
  const hz=6,tick=Math.floor(t*hz),n=this.n;
  const lifetime=1.1+5.4*sea.organicLoad;
  if(band===this.band&&sea.organicLoad>0&&sea.speed>0&&
    (tick<this.last||tick-this.last>6*lifetime*hz)){
   // Replay recent crests into the foam buffers, without stepping the world
   // or replacing the two live spectrum frames used by rendering and physics.
   const past=Object.create(band);
   past.frames=band.frames.map(a=>new Float32Array(a.length));
   past.imag=new Float32Array(band.imag.length);past.frame=-Infinity;
   this.last=-Infinity;
   for(let k=tick-Math.ceil(4*lifetime*hz);k<tick;k+=3){
    past.sampleTime(k/hz);this.step(sea,k/hz,past);
   }
  }
  this.mix=t*hz-tick;
  if(this.last===tick)return;
  [this.previous,this.current]=[this.current,this.previous];
  const elapsed=(tick-this.last)/hz,reset=elapsed<=0||elapsed>6*lifetime;
  if(reset||!sea.organicLoad)this.previous.fill(0);
  this.last=tick;this.version++;
  const cell=band.metres/n,dt=reset?1/hz:elapsed,retained=Math.exp(-dt/lifetime);
  const productionTime=lifetime*(1-retained);
  const normalX=INLAND_DIR_X*band.cos+INLAND_DIR_Z*band.sin;
  const normalZ=INLAND_DIR_Z*band.cos-INLAND_DIR_X*band.sin;
  const h0=band.frames[0],h1=band.frames[1],blend=band.mix;
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
   const i=x+n*z,h=h0[i]+(h1[i]-h0[i])*blend;
   const rise=(h1[i]-h0[i])*band.hz;
   const gx=h0[((x+1)&(n-1))+z*n]-h0[((x-1)&(n-1))+z*n];
   const gz=h0[x+((z+1)&(n-1))*n]-h0[x+((z-1)&(n-1))*n];
   const face=-(gx*normalX+gz*normalZ)/(2*cell),drive=rise+1.7*face;
   const crest=smooth((h-.02)/.30),ocean=crest*smooth((drive-.07)/.42);
   const shoal=Math.max(crest*smooth((drive+.02)/.28),smooth((h-.06)/.42)*smooth((face+.30*rise+.05)/.18));
   const activity=this.breaking,j=4*i;
   activity[j]=activity[j+2];activity[j+1]=activity[j+3];
   activity[j+2]=Math.round(255*ocean);activity[j+3]=Math.round(255*shoal);
   if(reset||!sea.speed){activity[j]=activity[j+2];activity[j+1]=activity[j+3];}
   if(!sea.organicLoad){this.current[i]=0;continue;}
   const produced=smooth((h-.09)/.32)*smooth((rise-.07)/.45);
   const vx=.019*sea.airX+.50*h, vz=.019*sea.airZ+1.05*h;
   const sx=x-dt*(band.cos*vx+band.sin*vz)/cell,sz=z-dt*(-band.sin*vx+band.cos*vz)/cell;
   const a=Math.floor(sx),b=Math.floor(sz),u=sx-a,v=sz-b;
   const left=a&(n-1),right=(a+1)&(n-1),lo=(b&(n-1))*n,hi=((b+1)&(n-1))*n;
   const p=this.previous;
   const old=(1-v)*((1-u)*p[lo+left]+u*p[lo+right])+v*((1-u)*p[hi+left]+u*p[hi+right]);
   this.current[i]=Math.min(1,old*retained+productionTime*1.8*produced);
  }
 }
}

export const WRACK_CAPACITY=128;
export function visitFloatingWrack(sea,eye,resource,visit){
 const land=sea.coastal?.land;
 if(!land||!(resource>0))return;
 const cell=3.7,range=20,offsetX=sea.driftX,offsetZ=sea.driftZ;
 const shoreAtEye=land.shoreDistance(eye.x,eye.z);
 if(shoreAtEye>34&&shoreAtEye<224)return;
 const ix=Math.floor((eye.x-offsetX)/cell),iz=Math.floor((eye.z-offsetZ)/cell);
 let count=0;
 for(let z=iz-6;z<=iz+6;z++)for(let x=ix-6;x<=ix+6;x++){
  const key=Math.imul(x,73856093)^Math.imul(z,19349663)^land.seed;
  const px=(x+random(key,151))*cell+offsetX,pz=(z+random(key,273))*cell+offsetZ;
  const fade=smooth((range-Math.hypot(px-eye.x,pz-eye.z))/4);
  if(!fade)continue;
  const across=-px*land.windDirZ+pz*land.windDirX;
  const row=.5+.5*Math.cos(.64*across+1.6*Math.sin(px*.083+pz*.051));
  if(random(key,491)>Math.min(.82,resource*(.025+.55*row**5)))continue;
  const shore=land.shoreDistance(px,pz);
  if(shore>9&&shore<249)continue;
  const angle=.3*Math.sin(.26*sea.time+random(key,713)*6)+random(key,91)*Math.PI;
  if(count>=WRACK_CAPACITY)return;
  visit(px,pz,.011+.014*random(key,601),angle,2.8+3.6*random(key,73),fade,random(key,313));
  count++;
 }
}

// Photographic whitecap coverage rises steeply with wind. This is an areal
// opportunity for wind-sea breaking. Local crest shape determines where it spills.
export function windWhitecapFraction(speed){
 return Math.min(.36,3.84e-6*Math.max(0,speed)**3.41);
}
