import {CurrentGrid} from './current-grid.js';
import {remapAir,sharedVolume} from './current-remap.js';
import {AIR_CAPACITY} from './material-air.js';
import {dryAir,buoyancy as lift} from './gas-transport.js';

// The material grid owns the heat and gas masses. Only velocity is refined.
// Grid locations depend on the sources and boundaries, never on the camera.
const air={...dryAir,viscosity:.000018};
const n=8,ny=12;
const {abs,max,min,floor,round}=Math;
// The sign selects pressure vs prescribed inflow on each side. An
// exact quarter turn must not close a side due to sin(pi) roundoff.
export function airVelocity(wind){
 const angle=wind.heading*Math.PI/180;
 const component=x=>wind.speed*(Number.isInteger(wind.heading/90)?round(x):x);
 return [component(Math.cos(angle)),0,component(Math.sin(angle))];
}
// Rasterise the same impermeable boundaries on any outdoor air grid.
// Moving bodies already receive drag and cannot also act as fixed walls.
export function airObstacles(sim,{grid,x,y,z}){
 const {h,shape:[nx,ny,nz]}=grid,X=nx*h/2,Y=ny*h/2,Z=nz*h/2;
 const bottom=new Float64Array(nx*nz),sea=sim?.sea??sim?.pondSea,solids=[];
 sim?.world?.collidersWithAabbIntersectingAabb?.({x:x+X,y:y+Y,z:z+Z},{x:X,y:Y,z:Z},c=>{
  const b=c.parent();
  if(b?.isFixed()&&b.handle!==sim.ground?.handle&&!c.isSensor())solids.push(c);
  return true;
 });
 for(let k=0;k<nz;k++)for(let i=0;i<nx;i++){
  const a=x+(i+.5)*h,b=z+(k+.5)*h;
  bottom[k*nx+i]=max(sim?.matter?.groundHeight?.(sim,a,b)??-Infinity,sea?.height?.(a,b)??-Infinity);
 }
 return (i,k,point)=>{
  if(point.y<bottom[k*nx+i])return true;
  for(const c of solids)if(c.containsPoint(point))return true;
  return false;
 };
}

class AirVolume{
 static at(p,h,wind,previous){
  // Keep ~2/3 of the volume downstream. Snap to the scalar grid so
  // successive metre faces use the same set of velocity samples.
  const speed=Math.hypot(...wind)||1;
  const x=round(p.x-h*(n/2-wind[0]/speed)),y=round(p.y-4*h),z=round(p.z-h*(n/2-wind[2]/speed));
  return previous.find(v=>v.h===h&&v.x===x&&v.y===y&&v.z===z)??new AirVolume(x,y,z,h);
 }
 constructor(x,y,z,h){
  this.grid=new CurrentGrid(n,ny,n,h,air,{faceBounds:true});
  this.x=x;this.y=y;this.z=z;
  this.h=h;this.idle=0;
 }
 margin(x,y,z){
  const l=n*this.h;
  return min(x-this.x,this.x+l-x,y-this.y,this.y+ny*this.h-y,z-this.z,this.z+l-z);
 }
 advance(sim,gas,wind,dt,previous){
  const {grid:g,h,x,y,z}=this,l=n*h,height=ny*h;
  const blocked=airObstacles(sim,this);
  const gravity=-(sim?.world?.gravity?.y??-9.81);
  // Read a scalar only once per cubic metre. The ideal gas density
  // deficit bounds the buoyancy approximation for very hot cells.
  const buoyancy=new Float64Array(l*height*l);
  for(let k=0;k<l;k++)for(let j=0;j<height;j++)for(let i=0;i<l;i++){
   const c=gas.cell(x+i,y+j,z+k,false);
   if(!c)continue;
   const dT=c.heat/AIR_CAPACITY;
   buoyancy[(k*height+j)*l+i]=lift(gas.temperature+dT,gas.temperature,gravity);
  }
  g.configure((i,j,k)=>{
   const X=(i+.5)*h,Y=(j+.5)*h,Z=(k+.5)*h;
   g.accel[1][g.index(i,j,k)]=buoyancy[(floor(Z)*height+floor(Y))*l+floor(X)];
   return blocked(i,k,{x:x+X,y:y+Y,z:z+Z});
  },wind);
  if(previous)remapAir(previous,this);
  return g.advance(dt);
 }
 sample(x,y,z,out){
  const {h}=this;
  return this.grid.sample((x-this.x)/h,(y-this.y)/h,(z-this.z)/h,out);
 }
}

// Up to two independent open volumes. Outside, the prescribed regional
// velocity and the coarse thermal transport remain the boundary reservoir.
export class AirCurrents{
 constructor(){this.volumes=[];this.steps=0;this.backend='CPU';}
 advance(dt,gas,wind,sim){
  const flow=airVelocity(wind);
  const points=[];
  for(const c of gas.cells.values()){
   const heat=abs(c.heat)/AIR_CAPACITY;
   if(heat>.5||c.smoke>.00005||c.vapour>.0002)
    points.push({x:c.x+.5,y:c.y+.5,z:c.z+.5,score:heat+100*(c.smoke+c.vapour)});
  }
  // A resolved bluff body in a through-flow also merits a patch, even
  // with no tracer. Small unresolved obstructions remain drag samples.
  if(wind.speed>.1&&sim?.bodies)for(const r of sim.bodies.values()){
   if(!(r.fluidVolume>.08)||!r.body.isFixed()||!r.probeCenter)continue;
   const p=r.probeCenter.clone().applyQuaternion(r.body.rotation()).add(r.body.translation());
   points.push({x:p.x,y:p.y,z:p.z,score:Math.cbrt(r.fluidVolume)*wind.speed});
  }
  points.sort((a,b)=>b.score-a.score);
  this.steps=0;
  const chosen=[];
  for(const p of points){
   if(chosen.length>=2)break;
   if(chosen.some(v=>v.margin(p.x,p.y,p.z)>-v.h))continue;
   const h=wind.speed>11 ? 1 : wind.speed>5 ? .5 : .25;
   let v=this.volumes.find(v=>v.margin(p.x,p.y,p.z)>v.h&&v.h>=h&&v.h<=2*h);
   if(!v)v=AirVolume.at(p,h,flow,this.volumes);
   v.idle=0;chosen.push(v);
  }
  // Reserve volumes still serving a source. Match the remaining grids
  // by overlap before stepping any of them. A replaced volume must not
  // also linger as an idle copy of the same wake.
  const unused=this.volumes.filter(v=>!chosen.includes(v)),moves=[];
  for(const v of chosen)if(!this.volumes.includes(v))for(const old of unused){
   const volume=sharedVolume(old,v);
   if(volume)moves.push({v,old,volume});
  }
  const previous=new Map();
  for(const {v,old} of moves.sort((a,b)=>b.volume-a.volume)){
   if(previous.has(v)||!unused.includes(old))continue;
   previous.set(v,old);unused.splice(unused.indexOf(old),1);
  }
  for(const v of unused)if(chosen.length<2&&(v.idle+=dt)<1)chosen.push(v);
  this.volumes=chosen;
  for(const v of chosen)this.steps+=v.advance(sim,gas,flow,dt,previous.get(v));
 }
 diagnostics(){
  return {backend:this.backend,steps:this.steps,spacing:this.volumes.map(v=>v.h)};
 }
 sample(x,y,z,out={}){
  let best,margin=0;
  for(const v of this.volumes){
   const m=v.margin(x,y,z);
   if(m>margin){best=v;margin=m;}
  }
  if(!best)return;
  best.sample(x,y,z,out);
  // Blend perturbations to the reservoir over the last grid cell.
  const f=min(1,margin/best.h),[u,,w]=best.grid.wind;
  out.x=u+(out.x-u)*f;out.y*=f;out.z=w+(out.z-w)*f;
  return out;
 }
}
