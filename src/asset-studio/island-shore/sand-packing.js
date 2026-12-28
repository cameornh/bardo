import {CELL,key} from './hydraulic-grid.js';
import {columnStress,consolidate,packingLimit} from './pore-stress.js';
import {looseDepth} from '../tidal-landforms.js';
import {CELL as EDIT,footprint} from '../ground-tools.js';

function sample(grid,x,z,field){
 if(!grid.size)return 0;
 const u=x/CELL,v=z/CELL,i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
 const read=(i,j)=>grid.get(key(i,j))?.[field]??0;
 return (1-b)*((1-a)*read(i,j)+a*read(i+1,j))+b*((1-a)*read(i,j+1)+a*read(i+1,j+1));
}

// The active pressures and the surviving compaction belong to the deposit.
// No contact, camera, streamed tile or display list owns their lifetime.
export class SandPacking{
 constructor(){
  this.active=new Map();
  this.packed=new Map();
  this.time=0;
  this.loads=new WeakMap();
  this.x0=this.z0=Infinity;this.x1=this.z1=-Infinity;
 }
 pressure(x,z){return sample(this.active,x,z,'p');}
 settlement(x,z){return sample(this.packed,x,z,'drop');}
 pulse(i,j,value,column){
  const id=key(i,j);
  const c=this.active.get(id)??this.packed.get(id)??{x:i*CELL,z:j*CELL,p:0,drop:0};
  this.x0=Math.min(this.x0,c.x);this.x1=Math.max(this.x1,c.x);
  this.z0=Math.min(this.z0,c.z);this.z1=Math.max(this.z1,c.z);
  c.tau=column.tau;
  c.p=Math.min(column.confinement,Math.max(-column.confinement,c.p+value));
  this.active.set(id,c);
 }
 // A well mixed surface layer one pressure cell deep. Excavation takes
 // its share of worked grains. Loose deposition dilutes the exposed layer.
 // This occurs on the transfer itself, even for a cut immediately refilled.
 resize(id,c,h){
  if(c.h!==undefined&&c.h!==h){
   // Track the remaining thickness during incremental removal. Cutting
   // through the layer in several passes must remove the same history.
   const active=c.layer??Math.min(CELL,c.h),delta=h-c.h;
   c.layer=Math.max(0,Math.min(CELL,active+delta));
   const keep=active>0?c.layer/(active+Math.max(0,delta)):0;
   c.p*=keep;c.drop*=keep;
   if(c.drop<1e-8){c.drop=0;this.packed.delete(id);}
   if(!keep)this.active.delete(id);
  }
  c.h=h;
 }
 edit(i,j,delta,terrain){
  if(!this.packed.size&&!this.active.size)return;
  if((i+1)*EDIT<=this.x0||(i-1)*EDIT>=this.x1||(j+1)*EDIT<=this.z0||(j-1)*EDIT>=this.z1)return;
  const ratio=EDIT/CELL;
  for(let a=Math.ceil((i-1)*ratio);a<=(i+1)*ratio;a++)
   for(let b=Math.ceil((j-1)*ratio);b<=(j+1)*ratio;b++){
    const id=key(a,b),c=this.active.get(id)??this.packed.get(id);
    if(!c)continue;
    if(c.h===undefined)this.survey(id,c,terrain);
    const weight=footprint(a/ratio-i,b/ratio-j);
    if(weight)this.resize(id,c,c.h+weight*delta);
   }
 }
 survey(id,c,terrain){
  const f=terrain.base.landscape.sedimentAt(c.x,c.z);
  c.d=f?.d??0;
  this.resize(id,c,(f?looseDepth(f):0)+(terrain.offset?.(c.x,c.z)??0));
 }
 advance(dt,{sandTerrain:terrain,pondSea},law){
  this.time+=dt;
  if(!this.active.size&&!this.packed.size)return;
  const land=terrain.base.landscape;
  if(this.revision!==land.barrierRevision){
   this.revision=land.barrierRevision;
   for(const [id,c] of this.packed)this.survey(id,c,terrain);
   for(const [id,c] of this.active)if(!c.drop)this.survey(id,c,terrain);
  }
  for(const [id,c] of this.active){
   if(c.h===undefined)this.survey(id,c,terrain);
   const before=c.p;
   c.p*=Math.exp(-dt/c.tau);
   if(Math.abs(c.p)<.25){this.active.delete(id);c.p=0;}
   if(!(before>0&&c.h>.006&&c.drop<packingLimit(law,c.h,CELL)))continue;
   const bed=terrain.height(c.x,c.z),head=land.aquiferHead(c.d);
   const base=columnStress(law,c.h,bed,head,pondSea.height(c.x,c.z));
   const drop=consolidate(base,CELL,before,c.p,c.drop);
   if(drop>c.drop){
    c.drop=drop;c.layer=Math.min(CELL,c.h);
    this.packed.set(id,c);
   }
  }
 }
}
