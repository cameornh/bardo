import {debrisFootprints} from './debris.js';
import {DX,px,pz,clamp} from './model.js';

const block=DX**3;
// Sparse 3D sand is independent of the surface grid in Y. Only a contiguous
// stack touching the bed displaces shallow water. A roof can span open water.
export class PackedSand {
 constructor(f){
  this.f=f;this.cells=new Map();this.revision=0;this.liquid=0;
  this.volume=0;this.moistureRevision=0;this.evaporated=0;this.eroded=0;this.shed=0;
 }
 key(i,j,k){return i+this.f.nx*(j+this.f.nz*k);}
 at(x,y,z){
  if(Math.abs(x)>=this.f.w/2||Math.abs(z)>=this.f.d/2)return;
  return this.cells.get(this.key(Math.floor(x/DX+this.f.nx/2),Math.floor(z/DX+this.f.nz/2),Math.floor(y/DX)));
 }
 build(hand,x,y,z,r,source=hand){
  if(source.stock<block-1e-10)return;
  const f=this.f,candidates=[];
  const u=x/DX+f.nx/2,v=z/DX+f.nz/2,w=y/DX,a=r/DX;
  for(let i=Math.max(1,Math.floor(u-a));i<Math.min(f.nx-1,u+a);i++)
   for(let j=Math.max(1,Math.floor(v-a));j<Math.min(f.nz-1,v+a);j++){
    const b=j*f.nx+i,bed=f.soil[4*b]+f.edit[b];
    for(let k=Math.floor(w-a);k<w+a;k++){
     const d=(i+.5-u)**2+(j+.5-v)**2+(source===hand?1:1.78)*(k+.5-w)**2,key=this.key(i,j,k);
     if(d>a*a||this.cells.has(key)||(k+.5)*DX<bed)continue;
     candidates.push({key,d,i,j,k,x:px(f,i),y:(k+.5)*DX,z:pz(f,j)});
    }
   }
  candidates.sort((a,b)=>a.d-b.d);
  for(const c of candidates){
   if(source.stock<block-1e-10)break;
   c.amount=block;c.wear=0;this.volume+=block;
   c.liquid=source.stockWater*block/source.stock;c.wet=clamp(c.liquid/(.3*block));
   this.liquid+=c.liquid;source.stockWater=Math.max(0,source.stockWater-c.liquid);
   source.stock=Math.max(0,source.stock-block);
   this.cells.set(c.key,c);
  }
  if(candidates.length){this.revision++;this.support(hand);}
 }
 remove(c){
  this.cells.delete(c.key);this.liquid-=c.liquid;this.volume-=c.amount;
 }
 cut(hand,x,y,z,r,lift){
  const particles=[],f=this.f;
  let wet=0,liquid=0,volume=0;
  for(const c of this.cells.values()){
   const dx=c.x-x,dy=c.y-y,dz=c.z-z;
   if(dx*dx+dy*dy+dz*dz>r*r)continue;
   this.remove(c);
   // If the water rises over a structure, a freshly carved chunk can
   // absorb water too. All cells in a column share the same remaining pool.
   const index=4*(c.i+c.j*f.nx);
   const free=Math.max(0,f.water[index]+f.impact[index+3]);
   const submerged=clamp((f.soil[index]+free-c.k*DX)/DX);
   const uptake=Math.min(free*DX*DX,Math.max(0,.3*c.amount-c.liquid)*submerged);
   if(uptake>0){
    c.liquid+=uptake;c.wet=clamp(c.wet+uptake/(.3*c.amount));
    f.impact[index+3]-=uptake/(DX*DX);f.impactDirty=true;
   }
   wet+=c.amount*c.wet;volume+=c.amount;liquid+=c.liquid;
   if(lift)particles.push({x:dx,y:dy,z:dz,spin:hand.rng()*6.28,wet:c.wet,amount:c.amount,liquid:c.liquid});
  }
  if(!volume)return;
  if(lift)hand.grip={x,y,z,r,particles,volume,liquid,wet:wet/volume,vx:0,vy:0,vz:0,targetX:x,targetZ:z,height:.36,ground:y,packed:true};
  else{
   hand.damp=(hand.damp*hand.stock+wet)/(hand.stock+volume);
   hand.stock+=volume;hand.stockWater+=liquid;
  }
  this.revision++;this.support(hand);
 }
 // Flood support upward from footings. Horizontal load transfer is limited
 // by cohesion. Cutting the last support releases the disconnected mass.
 support(hand,dt=0){
  const {f,cells}=this,queue=[];
  const plane=f.nx*f.nz;
  const offsets=[plane,-plane,1,-1,f.nx,-f.nx];
  f.barrier.fill(0);
  debrisFootprints(f,hand.debris);
  for(const c of cells.values()){
   const p=c.i+c.j*f.nx;
   const bed=f.soil[4*p]+f.edit[p];
   c.span=Infinity;c.bed=bed;
   if(dt){c.depth=Infinity;c.load=c.amount/block;}
   if(c.loose||c.k*DX-bed>DX*.58)continue;
   c.span=0;c.depth=0;c.first=queue.length;queue.push(c);
   if(cells.has(c.key-plane))continue;
   let top=c;
   while(cells.has(top.key+plane)&&!cells.get(top.key+plane).loose)top=cells.get(top.key+plane);
   f.barrier[p]=Math.max(f.barrier[p],top.y+DX*.5-bed);
  }
  for(let n=0;n<queue.length;n++){
   const c=queue[n];
   for(const offset of offsets){
    const next=cells.get(c.key+offset);
    if(!next||next.loose)continue;
    const cost=c.span+(Math.abs(offset)===plane?0:1);
    // Water bridges bind grains. Saturated sand loses part of its
    // strength, and a nearly scoured neck carries less lateral load.
    const cohesion=clamp((next.wet-.055)*2.5)*(1-.48*clamp((next.wet-.75)*4));
    if(cost>=next.span||cost>(1.5+7*cohesion)*(1-.55*next.wear))continue;
    if(dt&&next.span===Infinity){next.depth=c.depth+1;next.first=queue.length;}
    next.span=cost;queue.push(next);
   }
  }
  if(dt&&this.overload(queue,offsets,dt))return this.support(hand);
  for(const c of cells.values())if(!Number.isFinite(c.span)){
   this.shed+=c.amount;this.remove(c);this.revision++;
   const spin=hand.rng()*6.28;
   hand.grains.push({x:c.x,y:c.y,z:c.z,spin,amount:c.amount,liquid:c.liquid,wet:c.wet,
    vx:.15*Math.cos(spin),vz:.15*Math.sin(spin),vy:0});
  }
 }
 // Route weight toward the foundations along the contact search, once
 // per cell even when the span search found a shorter horizontal path.
 // A thin wet neck can carry a small cap, but fails under sustained load.
 overload(queue,offsets,dt){
  let failed=false;
  const parents=[];
  for(let n=queue.length-1;n>=0;n--){
   const c=queue[n];
   if(c.first!==n)continue;
   if(!c.depth)continue;
   parents.length=0;
   for(const off of offsets){
    const other=this.cells.get(c.key+off);
    if(other?.depth===c.depth-1&&other.first<n)parents.push(other);
   }
   for(const other of parents)other.load+=c.load/parents.length;
  }
  // A contact patch spreads compression laterally over neighbouring
  // grains. A one-cell throat cannot share its load the way a wall can.
  for(const c of this.cells.values()){
   if(!Number.isFinite(c.span))continue;
   let force=c.load,area=1-c.wear;
   for(let i=2;i<offsets.length;i++){
    const next=this.cells.get(c.key+offsets[i]);
    if(!next||!Number.isFinite(next.span))continue;
    force+=next.load;area+=1-next.wear;
   }
   const capacity=(20+16*4*c.wet*(1-c.wet))*area;
   c.strain=Math.max(0,(c.strain??0)+dt*(force/capacity-1));
   if(c.strain>.85){c.loose=true;failed=true;}
  }
  return failed;
 }
}
