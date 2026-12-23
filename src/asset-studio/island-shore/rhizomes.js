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
