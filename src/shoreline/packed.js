import {debrisFootprints} from './debris.js';
import {DX,px,pz,clamp} from './model.js';

const block=DX**3;
// Sparse 3D sand is independent of the surface grid in Y. Only a contiguous
// stack touching the bed displaces shallow water. A roof can span open water.
export class PackedSand {
 constructor(f){
  this.f=f;this.cells=new Map();this.revision=0;this.liquid=0;
 }
 get volume(){return this.cells.size*block;}
 key(i,j,k){return i+this.f.nx*(j+this.f.nz*k);}
 at(x,y,z){
  return this.cells.get(this.key(Math.floor(x/DX+this.f.nx/2),Math.floor(z/DX+this.f.nz/2),Math.floor(y/DX)));
 }
 build(hand,x,y,z,r){
  if(hand.stock<block-1e-10)return;
  const f=this.f,candidates=[];
  const u=x/DX+f.nx/2,v=z/DX+f.nz/2,w=y/DX,a=r/DX;
  for(let i=Math.max(1,Math.floor(u-a));i<Math.min(f.nx-1,u+a);i++)
   for(let j=Math.max(1,Math.floor(v-a));j<Math.min(f.nz-1,v+a);j++){
    const b=j*f.nx+i,bed=f.soil[4*b]+f.edit[b];
    for(let k=Math.floor(w-a);k<w+a;k++){
     const d=(i+.5-u)**2+(j+.5-v)**2+(k+.5-w)**2,key=this.key(i,j,k);
     if(d>a*a||this.cells.has(key)||(k+.5)*DX<bed)continue;
     candidates.push({key,d,i,j,k,x:px(f,i),y:(k+.5)*DX,z:pz(f,j)});
    }
   }
  candidates.sort((a,b)=>a.d-b.d);
  for(const c of candidates){
   if(hand.stock<block-1e-10)break;
   c.wet=hand.damp;c.liquid=hand.stockWater*block/hand.stock;
   this.liquid+=c.liquid;hand.stockWater=Math.max(0,hand.stockWater-c.liquid);
   hand.stock=Math.max(0,hand.stock-block);
   this.cells.set(c.key,c);
  }
  if(candidates.length){this.revision++;this.support(hand);}
 }
 remove(c){
  this.cells.delete(c.key);this.liquid-=c.liquid;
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
   const uptake=Math.min(free*DX*DX,Math.max(0,.3*block-c.liquid)*submerged);
   if(uptake>0){
    c.liquid+=uptake;c.wet=clamp(c.wet+uptake/(.3*block));
    f.impact[index+3]-=uptake/(DX*DX);f.impactDirty=true;
   }
   wet+=block*c.wet;volume+=block;liquid+=c.liquid;
   if(lift)particles.push({x:dx,y:dy,z:dz,spin:hand.rng()*6.28,wet:c.wet,amount:block,liquid:c.liquid});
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
 support(hand){
  const {f,cells}=this,queue=[];
  const plane=f.nx*f.nz;
  const offsets=[plane,-plane,1,-1,f.nx,-f.nx];
  f.barrier.fill(0);
  debrisFootprints(f,hand.debris);
  for(const c of cells.values()){
   const p=c.i+c.j*f.nx;
   const bed=f.soil[4*p]+f.edit[p];
   c.span=Infinity;
   if(c.k*DX-bed>DX*.58)continue;
   c.span=0;queue.push(c);
   if(cells.has(c.key-plane))continue;
   let top=c;
   while(cells.has(top.key+plane))top=cells.get(top.key+plane);
   f.barrier[p]=Math.max(f.barrier[p],top.y+DX*.5-bed);
  }
  for(let n=0;n<queue.length;n++){
   const c=queue[n];
   for(const offset of offsets){
    const next=cells.get(c.key+offset);
    if(!next)continue;
    const cost=c.span+(Math.abs(offset)===plane?0:1);
    const cohesion=clamp(4*next.wet*(1-next.wet));
    if(cost>=next.span||cost>2+6*cohesion)continue;
    next.span=cost;queue.push(next);
   }
  }
  for(const c of cells.values())if(!Number.isFinite(c.span)){
   this.remove(c);this.revision++;
   const spin=hand.rng()*6.28;
   hand.grains.push({x:c.x,y:c.y,z:c.z,spin,amount:block,liquid:c.liquid,wet:c.wet,
    vx:.15*Math.cos(spin),vz:.15*Math.sin(spin),vy:0});
  }
 }
}
