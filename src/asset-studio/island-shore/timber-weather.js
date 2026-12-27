import {unit,waterDensity,wettingPressure} from './grain-bridges.js';
import {CELL} from './hydraulic-grid.js';
import {gulfTideState} from '../coastal-climate.js';

// Only the porous surface participates here. Bulk fuel moisture and dry
// stock mass are separate. The thin layer holds up to 35 g/m² of liquid.
const film=.035,latent=2.43e6;
export const wickingHeight=radius=>wettingPressure(0,.62,radius)/(waterDensity*9.81);
const reach=wickingHeight(.00018);
export const timberBands=5;
const faces=4,stride=faces*3,size=timberBands*stride;
const norm=(e,k)=>Math.hypot(e[k+'x'],e[k+'y'],e[k+'z']);
export function timberSkinState(e){
 const a=norm(e,'a'),b=norm(e,'b'),n=norm(e,'n');
 const area=4*Math.PI*a*(b+n)*.5/(faces*timberBands);
 return {u:e.cx*.37,v:e.cz*.37,area,data:new Float32Array(size),revision:0};
}

// The three fields per patch are fractional water content, extractives
// in solution and fixed pigment. Remaining soluble stock = 1 - the latter
// two. Solute leaves solution in proportion to the water lost. No uptake
// counter, and soaking alone never creates a dry stain.
function exchange(data,i,seconds,feed,rate,rain,loss,area,pools,cell,budget){
 const was=data[i],mobile=data[i+1],fixed=data[i+2];
 const capacity=area*film;
 // Complete the last fraction of a microlitre before Float32 rounding
 // could make the same unsatisfied demand recur on every submerged tick.
 let gain=feed&&1-was<1e-6?1-was:(1-was)*-Math.expm1(-seconds*feed*rate);
 if(gain>0&&pools)gain=pools.imbibe(cell,capacity*gain/waterDensity,true)*waterDensity/capacity;
 const drops=Math.max(0,Math.min(1-was-gain,rain*seconds/film));
 const wet=unit(was+gain+drops);
 if(!wet)return;
 const dissolved=mobile+Math.max(0,1-fixed-mobile)*-Math.expm1(-seconds*wet/110);
 // Supply-limited evaporation as the last water retreats into the pores.
 const vapor=wet<1e-7&&loss>0&&feed===0?wet:
  wet*-Math.expm1(-seconds*(1-feed)*loss/(film*Math.max(.12,wet)));
 const left=dissolved*(vapor/wet);
 data[i]=wet-vapor;data[i+1]=dissolved-left;data[i+2]=fixed+left;
 if(budget){
  budget.uptake+=capacity*gain;budget.rain+=capacity*drops;
  budget.vapor+=capacity*vapor;budget.heat+=capacity*vapor*latent;
 }
}

export function retainedWater(p){
 let wet=0;
 for(let i=0;i<size;i+=3)wet+=p.data[i];
 return wet*film*p.area;
}

// A thermal node can boil the film on just its own pieces. The node
// debits the latent heat and receives the actual steam mass released.
export function surfaceReservoir(patches,budget){
 return {vaporize(limit,joulesPerKg){
  let mass=0;
  for(const p of patches)mass+=retainedWater(p);
  if(!(mass>0&&limit>0))return 0;
  const fraction=Math.min(1,limit/mass);
  for(const p of patches){
   for(let i=0;i<size;i+=3){
    const fixed=p.data[i+1]*fraction;
    p.data[i]*=1-fraction;
    p.data[i+1]-=fixed;p.data[i+2]+=fixed;
   }
   p.revision++;
  }
  const vapor=mass*fraction;
  budget.vapor+=vapor;budget.heat+=vapor*joulesPerKg;
  return vapor;
 }};
}

// Finite-volume overlap, so subdividing a wet log for fire or a cut
// neither duplicates its water nor shares future state between fragments.
export function sliceSkin(e,lo,hi,share=1,turn=0){
 const src=e.patina,f=(hi-lo)/2,dst={...src,area:src.area*f*share,data:new Float32Array(size)};
 dst.u+=(lo+hi)*.5*norm(e,'a')*2.4;
 for(let j=0;j<timberBands;j++){
  const a=(lo+1)*.5*timberBands+j*f,b=a+f;
  for(let k=Math.floor(a);k<Math.min(timberBands,b);k++){
   const weight=(Math.min(b,k+1)-Math.max(a,k))/f;
   for(let face=0;face<faces;face++){
    const dir=face+turn+faces,l=Math.floor(dir),t=dir-l;
    for(let q=0;q<3;q++){
     const first=src.data[k*stride+(l%faces)*3+q],next=src.data[k*stride+((l+1)%faces)*3+q];
     dst.data[j*stride+face*3+q]+=weight*(first+(next-first)*t);
    }
   }
  }
 }
 return dst;
}

// Stable through rigid motion. A torn or otherwise repartitioned stick
// can reuse the same numeric group id as its uncut parent.
const shape=g=>[g.indices.length,g.x,g.z,g.itemIndices?.[0]].join(',');
const coords=['cx','cy','cz','ax','ay','az','bx','by','bz','nx','ny','nz'];
function pose(target,e,shift){
 for(const k of coords)target[k]=e[k];
 target.cy+=shift;
 return target;
}
function air(sim){
 const world=sim?.materialWorld,humidity=unit(world?.air?.humidity??.67);
 const rain=Math.max(0,world?.lightning?.weather?.rainRateMmHr??0)/3600;
 // kg/m²/s. Ambient heat and mass reservoirs, as for exposed sand.
 const temperature=world?.air?.temperature??293.15;
 const loss=.00019*(1-humidity)*(1+.10*Math.min(sim?.wind?.speed??0,24))
  *Math.exp(Math.max(-2,Math.min(1,.055*(temperature-293.15))));
 return {rain,loss};
}
const axial=Array.from({length:timberBands},(_,i)=>(2*i+1)/timberBands-1);
const radial=axial.map(t=>Math.sqrt(1.71-t*t));
function advance(e,shore,air,dt,budget){
 const {sea,pools}=shore,p=e.patina;
 if(!p.area)return;
 const low=e.cy-Math.sqrt(1.71)*Math.hypot(e.ay,e.by,e.ny);
 const b=e.by/(norm(e,'b')||1),n=e.ny/(norm(e,'n')||1);
 let changed=false,prevX,prevZ,cell,level;
 for(let j=0;j<timberBands;j++){
  const t=axial[j],x=e.cx+t*e.ax,y=e.cy+t*e.ay,z=e.cz+t*e.az;
  // A section shares the local water column. A capillary path is only
  // fed while some of this stroke actually touches the liquid.
  const ix=Math.round(x/CELL),iz=Math.round(z/CELL);
  if(ix!==prevX||iz!==prevZ){
   cell=pools?.get(x,z);level=sea.height(x,z);
   prevX=ix;prevZ=iz;
  }
  if(cell&&cell.d<=0)level=-Infinity;
  const rate=.34+.8*t*t;
  for(let face=0;face<faces;face++){
   const i=j*stride+face*3,sign=face<2?1:-1;
   const h=y+radial[j]*sign*(face%2?e.ny:e.by);
   const feed=low<=level?unit(1-(h-level)/reach):0;
   const rain=air.rain*Math.max(0,sign*(face%2?n:b));
   if(!feed&&!rain&&!p.data[i])continue;
   const old=p.data[i],stain=p.data[i+2];
   exchange(p.data,i,dt,feed,rate,rain,air.loss,p.area,pools,cell,budget);
   if(old!==p.data[i]||stain!==p.data[i+2])changed=true;
  }
 }
 if(changed)p.revision++;
}

// Outside the physical swash survey, use one vertical column driven by
// tide and weather. Never start or advance a log's history on a draw call.
const floor=-1.5,dz=.025,levels=161;
const packed=a=>btoa(String.fromCharCode(...new Uint8Array(a.buffer)));
const unpack=s=>new Float32Array(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
export class TimberWeather{
 constructor(shore,land){
  this.shore=shore;
  this.logs=new Map();
  this.column=new Float32Array(levels*3);this.revision=0;this.time=0;
  this.budget={uptake:0,rain:0,vapor:0,heat:0};
  // Initial condition for old strand stock. Reconstruct the preceding
  // astronomical day at the same 360 s/day scale as the diurnal preview.
  if(land?.climate){
   const env=air(shore.sim),datum=gulfTideState(land.climate).effectiveDatumM;
   for(let j=0;j<48;j++){
    const tide=gulfTideState(land.climate,(j-47.5)/2);
    this.background((shore.sea?.seaLevel??datum)+tide.effectiveDatumM-datum,{...env,rain:0},7.5);
   }
  }
 }
 background(level,env,dt){
  for(let j=0;j<levels;j++){
   const feed=unit(.5+(level-floor-j*dz)/dz);
   exchange(this.column,3*j,dt,feed,.5,env.rain*.25,env.loss);
  }
  this.revision++;
 }
 sample(e,p=timberSkinState(e)){
  for(let j=0;j<timberBands;j++)for(let f=0;f<faces;f++){
   const y=e.cy+axial[j]*e.ay+radial[j]*(f<2?1:-1)*(f%2?e.ny:e.by);
   const t=Math.max(0,Math.min(levels-1,(y-floor)/dz)),k=Math.min(levels-2,Math.floor(t));
   for(let q=0;q<3;q++){
    const a=this.column[3*k+q],b=this.column[3*k+3+q];
    p.data[j*stride+3*f+q]=a+(b-a)*(t-k);
   }
  }
  p.revision=this.revision;
  return p;
 }
 track(key,g,tile=g.woodSupport?.tile){
  if(!tile||!g.timber||!g.indices.length)return;
  const id=key+':'+g.id;
  if(this.logs.get(id)?.shape===shape(g)){
   // A restored physical survey can precede streaming the tile itself.
   this.bindGroup(id,g,tile);
   return;
  }
  this.replace(key,tile,g);
  const cached=this.shore.props.tiles?.get(key);
  if(cached&&cached!==tile)this.bind(key,cached);
 }
 replace(key,tile,g){
  if(!g.timber)return;
  const parts=g.indices.map(index=>{
   const row=tile.ellipsoids[index],e=pose({},row,g.shift??0);
   e.patina=row.patina??=this.sample(e);
   return e;
  });
  parts.shape=shape(g);
  this.logs.set(key+':'+g.id,parts);
  this.shore.props.signature=undefined;
 }
 bindGroup(id,g,tile){
  const parts=this.logs.get(id);
  if(!parts||parts.shape!==shape(g))return;
  for(let j=0;j<parts.length;j++)tile.ellipsoids[g.indices[j]].patina=parts[j].patina;
 }
 bind(key,tile){
  for(const g of tile.groups)if(g.timber)this.bindGroup(key+':'+g.id,g,tile);
 }
 step(seconds){
  this.time+=seconds;
  if(this.time<.2-1e-8)return;
  const dt=this.time,env=air(this.shore.sim);
  this.time=0;
  this.background(this.shore.sea.seaLevel,env,dt);
  for(const [id,parts] of this.logs){
   const st=this.shore.props.dynamicGroups.get(id);
   if(st?.g.spent)continue;
   for(let i=0;i<parts.length;i++){
    const e=parts[i];
    if(st&&st.g.indices.length===parts.length){
     const row=st.tile.ellipsoids[st.g.indices[i]];
     pose(e,row,st.g.shift??0);
     if(st.swashHeld){
      e.cx+=st.swashHeld.dx;e.cy+=st.swashHeld.dy;e.cz+=st.swashHeld.dz;
     }
    }
    advance(e,this.shore,env,dt,this.budget);
   }
  }
 }
 snapshot(){
  const logs=[];
  for(const [id,parts] of this.logs){
   logs.push([id,parts.shape,parts.map(e=>{
    const p=e.patina;
    return packed(new Float32Array([...coords.map(k=>e[k]),p.u,p.v,p.area,...p.data]));
   })]);
  }
  return {column:packed(this.column),time:this.time,budget:{...this.budget},logs};
 }
 restore(saved){
  if(!saved)return;
  this.column=unpack(saved.column);this.time=saved.time;this.revision++;
  Object.assign(this.budget,saved.budget);
  const next=new Map();
  for(const [id,signature,rows] of saved.logs){
   // The ecology checkpoint doesn't rewind the player's saw cuts.
   const current=this.logs.get(id);
   if(current&&current.shape!==signature){next.set(id,current);continue;}
   const parts=rows.map((row,j)=>{
    const a=unpack(row),e=current?.[j]??{};
    // Existing pieces keep their current physical pose, including edits.
    if(!current)for(let i=0;i<coords.length;i++)e[coords[i]]=a[i];
    e.patina??={revision:0};
    Object.assign(e.patina,{u:a[12],v:a[13],area:a[14],data:a.slice(15)});
    e.patina.revision++;
    return e;
   });
   parts.shape=signature;
   next.set(id,parts);
  }
  for(const [id,parts] of this.logs)if(!next.has(id)){
   for(const e of parts)this.sample(e,e.patina);
   next.set(id,parts);
  }
  this.logs=next;
  const {props}=this.shore;
  for(const [key,tile] of props.tiles)this.bind(key,tile);
  props.signature=undefined;
 }
}
