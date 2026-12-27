import {unit,waterDensity,wettingPressure} from './grain-bridges.js';
import {CELL} from './hydraulic-grid.js';
import {shoreExposure} from '../ocean.js';
import {incidentSwell,strandHistory,timberAir,waveHeight} from './strand-history.js';

// Only the porous surface participates here. Bulk fuel moisture and dry
// stock mass are separate. The thin layer holds up to 35 g/m² of liquid.
const film=.035,latent=2.43e6,poreLimit=.12;
export const wickingHeight=radius=>wettingPressure(0,.62,radius)/(waterDensity*9.81);
const reach=wickingHeight(.00018);
const supply=(head,y)=>unit(1+(head-y)/reach);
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
 let gain=!feed?0:1-was<1e-6?1-was:(1-was)*-Math.expm1(-seconds*feed*rate);
 if(gain>0&&pools)gain=pools.imbibe(cell,capacity*gain/waterDensity,true)*waterDensity/capacity;
 const drops=Math.max(0,Math.min(1-was-gain,rain*seconds/film));
 const wet=unit(was+gain+drops);
 if(!wet)return;
 const stock=1-fixed-mobile;
 const dissolved=stock>0?mobile+stock*-Math.expm1(-seconds*wet/110):mobile;
 // Supply-limited evaporation as the last water retreats into the pores.
 const vapor=feed===1?0:wet<1e-7&&loss>0&&feed===0?wet:
  wet*-Math.expm1(-seconds*(1-feed)*loss/(film*Math.max(poreLimit,wet)));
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
 const world=sim?.materialWorld;
 return timberAir(world?.air?.humidity??.67,world?.air?.temperature??293.15,
  sim?.wind?.speed??0,world?.lightning?.weather?.rainRateMmHr??0);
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
   const feed=low<=level?supply(level,h):0;
   const rain=air.rain*Math.max(0,sign*(face%2?n:b));
   if(!feed&&!rain&&!p.data[i])continue;
   const old=p.data[i],stain=p.data[i+2];
   exchange(p.data,i,dt,feed,rate,rain,air.loss,p.area,pools,cell,budget);
   if(old!==p.data[i]||stain!==p.data[i+2])changed=true;
  }
 }
 if(changed)p.revision++;
}

// Outside the physical survey, interpolate between exposures to incident
// swell and projected areas open to rain. All three inventories travel
// together. A newly visible or newly active piece reads the same history.
const floor=-1.5,dz=.025,levels=161;
// Resolve the edge between no projected rainfall and grazing incidence.
const sky=[0,.0001,.03,.22,1],width=levels*3;
const regionalRate=.5;
function sitesFor(land){
 const decay=land?.hydrology?.waveDecayLen??10.5;
 // Open sea, decaying surf, minimum swell, sheltered land, bay.
 const distances=land?.shoreDistance?[0,.5*decay,1.52*decay,200,270]:[0];
 return distances.map(d=>({d,...shoreExposure(d,decay)}));
}
function siteIndex(sites,land,e){
 if(sites.length===1)return 0;
 const d=land.shoreDistance(e.cx,e.cz);
 if(d<=0)return 0;
 let k=0;
 while(k+1<sites.length&&d>=sites[k+1].d)k++;
 if(k===sites.length-1)return k;
 const a=sites[k],b=sites[k+1],s=shoreExposure(d,land.hydrology?.waveDecayLen);
 // Use exposure rather than distance to follow the exponential falloff.
 const key=a.waveFactor===b.waveFactor?'tideFactor':'waveFactor';
 return k+unit((s[key]-a[key])/(b[key]-a[key]));
}
function profile(data,sites,level,env,dt,wave){
 let i=0;
 for(const site of sites){
  const head=level*site.tideFactor+wave*site.waveFactor;
  for(const up of sky){
   const rain=env.rain*up;
   for(let j=0;j<levels;j++,i+=3){
    const feed=supply(head,floor+j*dz);
    if(feed===1&&data[i]===1&&data[i+1]+data[i+2]>=1)continue;
    if(!feed&&!rain&&!data[i])continue;
    exchange(data,i,dt,feed,regionalRate,rain,env.loss);
   }
  }
 }
}

// A wetting interval contracts any difference in starting water by
// exp(-rate * feed * dt). Rain and evaporation cannot amplify it. Stop
// looking back once even a fully soaked vs dry start differs by < 1e-7.
// During a dry spell, loss at the pore limit is a lower bound on the
// absolute loss above it. Below it the film decays exponentially.
const dryReset=(1-poreLimit)+poreLimit*Math.log(poreLimit/1e-7);
function recentSupply(forcing,y){
 let uptake=0,dry=0;
 for(let i=forcing.length-1;i>=0;i--){
  const step=forcing[i];
  const feed=supply(step.head,y);
  uptake+=step.dt*regionalRate*feed;
  dry=feed||step.rain?0:dry+step.drying;
  if(uptake>17||dry>dryReset)return i;
 }
 return 0;
}

function periodicWater(data,i,forcing,start,up,y){
 // The water map is monotone and non-expansive. Most surfaces forget
 // their initial water within a cycle. Bracket the fixed point if they
 // don't, so a very slow seep can't hold up world generation.
 let lo=0,hi=1;
 for(let pass=0;pass<20;pass++){
  const last=data[i];
  for(let k=start;k<forcing.length;k++){
   const step=forcing[k];
   const feed=supply(step.head,y);
   if((feed===1&&data[i]===1)||(!feed&&!data[i]&&!(step.rain*up)))continue;
   exchange(data,i,step.dt,feed,regionalRate,step.rain*up,step.loss);
  }
  if(start||data[i]===last)return;
  if(data[i]>last)lo=data[i];
  else hi=data[i];
  if(pass>0)data[i]=(lo+hi)/2;
 }
}

// Solve for old wood under recurring forcing. In exchange(), each wet
// interval removes a positive fraction of the remaining extractives. If
// water can also leave, every repeat removes a fraction of the dissolved
// inventory. Thus all accessible stock ultimately fixes, or remains in
// solution if there is no evaporation. Dry stock is never mobilised.
// Water itself is reversible. Iterate the same exchange map to the
// selected phase. Identically exposed heights above the reach of waves
// have the same rain-only solution.
export function settledTimberProfile(history,sites=sitesFor()){
 const data=new Float32Array(width*sky.length*sites.length);
 for(const [f,site] of sites.entries()){
  let high=-Infinity,low=Infinity,lastRain=-1;
  const forcing=history.map(({dt,level,wave,env},k)=>{
   const head=level*site.tideFactor+wave*site.waveFactor;
   high=Math.max(head,high);
   if(env.loss>0)low=Math.min(head,low);
   if(env.rain>0)lastRain=k;
   const drying=-poreLimit*Math.expm1(-dt*env.loss/(film*poreLimit));
   return {dt,head,rain:env.rain,loss:env.loss,drying};
  });
  for(let j=0;j<levels;j++){
   const y=floor+j*dz,contact=supply(high,y)>0;
   const start=y>low&&(contact||supply(high,y-dz))?recentSupply(forcing,y):0;
   const base=f*sky.length*width+j*3;
   for(let a=0;a<sky.length;a++){
    const i=base+a*width,up=sky[a];
    if(!contact&&(!up||lastRain<0))continue;
    if(!contact&&j&&!supply(high,y-dz)){
     data.copyWithin(i,i-3,i);
     continue;
    }
    if(y<=low){
     data[i]=data[i+1]=1;
     continue;
    }
    data[i+2]=1;
    if(a&&start>lastRain){
     data[i]=data[base];
     continue;
    }
    periodicWater(data,i,forcing,start,up,y);
   }
  }
 }
 return data;
}

function read(data,y,up,site,out,i){
 const t=Math.max(0,Math.min(levels-1,(y-floor)/dz)),k=Math.min(levels-2,Math.floor(t));
 const f=Math.floor(site),w=site-f;
 let a=0;
 while(a<sky.length-2&&up>sky[a+1])a++;
 const r=unit((up-sky[a])/(sky[a+1]-sky[a]));
 const offset=(f*sky.length+a)*width+k*3;
 for(let q=0;q<3;q++){
  let value=0;
  for(let x=0;x<(w?2:1);x++)for(let z=0;z<2;z++){
   const j=offset+q+(x*sky.length+z)*width;
   value+=(x?w:1-w)*(z?r:1-r)*(data[j]+(data[j+3]-data[j])*(t-k));
  }
  out[i+q]=value;
 }
}
const packed=a=>btoa(String.fromCharCode(...new Uint8Array(a.buffer)));
const unpack=s=>new Float32Array(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer);
export class TimberWeather{
 constructor(shore,land){
  this.shore=shore;
  this.logs=new Map();
  this.revision=0;this.time=0;
  this.budget={uptake:0,rain:0,vapor:0,heat:0};
  this.land=land;this.sites=sitesFor(land);
  if(land?.climate){
   this.waves=incidentSwell(land.seed);
   const history=strandHistory(land,this.waves);
   this.column=settledTimberProfile(history,this.sites);
  }else this.column=new Float32Array(width*sky.length*this.sites.length);
 }
 background(level,env,dt,wave=0){
  profile(this.column,this.sites,level,env,dt,wave);
  this.revision++;
 }
 sample(e,p=timberSkinState(e)){
  const site=siteIndex(this.sites,this.land,e);
  const b=e.by/(norm(e,'b')||1),n=e.ny/(norm(e,'n')||1);
  for(let j=0;j<timberBands;j++)for(let f=0;f<faces;f++){
   const sign=f<2?1:-1,up=sign*(f%2?n:b);
   const y=e.cy+axial[j]*e.ay+radial[j]*sign*(f%2?e.ny:e.by);
   read(this.column,y,up,site,p.data,j*stride+3*f);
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
  const sea=this.shore.sea;
  const wave=this.waves?waveHeight(this.waves,sea.speed??0,sea.time??0):0;
  this.background(sea.seaLevel,env,dt,wave);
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
  const data=unpack(saved.column);
  // A legacy checkpoint has one measured profile. All exposures inherit
  // that profile at its save time and diverge only with future weather.
  if(data.length===width){
   for(let j=0;j<this.column.length;j+=width)this.column.set(data,j);
  }else this.column=data;
  this.time=saved.time;this.revision++;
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
