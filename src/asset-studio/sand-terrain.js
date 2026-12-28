import {CELL,groundWedge} from './ground-tools.js';
import {SurfaceWork} from './sound-work.js';
import {bedKey} from './material-bed.js';
import {SAND_SIDE,repose,entrainment} from './wind-sand.js';

const N=SAND_SIDE,area=CELL*CELL;
const directions=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]];
// Signed heights are local to the world. A triangular nodal basis integrates to one
// cell area, so an excavation, airborne parcel and deposit use the same volume.
export class SandTerrain{
 constructor(base,material){
  this.base=base;this.material=material;this.limit=repose(material)*CELL;this.tiles=new Map();this.active=new Map();
  this.mobile=new Map();this.contactRevisions=new Map();this.windThreshold=entrainment(material);
  this.version=0;this.clock=0;this.maxOffset=0;
 }
 tile(x,z){return this.tiles.get(bedKey(x,z));}
 // A modified node contributes only to adjacent triangles. One compact
 // bound rejects the rest of the coast without querying three tile maps.
 // Imported tiles with no bounds still take the ordinary sampling path.
 outsideEdits(x,z){
  const b=this.editBounds;
  return !!b&&(x<b.x0||x>b.x1||z<b.z0||z>b.z1);
 }
 node(i,j){
  const x=Math.floor(i/N),z=Math.floor(j/N);
  return this.tile(x,z)?.heights[(j-z*N)*N+i-x*N]||0;
 }
 change(i,j,delta){
  if(!delta)return;
  this.packing?.edit(i,j,delta,this);
  const x=Math.floor(i/N),z=Math.floor(j/N),key=bedKey(x,z);
  if(!this.tiles.size)this.editBounds={x0:Infinity,x1:-Infinity,z0:Infinity,z1:-Infinity};
  const b=this.editBounds;
  if(b){
   b.x0=Math.min(b.x0,(i-1)*CELL);b.x1=Math.max(b.x1,(i+1)*CELL);
   b.z0=Math.min(b.z0,(j-1)*CELL);b.z1=Math.max(b.z1,(j+1)*CELL);
  }
  let tile=this.tiles.get(key);
  if(!tile){tile={tx:x,tz:z,heights:new Float64Array(N*N),version:0};this.tiles.set(key,tile);}
  const h=tile.heights[(j-z*N)*N+i-x*N]+=delta;this.maxOffset=Math.max(this.maxOffset,Math.abs(h));tile.version=++this.version;
  const point=bedKey(i,j),coords=[i,j];
  this.active.set(point,coords);
  if(Math.abs(h)>.0004)this.mobile.set(point,coords);else this.mobile.delete(point);
  this.contactRevisions.set(key,this.version);
  if(i===x*N)this.contactRevisions.set(bedKey(x-1,z),this.version);
  if(j===z*N)this.contactRevisions.set(bedKey(x,z-1),this.version);
  if(i===x*N&&j===z*N)this.contactRevisions.set(bedKey(x-1,z-1),this.version);
 }
 // A heightfield also owns the samples on its two positive edges.
 revision(x,z){return this.contactRevisions.get(bedKey(x,z))||0;}
 addTileHeights(heights,x,z){
  for(let dz=0;dz<=1;dz++)for(let dx=0;dx<=1;dx++){
   const tile=this.tile(x+dx,z+dz);if(!tile)continue;
   const cols=dx?1:N,rows=dz?1:N;
   for(let j=0;j<rows;j++)for(let i=0;i<cols;i++)
    heights[(i+dx*N)*(N+1)+j+dz*N]+=tile.heights[j*N+i];
  }
 }
 offset(x,z){
  if(!this.tiles.size||this.outsideEdits(x,z))return 0;
  const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
  const tx=Math.floor(i/N),tz=Math.floor(j/N),dx=i-tx*N,dz=j-tz*N;
  if(dx<N-1&&dz<N-1){
   const h=this.tile(tx,tz)?.heights;
   if(!h)return 0;
   const k=dz*N+dx;
   return h[k+1]*Math.min(a,1-b)+h[k+N]*Math.min(b,1-a)
    +(a+b<=1?h[k]*(1-a-b):h[k+N+1]*(a+b-1));
  }
  return this.node(i+1,j)*Math.min(a,1-b)+this.node(i,j+1)*Math.min(b,1-a)
   +(a+b<=1?this.node(i,j)*(1-a-b):this.node(i+1,j+1)*(a+b-1));
 }
 height(x,z){return this.base.height(x,z)+this.offset(x,z);}
 extract(x,z,depth,height){
  const i=Math.round(x/CELL),j=Math.round(z/CELL);
  const cut=groundWedge(i*CELL,j*CELL,depth,height);this.change(i,j,-depth);return cut;
 }
 deposit(x,z,volume){
  const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j,h=volume/area;
  // The same barycentric weights used to sample the slope transfer the load back.
  this.change(i,j,h*Math.max(0,1-a-b));this.change(i+1,j,h*Math.min(a,1-b));
  this.change(i,j+1,h*Math.min(b,1-a));this.change(i+1,j+1,h*Math.max(0,a+b-1));
 }
 // While a sphere holds excavated sand, retain the edges of that cut. Local
 // relaxation resumes from exactly those cells on release.
 holding(id){return this.heldCut?.has(id)||this.parkedCut?.has(id);}
 holdCut(nodes){
  this.heldCut=new Map(nodes.map(({i,j})=>[bedKey(i,j),[i,j]]));
 }
 releaseCut(){
  if(!this.heldCut)return;
  for(const [key,ij] of this.heldCut)this.active.set(key,ij);
  this.heldCut=null;
 }
 // Transport the local excess (or deficit) relative to the background dune flux.
 // A fixed work budget keeps distant edits from creating recurring full-world scans.
 blow(wind){
  const excess=(wind?.speed||0)-this.windThreshold;
  if(excess<=0||!this.mobile.size)return;
  const rad=wind.heading*Math.PI/180,x=Math.cos(rad),z=Math.sin(rad),norm=Math.abs(x)+Math.abs(z);
  const fraction=Math.min(.15,excess*.0015),batch=[];
  for(const [key,[i,j]] of this.mobile){
   if((this.heldCut||this.parkedCut)&&(this.holding(key)||this.holding(bedKey(i+Math.sign(x),j))||this.holding(bedKey(i,j+Math.sign(z)))))continue;
   batch.push([key,i,j,this.node(i,j)*fraction]);
   if(batch.length===96)break;
  }
  for(const [key,i,j,amount] of batch){
   this.mobile.delete(key);
   this.change(i,j,-amount);
   if(Math.abs(x)>1e-8)this.change(i+Math.sign(x),j,amount*Math.abs(x)/norm);
   if(Math.abs(z)>1e-8)this.change(i,j+Math.sign(z),amount*Math.abs(z)/norm);
  }
 }
 // A load may destabilise an old cut even when nothing was dug this tick.
 disturb(x,z,r){
  if(!this.tiles.size)return;
  for(let i=Math.floor((x-r)/CELL);i<=Math.ceil((x+r)/CELL);i++)
   for(let j=Math.floor((z-r)/CELL);j<=Math.ceil((z+r)/CELL);j++)
    if(this.node(i,j))this.active.set(bedKey(i,j),[i,j]);
 }
 advance(dt,wind,reportSound,soil){
  this.clock+=dt;if(this.clock<.05)return;this.clock%=.05;
  this.blow(wind);
  const take=Math.min(160,this.active.size);
  const sound=reportSound?(this.surfaceWork??=new SurfaceWork()):null;
  if(!sound)this.surfaceWork=null;
  if(!take&&!sound)return;
  // Each pass reads up to nine overlapping stencils. The wind bed stays
  // fixed for this pass but the offsets change after every transfer.
  const samples=new Map();
  const surface=(i,j)=>{
   const k=bedKey(i,j);
   let h=samples.get(k);
   if(h===undefined){
    h=this.base.height(i*CELL,j*CELL);
    samples.set(k,h);
   }
   return h+this.node(i,j);
  };
  const donors=soil?new Map():null;
  const strength=(i,j,h)=>{
   const id=bedKey(i,j);
   if(!donors.has(id))donors.set(id,soil.slope(i*CELL,j*CELL,h));
   return donors.get(id);
  };
  // Reusing the iterator also visits reactivated nodes at the tail,
  // without repeatedly walking over the deleted entries at the front.
  const work=this.active.entries();
  for(let k=0;k<take;k++){
   const [key,[i,j]]=work.next().value;this.active.delete(key);
   if(this.holding(key))continue;
   let h=surface(i,j);
   for(const [di,dj] of directions){
    const x=i+di,z=j+dj;
    if(this.holding(bedKey(x,z)))continue;
    const other=surface(x,z),diff=h-other;
    const limit=this.limit*(di&&dj?Math.SQRT2:1);
    let over=Math.abs(diff)-limit;
    if(donors){
     // Only excess relief over the background grade is mobile under
     // seepage. Do not erode unedited terrain just by waking a neighbour.
     const sign=Math.sign(diff),extra=sign*(this.node(i,j)-this.node(x,z));
     if(extra>Math.max(.0005,over)){
      const source=sign>0?strength(i,j,h):strength(x,z,other);
      if(source){
       const available=Math.max(0,Math.max(h,other)-source.base);
       over=Math.max(over,Math.min(extra,Math.abs(diff)-limit*source.scale,available/.27));
      }
     }
    }
    if(over<.0005)continue;
    const transfer=.27*Math.sign(diff)*over;
    this.change(i,j,-transfer);this.change(x,z,transfer);h-=transfer;
    if(sound)sound.record((i+di*.5)*CELL,(j+dj*.5)*CELL,Math.abs(transfer)*area,Math.abs(diff),Math.abs(transfer)/.05);
   }
  }
  sound?.flush(.05,(x,z)=>this.height(x,z),this.material,this.material,false,reportSound);
 }
}
