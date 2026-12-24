import {restingSurface} from './waterline.js';
import {REED_TILE} from '../wetland.js';
import {naturalShelf} from '../coastal-props.js';
import {SHELF_REACH} from './shell-bed.js';
import {shelfPatch,shelfSurface} from './shelf-flow.js';
import {key,CELL,poolStencil,sampleStencil,samplePool} from './pools.js';

// A quiet depression is completely described by its lowest outlet.
// Evaluate this immutable initial condition on demand, for both CPU
// samples and distant drawing. Cache eviction never changes water state.
// An island of live columns always takes precedence over this survey.
const atlases=new WeakMap();
export function restingWater(land){
 if(!land?.barrierRunup||!land.shoreDistance)return;
 let atlas=atlases.get(land);
 if(atlas&&atlas.revision===land.barrierRevision)return atlas;
 atlas=new Basins(land);
 atlases.set(land,atlas);
 return atlas;
}

class Basins{
 constructor(land){
  this.land=land;this.revision=land.barrierRevision;
  this.tiles=new Map();this.queries=new Map();
 }
 tile(i,j){
  const id=key(i,j);
  if(this.tiles.has(id))return this.tiles.get(id);
  const tile=naturalShelf(this.land,i,j);
  const g=tile?.groups.find(g=>g.outcrop&&g.formation);
  let pans;
  if(g){
   const patch=shelfPatch(shelfSurface(tile,g),(x,z)=>this.land.height(x,z));
   pans=restingSurface(patch,g.datum+this.land.barrierRunup);
  }
  if(this.tiles.size>=1024)this.tiles.delete(this.tiles.keys().next().value);
  this.tiles.set(id,pans);
  return pans;
 }
 around(x,z){
  const i=Math.floor(x/REED_TILE),j=Math.floor(z/REED_TILE),k=key(i,j);
  let field=this.queries.get(k);
  if(field)return field;
  field=new Map();
  const n=Math.ceil((SHELF_REACH+CELL)/REED_TILE);
  for(let a=i-n;a<=i+n;a++)for(let b=j-n;b<=j+n;b++){
   const pans=this.tile(a,b);
   if(pans)for(const [id,c] of pans)if(!field.has(id)||c.bias>field.get(id).bias)field.set(id,c);
  }
  if(this.queries.size>=512)this.queries.delete(this.queries.keys().next().value);
  this.queries.set(k,field);
  return field;
 }
 surface(x,z,open,point){
  if(point){
   if(point.basins!==this){
    const pans=this.around(x,z);
    point.basins=this;
    point.pan=pans.size?poolStencil(pans,x,z):null;
   }
   return point.pan?Math.max(open,sampleStencil(point.pan,open)):open;
  }
  const pans=this.around(x,z);
  return pans.size?Math.max(open,samplePool(pans,x,z,open)):open;
 }
 visible(x,z,r){
  const out=new Map();
  for(let i=Math.floor((x-r-SHELF_REACH)/REED_TILE);i<=Math.floor((x+r+SHELF_REACH)/REED_TILE);i++)
   for(let j=Math.floor((z-r-SHELF_REACH)/REED_TILE);j<=Math.floor((z+r+SHELF_REACH)/REED_TILE);j++){
    const pans=this.tile(i,j);
    if(pans)for(const [k,c] of pans)if(!out.has(k)||c.bias>out.get(k).bias)out.set(k,c);
   }
  return out;
 }
}
