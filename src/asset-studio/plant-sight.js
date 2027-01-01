import {Vector3,Ray,Line3} from 'three';
import {crownTransform,reedPartMatrix} from './reed-stand.js';
import {nectarGuilds,plantWindow,growthOnDay} from './coastal-phenology.js';
import {crownScale} from './coastal-succession.js';
import {markProfile,ribbonWidth} from './gaussian-marks.js';
import {SPECIES_BY_ID} from './coastal-flora.js';
import {REED_TILE} from './wetland.js';

// One rest shape per authored plant. Use the same stem axes and four
// ribbon chords as picking, with physical widths and no hand clearance.
// Plain data so the wildlife worker can use the same shapes as the scene.
const shapes=new WeakMap();
export function plantScreen(asset){
 if(asset.screen)return asset.screen;
 if(shapes.has(asset))return shapes.get(asset);
 const species=asset.speciesId??asset.id?.replace(/^example-/,'');
 const guild=asset.ecology?.palmRole==='regional'?'scrub':SPECIES_BY_ID.get(species)?.guild??asset.ecology?.guild;
 const screen={guild,radius:0,parts:[]};
 for(const part of asset.parts??[]){
  const stamp=part.stamps?.[0];
  if(stamp?.shape!=='capsule')continue;
  const m=reedPartMatrix(part),segments=[];
  function add(a,b,r,season=0,leaf=false){
   screen.radius=Math.max(screen.radius,Math.max(Math.hypot(a.x,a.z),Math.hypot(b.x,b.z))+r);
   segments.push(leaf?{a,b,r,season,leaf}:{a,b,r,season});
  }
  add(new Vector3().applyMatrix4(m),new Vector3(0,2*stamp.size[1],0).applyMatrix4(m),stamp.size[0]);
  for(const mark of part.marks??[]){
   const root=new Vector3(...mark.root),axis=new Vector3(...mark.axis),up=new Vector3(...mark.up);
   const season=plantWindow(species,mark.id),profile=markProfile(mark);
   let last=root.clone().applyMatrix4(m);
   const n=mark.kind==='dab'?1:4;
   for(let i=1;i<=n;i++){
    const t=i/n;
    const end=root.clone().addScaledVector(axis,mark.length*t).addScaledVector(up,mark.length*.48*mark.curl*t*t).applyMatrix4(m);
    add(last,end,mark.length*mark.width*(n===1?.7:ribbonWidth(t-.125,...profile)),season,
     i===Math.ceil(n/2)&&mark.id?.startsWith('leaf-'));
    last=end;
   }
  }
  screen.parts.push({id:part.id,parent:part.joint?.parentId,segments});
 }
 shapes.set(asset,screen);
 return screen;
}

// Cache generated roots only. Index the maximum overhang of each crown in
// 3 m squares. Re-evaluate the bed, succession, cuts and flowering at
// observation time, independently of visible vegetation tiles.
const stands=new WeakMap();
const cell=x=>Math.floor(x/3);
function stand(ctx){
 const land=ctx.land._baseLandForSand??ctx.land;
 let cache=stands.get(ctx.plantSites);
 if(!cache||cache.revision!==land.barrierRevision||cache.placed!==ctx.placedPlants||cache.land!==land||cache.assets!==ctx.plantAssets){
  cache={land,revision:land.barrierRevision,placed:ctx.placedPlants,assets:ctx.plantAssets,tiles:new Map()};
  stands.set(ctx.plantSites,cache);
 }
 return cache;
}
function roots(ctx,cache,tx,tz){
 const key=tx+','+tz;
 if(!cache.tiles.has(key)){
  if(cache.tiles.size>=64)cache.tiles.delete(cache.tiles.keys().next().value);
  const bins=new Map();
  for(const p of ctx.plantSites(tx,tz,cache.land)){
   const asset=ctx.plantAssets[p.variant];
   if(!asset)continue;
   const shape=plantScreen(asset),r=shape.radius*p.size*1.14;
   const entry={p,shape,placed:ctx.placedPlants?.some(q=>q.id===p.id)};
   for(let i=cell(p.x-r);i<=cell(p.x+r);i++)for(let j=cell(p.z-r);j<=cell(p.z+r);j++){
    const id=i+','+j;
    if(!bins.has(id))bins.set(id,[]);
    bins.get(id).push(entry);
   }
  }
  cache.tiles.set(key,bins);
 }
 return cache.tiles.get(key);
}

// Grazers search for the base of a live crown. Use the same spatial
// index as sight, with no need to test the whole overhanging canopy.
export function nearestRoot(ctx,a,radius,species,eligible){
 if(!ctx.plantSites||!ctx.plantAssets)return null;
 const cache=stand(ctx);
 let best=radius*radius,result=null;
 const x0=a.x-radius,x1=a.x+radius,z0=a.z-radius,z1=a.z+radius;
 const tile=x=>Math.floor(x/REED_TILE);
 for(let tx=tile(x0);tx<=tile(x1);tx++)for(let tz=tile(z0);tz<=tile(z1);tz++){
  const bins=roots(ctx,cache,tx,tz);
  for(let i=cell(x0);i<=cell(x1);i++)for(let j=cell(z0);j<=cell(z1);j++){
   const entries=bins.get(i+','+j);
   if(!entries)continue;
   for(const {p,shape,placed} of entries){
    const d2=(p.x-a.x)**2+(p.z-a.z)**2;
    const id=p.speciesId??ctx.plantAssets[p.variant].speciesId;
    if(d2>=best||!species.has(id)||eligible&&!eligible(id,p))continue;
    const size=p.size*(placed?1:crownScale(ctx.ecology?.succession,shape.guild,p.x,p.z));
    if(!(size>0))continue;
    const live=ctx.marshStand?.active?.get(p.id),saved=ctx.marshStand?.parked?.get(p.id)?.saved;
    if((live||saved)&&!shape.parts.some(part=>{
     if(part.parent)return false;
     const s=live?.records.find(r=>r.part.id===part.id)??saved?.get(part.id);
     return !s?.jointBroken&&!s?.sawn;
    }))continue;
    const y=placed?p.y:ctx.land.height(p.x,p.z);
    if(y<=ctx.seaLevel)continue;
    best=d2;
    result={id:p.id,x:p.x,z:p.z,y,size};
   }
  }
 }
 return result;
}

// Nectar is on a reproductive organ, often well off the root axis. Reuse
// the authored rest frame and cut tree from sight. An insect can remember
// the location between scans, but recheck the flower on contact.
export function flowerPoint(ctx,p,day,along=0){
 if(!nectarGuilds[p.speciesId])return null;
 const season=plantWindow(p.speciesId,'bloom-');
 if(!season||growthOnDay(season,day,p.x,p.z,ctx.land.climate?.solarHour??12)<.25)return null;
 return crownPoint(ctx,p,along,ray=>ray.season===season);
}

// Use a chord at mid-leaf so a bare stem, unopened bud or detached
// shoot cannot support a visitor searching for foliage.
export function leafPoint(ctx,p,day){
 return crownPoint(ctx,p,.5,ray=>ray.leaf&&growthOnDay(ray.season,day,p.x,p.z)>.25);
}

function crownPoint(ctx,p,along,accept){
 const asset=ctx.plantAssets?.[p.variant];
 if(!asset)return null;
 const shape=plantScreen(asset);
 const placed=ctx.placedPlants?.some(q=>q.id===p.id);
 const size=p.size*(placed?1:crownScale(ctx.ecology?.succession,shape.guild,p.x,p.z));
 const y=placed?p.y:ctx.land.height(p.x,p.z);
 if(!(size>0&&y>ctx.seaLevel))return null;
 const live=ctx.marshStand?.active?.get(p.id),saved=ctx.marshStand?.parked?.get(p.id)?.saved;
 function attached(part){
  const s=live?.records.find(r=>r.part.id===part.id)??saved?.get(part.id);
  if(s?.sawn||s?.jointBroken)return false;
  const parent=part.parent&&shape.parts.find(q=>q.id===part.parent);
  return !parent||attached(parent);
 }
 for(const part of shape.parts){
  const ray=part.segments.find(accept);
  if(!ray||!attached(part))continue;
  const q=new Vector3().copy(ray.a);
  if(along&&ray.b)q.lerp(ray.b,along);
  q.applyMatrix4(crownTransform({...p,size,y}));
  if(q.y>y)return {id:p.id,x:q.x,y:q.y,z:q.z,r:Math.max(.002,ray.r*size)};
 }
 return null;
}

export function plantCandidates(ctx,eye,point){
 const cache=stand(ctx),found=new Set();
 const x0=Math.min(eye.x,point.x),x1=Math.max(eye.x,point.x);
 const z0=Math.min(eye.z,point.z),z1=Math.max(eye.z,point.z);
 const tile=x=>Math.floor(x/REED_TILE);
 // Include roots on the other side of a tile seam and their clonal spread.
 for(let tx=tile(x0)-1;tx<=tile(x1)+1;tx++)for(let tz=tile(z0)-1;tz<=tile(z1)+1;tz++){
  const bins=roots(ctx,cache,tx,tz);
  for(let i=cell(x0);i<=cell(x1);i++)for(let j=cell(z0);j<=cell(z1);j++){
   const entries=bins.get(i+','+j);
   if(entries)for(const entry of entries)found.add(entry);
  }
 }
 return found;
}

// Test the finite eye-to-target segment, including its far endpoint.
export function plantBlocks(ctx,eye,point){
 const dx=point.x-eye.x,dz=point.z-eye.z,d2=dx*dx+dz*dz;
 const day=ctx.land.climate?.dayOfYear??155;
 const ray=new Ray(),line=new Line3(),hit=new Vector3(),end=new Vector3();
 for(const {p,shape,placed} of plantCandidates(ctx,eye,point)){
  const x=p.x-eye.x,z=p.z-eye.z;
  const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(d2||1)));
  if((x-dx*t)**2+(z-dz*t)**2>(shape.radius*p.size*1.14)**2)continue;
  const size=p.size*(placed?1:crownScale(ctx.ecology?.succession,shape.guild,p.x,p.z));
  if(size<=0)continue;
  const inv=crownTransform({...p,size,y:placed?p.y:ctx.land.height(p.x,p.z)}).invert();
  ray.origin.copy(eye).applyMatrix4(inv);
  end.copy(point).applyMatrix4(inv);
  const length2=ray.origin.distanceToSquared(end);
  ray.direction.subVectors(end,ray.origin).normalize();
  const live=ctx.marshStand?.active?.get(p.id),saved=ctx.marshStand?.parked?.get(p.id)?.saved;
  const missing=new Set();
  for(const part of shape.parts){
   const state=live?.records.find(r=>r.part.id===part.id)??saved?.get(part.id);
   if(state?.jointBroken||state?.sawn||missing.has(part.parent)){
    missing.add(part.id);continue;
   }
   for(const s of part.segments){
    if(s.season&&growthOnDay(s.season,day,p.x,p.z,ctx.land.climate?.solarHour??12)<.04)continue;
    line.set(s.a,s.b);
    if(ray.distanceSqToSegment(line.start,line.end,hit)>s.r*s.r)continue;
    if(ray.origin.distanceToSquared(hit)<=length2||
       line.closestPointToPoint(end,true,hit).distanceToSquared(end)<=s.r*s.r)return true;
   }
  }
 }
 return false;
}
