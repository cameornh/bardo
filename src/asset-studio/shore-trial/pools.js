// World indices are independent of map seed, camera, render origin and LOD.
// Untouched sea is the spectral reservoir. Only edited water columns need
// their own volume. A shared face has one signed flux, in metres per tick.
export const CELL=.125, AREA=CELL*CELL;
const stride=1048576;
export const key=(i,j)=>i+stride*j;
const faces=[[1,0],[-1,0],[0,1],[0,-1]];
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const sphere=4*Math.PI/3;

function column(c,open){
 return c?open+(c.surface-open)*c.weight:open;
}
export function samplePool(map,x,z,open){
 const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),s=u-i,t=v-j,k=key(i,j);
 const a=map.get(k),b=map.get(k+1),c=map.get(k+stride),d=map.get(k+stride+1);
 if(!a&&!b&&!c&&!d)return open;
 return (column(a,open)*(1-s)+column(b,open)*s)*(1-t)+
        (column(c,open)*(1-s)+column(d,open)*s)*t;
}

export class Pools{
 constructor(sea,ground){
  this.sea=sea;this.ground=ground;this.boundary=new Map();this.cells=new Map();this.revision=0;
  this.initial=0;this.exchange=0;this.infiltration=0;this.transit=0;this.returned=0;
 }
 get(x,z){return this.cells.get(key(Math.round(x/CELL),Math.round(z/CELL)));}
 surface(x,z,open){return this.cells.size?samplePool(this.cells,x,z,open):open;}
 snapshot(){
  if(this.cells.size){
   const data=new Float64Array(this.cells.size*5);
   let i=0;
   for(const c of this.cells.values()){
    data[i++]=c.k;data[i++]=c.surface;data[i++]=c.weight;data[i++]=c.vx??0;data[i++]=c.vz??0;
   }
   return data;
  }
 }
 static fromSnapshot(data){
  const p=Object.create(Pools.prototype);p.cells=new Map();
  for(let i=0;i<data.length;i+=5)
   p.cells.set(data[i],{surface:data[i+1],weight:data[i+2],vx:data[i+3],vz:data[i+4]});
  return p;
 }
 activate(x,z,radius=0){
  const n=Math.ceil((radius+1.05)/CELL),u=Math.round(x/CELL),v=Math.round(z/CELL);
  for(let j=v-n;j<=v+n;j++)for(let i=u-n;i<=u+n;i++){
   const k=key(i,j),distance=Math.hypot(i-u,j-v)*CELL;
   if(distance>radius+1.05)continue;
   // Keep a fully resolved centre and a smooth annulus of overlap with
   // the native waves. Neighbouring grabs merge their regions of influence.
   const t=clamp((radius+1.05-distance)/.85,0,1),weight=t*t*(3-2*t);
   const current=this.cells.get(k);
   if(current){current.age=0;current.weight=Math.max(current.weight,weight);continue;}
   const x=i*CELL,z=j*CELL,bed=this.ground(x,z),ocean=this.sea.openHeight(x,z,false);
   const d=Math.max(0,ocean-bed);
   this.initial+=d*AREA;
   this.boundary.delete(k);
   this.cells.set(k,{x,z,k,bed,d,weight,datum:ocean,surface:ocean,wet:d?1:0,foam:0,flow:0,age:0});
  }
  this.focus={x,z};this.revision++;
 }
 volume(){let v=0;for(const c of this.cells.values())v+=c.d;return v*AREA;}
 // Withdraw the actual intersection. Extra subcolumns resolve very small
 // grips. In deep water a whole column cannot give more than it contains.
 lift(point,radius,bedHeight){
  const sea=this.sea;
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
   c.d-=removed;c.surface=c.bed+c.d;c.foam=Math.min(1,c.foam+take*4);
  }
  this.transit+=volume*accepted/count;this.revision++;
  sea.ripple(point.x,point.z,Math.min(.045,radius*.16),false,2.8);
  return true;
 }
 land(drop){
  if(!drop.poolVolume||drop.held)return;
  const v=drop.poolVolume;drop.poolVolume=0;this.transit-=v;
  this.returned+=v;
  const {x,z}=drop;
  if(this.get(x,z)?.weight!==1||this.get(x,z).age>1)this.activate(x,z,2*drop.r);
  this.focus={x,z};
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
   c.d+=added;c.carried=(c.carried??0)+added;c.surface=c.bed+c.d;c.foam=Math.min(1,c.foam+v*w*45);c.wet=1;
  }
  this.revision++;
  if(this.lastRelease!==drop.releaseId||drop.releaseId===undefined){
   this.sea.ripple(x,z,Math.min(.06,.012+.08*drop.r*Math.abs(drop.vy)),false,3.2);this.lastRelease=drop.releaseId;
  }
 }
 advance(dt,changed=false){
  const {sea,cells}=this;if(!cells.size)return;
  for(const c of cells.values()){
   c.age+=dt;c.delta=0;c.flow=0;c.mx=c.mz=c.tracerDelta=0;
   if(changed)c.bed=this.ground(c.x,c.z);
   c.head=c.bed+c.d;
  }
  let out=0,mx=0,mz=0;
  const runoff=new Map();
  if(changed)this.boundary.clear();
  for(const c of cells.values()){
   for(const [dx,dz] of faces){
    const k=c.k+key(dx,dz),b=cells.get(k);
    if(b&&k<c.k)continue;
    const x=c.x+dx*CELL,z=c.z+dz*CELL;
    let edge;
    if(!b){
     edge=this.boundary.get(k);
     if(!edge){edge={bed:this.ground(x,z)};this.boundary.set(k,edge);}
     if(edge.tick!==this.revision){edge.tick=this.revision;edge.h=sea.openHeight(x,z,false);}
    }
    const bed=b?b.bed:edge.bed,ocean=b?0:edge.h;
    const depth=b?b.d:Math.max(0,ocean-bed);
    if(!depth&&!c.d)continue;
    const head=bed+depth;
    // Hydrostatic reconstruction across a step. Never siphon through a
    // higher dune or transport water uphill from a dry face.
    const sill=Math.max(bed,c.bed),diff=Math.max(0,c.head-sill)-Math.max(0,head-sill);
    const rate=Math.min(.232,dt*Math.sqrt(9.81*Math.max(.012,depth,c.d))/CELL);
    const flux=clamp(diff*rate,-.239*depth,.239*c.d);
    // Advect a tracer with poured water. Let its downhill front cross
    // the original footprint without growing an island-wide solver
    // every time an unrelated breaker wets an outer face.
    const donor=flux>0?c:b;
    const tracer=donor?.carried&&donor.d?flux*donor.carried/donor.d:0;
    if(!b&&!depth&&flux>0){
     if(tracer<.000015)continue;
     const next=runoff.get(k)??{x,z,k,bed,d:0,weight:1,datum:ocean,wet:1,foam:0,flow:0,age:0,carried:0};
     next.d+=flux;next.carried+=tracer;next.surface=bed+next.d;
     runoff.set(k,next);
    }
    c.tracerDelta-=tracer;
    if(b)b.tracerDelta+=tracer;
    c.delta-=flux;c.flow+=Math.abs(flux);c.mx+=dx*flux;c.mz+=dz*flux;
    if(b){b.delta+=flux;b.flow+=Math.abs(flux);b.mx+=dx*flux;b.mz+=dz*flux;}
    else if(depth){
     this.exchange-=flux*AREA;
     if(flux>0){out+=flux;mx+=x*flux;mz+=z*flux;}
    }
   }
  }
  for(const c of cells.values()){
   c.d=Math.max(0,c.d+c.delta);
   // Convert mean signed face discharge to horizontal current. The
   // depth floor bounds velocities in the last millimetres of backwash.
   const scale=CELL/(2*dt*Math.max(.018,c.d));
   c.vx=c.mx*scale*c.weight;c.vz=c.mz*scale*c.weight;
   const loss=Math.min(c.d,dt*(.00018+.0008*(1-c.wet)));
   c.carried=c.d?clamp((c.carried??0)+c.tracerDelta,0,c.d)*(1-loss/c.d):0;
   if(c.carried>.00012)c.weight=1;
   c.d-=loss;this.infiltration+=loss*AREA;
   c.wet=c.d>.0003?1:Math.max(0,c.wet-dt/65);
   c.foam=Math.min(1,c.foam*Math.exp(-dt*1.7)+Math.min(.22,5*c.flow)*Math.max(0,1-c.d/.18));
   c.surface=c.d>.0001?c.bed+c.d:Math.min(c.datum,c.bed-.012);
  }
  for(const [k,c] of runoff){cells.set(k,c);this.boundary.delete(k);}
  // Dry, unmodified distant throws should not leave active water solvers.
  // Retain edited basins and columns storing any water away from the sea.
  for(const [k,c] of cells)if(c.age>60&&c.d===0&&c.wet===0&&c.bed>sea.seaLevel+.6)cells.delete(k);
  // Feed outgoing disturbances back into the native travelling wave field.
  if(out*AREA>.0015&&sea.time-(this.lastRadiated??-1)>.32){
   sea.ripple(mx/out,mz/out,Math.min(.018,out*.012),false,2.4);this.lastRadiated=sea.time;
  }
  this.revision++;
 }
}
