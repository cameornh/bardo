import {Vector3} from 'three';
import {leafDensity} from './wrack-drape.js';
import {poseLeaf,writeLeaf,contactsFor} from './leaf-contact.js';
import {holdFrond} from './fronds.js';
import {meadow} from '../coastal-benthos.js';
import {meadowSite} from '../submerged-cover.js';
import {randomSequence} from '../family.js';
import {REED_TILE} from '../wetland.js';
import {overlapsLobe,displayedLobe} from './prop-contact.js';

// A stationary, jittered seed bank, independent of tile load order and LOD.
// Each occupied site is a short run of nodes on a single rhizome. Resolve
// individual blades within reach. Beyond that the same cover attenuates
// the bottom. Retain only disturbed rhizomes when streaming out.
const SIDE=144, STEP=REED_TILE/SIDE, RANGE=4.8;
const reachOf=seed=>{
 // Sub-pixel blades thin progressively in projection. This sample
 // never enters establishment, species, gripping or the journal.
 const n=Math.imul(seed^(seed>>>15),0x2c1b3c6d);
 return Math.min(RANGE,.82/Math.sqrt(.001+((n^(n>>>13))>>>0)/4294967296));
};
function recruit(land,i,j,cell,seed){
 const rng=randomSequence(seed);
 const x=(i+.08+.84*rng())*STEP,z=(j+.08+.84*rng())*STEP;
 const bed=land.height(x,z);
 if(bed>=-.22||bed<=-3.4)return null;
 const habitat=meadowSite(land,x,z,bed);
 if(rng()>=habitat.cover)return null;
 habitat.runnerLength=.38+.26*rng();
 return {x,z,bed,cell,seed:seed^0x6b818ab3,habitat,heights:[]};
}

function resolve(site,land,append){
 const g={indices:[],rows:[],fixed:true,seat:0,site};
 const {x,z,habitat,heights,seed}=site;
 // Preserve each node's original height in the disturbance journal. Even
 // changes to the substrate cannot re-roll a lifted plant on restore.
 let node=0;
 const substrate={height:(x,z)=>heights[node++]??=land.height(x,z)};
 const reach=reachOf(seed);
 const it=meadow(substrate,x,z,0,habitat,randomSequence(seed),(cx,cy,cz,axes,color,rough,range,root,trait,blade)=>{
  append(g.rows,g,cx,cy,cz,axes,...color,rough,reach,0);
  const e=g.rows.at(-1);
  if(blade)e.blade=blade;
  e.benthic=[cx-root[0],cy-root[1],cz-root[2],trait];
  if(Math.floor(trait)===1)e.grassRoot=root;
 },true);
 if(!it)return null;
 g.item=it;g.x=it.x;g.z=it.z;g.baseH=it.y-.085;
 // Approximate wet mass of the lifted runner and adhering substrate (kg/m).
 g.mass=.12*habitat.runnerLength;
 g.r=it.r;
 for(const e of g.rows)g.r=Math.max(g.r,Math.hypot(e.cx-g.x,e.cy-g.baseH,e.cz-g.z)+e.boundR);
 return g;
}

// Camera and hand queries use the same world-space index. Null means an
// empty cell, which is also cached while moving through a bare channel.
function* within(tile,land,tx,tz,center,radius,append,frustum){
 const lowX=Math.max(tx*SIDE,Math.floor((center.x-radius)/STEP));
 const lowZ=Math.max(tz*SIDE,Math.floor((center.z-radius)/STEP));
 const highX=Math.min((tx+1)*SIDE-1,Math.floor((center.x+radius)/STEP));
 const highZ=Math.min((tz+1)*SIDE-1,Math.floor((center.z+radius)/STEP));
 if(tile.rootRevision!==land.barrierRevision){
  tile.roots?.clear();
  tile.rootRevision=land.barrierRevision;
 }
 const cache=tile.roots??=new Map();
 for(let j=lowZ;j<=highZ;j++)for(let i=lowX;i<=highX;i++){
  const cell=i-tx*SIDE+(j-tz*SIDE)*SIDE;
  if(tile.liftedRoots?.has(cell))continue;
  const seed=land.seed^Math.imul(i,0x1f123bb5)^Math.imul(j,0x5f356495);
  const reach=reachOf(seed^0x6b818ab3);
  if(frustum&&center.y>reach+.46)continue;
  const x=(i+.5)*STEP,z=(j+.5)*STEP;
  if(frustum){
   const margin=reach+.37;
   if((x-center.x)**2+(z-center.z)**2>margin*margin)continue;
  }
  let entry=cache.get(cell);
  if(entry===undefined){
   const site=recruit(land,i,j,cell,seed);
   entry=site?{site}:null;
   cache.set(cell,entry);
  }
  if(!entry)continue;
  const s=entry.site;
  if(frustum){
   const dy=s.bed+.15-center.y;
   if((s.x-center.x)**2+(s.z-center.z)**2+dy*dy>(reach+.4)**2)continue;
   let outside=false;
   for(const p of frustum.planes){
    const n=p.normal;
    if(s.x*n.x+(s.bed+.15)*n.y+s.z*n.z+p.constant<-.59){outside=true;break;}
   }
   if(outside)continue;
  }
  const g=entry.group??=resolve(s,land,append);
  if(g)yield g;
 }
}

export function drawRhizomes(tiles,land,eye,frustum,rows,append){
 for(const [key,tile] of tiles){
  const [tx,tz]=key.split(',').map(Number);
  tile.canopy?.clear();
  const reach=RANGE+1;
  if(eye.y>reach||eye.y< -3.4-reach||Math.abs((tx+.5)*REED_TILE-eye.x)>REED_TILE/2+reach||
     Math.abs((tz+.5)*REED_TILE-eye.z)>REED_TILE/2+reach){
   tile.roots?.clear();continue;
  }
  const visible=tile.canopy??=new Set();
  // Bound memory even when the observer sweeps the whole tile.
  if(tile.roots?.size>1650){
   for(const [cell,entry] of tile.roots){
    const x=(cell%SIDE+.5)*STEP+tx*REED_TILE,z=(Math.floor(cell/SIDE)+.5)*STEP+tz*REED_TILE;
    const margin=(entry?reachOf(entry.site.seed):RANGE)+.7;
    if((x-eye.x)**2+(z-eye.z)**2>margin*margin)tile.roots.delete(cell);
   }
  }
  for(const g of within(tile,land,tx,tz,eye,reach,append,frustum)){
   if((g.x-eye.x)**2+(g.z-eye.z)**2+(g.baseH-eye.y)**2>(g.rows[0].maxRange+g.r+.35)**2)continue;
   if(frustum.planes.some(p=>p.distanceToPoint(g.item)<-g.r-.26))continue;
   visible.add(g);
   const draw2=(g.rows[0].maxRange+.26)**2;
   for(const e of g.rows){
    if(missingLeaf(tile,e))continue;
    const root=e.grassRoot;
    if(!root||(root[0]-eye.x)**2+(root[1]-eye.y)**2+(root[2]-eye.z)**2<draw2)rows.push(e);
   }
  }
 }
}

export function appendRhizome(tile,site,land,append,labels,g=resolve(site,land,append)){
 (tile.liftedRoots??=new Set()).add(site.cell);
 tile.roots?.delete(site.cell);
 tile.canopy?.delete(g);
 g.id=tile.groups.length;
 g.itemIndices=[tile.items.length];
 tile.groups.push(g);
 g.item.anchor=g;g.item.label=labels[g.item.materialId];
 tile.items.push(g.item);
 const start=tile.ellipsoids.length;
 for(const e of g.rows){
  e.maxRange=24;
  tile.ellipsoids.push(e);
 }
 for(let i=0;i<g.indices.length;i++)g.indices[i]+=start;
 delete g.rows;
 delete g.site;
 return g;
}

export function liftRhizomes(props,point,radius,target,append,labels){
 const packed={};
 for(const [key,tile] of props.tiles){
  const [tx,tz]=key.split(',').map(Number);
  for(const g of within(tile,props.land,tx,tz,point,radius+1,append)){
   if(g!==target&&!g.rows.some(e=>overlapsLobe(displayedLobe(e,packed),point,radius)))continue;
   const rhizome=g.site;
   appendRhizome(tile,rhizome,props.land,append,labels,g);
   if(!props.cuts.has(key))props.cuts.set(key,[]);
   props.cuts.get(key).push({rhizome});
   props.signature=undefined;
  }
 }
}

// Stable identities for generated shoots and for colonies in the prop
// journal. Age is sampled once per leaf, before any render thinning.
const leafKey=(g,trait)=>(g.site?'cell/'+g.site.cell:'plant/'+g.id)+'/'+trait;
export const missingLeaf=(tile,e)=>tile.plucked?.size&&e.grassRoot&&tile.plucked.has(leafKey(e.anchor,e.benthic[3]));
export function leafGroup(tile,g){
 return g.site||g.fixed&&tile.ellipsoids[g.indices[0]]?.grassRoot;
}

function* leaves(props,tile,g,shore){
 const rows=g.site?g.rows:tile.ellipsoids;
 const grid=contactsFor(props,shore);
 for(let j=0;j<g.indices.length;){
  const i=g.indices[j++],src=rows[i];
  if(!src.grassRoot||!src.blade)continue;
  const trait=src.benthic[3];
  const id=leafKey(g,trait);
  const strokes=[],slots=[];
  for(let k=j-1;k<g.indices.length;k++){
   const slot=g.indices[k],e=rows[slot];
   if(e.benthic?.[3]!==trait||e.grassRoot!==src.grassRoot)break;
   j=k+1;
   strokes.push(e);slots.push(slot);
   if(e.nextSpan){strokes.push(e.nextSpan);slots.push(slot+.5);}
  }
  if(tile.plucked?.has(id))continue;
  const leaf=[];
  if(poseLeaf(props,strokes,0,strokes.length,grid,(_,e,a,b,...q)=>{
   const out={};writeLeaf(out,e,a,b,...q);
   if(trait>=4&&leaf.length===2)out.fork=true;
   leaf.push(out);
  }))yield {leaf,i,id,slots};
 }
}

export function pickLeaves(props,tile,g,ray){
 const posed=new Map();
 if(ray.distanceSqToPoint(center.set(g.x,g.baseH,g.z))>(1.6*g.r+.35)**2)return posed;
 for(const {i,leaf,slots} of leaves(props,tile,g)){
  const root=(g.site?g.rows:tile.ellipsoids)[i].grassRoot;
  for(let j=0;j<leaf.length;j++){
   leaf[j].cy+=root.bedOffset??0;
   posed.set(slots[j],leaf[j]);
  }
 }
 return posed;
}

const center=new Vector3(),span=new Vector3();
// A hand grasps the nearest material line, even where several blades of
// the same shoot cross. Do not promote an entire runner into a rigid body.
export function gripLeaf(props,point,radius,target,append,labels,slot){
 let best=Infinity,choice;
 function consider(key,tile,g){
  if((g.x-point.x)**2+(g.z-point.z)**2>(g.r*1.6+radius+.35)**2)return;
  for(const {id,leaf,i,slots} of leaves(props,tile,g,props.view.activePhysics.shore)){
   if(slot!=null&&!slots.includes(slot))continue;
   const shift=target?(g.site?g.rows:tile.ellipsoids)[i].grassRoot.bedOffset??0:0;
   for(const e of leaf){
    e.cy+=shift;
    span.set(e.ax,e.ay,e.az);
    center.set(e.cx,e.cy,e.cz).sub(point);
    const t=Math.max(-1,Math.min(1,-center.dot(span)/Math.max(1e-14,span.lengthSq())));
    const dist=center.addScaledVector(span,t).length()-Math.hypot(e.bx,e.by,e.bz);
    if(dist<best&&dist<=radius){
     best=dist;choice={key,tile,g,id,leaf};
    }
   }
  }
 }
 for(const [key,tile] of props.tiles){
  if(target){
   if((target.site?tile.canopy?.has(target)||tile.roots?.get(target.site.cell)?.group===target:tile.groups.includes(target))&&leafGroup(tile,target))consider(key,tile,target);
   continue;
  }
  for(const g of tile.groups)if(leafGroup(tile,g))consider(key,tile,g);
  if(point.y>-3.4-radius&&point.y<1+radius&&props.land?.barrierRunup){
   const [tx,tz]=key.split(',').map(Number);
   for(const g of within(tile,props.land,tx,tz,point,radius+1,append))consider(key,tile,g);
  }
 }
 if(!choice)return false;
 const {key,tile,g,id,leaf}=choice;
 const it=g.item??tile.items[g.itemIndices[0]];
 const first=leaf[0],x=first.cx-first.ax,y=first.cy-first.ay,z=first.cz-first.az;
 first.rootStroke=true;
 let length=0,volume=0;
 for(const e of leaf){
  const l=2*Math.hypot(e.ax,e.ay,e.az);
  length+=l;volume+=l*Math.PI*Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz);
  e.maxRange=24;
 }
 const blade={frond:id,leaf:true,materialId:it.materialId,x,z,baseH:y,r:length,
  rows:leaf,indices:leaf.map((_,i)=>i),itemIndices:[0],mass:volume*leafDensity};
 for(const e of leaf)e.anchor=blade;
 (tile.plucked??=new Set()).add(id);
 holdFrond(props,key,tile,blade,point,it.label??labels[it.materialId]);
 return true;
}
