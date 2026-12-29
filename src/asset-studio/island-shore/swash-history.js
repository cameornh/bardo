import {scoopProfile} from '../ocean.js';
import {crestOverlaps} from '../breaking-wave.js';
import {BedGrid} from './structure.js';
import {HZ,METRES,M,N,STRIDE,key,descriptor} from './film-grid.js';
import {CELL} from './hydraulic-grid.js';

// The optical film does not feed water back into the finite-volume solver.
// Drive all real disturbances, visible or not. Ambient ocean detail can be
// evaluated on demand from the same recent wave train anywhere on the coast.
const FOAM_TICKS=Math.ceil(Math.log(1/255)/Math.log(.943));
const PORE_TICKS=Math.ceil(Math.log(1/255)/Math.log(.997));
const pitch=METRES/(M-1);

// A hydraulic column contributes within one CELL of its centre. Mark
// only the survey nodes in that square, including both copies of a shared
// edge. The marks live for one film tick, so runoff, retreat and restore
// cannot leave stale references to the water. Fall back to the full
// lookup for snapshots without coordinates.
function markSupport(columns,c){
 const u=Math.round(c.x/pitch),v=Math.round(c.z/pitch);
 if(Math.abs(u*pitch-c.x)>CELL||Math.abs(v*pitch-c.z)>CELL)return;
 const span=M-1;
 for(let j=Math.ceil(v/span)-1;j<=Math.floor(v/span);j++)
  for(let i=Math.ceil(u/span)-1;i<=Math.floor(u/span);i++){
   const id=key(i,j);
   let mask=columns.get(id);
   if(!mask)columns.set(id,mask=new Uint8Array(M*M));
   mask[u-i*span+(v-j*span)*M]=1;
  }
}

// Dispersive waves have a smooth background. Resolve closer samples at
// finite water, impulses and obstructions. Both sides of any finer face
// must agree, so they both take the finer measurements along that face.
function midpoint(f,a,stride){
 for(let c=a;c<a+4;c++)f[c]=(f[c-stride]+f[c+stride])*.5;
}

class WaveHistory{
 frames=[];
 record(sea,tick){
  if(!sea.bands?.length||tick-(this.last??-Infinity)<4)return;
  this.last=tick;
  const bands=sea.bands.map(b=>{
   const [a,c]=b.frames,h=new Float32Array(a.length);
   for(let i=0;i<h.length;i++)h[i]=a[i]+(c[i]-a[i])*b.mix;
   // Keep only the sampled spectrum. This snapshot never advances the sea.
   return {frames:[h,h],mix:0,cos:b.cos,sin:b.sin,metres:b.metres,sample:b.sample};
  });
  this.frames.push({bands,tick,datum:sea.seaLevel});
  while(this.frames[0].tick<tick-FOAM_TICKS)this.frames.shift();
 }
 // Reconstruct background wetting and froth for a new optical sample.
 // Only the background uses this approximation. Local waves and puddles
 // have their own full-resolution, linked history throughout their lifetime.
 seed(sea,tick,x,z,bed,f,a){
  if(this.frames.length<2)return;
  const {waveFactor,tideFactor}=sea.coastalAttenuation(x,z);
  let previous,foam=0,wet=0;
  for(let j=0;j<this.frames.length;j++){
   const w=this.frames[j],age=tick-w.tick;
   if(!age||age>FOAM_TICKS)continue;
   let sum=0;
   for(const band of w.bands)sum+=band.sample(x,z);
   const h=w.datum*tideFactor+sum*waveFactor-bed;
   if(h>0)wet=Math.pow(.997,age);
   if(previous!==undefined&&h>previous&&previous<.128&&h>-.082)
    foam+=.38*Math.min(1,(h-previous)*9)*Math.pow(.943,age);
   previous=h;
  }
  f[a+2]=wet;f[a+3]=Math.min(1,foam);
 }
}

export class SwashHistory{
 constructor(film){
  this.film=film;
  this.reset();
 }
 reset(){
  this.pages=new Map();
  this.survey=new Map();
  this.columns=new Map();
  this.deposits=new BedGrid(pitch);
  this.tick=undefined;
  this.waves=new WaveHistory();
 }
 site(i,j){
  const id=key(i,j);
  let p=this.survey.get(id);
  if(!p){
   p={id,x:i,z:j,low:Infinity,high:-Infinity};
   // Cull deep water and high dunes before the expensive wave survey.
   for(let y=0;y<=2;y++)for(let x=0;x<=2;x++){
    const h=this.land.height((i+x*.5)*METRES,(j+y*.5)*METRES);
    p.low=Math.min(p.low,h);p.high=Math.max(p.high,h);
   }
   if(this.survey.size>=1024)this.survey.delete(this.survey.keys().next().value);
   this.survey.set(id,p);
  }
  return p;
 }
 request(i,j,tick,disturbed=false){
  const id=key(i,j);
  let page=this.pages.get(id);
  if(!page){
   page={x:i,z:j,old:-1,last:tick,forced:-Infinity};
   this.pages.set(id,page);
  }
  page.last=tick;
  if(disturbed)page.forced=tick;
 }
 cover(x,z,r,tick,disturbed){
  for(let j=Math.floor((z-r)/METRES);j<=Math.floor((z+r)/METRES);j++)
   for(let i=Math.floor((x-r)/METRES);i<=Math.floor((x+r)/METRES);i++)
    this.request(i,j,tick,disturbed);
 }
 select(sea,tick,camera,pixels){
  // A single bounding box around disconnected pools includes the entire
  // beach between them. Index their actual bilinear support while visiting
  // the columns. Closed intervals include both owners of an edge sample.
  const columns=this.columns;
  columns.clear();
  // With a finer pitch a single column could reach multiple nodes.
  this.unlocated=pitch<=2*CELL;
  // All components of the wet set contribute, never just the last cursor.
  if(sea.pools?.cells.size)for(const c of sea.pools.cells.values()){
   if(!Number.isFinite(c.x)||!Number.isFinite(c.z))this.unlocated=true;
   if(!this.unlocated)markSupport(columns,c);
   // Natural shelves already carry water, motion and impact foam in
   // their own columns. Request ambient film normally and reserve the
   // persistent fine stencil for an actual edit or transported tracer.
   if(c.shelf&&!c.wall&&!c.carried&&!c.du&&!c.dw)continue;
   if(c.d>.0002||c.foam>.003||c.finite||c.carried>0)this.cover(c.x,c.z,1.2,tick,true);
  }
  for(const r of sea.ripples??[]){
   const age=sea.time-r.t;
   if(!r.scoop&&Math.abs(r.a)*Math.exp(-1.3*age)<.002)continue;
   const {low,high}=this.site(Math.floor(r.x/METRES),Math.floor(r.z/METRES));
   const radius=r.scoop?Math.sqrt(scoopProfile(r,sea.time).width2):2*age;
   if(low<sea.seaLevel+1&&high>sea.seaLevel-1)this.cover(r.x,r.z,1.3+radius,tick,true);
  }
  if(!camera)return;
  // Ask only for ambient detail that can contribute to the shoreline
  // finish. Its distance fade ends at 37 m. A one-block apron provides
  // taps outside the visible frustum and time to populate entering sites.
  const eye=camera.position,view=camera.matrixWorldInverse.elements;
  const projection=camera.projectionMatrix.elements,dy=sea.seaLevel-eye.y;
  // Unmodified ocean already has filtered whitewater. Fall back to
  // it once the 12.5 cm history sample spans less than three pixels.
  const limit=this.ambientRange??37;
  const reach=pixels?Math.min(limit,projection[5]*pixels*METRES/(6*N)+METRES):limit;
  const reach2=reach*reach-dy*dy;
  if(reach2<=0)return;
  const x=Math.floor(eye.x/METRES),z=Math.floor(eye.z/METRES);
  const range=Math.ceil(Math.sqrt(reach2)/METRES);
  const margin=.47+Math.min(1.3,(sea.speed??0)*.045);
  for(let j=z-range;j<=z+range;j++)for(let i=x-range;i<=x+range;i++){
   const dx=(i+.5)*METRES-eye.x,dz=(j+.5)*METRES-eye.z;
   if(dx*dx+dz*dz>reach2)continue;
   const depth=-(view[2]*dx+view[6]*dy+view[10]*dz);
   if(depth< -METRES)continue;
   const side=view[0]*dx+view[4]*dy+view[8]*dz;
   const up=view[1]*dx+view[5]*dy+view[9]*dz;
   if(Math.abs(side)>depth/projection[0]+6||Math.abs(up)>depth/projection[5]+6)continue;
   const p=this.site(i,j);
   if(p.low<sea.seaLevel+margin&&p.high>sea.seaLevel-margin)this.request(i,j,tick);
  }
 }
 fill(f,k,page,sea,sand,st,tick,batch){
  const d=descriptor(k);
  const mask=this.columns.get(key(page.x,page.z));
  if(!page.heights||page.revision!==this.land.barrierRevision)
   page.heights=new Float32Array(M*M).fill(NaN);
  const base=page.heights;
  // The film, excavation and wind transport clocks are independent. A
  // source can switch to a finer stencil while its drift is unchanged.
  if(!page.drift||page.wind!==sand?.version||page.sand!==sand||sand?.version==null){
   page.drift??=new Float64Array(M*M);
   page.drift.fill(NaN);
   page.wind=sand?.version;page.sand=sand;
  }
  const drift=page.drift,relief=sand?.aeolian;
  if(page.source!==sand){
   page.source=sand;page.sites=sand?.driftSite?[]:null;
  }
  const split=relief?.version!=null&&sand.driftLayer;
  if(relief!==page.relief||relief?.version!==page.fineVersion){
   page.relief=relief;page.fineVersion=relief?.version;
   if(split){
    page.ridges??=new Float64Array(M*M);
    page.ridges.fill(NaN);
   }
   drift.fill(NaN);
  }
  const fine=page.fine;
  const finer=side=>this.film.pages[f[d+4+side]]?.fine;
  const left=finer(0),right=finer(1),bottom=finer(2),top=finer(3);
  const reuse=side=>{
   const slot=f[d+4+side];
   return slot>=0&&slot<k?descriptor(slot):-1;
  };
  const edges=[reuse(0),reuse(1),reuse(2),reuse(3)];
  // Stationary soundings share spectral addresses across ticks. A
  // changing coast can change attenuation even at an unchanged address.
  if(sea.surveyHeight&&(page.revision!==this.land.barrierRevision||
    page.decay!==sea.coastal?.waveDecayLen||page.coast!==sea.coastal?.land||!page.points)){
   page.points=[];page.decay=sea.coastal?.waveDecayLen;page.coast=sea.coastal?.land;
   page.taps??=sea.surveyStorage?.(M*M);
  }
  page.revision=this.land.barrierRevision;
  const cx=(page.x+.5)*METRES,cz=(page.z+.5)*METRES;
  batch.crests.length=0;
  for(const c of sea.crests??[])if(crestOverlaps(c,cx,cz,.5*METRES))batch.crests.push(c);
  const rings=page.rings??=[];
  rings.length=0;
  for(const r of sea.ripples??[]){
   const dx=Math.max(0,Math.abs(cx-r.x)-.5*METRES);
   const dz=Math.max(0,Math.abs(cz-r.z)-.5*METRES);
   const age=sea.time-r.t;
   // Use the widest rejection radius of WindSea.ringHeight, including
   // a zero crossing. A scoop carries its own, time-dependent support.
   if(r.scoop){
    if(dx*dx+dz*dz>scoopProfile(r,sea.time).width2*(1+1e-14)+1e-9)continue;
   }else if(age>=0&&r.attenuation>=0&&dx*dx+dz*dz>(2*age+16)**2)continue;
   rings.push(r);
  }
  for(let j=0;j<M;j++)for(let i=0;i<M;i++){
   if(!fine){
    if((i&1)&&!(j===0&&bottom||j===M-1&&top))continue;
    if((j&1)&&!(i===0&&left||i===M-1&&right))continue;
   }
   const a=d+4*((j+1)*STRIDE+i),b=i+j*M;
   // A shared survey node needs only one expensive ocean evaluation.
   const side=i===0?0:i===M-1?1:j===0?2:j===M-1?3:-1;
   if(side>=0&&edges[side]>=0){
    const l=edges[side]+4*((1+(side>=2?M-1-j:j))*STRIDE+(side<2?M-1-i:i));
    f[a]=f[l];f[a+1]=f[l+1];f[a+2]=f[a+3]=0;
    if(page.old<0)this.waves.seed(sea,tick,(page.x*(M-1)+i)*pitch,(page.z*(M-1)+j)*pitch,f[a],f,a);
    continue;
   }
   const x=(page.x*(M-1)+i)*pitch,z=(page.z*(M-1)+j)*pitch;
   if(Number.isNaN(base[b]))base[b]=this.land.height(x,z);
   if(Number.isNaN(drift[b])){
    if(split){
     if(Number.isNaN(page.ridges[b]))page.ridges[b]=relief.sample(x,z);
     drift[b]=page.ridges[b]+(page.sites?sand.driftAt(page.sites[b]??=sand.driftSite(x,z)):sand.driftLayer(x,z));
    }else drift[b]=sand?.driftHeight(x,z)??0;
   }
   const ground=base[b]+drift[b]+(st?.version?st.offset(x,z):0);
   const bed=this.deposits.sample(st,x,z,ground);
   batch.empty=!this.unlocated&&!mask?.[b];
   f[a]=bed;f[a+1]=page.points?sea.surveyHeight(page.points[b]??=sea.survey(x,z,page.taps,b),rings,batch):sea.height(x,z);
   f[a+2]=f[a+3]=0;
   if(page.old<0)this.waves.seed(sea,tick,x,z,bed,f,a);
  }
  if(fine)return;
  for(let j=0;j<M;j+=2)if(!(j===0&&bottom||j===M-1&&top))
   for(let i=1;i<M;i+=2)midpoint(f,d+4*((j+1)*STRIDE+i),4);
  for(let j=1;j<M;j+=2)for(let i=0;i<M;i++)if(!(i===0&&left||i===M-1&&right))
   midpoint(f,d+4*((j+1)*STRIDE+i),4*STRIDE);
 }
 advance(sea,land,sand,st,camera,pixels){
  const tick=Math.floor(sea.time*HZ+1e-7);
  if(sea!==this.sea||land!==this.land||tick<this.tick){
   this.reset();this.land=land;this.sea=sea;
  }
  if(this.tick===tick)return this.texture;
  if(this.barrier!==land.barrierRevision){
   this.barrier=land.barrierRevision;this.survey.clear();
  }
  this.waves.record(sea,tick);
  const elapsed=tick-(this.tick??tick-1);
  this.select(sea,tick,camera,pixels);
  const pages=[];
  for(const [id,p] of this.pages){
   // Local disturbances retain the full stencil until their last foam
   // has decayed. Then only a drying trace needs storage. Native open
   // ocean can reconstruct its history when sampled again.
   const age=tick-p.last,since=tick-p.forced;
   if(age>FOAM_TICKS&&since>PORE_TICKS){
    this.pages.delete(id);continue;
   }
   p.fine=since<=HZ;
   p.active=age<=1||since<=FOAM_TICKS;
   p.elapsed=elapsed;
   pages.push(p);
  }
  const f=this.film.prepare(pages);
  // All soundings see one instant of the sea. Drop the section index
  // before the next tide, wind, bed edit or change of the wave clock.
  const batch={sites:new Map(),empty:false,crests:[]};
  pages.forEach((p,k)=>{
   if(p.active)this.fill(f,k,p,sea,sand,st,tick,batch);
  });
  this.texture=this.film.step();
  pages.forEach((p,k)=>{p.old=k;});
  this.tick=tick;
  return this.texture;
 }
}
