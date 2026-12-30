import {INLAND_DIR_X,INLAND_DIR_Z} from './coastal-climate.js';
import {windAt} from './wind.js';
import {DRIFT_METRES,driftOffsetX,driftOffsetZ} from './coastal-drift.js';
import {isDrySandAt, waterSurfaceHeight} from './wetland.js';

// Bed stores metres of loose material above the reference substrate. Airborne
// load uses the same units per cell, so transfers conserve volume exactly.
export const SAND_SIDE=32,SAND_METRES=DRIFT_METRES,SAND_CAP=320;
const N=SAND_SIDE,CELL=SAND_METRES/N,BASE=.34;
// The periodic solver has 32 cells per axis, including at negative coordinates.
const index=(x,z)=>(x&(N-1))+N*(z&(N-1));
const wrap=x=>x-Math.floor(x/SAND_METRES)*SAND_METRES;
export function entrainment(m){return 4.3*Math.sqrt(m.density/1600)+m.moisture*32+Math.sqrt(m.cohesion+m.adhesion)*.25;}
export function repose(m){return Math.min(2.2,.22+.65*m.friction+.55*m.moisture+.003*Math.sqrt(m.cohesion));}
export function launchGrain(x,y,z,load,wind,wx,wz,excess,random){
 const noise=random(),cross=(random()-.5)*.6,along=wind.speed*(.045+.09*noise);
 return {x,y:y+.013,z,load,r:.009+.011*noise,vx:along*wx-cross*wz,
  vz:along*wz+cross*wx,vy:.4+Math.sqrt(excess)*(.25+.22*random())};
}
export function driftGrain(g,dt,wind,wx,wz){
 const drag=1-Math.exp(-2.7*dt);
 g.vx+=(wx*.19*wind.speed-g.vx)*drag;g.vz+=(wz*.19*wind.speed-g.vz)*drag;
 g.x+=g.vx*dt;g.z+=g.vz*dt;g.y+=g.vy*dt-4.905*dt*dt;g.vy-=9.81*dt;
}
export class WindSand{
 constructor(landscape=null){this.landscape=landscape;this.reset();}
 reset(){
  this.bed=new Float64Array(N*N);this.substrate=new Float64Array(N*N);this.delta=new Float64Array(N*N);
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
   const a=2*Math.PI*x/N,b=2*Math.PI*z/N;
   const rough=Math.sin(2*a+b+.7*Math.cos(2*b))*.55+.32*Math.cos(a-2*b)+.13*Math.sin(5*a-3*b);
   this.substrate[index(x,z)]=rough;
   this.bed[index(x,z)]=BASE+.011*rough;
  }
  this.grains=[];this.credit=0;this.seed=1733;this.version=0;this.clock=0;this.lastWindSpeed=0;
  this.aeolian=null;this.depositionSeed=null;this.depositedBed=null;this.airEstablished=false;this.fetch=0;
 }
 prepareCoast(material){
  const land=this.landscape,climate=land?.depositionHabitat?.climate;
  if(!climate||!material||land.seed===this.depositionSeed)return;
  this.depositionSeed=land.seed;
  if(climate.prevailingWindSpeed<=entrainment(material))return;
  // Start near a steady flux of sand across the windward and sheltered faces.
  // Under a given flux, faster-eroding patches carry a thinner mobile layer.
  let total=0;
  for(let i=0;i<this.bed.length;i++)total+=this.bed[i]=1/(1+.86*this.substrate[i]);
  const scale=BASE*this.bed.length/total;
  for(let i=0;i<this.bed.length;i++)this.bed[i]*=scale;
  // Include slope, lee shelter and diffusion using the ordinary conservative
  // transfer. Its advective and diffusive fluxes share the same excess factor.
  const heading=climate.prevailingWindHeading*Math.PI/180,wx=Math.cos(heading),wz=Math.sin(heading);
  for(let i=0;i<240;i++)this.transfer(wx,wz,1,material,5);
  this.depositedBed=this.bed.slice();
 }
 // Called once on a new live coast after the wetness, tide and wind
 // shelter are known. Include entire flights at the 120 Hz physics rate.
 // Even at the shear cap the highest level-bed arc lasts under 0.9 s.
 prepareAirborne(material,wind){
  if(this.airEstablished||!this.landscape||!wind||!material)return;
  this.prepareCoast(material);
  this.airEstablished=true;
  // The periodic bed repeats across a real cross-shore survey. Sample
  // from the survey origin towards the Gulf, rather than from the single
  // 12 m square at the origin (often an entirely flooded interdune pond).
  this.fetch=Math.max(SAND_METRES,this.landscape.shoreDistance(0,0));
  this.lastWindSpeed=wind.speed;
  if(wind.speed*(1+.46*(wind.turbulence??0))<=entrainment(material))return;
  this.seed^=Math.imul(this.landscape.seed,0x9e3779b1);
  // Arrival is independent of the launch and bed-transfer clocks.
  this.credit=this.random();
  this.clock=.08*this.random();
  const gust={};
  for(let i=180;i>0;i--)this.advance(1/120,windAt(wind,-i/120,0,0,gust),material);
  this.depositedBed=this.bed.slice();
 }
 // Track a ballistic arc in metres. Keep periodic coordinates for the
 // transport ledger and instanced copies, using the same two shears as
 // driftLayer. A flight that crosses a tile edge stays on its actual slope.
 projectFlight(g,bed){
  g.worldX=g.x;g.worldY=g.y;g.worldZ=g.z;
  const x=g.x+driftOffsetX(g.z);
  g.z=wrap(g.z+driftOffsetZ(x));g.x=wrap(x);g.y-=bed;
 }
 random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
 height(x,z){return this.driftHeight(x,z)+(this.landscape?.height(x,z)??0);}
 driftHeight(x,z,bed=this.bed,site){
  const h=this.aeolian?.sample(x,z,1,1,bed===this.depositedBed,site)??0;
  return h+this.driftLayer(x,z,bed);
 }
 // Coordinates of a world-fixed measurement in the moving sand field.
 // Only addresses are constant. Always read the current transport bed.
 driftSite(x,z){
  const open=this.aeolian?.screens?.exposure(x,z);
  if(this.landscape){x+=driftOffsetX(z);z+=driftOffsetZ(x);}
  const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v);
  const site={u:u-i,v:v-j,a:index(i,j),b:index(i+1,j),c:index(i,j+1),d:index(i+1,j+1)};
  if(open!==undefined)site.open=open;
  return site;
 }
 driftAt({u,v,a,b,c,d,open=1},h=this.bed){
  return open*((1-v)*((1-u)*h[a]+u*h[b])+v*((1-u)*h[c]+u*h[d])-BASE);
 }
 driftLayer(x,z,bed=this.bed){
  const open=this.aeolian?.screens?.exposure(x,z)??1;
  if(this.landscape){x+=driftOffsetX(z);z+=driftOffsetZ(x);}
  return open*this.transportHeight(x,z,bed);
 }
 transportHeight(x,z,h=this.bed){
  const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  return (1-b)*((1-a)*h[index(i,j)]+a*h[index(i+1,j)])+b*((1-a)*h[index(i,j+1)]+a*h[index(i+1,j+1)])-BASE;
 }
 transfer(windX,windZ,excess,mat,dt){
  const h=this.bed,d=this.delta;d.fill(0);
  const sx=Math.sign(windX),sz=Math.sign(windZ),limit=repose(mat)*CELL;
  const strength=Math.min(.16,excess*.0022)*dt;
  for(let z=0;z<N;z++)for(let x=0;x<N;x++){
   const i=index(x,z),downX=index(x+sx,z),downZ=index(x,z+sz);
   const upX=index(x-sx,z),upZ=index(x,z-sz);
   const shelter=((h[upX]-h[downX])*Math.abs(windX)+(h[upZ]-h[downZ])*Math.abs(windZ))/(2*CELL);
   // Exposed windward faces supply a longer saltation flux. Sheltered lee
   // faces trap incoming grains. Small bed variations seed migrating ridges.
   const exposed=Math.max(.08,Math.min(2.5,1+.86*this.substrate[i]-.50*shelter));
   const amount=Math.min(h[i]*.18,strength*exposed*h[i]/BASE);
   const norm=Math.abs(windX)+Math.abs(windZ)||1;
   d[i]-=amount;d[downX]+=amount*Math.abs(windX)/norm;d[downZ]+=amount*Math.abs(windZ)/norm;
   for(const j of [index(x+1,z),index(x,z+1)]){
    const diff=h[i]-h[j],slip=Math.sign(diff)*Math.max(0,Math.abs(diff)-limit)*.12+diff*Math.min(.035,excess*dt*.006);
    d[i]-=slip;d[j]+=slip;
   }
  }
  for(let i=0;i<h.length;i++)h[i]+=d[i];this.version++;
 }
 advance(dt,wind,material){
  if(dt<=0)return;
  this.prepareCoast(material);
  this.airEstablished=true;
  this.lastWindSpeed=wind?.speed||0;
  const angle=wind.heading*Math.PI/180,wx=Math.cos(angle),wz=Math.sin(angle);
  const rainWet=Math.max(0,Math.min(1,this.landscape?.surfaceWetness??0));
  const effMaterial=rainWet>0.01?{...material,moisture:Math.min(1,(material.moisture||0)+rainWet*0.42)}:material;
  const rawExcess=Math.max(0,wind.speed-entrainment(effMaterial));
  const stabMult=Number.isFinite(this.landscape?.sandMobilityMultiplier)?Math.max(0.5,Math.min(1.6,this.landscape.sandMobilityMultiplier)):1.0;
  const excess=Math.min(70,rawExcess*stabMult*(1-0.82*rainWet));
  if(this.aeolian?.advance(dt,wx,wz,excess))this.version++;
  this.clock+=dt;
  if(this.clock>=.08){if(excess||this.grains.length)this.transfer(wx,wz,excess,effMaterial,Math.min(.15,this.clock));this.clock%=.08;}
  this.credit=excess?Math.min(24,this.credit+dt*excess*11):0;
  for(let i=this.grains.length-1;i>=0;i--){
   const g=this.grains[i];
   if(this.fetch){g.x=g.worldX;g.y=g.worldY;g.z=g.worldZ;}
   driftGrain(g,dt,wind,wx,wz);
   if(!this.fetch){g.x=wrap(g.x);g.z=wrap(g.z);}
   else if(this.aeolian?.screens?.intercept(g.worldX,g.worldZ,g.worldY,g.x,g.z,g.y)){
    // Inelastic impact. Return this grain to its last unobstructed column.
    g.x=g.worldX;g.z=g.worldZ;g.y=g.worldY;
    this.projectFlight(g,this.landscape.height(g.x,g.z));
    this.bed[index(Math.round(g.x/CELL),Math.round(g.z/CELL))]+=g.load;
    this.grains.splice(i,1);this.version++;continue;
   }
   const x=g.x,z=g.z;
   let hitWater=false;
   if(this.landscape){
    const bed=this.landscape.height(x,z);
    if(this.fetch)this.projectFlight(g,bed);
    const wSurf=waterSurfaceHeight(this.landscape,x,z,this.lastWindSpeed);
    if(bed<wSurf+0.04||bed+g.y<=wSurf)hitWater=true;
   }
   if(hitWater||g.y<=this.driftHeight(x,z)){this.bed[index(Math.round(g.x/CELL),Math.round(g.z/CELL))]+=g.load;this.grains.splice(i,1);this.version++;}
  }
  while(this.credit>=1&&this.grains.length<SAND_CAP){
   this.credit--;
   let x,z,dry=false;
   // A flooded part of the live survey contributes no flux. Retrying
   // until we hit dry sand would concentrate its share on the dry bank.
   const attempts=this.fetch?1:8;
   for(let tries=0;tries<attempts&&!dry;tries++){
    x=this.random()*SAND_METRES;z=this.random()*SAND_METRES;
    if(this.fetch){
     const along=x-SAND_METRES/2,cross=-z*this.fetch/SAND_METRES;
     x=INLAND_DIR_Z*along+INLAND_DIR_X*cross;
     z=INLAND_DIR_Z*cross-INLAND_DIR_X*along;
    }
    dry=!this.landscape||isDrySandAt(this.landscape,x,z,this.lastWindSpeed);
   }
   if(!dry)continue;
   // The same sheltered fraction that limits bed flux limits launches.
   // Rejected attempts leave the grains in their actual source cell.
   const site=this.fetch&&this.aeolian?(this.launchSite??={mobile:1}):undefined;
   const y=site?this.driftHeight(x,z,this.bed,site):0;
   if(site&&this.random()>=site.mobile)continue;
   const u=this.fetch?x+driftOffsetX(z):x,v=this.fetch?z+driftOffsetZ(u):z;
   const i=index(Math.round(u/CELL),Math.round(v/CELL));
   const noise=this.random(),load=Math.min(this.bed[i],.0008+.002*noise);if(load<=0)continue;
   this.bed[i]-=load;this.version++;
   const bed=this.fetch?this.landscape.height(x,z):0;
   const g=launchGrain(x,bed+(site?y:this.driftHeight(x,z)),z,load,wind,wx,wz,excess,()=>this.random());
   if(this.fetch)this.projectFlight(g,bed);
   this.grains.push(g);
  }
 }
}
