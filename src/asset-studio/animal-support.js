import {barriers,nearbyBarriers,hits} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';

// Animal impulses leave the worker in tick order. A removed or replaced
// support must not receive a stale contact, even if its slot was reused.
export function applyLoads(physics,loads){
 for(const {id,handle,at,impulse} of loads??[]){
  const record=physics?.bodies?.get(id),body=record?.body;
  if(!body?.isDynamic?.()||!record.colliders?.some(c=>c.handle===handle))continue;
  body.applyImpulseAtPoint(impulse,at,true);
 }
}

export function reaction(space,p,at,x,y,z){
 if(p?.id==null||!space.loads)return;
 space.loads.push({id:p.id,handle:p.handle,at:{x:at.x,y:at.y,z:at.z},impulse:{x,y,z}});
}

// Sample a single frame of support transforms for an entire locomotor tick.
// The dynamics solver can substep against this frame without rebuilding bins.
export function contactSpace(ctx,a,reach){
 const {land,physics}=ctx,field=barriers(land);
 const parts=field?[...nearbyBarriers(field,a.x,a.z,reach)]:[];
 const loads=physics&&(physics.animalLoads??[]);
 return {land,parts,loads,finish(){
  if(loads?.length&&!physics.animalLoads)applyLoads(physics,loads);
 }};
}

// Topmost surface reachable from above. The cast uses actual hulls, never
// the bounding box of a branch. An overhead roof is not a floor.
export function footing(space,x,z,ceiling){
 const {land,parts}=space;
 let y=floorBelow(land,x,z,ceiling),part;
 for(const p of parts){
  if(Math.abs(p.x-x)>p.hx||Math.abs(p.z-z)>p.hz||p.y+p.hy<=y||p.y-p.hy>=ceiling)continue;
  if(!hits(p,x,ceiling,z,0,y-ceiling,0,0)||hits(p,x,ceiling,z,0,0,0,0))continue;
  let lo=y,hi=Math.min(p.y+p.hy,ceiling);
  for(let i=0;i<11;i++){
   const mid=(lo+hi)*.5;
   if(hits(p,x,ceiling,z,0,mid-ceiling,0,0))lo=mid;
   else hi=mid;
  }
  y=hi;part=p;
 }
 const friction=part?.friction??land.frictionAt?.(x,z)??.74;
 return {y,part,friction};
}

export function anchor(part,q){
 if(!part?.axes||part.handle==null)return null;
 const m=part.axes,x=q.x-part.x,y=q.y-part.y,z=q.z-part.z;
 return {id:part.id,handle:part.handle,u:x*m[0]+y*m[1]+z*m[2],
  v:x*m[3]+y*m[4]+z*m[5],w:x*m[6]+y*m[7]+z*m[8]};
}

export function follow(parts,key){
 if(!key)return;
 const p=parts.find(p=>p.handle===key.handle&&p.id===key.id);
 if(!p)return;
 const {u,v,w}=key,m=p.axes;
 return {x:p.x+u*m[0]+v*m[3]+w*m[6],y:p.y+u*m[1]+v*m[4]+w*m[7],
  z:p.z+u*m[2]+v*m[5]+w*m[8],part:p};
}
