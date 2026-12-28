import {retainedWater} from '../material-reactions.js';
import {INLAND_DIR_X,INLAND_DIR_Z} from '../coastal-climate.js';

// World indices are independent of map seed, camera, render origin and LOD.
// Untouched sea is the spectral reservoir. Only edited water columns need
// their own volume. A shared face has one signed flux, in metres per tick.
import {CELL,AREA,stride,key,resolvedFraction} from './hydraulic-grid.js';
import {obstructed} from './submerged-branches.js';
import {eddyViscosity,strainRate} from '../flow-stress.js';
import {bankLevel,filmDepth} from './waterline.js';
import {WakeField} from './wake.js';
export {CELL,AREA,key};
const faces=[[1,0],[-1,0],[0,1],[0,-1]];
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const sphere=4*Math.PI/3;
const steps=[1,-1,stride,-stride];
const adjacent=Symbol('hydraulic neighbours');

// The exterior and the interior share one half-metre lattice. Keep the
// four spectral addresses of each block while any column needs them.
// Water level, breaker sections and coastal attenuation are live.
function gauge(pool,i,j){
 const k=key(i,j),x=i*.5,z=j*.5;
 let g=pool.gauges.get(k);
 if(!g){
  g={k,x,z,count:0,revision:-1,level:0,point:pool.sea.survey?.(x,z)};
  pool.gauges.set(k,g);
 }
 g.count++;
 return g;
}
function sample(pool,g){
 if(g.revision!==pool.revision){
  g.level=pool.sea.openHeight(g.x,g.z,false,g.point,pool.batch);
  g.revision=pool.revision;
 }
 return g.level;
}
function attach(pool,links,x,z,blocks=pool.blocks){
 const i=Math.floor(x*2),j=Math.floor(z*2),k=key(i,j);
 let block=blocks.get(k);
 if(!block){
  const nodes=[gauge(pool,i,j),gauge(pool,i+1,j),gauge(pool,i,j+1),gauge(pool,i+1,j+1)];
  block={k,nodes,count:0,revision:-1,a:0,b:0,c:0,d:0};
  blocks.set(k,block);
 }
 block.count++;
 links.wave=block;links.u=x*2-i;links.v=z*2-j;
}
function detach(pool,block,blocks=pool.blocks){
 if(--block.count)return;
 blocks.delete(block.k);
 for(const g of block.nodes)if(!--g.count)pool.gauges.delete(g.k);
}
function forgetBoundary(pool,k){
 const b=pool.boundary.get(k);
 if(b){detach(pool,b.wave,pool.fringe);pool.boundary.delete(k);}
}

// Resolve each interior face on insertion. A retired pool must break its
// backlinks as well, otherwise the next wave would discharge into a ghost
// column. Keep iteration and summation in the original map/face order.
function connect(pool,c){
 const {cells}=pool;
 const links=c[adjacent]=[null,null,null,null];
 links.column=c;
 forgetBoundary(pool,c.k);
 attach(pool,links,c.x,c.z);
 pool.include(c.x,c.z);
 cells.set(c.k,c);
 for(let j=0;j<4;j++){
  const other=cells.get(c.k+steps[j]);
  if(!other)continue;
  links[j]=other;
  if(other[adjacent])other[adjacent][j^1]=c;
 }
 pool.momentum?.add(links,adjacent);
}
function retire(pool,c){
 const {cells}=pool;
 const links=c[adjacent];
 if(links)pool.momentum?.remove(links);
 if(links)detach(pool,links.wave);
 for(let j=0;j<4;j++){
  const back=links?.[j]?.[adjacent];
  if(back)back[j^1]=null;
  else forgetBoundary(pool,c.k+steps[j]);
 }
 c[adjacent]=null;
 cells.delete(c.k);
}

// GPU, CPU and worker all evaluate native * (1 - blend) + bias.
// Retained puddles and the finite region beside a structure have an
// absolute surface. Ordinary disturbances only add a residual.
export function project(c){
 c.extension=false;
 const raised=c.d>0&&(c.isolated||c.datum<c.bed);
 c.surface=c.d>0?c.bed+c.d:Math.min(c.bed,c.datum);
 c.offset=c.surface-c.datum;
 if(Math.abs(c.offset)<1e-10)c.offset=0;
 // Sub-millimetre runoff belongs to the wet film. Let the free
 // surface emerge continuously without lifting dry adjacent vertices.
 c.blend=raised?c.weight*clamp((c.d-.00025)/.002,0,1):0;
 c.bias=raised?c.blend*c.surface:c.weight*c.offset;
 if(c.isolated||c.finite){
  // Dry lee cells must also mask the incoming analytic wave. Submerge
  // the free surface just below the bed to avoid a coplanar blue film.
  c.blend=resolvedFraction(c);
  c.bias=c.blend*(c.d>filmDepth?c.bed+c.d:Math.min(c.bed-.012,c.datum));
 }
 c.stain=c.carried>0||raised?c.wet*c.weight:0;
}

function carriedDepth(donor,flux){
 return donor?.carried&&donor.d?flux*donor.carried/donor.d:0;
}

function cell(x,z,k,bed,datum,weight,d){
 return {x,z,k,bed,original:bed,d,datum,weight,head:bed+d,surface:datum,offset:0,bias:0,blend:0,stain:0,
  isolated:false,extension:false,pressure:0,pressureTime:0,verticalLoad:0,wet:d?1:0,foam:0,flow:0,age:0,carried:0,delta:0,mx:0,mz:0,vx:0,vz:0,diff:0,tracerDelta:0,
  du:0,dw:0,qx:0,qz:0,tx:0,tz:0,incoming:0,finite:0,wall:0,lee:false,shelf:0,rock:-Infinity,
  fluid:false,skirt:0,spans:undefined,[adjacent]:null};
}
// Depth-integrated discharge q (m²/s) lives on each positive face.
// Carry BOTH components across the grid before the pressure update. A
// pressure gradient can turn a flow but cannot represent its curl alone.
// Use wet neighbours only. A blocked or missing upstream face absorbs
// its incident momentum instead of coupling across the barrier.
function transportDischarge(c,dt,viscosity,links){
 const t=dt/CELL;
 c.tx=c.tz=0;
 if(!links||c.d<=.0003)return;
 const [e,w,n,s]=links;
 if(!(c.qx||c.qz||e?.qx||e?.qz||w?.qx||w?.qz||n?.qx||n?.qz||s?.qx||s?.qz))return;
 const u=c.vx-c.du,v=c.vz-c.dw;
 const strain=.5/CELL*strainRate((e?.vx??u)-(w?.vx??u),0,(n?.vz??v)-(s?.vz??v),
  0,0,(n?.vx??u)-(s?.vx??u)+(e?.vz??v)-(w?.vz??v));
 const nu=viscosity+eddyViscosity(CELL,strain);
 const mix=Math.min(.12,nu*t/CELL);
 const advect=t*(Math.abs(u)+Math.abs(v));
 const scale=Math.min(1,(1-4*mix)/(advect||1));
 let x=0,z=0;
 for(let i=0;i<4;i++){
  const b=links[i];
  if(!b||Math.min(c.head,b.head)<=Math.max(c.bed,b.bed))continue;
  const f=mix+scale*t*Math.max(0,(i<2?u:v)*(i%2?1:-1));
  x+=f*b.qx;z+=f*b.qz;
 }
 // Laminar stress plus quadratic bed resistance. A drying film loses
 // momentum rapidly. A deep pool can continue turning without forcing.
 // Open patches also mix with the surrounding column over a grid
 // spacing. This prevents an unforced, unresolved current living forever.
 const exchange=(1-resolvedFraction(c))*.0012/(CELL*CELL);
 const retain=Math.exp(-dt*(exchange+(3*nu/c.d+.004*Math.sqrt(u*u+v*v))/c.d));
 const stay=Math.max(0,1-4*mix-advect*scale);
 c.tx=(c.qx*stay+x)*retain*t;c.tz=(c.qz*stay+z)*retain*t;
}
function column(c,open){
 return c?open*(1-c.blend)+c.bias:open;
}
// A fixed optical sounding can retain the four immutable supports of a
// surveyed basin. Keep the same arithmetic as an ordinary point query.
export function poolStencil(map,x,z){
 const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),k=key(i,j);
 const a=map.get(k),b=map.get(k+1),c=map.get(k+stride),d=map.get(k+stride+1);
 return a||b||c||d?{a,b,c,d,s:u-i,t:v-j}:null;
}
export function sampleStencil({a,b,c,d,s,t},open){
 return (column(a,open)*(1-s)+column(b,open)*s)*(1-t)+
        (column(c,open)*(1-s)+column(d,open)*s)*t;
}
export function samplePool(map,x,z,open){
 const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j,k=key(i,j);
 const a=map.get(k),b=map.get(k+1),c=map.get(k+stride),d=map.get(k+stride+1);
 if(!a&&!b&&!c&&!d)return open;
 return (column(a,open)*(1-s)+column(b,open)*s)*(1-t)+
        (column(c,open)*(1-s)+column(d,open)*s)*t;
}

export class Pools{
 constructor(sea,ground,substrate){
  this.sea=sea;this.ground=ground;this.nodes=new Map();this.blocks=new Map();this.boundary=new Map();this.cells=new Map();this.revision=0;
  this.gauges=new Map();this.fringe=new Map();this.batch={sites:new Map()};this.bedRevision=0;
  this.initial=0;this.exchange=0;this.infiltration=0;this.transit=0;this.returned=0;
  this.evaporated=0;this.absorbed=0;
  this.grainUptake=0;this.surfaceUptake=0;this.recoveredFilm=0;this.grainEvaporation=0;this.buriedWater=0;
  this.bedHeat=0;this.evaporatedHeat=0;
  this.reservoirImpulse={x:0,z:0};this.bedImpulse={x:0,z:0};
  // Keep only water that actually infiltrated a perched column. This
  // storage is a subset of cumulative infiltration, never free water.
  this.pores=new Map();
  this.capacity=substrate?retainedWater({area:1,material:substrate,melt:0})/1000:0;
  this.drainage=(substrate?.permeability??0)*1000*9.81/.001;
 }
 // Only the indexing of the momentum stencil changes. Columns own the
 // volume, signed face discharges, chemistry and exchange ledgers.
 setTransport(momentum,transport){
  if(this.momentum===momentum&&this.faceTransport===transport)return;
  for(const c of this.cells.values()){
   if(c[adjacent])c[adjacent].slot=0;
   c.clock=undefined;
  }
  this.momentum=momentum;this.faceTransport=transport;
  if(momentum)for(const c of this.cells.values())if(c[adjacent])momentum.add(c[adjacent],adjacent);
 }
 // A conservative rejection bound. Retiring a cell may make the
 // bound loose, never smaller than the bilinear footprint.
 include(x,z){
  if(!this.cells.size){
   this.x0=x-CELL;this.x1=x+CELL;this.z0=z-CELL;this.z1=z+CELL;
  }else{
   this.x0=Math.min(this.x0,x-CELL);this.x1=Math.max(this.x1,x+CELL);
   this.z0=Math.min(this.z0,z-CELL);this.z1=Math.max(this.z1,z+CELL);
  }
 }
 outside(x,z){return x<this.x0||x>this.x1||z<this.z0||z>this.z1;}
 get(x,z){return this.cells.get(key(Math.round(x/CELL),Math.round(z/CELL)));}
 saturation(x,z){return this.pores.get(key(Math.round(x/CELL),Math.round(z/CELL)))?.stain??0;}
 surface(x,z,open,sounding,empty=false){
  if(this.basins&&(empty||!this.get(x,z))){
   const pan=this.basins.surface(x,z,open,sounding);
   if(pan>open)return pan;
  }
  return !empty&&this.cells.size?samplePool(this.cells,x,z,open):open;
 }
 // A point in a trapped layer has its own waterline, even if another
 // layer or the outdoor surface occupies the very same horizontal cell.
 surfaceAt(point){
  const p=this.sea.cavities?.at(point);
  return p?p.fill?p.surfaceAt(point):-Infinity:this.sea.height(point.x,point.z);
 }
 snapshot(){
  if(this.cells.size){
   const data=new Float64Array(this.cells.size*6);
   let i=0;
   for(const c of this.cells.values()){
    if(!c.bias&&!c.blend&&!c.vx&&!c.vz)continue;
    data[i++]=c.k;data[i++]=c.bias;data[i++]=c.blend;data[i++]=c.vx??0;data[i++]=c.vz??0;data[i++]=resolvedFraction(c);
   }
   const columns=i===data.length?data:data.slice(0,i);
   if(this.wake?.rows.size)return {columns,wake:this.wake.snapshot()};
   if(i)return columns;
  }
 }
 static fromSnapshot(data){
  const p=Object.create(Pools.prototype);p.cells=new Map();
  if(data.wake){
   p.wake=new WakeField();p.wake.receive(data.wake);
   data=data.columns;
  }
  for(let i=0;i<data.length;i+=6){
   const j=Math.round(data[i]/stride);
   p.include((data[i]-j*stride)*CELL,j*CELL);
   p.cells.set(data[i],{bias:data[i+1],blend:data[i+2],vx:data[i+3],vz:data[i+4],finite:data[i+5]});
  }
  return p;
 }
 // Stamp the union of supported sand footprints, with extra room for
 // the sheltered side. Only the open fringe accepts the incident waves.
 barriers(islands,ix=INLAND_DIR_X,iz=INLAND_DIR_Z){
  const sites=new Map();
  for(const island of islands)for(const {position:p} of island.packets){
   const i=Math.round(p.x/(3*CELL)),j=Math.round(p.z/(3*CELL));
   sites.set(key(i,j),[3*i,3*j]);
  }
  if(this.sites&&this.ix===ix&&this.iz===iz&&sites.size===this.sites.size&&
    [...sites.keys()].every(k=>this.sites.has(k)))return;
  this.sites=sites;this.ix=ix;this.iz=iz;
  // A support footprint changes the share of resolved water. It supplies
  // no impulse. The momentum solve tests the new wet cross section and
  // stops discharge only where the raised bed actually closes a face.
  for(const c of this.cells.values())if(c.wall||c.lee){
   c.wall=0;c.finite=Math.max(c.shelf??0,c.skirt??0);c.lee=false;
   if(!c.finite)c.age=0;
  }
  for(const [u,v] of sites.values()){
   const x=u*CELL+.70*ix,z=v*CELL+.70*iz;
   this.activate(x,z,1.04,{ix,iz,u,v});
  }
  this.bedRevision++;
 }
 // Permeable, zero-storage baffles. Change the available flow section,
 // never the water inventory. Retire quiet columns normally on removal.
 screens(patch){
  this.nodes.clear();
  for(const c of this.screenCells??[]){
   c.spans=undefined;c.skirt=0;c.finite=Math.max(c.wall,c.shelf);
  }
  this.screenCells=[];
  for(const {x,z,k,weight,spans} of patch.values()){
   let c=this.cells.get(k);
   if(!c){
    const level=this.level(x,z),bed=this.ground(x,z),d=Math.max(0,level-bed);
    this.initial+=d*AREA;
    c=cell(x,z,k,bed,level,weight,d);
    connect(this,c);
   }
   c.spans=spans;c.skirt=weight;c.weight=Math.max(c.weight,weight);
   c.finite=Math.max(c.wall,c.shelf,weight);
   this.screenCells.push(c);project(c);
  }
  this.revision++;
 }
 // Replace solid elevation without changing the amount of water in an
 // already active column. Removing a lip therefore drains the pool by
 // discharge, never by reinitialising it to the new ocean level.
 seat(patch,highWater){
  this.nodes.clear();
  for(const {x,z,k,bed,h,sill,weight=1} of patch.values()){
   let c=this.cells.get(k);
   if(!c){
    const ocean=this.level(x,z);
    const d=Math.max(0,ocean-bed,Math.min(sill??bed,highWater)-bed);
    this.initial+=d*AREA;
    c=cell(x,z,k,bed,ocean,weight,d);
    connect(this,c);
   }
   c.rock=h;c.bed=bed;c.original=bed;c.shelf=weight;c.weight=Math.max(c.weight,weight);
   c.finite=Math.max(c.wall??0,c.skirt??0,weight);c.head=bed+c.d;
   project(c);
  }
  if(this.momentum)this.reconstruct();
  this.revision++;
 }
 reconstruct(){
  for(const c of this.cells.values()){
   if(c.d>filmDepth||!(c.finite||c.bed>c.datum||c.isolated))continue;
   // A partial reseat can invalidate a neighbour's previous extension.
   if(c.extension){project(c);c.extension=false;}
   const level=bankLevel(this.cells,c.k,c.bed,c[adjacent]);
   if(level!==undefined){c.bias=level;c.blend=1;c.extension=true;}
  }
 }
 activate(x,z,radius=0,barrier=false){
  let wet=false;
  const n=Math.ceil((radius+.58)/CELL),u=Math.round(x/CELL),v=Math.round(z/CELL);
  for(let j=v-n;j<=v+n;j++)for(let i=u-n;i<=u+n;i++){
   const k=key(i,j),distance=Math.hypot(i-u,j-v)*CELL;
   if(distance>radius+.58)continue;
   // Keep a fully resolved centre and a smooth annulus of overlap with
   // the native waves. Neighbouring grabs merge their regions of influence.
   const t=clamp((radius+.58-distance)/.40,0,1),weight=t*t*(3-2*t);
   const current=this.cells.get(k);
   // The landward boundary is an outlet in the shadow of a wall.
   // Water can still arrive around either end via transverse faces.
   const lee=barrier&&((i-barrier.u)*barrier.ix+(j-barrier.v)*barrier.iz>0)&&
    Math.abs((i-barrier.u)*barrier.iz-(j-barrier.v)*barrier.ix)<2.4;
   if(current&&barrier){current.wall=Math.max(current.wall??0,weight);current.finite=Math.max(current.finite??0,weight);current.lee||=lee;}
   if(current){wet||=current.d>0;current.age=0;current.weight=Math.max(current.weight,weight);if(!current.extension)project(current);continue;}
   const x=i*CELL,z=j*CELL,bed=this.ground(x,z),ocean=this.sea.openHeight(x,z,false);
   const d=Math.max(0,ocean-bed);
   wet||=d>0;
   this.initial+=d*AREA;
   const c=cell(x,z,k,bed,ocean,weight,d);
   if(barrier){c.wall=c.finite=weight;c.lee=lee;}
   connect(this,c);
  }
  this.focus={x,z};
  if(wet)this.wetFocus=this.focus;
  this.revision++;
 }
 volume(){let v=0;for(const c of this.cells.values())v+=c.d;return v*AREA;}
 // Withdraw the actual intersection. Extra subcolumns resolve very small
 // grips. In deep water a whole column cannot give more than it contains.
 lift(point,radius,bedHeight){
  const sea=this.sea;
  if(sea.cavities?.at(point))return false;
  // Reaching for an airborne object must not seed a pool below the hand.
  if(!this.get(point.x,point.z)&&point.y-radius>sea.openHeight(point.x,point.z)+.45)return false;
  this.activate(point.x,point.z,radius);
  const pieces=[],n=Math.ceil(radius/CELL+.5),u=Math.round(point.x/CELL),v=Math.round(point.z/CELL);
  const sub=radius<CELL?8:3;
  let volume=0;
  for(let j=v-n;j<=v+n;j++)for(let i=u-n;i<=u+n;i++){
   const c=this.cells.get(key(i,j));if(!c?.d)continue;
   const floor=Math.max(c.bed,bedHeight?.(c.x,c.z)??-Infinity);
   let take=0;
   for(let a=0;a<sub;a++)for(let b=0;b<sub;b++){
    const dx=c.x-point.x+CELL*((a+.5)/sub-.5),dz=c.z-point.z+CELL*((b+.5)/sub-.5);
    const h=Math.sqrt(Math.max(0,radius**2-dx*dx-dz*dz));
    take+=Math.max(0,Math.min(point.y+h,c.bed+c.d)-Math.max(point.y-h,floor));
   }
   take=Math.min(c.d,take/(sub*sub));
   if(take>0){pieces.push({c,take});volume+=take*AREA;}
  }
  if(!volume)return false;
  const count=Math.min(10,Math.max(1,Math.ceil(volume/.0015)));
  let accepted=0;
  for(let i=0;i<count;i++){
   const a=i*2.399963,r=radius*.52*Math.sqrt((i+.5)/count),offset=[Math.cos(a)*r,.2*radius*Math.sin(2*a),Math.sin(a)*r];
   const drop={x:point.x+offset[0],y:point.y+offset[1],z:point.z+offset[2],vx:0,vy:0,vz:0,
    r:Math.cbrt(volume/(sphere*count)),held:true,poolVolume:volume/count};
   if(!sea.appendDrop(drop))break;
   if(!sea.held){sea.held=[];sea.grip={x:point.x,y:point.y,z:point.z,t:sea.time,vx:0,vy:0,vz:0};}
   sea.held.push({drop,offset});accepted++;
  }
  if(!accepted)return false;
  for(const {c,take} of pieces){
   const removed=take*accepted/count;
   if(c.carried)c.carried*=1-removed/c.d;
   c.d-=removed;project(c);c.foam=Math.min(1,c.foam+take*4);
  }
  this.transit+=volume*accepted/count;this.revision++;
  sea.ripple(point.x,point.z,Math.min(.045,radius*.16),false,2.8);
  return true;
 }
 // Transfer actual volume to the moving pore inventory. At the analytic
 // boundary the reservoir supplies exactly the water entering the pores.
 imbibe(c,demand,surface=false){
  const v=c?Math.min(demand,c.d*AREA):demand;
  if(c){
   if(!v)return 0;
   c.carried*=1-v/(c.d*AREA);
   c.d=Math.max(0,c.d-v/AREA);
   project(c);this.revision++;
  }else this.exchange+=v;
  this.infiltration+=v;
  if(surface)this.surfaceUptake+=v;else this.grainUptake+=v;
  return v;
 }
 liftFilm(x,z,area,capacity){
  const k=key(Math.round(x/CELL),Math.round(z/CELL)),p=this.pores.get(k);
  if(!p||!(capacity>0))return 0;
  const v=Math.min(capacity,p.depth*Math.min(AREA,area));
  p.depth-=v/AREA;
  if(p.depth<=0)this.pores.delete(k);
  else p.stain=p.depth/this.capacity;
  this.recoveredFilm+=v;this.revision++;
  return v;
 }
 bury(x,z,v,heat=0){
  if(!v)return;
  this.buriedWater+=v;this.bedHeat+=heat;
  // Keep the surface skin locally. Excess remains in the subsurface.
  if(!(this.capacity>0))return;
  const i=Math.round(x/CELL),j=Math.round(z/CELL),k=key(i,j);
  const p=this.pores.get(k)??{x:i*CELL,z:j*CELL,depth:0};
  p.depth=Math.min(this.capacity,p.depth+v/AREA);
  p.stain=p.depth/this.capacity;this.pores.set(k,p);this.revision++;
 }
 // Horizontal reaction changes both the sampled velocity and next discharge.
 // Vertical impulse is supported by the bed in a depth-averaged column.
 fluidLoad({x,z,jx,jy,jz,dt,wake}){
  // Keep a one-face halo for a local impulse, even far outside edited
  // water. This uses the ordinary pool topology, fluxes and retirement.
  const i=Math.round(x/CELL),j=Math.round(z/CELL);
  let c=this.cells.get(key(i,j));
  if(!c||!c.fluid||wake){
   for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
    if(u&&v)continue;
    const k=key(i+u,j+v),a=(i+u)*CELL,b=(j+v)*CELL;
    const existing=this.cells.get(k);
    if(existing){if(wake)existing.age=0;continue;}
    const bed=this.ground(a,b),level=this.sea.openHeight(a,b,false);
    const d=Math.max(0,level-bed);
    if(!d)continue;
    this.initial+=d*AREA;
    const p=cell(a,b,k,bed,level,1,d);
    connect(this,p);project(p);
   }
   c=this.cells.get(key(i,j));
   if(c)c.fluid=true;
  }
  if(!c||c.d<=.0003){
   // The receiver may have drained while a worker tick was in flight.
   this.reservoirImpulse.x+=jx;this.reservoirImpulse.z+=jz;
   this.reservoirImpulse.y=(this.reservoirImpulse.y??0)+jy;
   return;
  }
  c.age=0;
  if(wake)(this.wake??=new WakeField()).receive(wake);
  this.react(c,jx,jz);
  if(jy){
   c.pressureTime=(c.pressureTime??0)+dt;
   c.verticalLoad=(c.verticalLoad??0)+jy;
  }
 }
 react(c,jx,jz){
  if(!c){
   this.reservoirImpulse.x+=jx;this.reservoirImpulse.z+=jz;return;
  }
  if(c.d>0){
   const m=1000*c.d*AREA;
   c.vx+=jx/m;c.vz+=jz/m;
   c.du=(c.du??0)+jx/m;c.dw=(c.dw??0)+jz/m;
   this.revision++;
  }
 }
 // Free water inside a solid assembly lives in finite parcels. A
 // submerged aperture can also draw from the open reservoir or pool.
 availableAt(p){
  const c=this.get(p.x,p.z);
  return c?c.d*AREA:Infinity;
 }
 withdrawAt(p,v){
  const c=this.get(p.x,p.z);
  if(c){
   c.carried*=Math.max(0,1-v/(c.d*AREA));
   c.d=Math.max(0,c.d-v/AREA);project(c);this.revision++;
  }else this.exchange+=v;
  this.transit+=v;
 }
 land(drop){
  if(!drop.poolVolume||drop.held||this.sea.cavities?.at(drop))return;
  const v=drop.poolVolume;drop.poolVolume=0;this.transit-=v;
  this.returned+=v;
  this.distribute(drop,v);
 }
 distribute(drop,v){
  const {x,z}=drop;
  const here=this.get(x,z);
  if(here?.weight!==1||here.age>1)this.activate(x,z,2*drop.r);
  this.focus=this.wetFocus={x,z};
  const r=Math.max(CELL*1.45,2*drop.r);
  let total=0;const cells=[];
  const n=Math.ceil(r/CELL);
  for(let j=-n;j<=n;j++)for(let i=-n;i<=n;i++){
   const c=this.get(x+i*CELL,z+j*CELL);if(!c)continue;
   const w=1-((c.x-x)**2+(c.z-z)**2)/r**2;
   if(w>0){cells.push({c,w});total+=w;}
  }
  for(const {c,w} of cells){
   const added=v*w/(total*AREA);
   c.d+=added;
   this.react(c,1000*AREA*added*((drop.vx??0)-c.vx),1000*AREA*added*((drop.vz??0)-c.vz));
   c.carried=(c.carried??0)+added;c.foam=Math.min(1,c.foam+v*w*45);c.wet=1;project(c);
  }
  this.revision++;
  if(this.lastRelease!==drop.releaseId||drop.releaseId===undefined){
   this.sea.ripple(x,z,Math.min(.06,.012+.08*drop.r*Math.abs(drop.vy)),false,3.2);this.lastRelease=drop.releaseId;
  }
 }
 // Reuse native wave samples across a 4 x 4 block. The interpolant only
 // drives exchange. Display and point queries retain the full spectral sea.
 level(x,z){
  const i=Math.floor(x*2),j=Math.floor(z*2),k=key(i,j),u=x*2-i,v=z*2-j;
  const a=this.node(k,i,j),b=this.node(k+1,i+1,j);
  const c=this.node(k+stride,i,j+1),d=this.node(k+stride+1,i+1,j+1);
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
 }
 drive({u,v,wave}){
  if(wave.revision!==this.revision){
   const {nodes}=wave;
   wave.a=sample(this,nodes[0]);wave.b=sample(this,nodes[1]);
   wave.c=sample(this,nodes[2]);wave.d=sample(this,nodes[3]);
   wave.revision=this.revision;
  }
  const {a,b,c,d}=wave;
  return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v;
 }
 // Only the live terrain sampler retains a survey at a fixed grid point.
 surveyBed(x,z){return this.ground(x,z);}
 exterior(k,x,z){
  let b=this.boundary.get(k);
  if(!b){
   b={bedRevision:-1,bed:0,revision:-1,level:0};
   attach(this,b,x,z,this.fringe);this.boundary.set(k,b);
  }
  if(b.bedRevision!==this.bedRevision){
   b.bed=this.surveyBed(x,z,b);b.bedRevision=this.bedRevision;
  }
  if(b.revision!==this.revision){
   b.level=this.drive(b);b.revision=this.revision;
  }
  return b;
 }
 node(k,i,j){
  let h=this.nodes.get(k);
  if(h===undefined){h=this.sea.openHeight(i*.5,j*.5,false);this.nodes.set(k,h);}
  return h;
 }
 advance(dt,changed=false){
  // Unit-gradient drainage through the same skin used for condensation.
  // A quiet hydraulic column can retire while its surface is still damp.
  if(this.pores.size){
   for(const [k,p] of this.pores){
    p.depth-=dt*this.drainage;
    if(p.depth<=0)this.pores.delete(k);
    else p.stain=p.depth/this.capacity;
   }
   this.revision++;
  }
  const {cells}=this;if(!cells.size)return;
  this.batch.sites.clear();
  if(changed)this.bedRevision++;
  const momentum=this.momentum,runoff=new Map();
  const tide=this.forceColumns(dt,changed);
  const transport=this.faceTransport??transportDischarge,nu=this.viscosity??.000001;
  if(momentum)momentum.advance(dt,nu);
  else for(const c of cells.values()){
   // The uncached reference path must fetch neighbours for momentum
   // as well as pressure. Missing links do not imply solid walls.
   const neighbours=c[adjacent]??steps.map(d=>cells.get(c.k+d));
   transport(c,dt,nu,neighbours,adjacent);
  }
  const exchanged=this.exchangeFaces(dt,runoff,tide);
  this.settleColumns(dt,exchanged);
  for(const c of runoff.values())connect(this,c);
  if(momentum)this.reconstruct();
  if(this.wake?.rows.size)this.wake.advance(this,dt);
  this.revision++;
 }
 forceColumns(dt,changed){
  this.nodes.clear();
  const {cells,momentum}=this,falls=this.falls??=[];
  let exchanged=0;
  for(const c of cells.values()){
   c.age+=dt;c.delta=0;c.flow=0;c.mx=c.mz=c.tracerDelta=0;
   const links=c[adjacent];
   if(changed)c.bed=Math.max(c.rock??-Infinity,this.surveyBed(c.x,c.z,links));
   const level=links?this.drive(links):this.level(c.x,c.z);
   // Supply the passing wave once. A falling tide can remove only its
   // own drawdown above the old lip, leaving water in excavated hollows.
   const lip=Math.max(c.bed,c.original);
   // A dug hollow below the exterior datum is still hydraulically
   // isolated until the reservoir crosses the original lip. Its internal
   // pressure gradient must use absolute stage, including during drawdown.
   c.isolated=!!momentum&&level<c.original&&c.bed<c.original-filmDepth;
   const tide=(c.lee?0:1-(c.finite??0))*Math.max(-c.d,Math.max(0,level-lip)-Math.max(0,c.datum-lip));
   c.d+=tide;exchanged+=tide;
   if(c.pressureTime>0){
    const t=Math.min(dt,c.pressureTime),j=c.verticalLoad*t/c.pressureTime;
    c.pressure=-j/(1000*9.81*AREA*dt);
    c.pressureTime-=t;c.verticalLoad-=j;
    this.bedImpulse.y=(this.bedImpulse.y??0)+j;
   }else if(c.pressure)c.pressure=0;
   c.datum=level;c.head=c.bed+c.d;
   c.diff=c.d-Math.max(0,level-c.bed);
   if(Math.abs(c.diff)<1e-10)c.diff=0;
   if(momentum)momentum.load(c,c[adjacent].slot);
  }
  // The receiving level can rise into the sheet or recede beneath it.
  // Test the current surface, including arrivals earlier in this step.
  let live=0;
  for(const f of falls){
   f.t+=dt;
   const c=f.into,fall=.5*9.81*f.t*f.t;
   if(f.top-fall>c.head){falls[live++]=f;continue;}
   c.d+=f.depth;c.head+=f.depth;c.diff+=f.depth;
   if(momentum)momentum.load(c,c[adjacent].slot);
   c.carried+=f.tracer;c.incoming--;
   c.foam=Math.min(1,c.foam+f.depth*9.81*f.t*6);
   this.transit-=f.depth*AREA;
  }
  falls.length=live;
  return exchanged;
 }
 exchangeFaces(dt,runoff,exchanged){
  const {cells,momentum}=this;
  if(!momentum)return this.exchangeExplicit(dt,runoff,exchanged);
  // Keep the original column and face order, including after retirement
  // swaps slots in the packed grid. Only the positive side owns a pair.
  for(const c of cells.values()){
   const links=c[adjacent],k=links.slot;
   const active=momentum.read(c,k);
   for(let f=0;f<4;f++){
    const b=links[f];
    if(b){
     if(!(f%2)&&(c.d||b.d))momentum.propose(k,f);
    }else if(active){
     const outside=this.exterior(c.k+steps[f],c.x+faces[f][0]*CELL,c.z+faces[f][1]*CELL);
     // A dry exterior can receive tracked runoff only.
     if(outside.level>outside.bed||c.carried)momentum.propose(k,f,outside);
    }
   }
  }
  momentum.solve();
  return momentum.apply(this,dt,runoff,exchanged);
 }
 // Original and centered experiments retain their explicit update.
 exchangeExplicit(dt,runoff,exchanged){
  const {cells}=this;
  for(const c of cells.values()){
   const links=c[adjacent];
   for(let f=0;f<4;f++){
    const k=c.k+steps[f],b=links?links[f]:cells.get(k);
    // Negative interior faces belong to the neighbouring cell.
    if(b&&(f%2||!c.d&&!b.d&&!c.qx&&!c.qz))continue;
    if(!b){
     if(f===0)c.qx=0;
     if(f===2)c.qz=0;
    }
    const finite=!!(c.finite||b?.finite||c.isolated||b?.isolated);
    const kick=c.du||c.dw||b?.du||b?.dw;
    if(!finite&&!c.diff&&!b?.diff&&!kick&&!c.pressure&&!b?.pressure&&!c.tx&&!c.tz&&!c.qx&&!c.qz)continue;
    const dx=faces[f][0],dz=faces[f][1];
    let bed,level,depth,head;
    if(b){bed=b.bed;level=b.datum;depth=b.d;head=b.head;}
    else{
     const outside=this.exterior(k,c.x+dx*CELL,c.z+dz*CELL);
     bed=outside.bed;level=outside.level;depth=Math.max(0,level-bed);head=bed+depth;
    }
    if(!depth&&!c.d){
     if(dx>0)c.qx=0;else if(dz>0)c.qz=0;
     continue;
    }
    // Hydrostatic reconstruction of the *difference* from native flow.
    // Even a steep breaking wave produces zero artificial face discharge.
    const sill=Math.max(bed,c.bed);
    // Beside a structure transport the actual water over the higher
    // lip. A pressure gradient alone cannot transfer it through a wall.
    const left=Math.max(0,c.head-sill)-(finite?0:Math.max(0,c.datum-sill));
    const right=Math.max(0,head-sill)-(finite?0:Math.max(0,level-sill));
    const dynamic=b&&(finite||c.fluid||b.fluid||kick||c.tx||c.tz||c.qx||c.qz);
    let impulse=0;
    if(kick){
     const velocity=dx?dx*((c.du??0)+(b?.du??0)):dz*((c.dw??0)+(b?.dw??0));
     impulse=.5*dt/CELL*velocity*Math.max(0,(velocity>0?c.head:head)-sill);
    }
    // External pressure changes head, never stored volume.
    const gradient=left-right+((c.pressure||0)-(b?.pressure||0));
    const rate=Math.min(.232,dt*Math.sqrt(9.81*Math.max(.012,depth,c.d))/CELL);
    let flux=gradient*rate;
    if(c.pressure||b?.pressure)flux=clamp(flux,-.239*Math.max(0,head-sill),.239*Math.max(0,c.head-sill));
    flux+=impulse;
    if(dynamic){
     const q=dx?c.tx:c.tz;
     const above=Math.max(0,c.head-sill),other=Math.max(0,head-sill);
     flux=clamp(flux+q,-.239*other,.239*above);
     if(flux&&(c.spans||b.spans)){
      const blocked=flux*obstructed(c.spans,b.spans,sill,flux>0?c.head:head);
      flux-=blocked;
      const impulse=blocked*AREA*1000*CELL/dt;
      this.bedImpulse.x+=dx*impulse;this.bedImpulse.z+=dz*impulse;
     }
     const discharge=Math.abs(flux)<1e-12?0:flux*CELL/dt;
     if(dx)c.qx=discharge;else c.qz=discharge;
    }else flux=clamp(flux,-.239*depth,.239*c.d);
    if(!b&&c.lee&&flux<0||Math.abs(flux)<1e-12)continue;
    exchanged=this.transfer(dt,runoff,exchanged,c,b,f,flux);
   }
  }
  return exchanged;
 }
 transfer(dt,runoff,exchanged,c,b,f,flux){
  const dx=faces[f][0],dz=faces[f][1];
  const donor=flux>0?c:b,into=flux>0?b:c;
  // Keep discharge crossing a vertical step in flight with its tracer.
  const falls=b&&(c.finite||b.finite||c.isolated||b.isolated)&&donor.bed-into.head>CELL*.55&&Math.abs(flux)>.000025;
  if(b&&!falls){
   this.pair(c,b,f,flux);
   return exchanged;
  }
  const tracer=carriedDepth(donor,flux);
  if(!b){
   const k=c.k+steps[f],{bed,level}=this.boundary.get(k);
   if(level>bed)exchanged-=flux;
   else if(flux>0){
    if(tracer<.000015)return exchanged;
    const next=runoff.get(k)??cell(c.x+dx*CELL,c.z+dz*CELL,k,bed,level,1,0);next.wet=1;
    next.d+=flux;next.carried+=tracer;project(next);
    runoff.set(k,next);
   }
   c.tracerDelta-=tracer;
   c.delta-=flux;c.flow+=Math.abs(flux);c.mx+=dx*flux;c.mz+=dz*flux;
  }else{
   const drop=donor.bed-into.head,depth=Math.abs(flux);
   const flight=Math.sqrt(2*drop/9.81);
   this.falls.push({from:donor,into,top:donor.bed,drop,depth,tracer:Math.abs(tracer),flight,t:0,dt});
   this.transit+=depth*AREA;
   into.incoming=(into.incoming??0)+1;
   donor.delta-=depth;donor.tracerDelta-=Math.abs(tracer);
   donor.flow+=depth;donor.mx+=dx*flux;donor.mz+=dz*flux;
  }
  return exchanged;
 }
 pair(c,b,f,flux){
  const tracer=carriedDepth(flux>0?c:b,flux);
  if(tracer){
   c.tracerDelta-=tracer;b.tracerDelta+=tracer;
  }
  c.delta-=flux;b.delta+=flux;
  c.flow+=Math.abs(flux);b.flow+=Math.abs(flux);
  if(f===0){c.mx+=flux;b.mx+=flux;}
  else{c.mz+=flux;b.mz+=flux;}
 }
 settleColumns(dt,exchanged){
  const {cells}=this,decay=Math.exp(-1.7*dt);
  let lost=0;
  for(const c of cells.values()){
   const k=c.k;
   c.d=Math.max(0,c.d+c.delta);
   const scale=CELL/(2*dt*Math.max(.018,c.d));
   c.du=c.dw=0;
   c.vx=c.mx*scale*c.weight;c.vz=c.mz*scale*c.weight;
   // Open water already includes infiltration in the reservoir. Only
   // retained water can soak in without immediate replenishment.
   const depth=c.datum-Math.max(c.original,c.bed),trapped=depth<0;
   // A wet column also exchanges vertically with the unmodelled water
   // underneath. Relax only the excess/deficit, never a perched puddle.
   if(depth>0){
    const mixing=(c.lee?0:1-(c.finite??0))*Math.min(1,dt*5.5)*Math.min(1,depth/.12);
    const replenish=(c.datum-c.bed-c.d)*mixing;
    c.d+=replenish;exchanged+=replenish;
    c.carried=(c.carried+c.tracerDelta)*(1-mixing);c.tracerDelta=0;
   }
   const loss=trapped&&c.rock!==c.bed?Math.min(c.d,dt*(.00018+.0008*(1-c.wet))):0;
   c.carried=c.d?clamp((c.carried??0)+c.tracerDelta,0,c.d)*(1-loss/c.d):0;
   if(c.carried>.00012)c.weight=1;
   c.d-=loss;lost+=loss;
   if(loss>0&&this.capacity>0){
    let p=this.pores.get(k);
    if(!p)this.pores.set(k,p={x:c.x,z:c.z,depth:0});
    p.depth=Math.min(this.capacity,p.depth+loss);
    p.stain=p.depth/this.capacity;
   }
   c.wet=c.d>.0003?1:Math.max(0,c.wet-dt/65);
   c.foam=Math.min(1,c.foam*decay+Math.min(.22,5*c.flow)*Math.max(0,1-c.d/.18));
   project(c);
   // Hand back quiet ocean and dry cells. Do not evict perched water
   // or a hole waiting for the next wave just because the camera moved.
   const retained=trapped&&(c.d>0||c.bed<c.original-.002);
   if(!c.finite&&!c.incoming&&!retained&&c.age>1.6&&c.foam<.025&&Math.abs(c.offset)<.00065&&
    Math.abs(c.vx)+Math.abs(c.vz)<.002){
    exchanged-=c.d;retire(this,c);
   }
  }
  this.exchange+=exchanged*AREA;this.infiltration+=lost*AREA;
 }
}
