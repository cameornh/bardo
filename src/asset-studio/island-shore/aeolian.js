import {WindScreens} from './wind-screens.js';
import {SPECIES_BY_ID} from '../coastal-flora.js';
import {REED_TILE,Wetland,waterSurfaceHeight,plantedCrowns} from '../wetland.js';
import {entrainment} from '../wind-sand.js';
import {WindHistory,SECTORS,direction,responseSites,layerDepth,rippleStep} from './wind-history.js';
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
 let h=new Float64Array(PERIOD**2);
 for(let i=0;i<h.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  h[i]=(seed/4294967296-.5)*.0008;
 }
 // Keep the seed bed under saved objects unchanged. Subsequent wind
 // impacts use the local relief to redistribute flights between lengths.
 for(let tick=0;tick<steps;tick++)h=rippleStep(h,PERIOD,GRAIN_STEP,1,0,false);
 return h;
}

const idx=(i,j)=>i+j*COUNT;
const gridKey=(i,j)=>i+1048576*j;
const tap=(data,k,stride,x,z)=>((1-x)*data[k]+x*data[k+1])*(1-z)+((1-x)*data[k+stride]+x*data[k+stride+1])*z;
export function supply(h,fringe){
 // Capillary retention of the generating substrate above its water table.
 // Outside the transition the ramp is already clamped. Most of a
 // flooded or high dune page needs no fractional powers.
 if(h<=0)return 0;
 const scale=Math.max(.15,fringe);
 if(h>=1.5*scale)return 1;
 const saturation=(1+(1.65*h/scale)**3.2)**(-.6875);
 return ramp((.82-saturation)/.65);
}

// Most contact queries touch only a few nodes of an 18 m page. Resolve
// those nodes once per wind revision. A rendered page uses the same sum,
// including the float rounding at every contribution.
function mixNode(page,i){
 if(page.ready[i])return;
 let h=0,m=0;
 for(let k=0;k<page.terms.length;k++){
  const t=page.terms[k];
  h=Math.fround(h+t.relief[i]*t.f);
  m=Math.fround(m+t.mobile[i]*t.f);
 }
 page.field.relief[i]=h;page.field.mobile[i]=m;page.ready[i]=1;
}

export class AeolianBed{
 constructor(land,climate,threshold,crowns,survey,source){
  this.habitat=Object.create(land.depositionHabitat??land);
  // Freeze initial survey and mean climate even when the storm model changes.
  // Worker habitats may cache bound methods of the evolving landscape.
  // Always survey this snapshot with its own barrier state.
  if(land instanceof Wetland){
   this.habitat.height=Wetland.prototype.height;
   this.habitat.shoreDistance=Wetland.prototype.shoreDistance;
  }
  this.habitat.barrierRunup=land.barrierRunup;
  if(land.barrierRunup&&land.coastProfile)this.screens=new WindScreens(this.habitat);
  this.habitat.setClimate(climate,land.sandMaterial);
  this.climate=climate;this.threshold=threshold;this.crowns=crowns;
  const a=climate.prevailingWindHeading*Math.PI/180;
  this.wx=Math.cos(a);this.wz=Math.sin(a);
  this.strength=ramp((climate.prevailingWindSpeed-threshold)/3);
  this.pages=new Map();this.sources=survey?.sources??new Map();
  this.history=new WindHistory();
  this.responses=survey?.responses??new Map();this.profiles=survey?.profiles??new Map();
  // During synchronous replay the running beach has usually surveyed the
  // area already. Read through to immutable solves only, including after
  // travel. Never share eviction order, mixed pages or the active ripples.
  this.source=source;
  this.ripples=this.initialRipples=survey?.initialRipples??source?.initialRipples??rippleBed(land.seed);
  // Reuse only the immutable formation solves across wildlife handoffs.
  // Two timelines can have the same revision and different wind or damage.
  if(survey)for(const [key,{initial,dry}] of survey.pages)this.pages.set(key,{initial,dry});
  this.impact=(x,z)=>{
   this.ripples=rippleStep(this.ripples,PERIOD,GRAIN_STEP,this.wx*x+this.wz*z,this.wx*z-this.wz*x);
  };
 }
 get version(){return this.history.state.version;}
 advance(dt,wx,wz,excess){
  return this.history.advance(dt,wx,wz,excess,this.impact);
 }
 restore(state,ripples){
  if(!state)return;
  if(state.version<this.version)this.pages.clear();
  this.history.state=state;
  if(ripples)this.ripples=ripples;
 }
 // Breakage only changes future wind shelter. Record the surviving fraction
 // of rooted stems, including complete uprooting before a plant is parked.
 shelter(stand){
  if(!stand?.active?.size)return;
  for(const {site,records} of stand.active.values()){
   let count=0,lost=0;
   for(const r of records)if(r.part.joint?.parentId==='ground'){
    count++;if(r.jointBroken)lost++;
   }
   if(lost)this.history.shelter(site,1-lost/count);
  }
 }
 // Once the base has cleared its old footprint, stop intercepting
 // incoming grains there. The previous lee deposit erodes on wind time.
 checkFootprint(st){
  const {g}=st,r=g.footprint.r;
  if(st.vacated)return;
  if(!g.spent&&Math.hypot(st.dx,st.dz)<2*r&&Math.abs(st.dy)<layerDepth&&
     Math.cos(st.pitch)*Math.cos(st.roll)>.5)return;
  this.history.shelter(g,0);
  st.vacated=true;
 }
 plantSites(i,j){
  const key=gridKey(i,j),sites=this.plants??=new Map();
  if(sites.has(key))return sites.get(key);
  const roots=[];
  for(const r of this.crowns(i,j,this.habitat)){
   const spec=SPECIES_BY_ID.get(r.speciesId);
   if(!spec)continue;
   const scale=r.size??1,height=scale*(spec.heightRange[0]+spec.heightRange[1])*.5;
   const width=Math.min(.68,.105+scale*spec.minClearance*.32);
   const obstruction=clamp((r.vitality??1)*height/(.6+height)*(1-(spec.conform??0)*.7));
   roots.push({x:r.x,z:r.z,width,obstruction});
  }
  if(sites.size>=180)sites.delete(sites.keys().next().value);
  sites.set(key,roots);
  return roots;
 }
 // Proxy for the density of reinforcing fibres in the surface horizon.
 // Use the same pre-existing stands and record of lost roots as wind.
 rootCover(x,z,clearance=0){
  let sum=0;
  const reach=2.04+clearance,losses=this.history.state.losses;
  for(let j=Math.floor((z-reach)/REED_TILE);j<=Math.floor((z+reach)/REED_TILE);j++)
   for(let i=Math.floor((x-reach)/REED_TILE);i<=Math.floor((x+reach)/REED_TILE);i++)
    for(const root of this.plantSites(i,j)){
     const d2=(root.x-x)**2+(root.z-z)**2;
     if(d2>(3*root.width+clearance)**2)continue;
     const dist=Math.max(0,Math.sqrt(d2)-clearance);
     const surviving=losses.findLast(s=>s.x===root.x&&s.z===root.z)?.remaining??1;
     sum+=root.obstruction*surviving*Math.exp(-.75*(dist/root.width)**2);
    }
  return 1-Math.exp(-sum);
 }
 roots(i,j){
  const key=gridKey(i,j);
  const saved=this.sources.get(key)??this.source?.sources.get(key);
  if(saved)return saved;
  const roots=this.plantSites(i,j).slice();
  // Integrate projected area in the mobile layer against the same
  // asymmetric Gaussian as plant wakes. Broaden narrow obstructions
  // to half a cell and dilute their drag to preserve the integral.
  if(this.stock)for(const {x,z,footprint} of this.stock(this.habitat,i,j,this.crowns)){
   const diameter=2*footprint.r,width=Math.max(STEP*.5,diameter);
   const area=diameter*Math.min(footprint.height,layerDepth);
   const kernel=Math.PI*width*width*(1+1/Math.sqrt(.23))/(2*.62);
   roots.push({x,z,width,obstruction:area/kernel});
  }
  if(this.sources.size>=180)this.sources.delete(this.sources.keys().next().value);
  this.sources.set(key,roots);return roots;
 }
 page(tx,tz,original=false,at=-1,quad=false){
  const key=gridKey(tx,tz),state=this.history.state;
  let saved=this.pages.get(key);
  if(!saved){
   const prior=this.source?.pages.get(key);
   const initial=prior?.initial??this.solve(tx,tz);
   saved={initial,dry:prior?.dry??this.profile(tx,tz).dry};
   if(this.pages.size>=384)this.pages.delete(this.pages.keys().next().value);
   this.pages.set(key,saved);
  }
  if(original||!state.version||!saved.dry)return saved.initial;
  if(saved.version!==state.version){
   // Release old references to response fields when a gust passes.
   if(this.epoch!==state.version){
    for(const p of this.pages.values())p.terms=null;
    this.epoch=state.version;
   }
   saved.version=state.version;
   saved.terms=this.combine(tx,tz,saved.initial,state);
   // Reuse private samples. A complete page handed to a caller stays immutable.
   if(!saved.ready){
    saved.field={relief:new Float32Array(COUNT**2),mobile:new Float32Array(COUNT**2)};
    saved.ready=new Uint8Array(COUNT**2);
   }else saved.ready.fill(0);
  }
  if(saved.terms){
   if(at<0){
    for(let i=0;i<COUNT**2;i++)mixNode(saved,i);
    saved.ready=saved.terms=null;
   }else{
    mixNode(saved,at);
    if(quad){
     mixNode(saved,at+1);mixNode(saved,at+COUNT);mixNode(saved,at+COUNT+1);
    }
   }
  }
  return saved.field;
 }
 response(tx,tz,k,identity='',settled=null){
  const tile=gridKey(tx,tz);
  const key=identity?tile+':'+k+':'+identity:tile*SECTORS+k;
  let response=this.responses.get(key)??this.source?.responses.get(key);
  if(!response){
   const [x,z]=direction(k);
   response=this.solve(tx,tz,x,z,1,settled?.size?settled:null);
   if(this.responses.size>=384)this.responses.delete(this.responses.keys().next().value);
   this.responses.set(key,response);
  }
  return response;
 }
 combine(tx,tz,initial,state){
  const {dose,weights}=state,terms=[];
  // Before any footprint changes, every page integrates the same
  // directional history. Keep untouched responses under numeric keys.
  if(!state.losses.length){
   if(this.termsAt!==state){
    this.termsAt=state;this.decay=Math.exp(-dose);
    this.directions=[];
    for(let k=0;k<weights.length;k++)if(weights[k]>=1e-8)this.directions.push(k);
   }
   terms.push({relief:initial.relief,mobile:initial.mobile,f:this.decay});
   for(const k of this.directions){
    const {relief,mobile}=this.response(tx,tz,k);
    terms.push({relief,mobile,f:weights[k]});
   }
   return terms;
  }
  const add=({relief,mobile},f)=>terms.push({relief,mobile,f});
  add(initial,Math.exp(-dose));
  const {settled,nearby}=responseSites(state,tx*REED_TILE,tz*REED_TILE,REED_TILE);
  // A response is a fixed pair of export/import fields, never a clock.
  // Dropping it only trades memory for the cost of another survey.
  let identity=Array.from(settled.values(),r=>r.x+','+r.z+','+r.remaining).join('/');
  let previous=null;
  for(let s=0;s<=nearby.length;s++){
   const change=nearby[s],end=change??state;
   const p=previous?Math.exp(previous.dose-dose):0,q=Math.exp(end.dose-dose);
   for(let k=0;k<weights.length;k++){
    const f=end.weights[k]*q-(previous?previous.weights[k]*p:0);
    if(f<1e-8)continue;
    add(this.response(tx,tz,k,identity,settled),f);
   }
   if(change){
    settled.set(change.x+','+change.z,change);
    identity+='/'+change.x+','+change.z+','+change.remaining;
    previous=change;
   }
  }
  return terms;
 }
 profile(tx,tz){
  const key=gridKey(tx,tz),saved=this.profiles.get(key)??this.source?.profiles.get(key);
  if(saved)return saved;
  const land=this.habitat;
  const x0=tx*REED_TILE,z0=tz*REED_TILE;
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
  const profile={h,stride,dry:supply(high,land.hydrology.capillaryFringe)>0};
  if(this.profiles.size>=384)this.profiles.delete(this.profiles.keys().next().value);
  this.profiles.set(key,profile);
  return profile;
 }
 solve(tx,tz,wx=this.wx,wz=this.wz,strength=this.strength,changed=null){
  const {h,stride,dry}=this.profile(tx,tz),{capillaryFringe}=this.habitat.hydrology;
  const x0=tx*REED_TILE,z0=tz*REED_TILE;
  const relief=new Float32Array(COUNT**2),mobile=relief.slice();
  if(!dry||!strength)return {relief,mobile};
  const pad=3,n=COUNT+2*pad,drag=new Float32Array(n*n),flux=drag.slice();
  for(let b=tz-1;b<=tz+1;b++)for(let a=tx-1;a<=tx+1;a++)for(const root of this.roots(a,b)){
   const r=root.width;
   const q=root.obstruction*(changed?.get(root.x+','+root.z)?.remaining??1);
   if(!q)continue;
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
   const k=i+j*n,loose=strength*supply(at(0),capillaryFringe)/(1+2.6*drag[k]);
   if(!loose)continue;
   const slope=(wx*(at(1)-at(-1))+wz*(at(stride)-at(-stride)))/(8*STEP);
   flux[k]=loose*(1+.63*Math.tanh(4*slope));
   if(i>=pad&&i<n-pad&&j>=pad&&j<n-pad)mobile[idx(i-pad,j-pad)]=loose;
  }
  this.screens?.screen(flux,mobile,x0,z0,n,pad,STEP,wx,wz);
  // Integrate a finite amount of passing sand. Every export is received
  // by a downwind node, even if the two nodes are in different caches.
  // Backtrace one flight in the actual wind direction. Bilinear weights
  // partition every donor among the same four receivers at all headings.
  const dx=-2*wx,dz=-2*wz,ix=Math.floor(dx),iz=Math.floor(dz);
  const offset=ix+iz*n,fx=dx-ix,fz=dz-iz;
  for(let j=0;j<COUNT;j++)for(let i=0;i<COUNT;i++){
   const k=i+pad+(j+pad)*n;
   const incoming=tap(flux,k+offset,n,fx,fz);
   relief[idx(i,j)]=layerDepth*(incoming-flux[k]);
  }
  return {relief,mobile};
 }
 node(i,j,original){
  const a=Math.floor(i/COUNT),b=Math.floor(j/COUNT);
  const k=idx(i-a*COUNT,j-b*COUNT);
  return [this.page(a,b,original,k),k];
 }
 sample(x,z,weight=1,detail=1,original=false,site){
  const u=x/STEP,v=z/STEP,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const tx=Math.floor(i/COUNT),tz=Math.floor(j/COUNT);
  const p=i-tx*COUNT,q=j-tz*COUNT,k=idx(p,q);
  let bed,mobility;
  if(p===COUNT-1||q===COUNT-1){
   const points=[this.node(i,j,original),this.node(i+1,j,original),this.node(i,j+1,original),this.node(i+1,j+1,original)];
   const read=f=>tap(points.map(([t,l])=>t[f][l]),0,2,a,b);
   bed=read('relief');mobility=read('mobile');
  }else{
   const page=this.page(tx,tz,original,k,true);
   bed=tap(page.relief,k,COUNT,a,b);mobility=tap(page.mobile,k,COUNT,a,b);
  }
  if(site)site.mobile=clamp(mobility);
  if(!mobility||!detail)return weight*bed;
  const s=(this.wx*x+this.wz*z)/GRAIN_STEP,t=(this.wx*z-this.wz*x)/GRAIN_STEP;
  const l=Math.floor(s),m=Math.floor(t),c=s-l,d=t-m,h=original?this.initialRipples:this.ripples;
  const ripple=(1-d)*((1-c)*h[index(l,m)]+c*h[index(l+1,m)])+d*((1-c)*h[index(l,m+1)]+c*h[index(l+1,m+1)]);
  return weight*bed+detail*mobility*ripple;
 }
}

// A preview worker can survey distant feeding grounds before the main
// thread needs them. Exchange only missing, immutable fields once during
// warmup. The copy travels by structured clone, leaving the worker intact.
export function surveyedDunes(bed){
 if(bed?.surveyKey)return {key:bed.surveyKey,pages:new Set(bed.pages.keys()),responses:new Set(bed.responses.keys())};
}
export function missingDunes(survey,known,budget=16*1024*1024){
 if(!known||survey.key!==known.key)return;
 const pages=new Map(),responses=new Map();
 let bytes=0;
 for(const [k,{initial,dry}] of survey.pages){
  if(!dry||known.pages.has(k))continue;
  const n=initial.relief.byteLength+initial.mobile.byteLength;
  if(bytes+n>budget)break;
  pages.set(k,{initial,dry});bytes+=n;
 }
 // String keys include local changes of shelter. Leave those private.
 for(const [k,v] of survey.responses){
  if(typeof k!=='number'||known.responses.has(k))continue;
  const n=v.relief.byteLength+v.mobile.byteLength;
  if(bytes+n>budget)break;
  responses.set(k,v);bytes+=n;
 }
 if(bytes)return {key:known.key,pages,responses,bytes};
}

export function prepareAeolianBed(sand,land,{formation,assets,placed=[],stock,survey,source}){
 if(sand?.landscape!==land||!land?.sandMaterial||sand.aeolian?.land===land)return;
 // Cache eviction must never substitute today's plants for those that
 // shaped the original dunes. Only the inputs used by Wetland.crowns
 // and obstacle drag travel with the formation, never meshes or pages.
 formation??={
  climate:{...land.depositionHabitat.climate},threshold:entrainment(land.sandMaterial),
  runup:land.barrierRunup,regionalPalms:land.regionalPalms,varyPlantTraits:!!land.varyPlantTraits,
  assets:assets.map(({id,name,speciesId,ecology})=>({id,name,speciesId,ecology:{palmRole:ecology?.palmRole}})),
  placed:placed.map(({x,z,size,vitality,variant})=>({x,z,size,vitality,variant}))
 };
 const crowns=(i,j,habitat)=>plantedCrowns(habitat,i,j,formation.assets,formation.placed);
 const key=JSON.stringify([land.seed,land.coastVersion,land.sandMaterial,formation]);
 const same=survey&&survey.key===key&&survey.stock===stock;
 const match=source?.surveyKey===key&&source.stock===stock;
 const bed=new AeolianBed(land,formation.climate,formation.threshold,crowns,same?survey:null,match?source:null);
 bed.surveyKey=key;
 if(survey)Object.assign(survey,{key,stock,pages:bed.pages,sources:bed.sources,
  profiles:bed.profiles,responses:bed.responses,initialRipples:bed.initialRipples});
 bed.formation=formation;bed.stock=stock;
 bed.habitat.barrierRunup=formation.runup;
 if(stock)bed.habitat.depositionHabitat=bed.habitat;
 bed.habitat.regionalPalms=formation.regionalPalms;
 // In older formations one flag controlled both recruitment and appearance.
 bed.habitat.varyPlantTraits=formation.varyPlantTraits??formation.regionalPalms;
 bed.land=land;sand.aeolian=bed;
}
