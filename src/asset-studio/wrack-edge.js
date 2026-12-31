import {wrackSize} from './coastal-props.js';
import {sampleStride} from './ground-stride.js';
import {insectDisplayY} from './coastal-insects.js';

const {min,hypot}=Math;

// Only exposed, funded fragments can be grazed or searched for prey.
// Both groups use the changing tip of the same shrinking strand.
export function exposedEdge(f,ctx,fit){
 const scale=wrackSize(f,ctx.ecology);
 if(!scale)return;
 const x=f.x+scale*(f.edge.x-f.x),z=f.z+scale*(f.edge.z-f.z);
 const bed=ctx.land.height(x,z);
 if(bed<=ctx.seaLevel)return;
 const q=fit(f.age,ctx.land.environment(x,z,bed).moisture);
 const halfHeight=.001*scale;
 if(q>0)return {x,y:bed+halfHeight,halfHeight,z,r:f.edge.r*scale,id:f.edge.id,quality:q*min(1,scale)};
}

export function closestEdge(a,ctx,L,group,fit){
 const sites=ctx.sectors?.get(a.foodSector)?.[group];
 let best,dist=9*L;
 function check(f){
  if(!f||f.wrackSector!==a.foodSector||hypot(f.x-a.x,f.z-a.z)>dist+.48)return;
  const p=exposedEdge(f,ctx,fit);
  if(!p)return;
  const d=hypot(p.x-a.x,p.z-a.z);
  if(d<dist){best=p;dist=d;}
 }
 if(sites)for(const b of sites)check(b.forage);
 else check(a.forage);
 return best;
}

export function drawWrackWalkers(shape,sites,camera,limit,out,span,record,bed,outside,lag){
 for(const original of sites){
  if(!original.present||original.alive===false||outside?.(original))continue;
  const a=sampleStride(original,lag);
  const d=camera?hypot(camera.x-a.x,camera.y-a.y,camera.z-a.z):0;
  if(d>min(limit,9))continue;
  const start=out.length;
  shape(a,out,span,insectDisplayY(a,bed)-a.y,d<2.4);
  record?.(original,start,out.length);
 }
}
