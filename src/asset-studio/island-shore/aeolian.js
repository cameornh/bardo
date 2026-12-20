import {SPECIES_BY_ID} from '../coastal-flora.js';
import {REED_TILE,Wetland,waterSurfaceHeight,plantedCrowns} from '../wetland.js';
import {entrainment} from '../wind-sand.js';

// Initial mobile layer, in metres. Like the larger dune profile it records
// the generating climate. A gust doesn't turn or erase yesterday's deposits.
// The live wind bed, excavations and loose deposits are superposed on it.
const clamp=x=>Math.min(1,Math.max(0,x));
const ramp=x=>clamp(x)**2*(3-2*clamp(x));
export const STEP=.1875,COUNT=REED_TILE/STEP,PERIOD=256,GRAIN_STEP=.03125;
const K=PERIOD-1;
const index=(i,j)=>(i&K)+(j&K)*PERIOD;

// Conservative short-hop transport in the wind frame. The stoss slope
// receives more impacts. Grain splash transfers the ejecta downwind, while
// downhill creep limits face steepness and lateral diffusion joins crests.
// This is a representative fetch, not a resolved saltation trajectory.
export function rippleBed(seed,steps=32){
 let h=new Float64Array(PERIOD**2),d=h.slice();
 for(let i=0;i<h.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  h[i]=(seed/4294967296-.5)*.0008;
 }
 for(let tick=0;tick<steps;tick++){
  d.fill(0);
  for(let j=0;j<PERIOD;j++)for(let i=0;i<PERIOD;i++){
   const a=index(i,j),b=index(i+1,j),c=index(i,j+1);
   const slope=(h[b]-h[index(i-1,j)])/(2*GRAIN_STEP);
   const splash=.00105*Math.tanh(21*slope);
   const along=.12*(h[a]-h[b]),across=.17*(h[a]-h[c]);
   // The uniform through-flux cancels on this periodic domain.
   d[a]-=splash+along+across;
   d[b]+=along;d[c]+=across;
   d[index(i+2,j)]+=.56*splash;d[index(i+3,j)]+=.44*splash;
  }
  for(let i=0;i<h.length;i++)h[i]+=d[i];
 }
 return h;
}

const idx=(i,j)=>i+j*COUNT;
const gridKey=(i,j)=>i+1048576*j;
const tap=(data,k,stride,x,z)=>((1-x)*data[k]+x*data[k+1])*(1-z)+((1-x)*data[k+stride]+x*data[k+stride+1])*z;
export function supply(h,fringe){
 // Capillary retention of the generating substrate above its water table.
 const saturation=(1+(1.65*Math.max(0,h)/Math.max(.15,fringe))**3.2)**(-.6875);
 return ramp((.82-saturation)/.65);
}

export class AeolianBed{
 constructor(land,climate,threshold,crowns){
  this.habitat=Object.create(land.depositionHabitat??land);
  // Freeze initial survey and mean climate even when the storm model changes.
  // Worker habitats may cache bound methods of the evolving landscape.
  // Always survey this snapshot with its own barrier state.
  if(land instanceof Wetland){
   this.habitat.height=Wetland.prototype.height;
   this.habitat.shoreDistance=Wetland.prototype.shoreDistance;
  }
  this.habitat.barrierRunup=land.barrierRunup;
  this.habitat.setClimate(climate,land.sandMaterial);
  this.climate=climate;this.threshold=threshold;this.crowns=crowns;
  const a=climate.prevailingWindHeading*Math.PI/180;
  this.wx=Math.cos(a);this.wz=Math.sin(a);
  this.strength=ramp((climate.prevailingWindSpeed-threshold)/3);
  this.pages=new Map();this.sources=new Map();
  this.ripples=rippleBed(land.seed);
 }
 roots(i,j){
  const key=gridKey(i,j);
  if(this.sources.has(key))return this.sources.get(key);
  const roots=[];
  for(const r of this.crowns(i,j,this.habitat)){
   const spec=SPECIES_BY_ID.get(r.speciesId);
   if(!spec)continue;
   const scale=r.size??1,height=scale*(spec.heightRange[0]+spec.heightRange[1])*.5;
   const width=Math.min(.68,.105+scale*spec.minClearance*.32);
   const obstruction=clamp((r.vitality??1)*height/(.6+height)*(1-(spec.conform??0)*.7));
   roots.push({x:r.x,z:r.z,width,obstruction});
  }
  if(this.sources.size>=180)this.sources.delete(this.sources.keys().next().value);
  this.sources.set(key,roots);return roots;
 }
 page(tx,tz){
  const key=gridKey(tx,tz),saved=this.pages.get(key);
  if(saved)return saved;
  const field=this.solve(tx,tz);
  if(this.pages.size>=384)this.pages.delete(this.pages.keys().next().value);
  this.pages.set(key,field);return field;
 }
 solve(tx,tz){
  const {wx,wz,habitat:land}=this;
  const x0=tx*REED_TILE,z0=tz*REED_TILE;
  const {capillaryFringe}=land.hydrology;
  // Sample the smooth source terrain once per 75 cm. Aprons cover all
  // derivative and transport taps, including flux from adjacent pages.
  const stride=COUNT/4+5,h=new Float32Array(stride*stride);
  let high=-Infinity;
  for(let j=0;j<stride;j++)for(let i=0;i<stride;i++){
   const x=x0+(i-2)*STEP*4,z=z0+(j-2)*STEP*4;
   const wt=waterSurfaceHeight(land,x,z,this.climate.prevailingWindSpeed);
   const v=land.height(x,z)-wt;
   h[i+j*stride]=v;high=Math.max(high,v);
  }
  const relief=new Float32Array(COUNT**2),mobile=relief.slice();
  if(!supply(high,capillaryFringe)||!this.strength)return {relief,mobile};
  const pad=3,n=COUNT+2*pad,drag=new Float32Array(n*n),flux=drag.slice();
  for(let b=tz-1;b<=tz+1;b++)for(let a=tx-1;a<=tx+1;a++)for(const root of this.roots(a,b)){
   const {width:r,obstruction:q}=root;
   const u=(root.x-x0)/STEP+pad,v=(root.z-z0)/STEP+pad,reach=6*r/STEP;
   if(u+reach<0||v+reach<0||u-reach>=n||v-reach>=n)continue;
   for(let j=Math.max(0,Math.ceil(v-reach));j<=Math.min(n-1,v+reach);j++)
    for(let i=Math.max(0,Math.ceil(u-reach));i<=Math.min(n-1,u+reach);i++){
     const x=(i-u)*STEP/r,z=(j-v)*STEP/r;
     const down=x*wx+z*wz,cross=x*wz-z*wx;
     // A porous obstacle slows the incoming transport and casts a
     // longer shelter downwind. Contributions add as optical depths.
     const d2=cross*cross+down*down*(down<0?1:.23);
     if(d2<8)drag[i+j*n]+=q*Math.exp(-.62*d2);
    }
  }
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
   const x=(i-pad)/4+2,z=(j-pad)/4+2,a=Math.floor(x),b=Math.floor(z);
   const at=k=>tap(h,a+b*stride+k,stride,x-a,z-b);
   const y=at(0),slope=(wx*(at(1)-at(-1))+wz*(at(stride)-at(-stride)))/(8*STEP);
   const k=i+j*n,loose=this.strength*supply(y,capillaryFringe)/(1+2.6*drag[k]);
   flux[k]=loose*(1+.63*Math.tanh(4*slope));
   if(i>=pad&&i<n-pad&&j>=pad&&j<n-pad)mobile[idx(i-pad,j-pad)]=loose;
  }
  // Integrate a finite amount of passing sand. Every export is received
  // by a downwind node, even if the two nodes are in different caches.
  // Backtrace one flight in the actual wind direction. Bilinear weights
  // partition every donor among the same four receivers at all headings.
  const dx=-2*wx,dz=-2*wz,ix=Math.floor(dx),iz=Math.floor(dz);
  const offset=ix+iz*n,fx=dx-ix,fz=dz-iz;
  for(let j=0;j<COUNT;j++)for(let i=0;i<COUNT;i++){
   const k=i+pad+(j+pad)*n;
   const incoming=tap(flux,k+offset,n,fx,fz);
   relief[idx(i,j)]=.085*(incoming-flux[k]);
  }
  return {relief,mobile};
 }
 node(i,j){
  const a=Math.floor(i/COUNT),b=Math.floor(j/COUNT);
  const page=this.page(a,b);
  return [page,idx(i-a*COUNT,j-b*COUNT)];
 }
 sample(x,z,weight=1,detail=1){
  const u=x/STEP,v=z/STEP,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const tx=Math.floor(i/COUNT),tz=Math.floor(j/COUNT);
  const p=i-tx*COUNT,q=j-tz*COUNT,k=idx(p,q);
  let bed,mobility;
  if(p===COUNT-1||q===COUNT-1){
   const points=[this.node(i,j),this.node(i+1,j),this.node(i,j+1),this.node(i+1,j+1)];
   const read=f=>tap(points.map(([t,l])=>t[f][l]),0,2,a,b);
   bed=read('relief');mobility=read('mobile');
  }else{
   const page=this.page(tx,tz);
   bed=tap(page.relief,k,COUNT,a,b);mobility=tap(page.mobile,k,COUNT,a,b);
  }
  if(!mobility||!detail)return weight*bed;
  const s=(this.wx*x+this.wz*z)/GRAIN_STEP,t=(this.wx*z-this.wz*x)/GRAIN_STEP;
  const l=Math.floor(s),m=Math.floor(t),c=s-l,d=t-m,h=this.ripples;
  const ripple=(1-d)*((1-c)*h[index(l,m)]+c*h[index(l+1,m)])+d*((1-c)*h[index(l,m+1)]+c*h[index(l+1,m+1)]);
  return weight*bed+detail*mobility*ripple;
 }
}

export function prepareAeolianBed(sand,land,{formation,assets,placed=[]}){
 if(sand?.landscape!==land||!land?.sandMaterial||sand.aeolian?.land===land)return;
 // Cache eviction must never substitute today's plants for those that
 // shaped the original dunes. Only the inputs used by Wetland.crowns
 // and obstacle drag travel with the formation, never meshes or pages.
 formation??={
  climate:{...land.depositionHabitat.climate},threshold:entrainment(land.sandMaterial),
  runup:land.barrierRunup,regionalPalms:land.regionalPalms,
  assets:assets.map(({id,name,speciesId,ecology})=>({id,name,speciesId,ecology:{palmRole:ecology?.palmRole}})),
  placed:placed.map(({x,z,size,vitality,variant})=>({x,z,size,vitality,variant}))
 };
 const crowns=(i,j,habitat)=>plantedCrowns(habitat,i,j,formation.assets,formation.placed);
 const bed=new AeolianBed(land,formation.climate,formation.threshold,crowns);
 bed.formation=formation;bed.habitat.barrierRunup=formation.runup;
 bed.habitat.regionalPalms=formation.regionalPalms;
 bed.land=land;sand.aeolian=bed;
}
