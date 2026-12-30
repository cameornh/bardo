import {Vector3} from 'three';
import {REED_TILE} from './wetland.js';
import {crownTransform} from './reed-stand.js';
import {crownScale} from './coastal-succession.js';
import {plantScreen,plantCandidates} from './plant-sight.js';
import {gulfSector} from './wildlife-presence.js';

// A dry edge can be used at ground level. In established scrub also
// sample the sloping, weight-bearing stems within the same patch.
// Retain a reference to the root and section, never the whole plant mesh.
export function scrubPlot(ctx,x,z,key){
 const {land,plantSites,plantAssets}=ctx;
 const e=land.environment(x,z);
 if(e.elevation<=ctx.seaLevel+.19||e.moisture>.59||e.salinity>.45||gulfSector({x,z})!==key)return;
 let best=9**2,branch;
 if(plantSites&&plantAssets){
  for(const p of plantSites(Math.floor(x/REED_TILE),Math.floor(z/REED_TILE),land)){
   const d=(x-p.x)**2+(z-p.z)**2;
   if(d>=best||gulfSector(p)!==key)continue;
   const asset=plantAssets[p.variant];
   if(!asset)continue;
   const shape=plantScreen(asset);
   if(shape.guild!=='scrub'&&shape.guild!=='woodland')continue;
   const placed=!!ctx.placedPlants?.some(q=>q.id===p.id);
   const size=p.size*(placed?1:crownScale(ctx.ecology?.succession,shape.guild,p.x,p.z));
   for(const part of shape.parts){
    const line=part.segments[0];
    if(!line||line.r*size<.012)continue;
    const {a,b}=line;
    if(Math.hypot(a.x-b.x,a.z-b.z)<Math.max(.18/size,.96*Math.abs(b.y-a.y)))continue;
    best=d;
    branch={id:p.id,variant:p.variant,part:part.id,x:p.x,z:p.z,y:p.y,yaw:p.yaw,size:p.size,
     placed};
    break;
   }
  }
 }
 if(branch||e.duneCover+e.pioneerCover>.22)return {homeX:x,homeZ:z,branch};
}

// Upper ray intersection with a finite cylinder and its two hemispheres.
// A foot outside the projection has no purchase, even near a stem tip.
export function stemSurface(a,b,r){
 const dx=b.x-a.x,dy=b.y-a.y,dz=b.z-a.z,h2=dx*dx+dz*dz;
 if(!(h2>0&&r>0))return;
 const slope=dy/Math.sqrt(h2),sec=Math.sqrt(1+slope*slope);
 function height(x,z){
  const u=x-a.x,v=z-a.z,t=(u*dx+v*dz)/h2;
  const d=r*r-(u*dz-v*dx)**2/h2;
  if(d<0)return -Infinity;
  const reach=Math.sqrt(d)*sec,axis=t+dy*reach/(h2+dy*dy);
  if(axis>=0&&axis<=1)return a.y+t*dy+reach;
  const end=axis<0?a:b;
  const q=r*r-(x-end.x)**2-(z-end.z)**2;
  return q>=0?end.y+Math.sqrt(q):-Infinity;
 }
 return {height,yaw:Math.atan2(dz,dx),point:t=>({x:a.x+t*dx,z:a.z+t*dz}),radius:r};
}

// Reconstruct a rooted segment from the shared rest pose, including
// moved or removed plantings and severed ancestors.
export function stemAxis(ctx,p){
 if(!p)return;
 if(p.placed&&ctx.placedPlants){
  const current=ctx.placedPlants.find(q=>q.id===p.id);
  if(!current||p.variant!==current.variant)return;
  p={...p,...current};
 }
 const asset=ctx.plantAssets?.[p.variant];
 if(!asset)return;
 const shape=plantScreen(asset);
 const part=shape.parts.find(s=>s.id===p.part),line=part?.segments[0];
 if(!line)return;
 const stand=ctx.marshStand??ctx.physics?.stand;
 const active=stand?.active?.get(p.id)?.records,saved=stand?.parked?.get(p.id)?.saved;
 if(active||saved)for(let s=part;s;s=s.parent&&shape.parts.find(q=>q.id===s.parent)){
  const state=active?.find(r=>r.part.id===s.id)??saved?.get(s.id);
  if(state?.jointBroken||state?.sawn)return;
 }
 const size=p.size*(p.placed?1:crownScale(ctx.ecology?.succession,shape.guild,p.x,p.z));
 const y=p.placed?p.y:ctx.land.height(p.x,p.z);
 if(!(size>0))return;
 const m=crownTransform({...p,size,y});
 const world=q=>new Vector3().copy(q).applyMatrix4(m);
 return {a:world(line.a),b:world(line.b),radius:size*line.r,bed:y};
}

export function perchSurface(ctx,p){
 const axis=stemAxis(ctx,p);
 if(axis&&axis.bed>ctx.seaLevel)return stemSurface(axis.a,axis.b,axis.radius);
}

// A survey branch can start a visit but cannot keep an animal attached.
// Look up overhanging stems around the animal, including after a release.
// Cache only the broad search. Growth, local ground and damage remain live.
const nearby=new WeakMap();
export function stemFooting(ctx,a){
 if(!ctx.plantSites||!ctx.plantAssets)return perchSurface(ctx,a.branch);
 const land=ctx.land._baseLandForSand??ctx.land;
 const {x,z}=a,reach=.35+2*a.len*(a.sizeScale??1);
 let box=nearby.get(a);
 if(!box||box.land!==land||box.revision!==land.barrierRevision||box.placed!==ctx.placedPlants||
    box.sites!==ctx.plantSites||box.assets!==ctx.plantAssets||box.reach!==reach||Math.hypot(box.x-x,box.z-z)>.3){
  const stems=[];
  for(const {p,shape,placed} of plantCandidates(ctx,{x:x-reach,z:z-reach},{x:x+reach,z:z+reach})){
   if(shape.guild!=='scrub'&&shape.guild!=='woodland')continue;
   if(Math.hypot(x-p.x,z-p.z)>shape.radius*p.size*1.14+reach)continue;
   for(const part of shape.parts){
    const line=part.segments[0];
    if(!line||line.r*p.size*1.14<.003)continue;
    const {a:lo,b:hi}=line;
    if(Math.hypot(lo.x-hi.x,lo.z-hi.z)<.96*Math.abs(lo.y-hi.y))continue;
    stems.push({id:p.id,variant:p.variant,part:part.id,x:p.x,z:p.z,y:p.y,yaw:p.yaw,size:p.size,placed});
   }
  }
  box={x,z,reach,land,revision:land.barrierRevision,placed:ctx.placedPlants,sites:ctx.plantSites,assets:ctx.plantAssets,stems};
  nearby.set(a,box);
 }
 if(!box.stems.length)return;
 const surfaces=box.stems.map(p=>perchSurface(ctx,p)).filter(Boolean);
 return {height(x,z,ceiling=Infinity){
  let best=-Infinity;
  for(const surface of surfaces){
   const y=surface.height(x,z);
   if(y>best&&y<=ceiling)best=y;
  }
  return best;
 }};
}
