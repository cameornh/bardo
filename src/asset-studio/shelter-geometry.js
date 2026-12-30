import {bindCase} from './island-shore/case-contact.js';
import {address,bulbHouse,foldedRadius} from './hermit-house.js';
import {openings} from './refuge-interiors.js';
import {clear} from './shelter-clearance.js';
import {body,profile} from './shelter-traits.js';
// Compact physical supports, independent of visibility and draw LOD. Only
// changes to loose props travel with the other worker forcing each tick.
import {bindBedload,bedloadPose} from './shore-bedload.js';
import {REED_TILE} from './wetland.js';
import {coastalPropsForTile,perchSurface,propRadiusSquared} from './coastal-props.js';
import {valves} from './oyster-form.js';
import {posedLobe} from './island-shore/prop-contact.js';
import {facePlanes,rockTop} from './island-shore/rock-shape.js';
import {barriers,blocked,nearbyBarriers} from './wildlife-barriers.js';
import {floorBelow} from './wildlife-routes.js';

function shapes(tile,g,moving=false){
 if(g.whorl){
  const e=tile.ellipsoids[g.indices[0]],p=moving?posedLobe(e,0,{}):e;
  return [{kind:'whorl',x:p.cx,y:p.cy,z:p.cz,radius:foldedRadius(g.whorl.fit),depth:g.whorl.len,
   house:g.whorl,address:address(g),origin:g.origin,originRank:g.originRank}];
 }
 if(g.openings){
  const parts=openings(tile,g,moving);
  if(g.emptyShell){
   const {len,form,seed}=g.emptyShell;
   parts[0].house=bulbHouse(len,form,seed);
   parts[0].address=address(g);
  }
  return parts;
 }
 const rows=[];
 for(const i of g.indices){
  const e=tile.ellipsoids[i];
  if(e.maxRange<0||(!e.planes&&Math.hypot(e.bx,e.by,e.bz)<.01))continue;
  const p=moving?posedLobe(e,0,{}):e;
  const {cx,cy,cz,ax,ay,az,bx,by,bz,nx,ny,nz,planes}=p;
  rows.push({cx,cy,cz,ax,ay,az,bx,by,bz,nx,ny,nz,planes});
 }
 return rows;
}
const solid=g=>g.whorl||g.openings||g.timber||g.outcrop||g.grain?.stone&&g.grain.length>.056;
// Keep a compact copy of each potentially useful wave-driven slab. The
// physics tile can be released while the body rolls away from its origin.
const sources=new WeakMap(),settled=new WeakMap();
export function trackRoof(body,tile,g){
 if(!body||!solid(g))return;
 if(g.openings||g.whorl){
  // A remote patch of the outer whorl can become the new bottom when
  // the case rolls. Keep all support axes, without retaining the tile.
  const slots=g.indices,copy=i=>slots.indexOf(i);
  const mouths=g.openings?.map(o=>({...o,rim:o.rim.map(copy),base:copy(o.base)}));
  const ellipsoids=slots.map(i=>{
   const {cx,cy,cz,ax,ay,az,bx,by,bz,nx,ny,nz}=tile.ellipsoids[i];
   return {cx,cy,cz,ax,ay,az,bx,by,bz,nx,ny,nz};
  });
  const group={x:g.x,z:g.z,baseH:g.baseH,grain:g.grain,stoneId:body.id,
   openings:mouths,emptyShell:g.emptyShell,whorl:g.whorl,origin:g.origin,originRank:g.originRank,indices:slots.map((_,i)=>i),itemIndices:[]};
  if(!body.caseReach)bindCase(body,group,ellipsoids);
  sources.set(body,{group,ellipsoids,load:bindBedload({ellipsoids},group),journal:!!(g.emptyShell?.serial||g.whorl?.serial)});
  return;
 }
 if(!g.grain?.stone)return;
 const ellipsoids=shapes(tile,g);
 if(!ellipsoids.length)return;
 const group={x:g.x,z:g.z,baseH:g.baseH,grain:g.grain,stoneId:body.id,
  indices:ellipsoids.map((_,i)=>i),itemIndices:[]};
 const load=bindBedload({ellipsoids},group);
 sources.set(body,{load,group,ellipsoids});
}
export function shelterChanges(props,land,sand,near=()=>true){
 const rows=new Map();
 const sea=props?.view?.sea;
 for(const [key,edit] of props?.settledEdits??[]){
  const cover=settled.get(edit);
  if(cover&&(near(cover.x,cover.z)||near(edit.x,edit.z)))rows.set(key,cover.parts);
 }
 for(const body of sea?.stones?.local?.values()??[]){
  const s=sources.get(body);
  if(body.held&&s&&(s.group.emptyShell||s.group.whorl)){
   rows.set(body.tile+':'+body.groupId,[]);
   continue;
  }
  if(body.held||!s?.journal&&!body.revision&&!body.generation&&!body.travel)continue;
  if(!s||!near(body.px,body.pz)&&!near(body.birthX,body.birthZ))continue;
  const key=body.tile+':'+body.groupId;
  if(props.dynamicGroups?.has(key)||rows.has(key))continue;
  if(!s.cover||s.revision!==body.revision||s.floor!==body.floor){
   bedloadPose(s.load,sea,land,sand);
   s.cover=shapes(s,s.group,true);
   s.revision=body.revision;s.floor=body.floor;
  }
  rows.set(key,s.cover);
 }
 for(const [key,st] of props?.dynamicGroups??[]){
  const {tile,g}=st;
  if(!g||!solid(g))continue;
  const edit=props.settledEdits?.get(key);
  const body=g.grain&&sea?.stones?.body(g);
  const relevant=near(g.x,g.z)||near(g.x+st.dx,g.z+st.dz)||body&&near(body.px,body.pz);
  // Remember even distant construction once, before the source tile
  // unloads. Only publish it when a resident can use it.
  if(!relevant&&(!edit||st.held||settled.has(edit)))continue;
  if(g.grain)props.grainPose(g,tile,land,sand);
  const cover=shapes(tile,g,true);
  // An existing tenant follows a lifted case. Another animal cannot
  // take possession until it has been released.
  if(st.held||body?.held)for(const p of cover)if(p.house)p.held=true;
  if(relevant)rows.set(key,cover);
  if(edit&&!st.held)settled.set(edit,{x:g.x,z:g.z,parts:cover});
 }
 return rows;
}

function surface(e,key){
 if(e.kind)return {...e,key,r:e.depth+e.radius,interior:true};
 const {cx:x,cy:y,cz:z,ax,az,bx,bz,nx,nz}=e;
 const faces=e.planes&&facePlanes(e);
 const shape=faces?rockTop(e,faces):perchSurface(e);
 if(!shape)return;
 const r=1.55*Math.hypot(ax,az,bx,bz,nx,nz);
 return {x,y,z,ax,az,bx,bz,r,key,shape,faces,kind:e.planes?'rock':'wood'};
}

// The two contact ellipsoids already have physical radii. Convert to
// the covariance units used by the same clearance tests as fallen wood.
export function shellCover(a,pair=valves(a)){
 const k=1/Math.sqrt(propRadiusSquared);
 const parts=[];
 for(const {center:c,x,y,z,l,h,w} of pair){
  const p=surface({cx:c.x,cy:c.y,cz:c.z,ax:x.x*l*k,ay:x.y*l*k,az:x.z*l*k,
   bx:z.x*w*k,by:z.y*w*k,bz:z.z*w*k,nx:y.x*h*k,ny:y.y*h*k,nz:y.z*h*k},a.id);
  if(p){p.kind='shell';parts.push(p);}
 }
 return parts;
}

// A worker restart or a local replay gets a new Wetland and a fresh
// population. Only the compact, generated supports can cross that seam.
// An individual worker/runner owns one bounded survey. Never retain a
// physics tile, a claim, or a floor height measured for a previous mover.
const surveys=new WeakMap();
export function bindShelterSurvey(base,session){
 const origin=base.depositionHabitat;
 const key=JSON.stringify([base.seed,base.coastVersion,base.barrierRunup,
  origin.climate,origin.sandMaterial,base.regionalPalms,base.varyPlantTraits]);
 if(session.key!==key){
  session.key=key;session.tiles=new Map();
 }
 surveys.set(base,{tiles:session.tiles,revision:base.barrierRevision});
}
function retain(tiles,id,rows){
 if(tiles.size>=640)tiles.delete(tiles.keys().next().value);
 tiles.set(id,rows);
 return rows;
}
// Only the shape functions and fixed planes are shared. Passages can
// write sample/shift on their own rows and hermits can take a house.
function copySupport(p){
 return p.house?{...p,house:structuredClone(p.house)}:{...p};
}

export class ShelterGeometry{
 constructor(){this.tiles=new Map();}
 bind(land,level,changes,sectors){
  const base=land._baseLandForSand??land;
  if(this.base!==base||base.barrierRevision!==this.revision){
   this.base=base;this.revision=base.barrierRevision;this.tiles.clear();
  }
  this.land=land;this.level=level;this.field=barriers(land);
  this.changed=changes;this.loose=[];this.shells=[];this.ledges=[];
  for(const rec of sectors?.values()??[]){
   for(const b of rec.bases??[])if(b.oyster&&!b.broken)this.ledges.push(b);
   for(const a of rec.encrusters??[])if(a.speciesId==='eastern-oyster'||a.crested||a.hostShell)this.shells.push(a);
  }
  for(const [key,parts] of changes??[])for(const e of parts){
   const p=surface(e,key);
   if(p)this.loose.push(p);
  }
 }
 tile(i,j,cache){
  const id=i+','+j;
  if(this.tiles.has(id))return this.tiles.get(id);
  // Retain only large physical lobes. Never load a render tile for a query.
  const supplied=cache?.get(id),survey=surveys.get(this.base);
  const saved=!supplied&&survey&&survey.revision===this.base.barrierRevision?survey.tiles:null;
  const template=saved?.get(id);
  if(template)return retain(this.tiles,id,template.map(copySupport));
  const tile=supplied??coastalPropsForTile(this.base,i,j,null,true,true,true);
  const rows=[];
  for(const g of tile.groups)if(solid(g)){
   for(const e of shapes(tile,g)){
    const p=surface(e,id+':'+g.id);
    if(p){
     if(p.interior){p.baseX=g.x;p.baseZ=g.z;p.baseY=g.baseH;}
     else if(g.grain)p.datum=g.baseH;
     rows.push(p);
    }
   }
  }
  if(saved)retain(saved,id,rows.map(copySupport));
  return retain(this.tiles,id,rows);
 }
 nearby(x,z,range,cache,includeWhorls=false){
  const parts=[];
  const close=p=>Math.abs(p.x-x)<=range+p.r&&Math.abs(p.z-z)<=range+p.r&&
   (!p.house||(!this.ecology?.crabCuticle?.claimed?.[p.address]&&
    (p.kind!=='whorl'||includeWhorls&&(!p.origin||p.originRank<(this.ecology?.origins?.cover[p.origin]??32)))));
  for(const p of this.loose)if(close(p))parts.push(p);
  for(const a of this.shells){
   if(!a.alive||a.carried||a.falling||Math.abs(a.x-x)>range+a.len||Math.abs(a.z-z)>range+a.len)continue;
   for(const p of shellCover(a))if(close(p))parts.push(p);
  }
  const cell=v=>Math.floor(v/REED_TILE);
  const x0=cell(x-range-.32),x1=cell(x+range+.32),z0=cell(z-range-.32),z1=cell(z+range+.32);
  const visit=(i,j)=>{
   for(const p of this.tile(i,j,cache))if(close(p)&&!this.changed?.has(p.key)){
    if(!p.interior){parts.push(p);continue;}
    // Static deposits follow the supporting bed at the anchor, not
    // the point below the tenant. A carried case already has a pose.
    const y=p.y+floorBelow(this.land,p.baseX,p.baseZ,-Infinity)-p.baseY;
    parts.push({...p,y});
   }
  };
  for(let i=x0;i<=x1;i++)for(let j=z0;j<=z1;j++)visit(i,j);
  // A shelf can project several metres beyond its owner tile. Retain
  // the supporting rock for a walking animal even when a shell is lifted.
  let seen;
  for(const b of this.ledges){
   if(Math.abs(b.x-x)>range+b.diameter||Math.abs(b.z-z)>range+b.diameter||seen?.has(b.tile))continue;
   (seen??=new Set()).add(b.tile);
   const [i,j]=b.tile.split(',').map(Number);
   if(i<x0||i>x1||j<z0||j>z1)visit(i,j);
  }
  return parts;
 }
}

// Sweep the body along the floor under a roof. A column that cuts into
// the torso disqualifies the spot even if the centre has plenty of air.
export class Passage{
 constructor(geometry,a,parts){
  this.geo=geometry;this.parts=parts;this.token={};
  Object.assign(this,body(a));
  // The inscribed core sweeps continuously between footprint checks.
  this.core=.5*Math.min(this.w,this.h);
  const water=profile(a)?.water;
  this.maxDepth=typeof water==='number'?water:Infinity;
  this.minDepth=water==='wet'?this.h:-Infinity;
  this.reach=Math.min(.55,.13+3.5*this.l);
  // A ledge supporting another solid is also a walking surface. Match
  // the actual contact point so an overhead slab stays a ceiling.
  this.ledges=geometry.ledges?.length?parts.filter(p=>p.faces&&geometry.ledges.some(b=>
   Math.abs(p.x-b.x)<p.r&&Math.abs(p.z-b.z)<p.r&&Math.abs(p.shape.height(b.x,b.z)-b.y)<.001)):null;
 }
 floor(x,z){
  let bed=this.geo.footingSurface?.floor?.(x,z)??floorBelow(this.geo.land,x,z,-Infinity);
  if(this.geo.footingSurface)bed=Math.max(bed,this.geo.footingSurface.height(x,z));
  if(this.ledges)for(const p of this.ledges)bed=Math.max(bed,p.shape.height(x,z));
  return bed;
 }
 column(x,z,bed,roof){
  const {field}=this.geo,head=bed+this.h;
  if(field&&blocked(field,x,bed+.001,z,x,head,z,.0004))return false;
  let cover;
  if(roof)this.gap=Infinity;
  for(const p of this.parts){
   if(p.interior||Math.abs(p.x-x)>p.r||Math.abs(p.z-z)>p.r)continue;
   if(p.datum!=null&&p.sample!==this.token){
    p.shift=this.floor(p.x,p.z)-p.datum;
    p.sample=this.token;
   }
   const shift=p.shift??0;
   const top=p.shape.height(x,z)+shift;
   if(top<=bed+.001)continue;
   const low=p.shape.height(x,z,true)+shift;
   if(low<head)return false;
   if(roof&&low<=head+this.reach&&low-bed<this.gap){
    cover=p;this.gap=low-bed;
   }
  }
  if(!roof)return true;
  if(field&&blocked(field,x,head,z,x,head+this.reach,z,0)){
   // Measure clearance once at the centre so a few centimetres of lift
   // can expose a resident before the roof has left the search volume.
   let lo=head,hi=head+this.reach;
   for(let i=0;i<7;i++){
    const mid=(lo+hi)/2;
    if(blocked(field,x,head,z,x,mid,z,0))hi=mid;else lo=mid;
   }
   if(hi-bed<this.gap){this.gap=hi-bed;return 'built';}
  }
  return cover;
 }
 fit(x,z,roof=false){
  const y=this.floor(x,z),r=this.r;
  if(this.geo.level-y>this.maxDepth||this.geo.level-y<this.minDepth)return false;
  const c=this.column(x,z,y,roof);
  if(!c)return false;
  for(const [i,j] of around){
   const u=x+r*i,v=z+r*j,h=this.floor(u,v);
   if(Math.abs(h-y)>r*.92+.004||!this.column(u,v,Math.max(h,y),false))return false;
  }
  return c;
 }
 clear(a,x,z){
  const dx=x-a.x,dz=z-a.z,d=Math.hypot(dx,dz),n=Math.max(1,Math.ceil(d/Math.max(.009,this.r*.74)));
  let u=a.x,v=a.z,y=this.floor(u,v);
  for(let i=1;i<=n;i++){
   const f=i/n,px=a.x+dx*f,pz=a.z+dz*f;
   const h=this.floor(px,pz);
   if(Math.abs(h-y)>d/n+.004||!this.fit(px,pz))return false;
   if(!clear(this.geo,{x:u,y:y+.5*this.h,z:v},{x:px,y:h+.5*this.h,z:pz},this.core,this.parts))return false;
   u=px;v=pz;y=h;
  }
  return true;
 }
 // Test the rotated solid, not a designated building or recipe. Search
 // the nearest portion of wide spans too, even when the centre is distant.
 roofs(a,range){
  const out=[];
  for(const p of nearbyBarriers(this.geo.field,a.x,a.z,range)){
   const x=p.x+Math.max(-.76*p.hx,Math.min(.76*p.hx,a.x-p.x));
   const z=p.z+Math.max(-.76*p.hz,Math.min(.76*p.hz,a.z-p.z));
   out.push({x,z,ax:p.hx,az:0,bx:0,bz:p.hz,kind:'built'});
  }
  return out.concat(this.parts.filter(p=>!p.interior));
 }
}
const around=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[.707,-.707],[-.707,.707],[-.707,-.707]];
