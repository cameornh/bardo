import {Vector3,Vector4,Box3} from 'three';
import {leafKey} from './leaf-renewal.js';
import {leafDensity} from './wrack-drape.js';
import {forkedStroke,poseLeaf,writeLeaf,contactsFor} from './leaf-contact.js';
import {holdFrond} from './fronds.js';
import {rootEdge} from './blade-contact.js';
import {bladeWater,exchangeBlade} from './blade-water.js';
import {CELL} from './hydraulic-grid.js';
import {meadow,runnerForm,benthicWave} from '../coastal-benthos.js';
import {SIDE,STEP,siteSeed,recruit} from '../runner-sites.js';
import {randomSequence} from '../family.js';
import {REED_TILE} from '../wetland.js';
import {overlapsLobe,displayedLobe} from './prop-contact.js';

// A stationary, jittered seed bank, independent of tile load order and LOD.
// Each occupied site is a short run of nodes on a single rhizome. Resolve
// individual blades within reach. Beyond that the same cover attenuates
// the bottom. Retain only disturbed rhizomes when streaming out.
const RANGE=4.8;
const reachOf=seed=>{
 // Sub-pixel blades thin progressively in projection. This sample
 // never enters establishment, species, gripping or the journal.
 const n=Math.imul(seed^(seed>>>15),0x2c1b3c6d);
 return Math.min(RANGE,.82/Math.sqrt(.001+((n^(n>>>13))>>>0)/4294967296));
};
// Survey the same unmodified runners as the hand query without loading
// any render tiles. Look for an open view of a well developed crown.
export function findShoot(land,origin,id,lifted){
 const ox=Math.floor(origin[0]/STEP),oz=Math.floor(origin[2]/STEP);
 let best,score=-Infinity;
 for(let ring=0;ring<=128;ring++){
  for(let v=-ring;v<=ring;v++)for(let u=-ring;u<=ring;u+=Math.abs(v)===ring?1:2*ring){
   const i=ox+u,j=oz+v,tx=Math.floor(i/SIDE),tz=Math.floor(j/SIDE);
   const cell=i-tx*SIDE+(j-tz*SIDE)*SIDE;
   if(lifted?.(tx+','+tz,cell))continue;
   const site=recruit(land,i,j,cell,siteSeed(land,i,j));
   if(!site||site.bed>-.45||runnerForm(site.habitat,randomSequence(site.seed))!==id)continue;
   const counts=new Map();
   meadow(land,site.x,site.z,0,site.habitat,randomSequence(site.seed),
    (x,y,z,axes,color,rough,range,root,t,blade)=>{
     if(blade)counts.set(root,(counts.get(root)??0)+1);
    },true);
   for(const [node,n] of counts){
    const [x,y,z]=node;
    const q=n-11*site.habitat.cover+(y-(node.bedY??y))*60;
    if(q>score){
     best={x,y,z,materialId:id,cell,key:tx+','+tz};
     score=q;
    }
   }
  }
  if(best&&ring>=32)break;
 }
 return best;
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
  if(Math.floor(trait)===1||root.bedY!=null)e.grassRoot=root;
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
  const seed=siteSeed(land,i,j);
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
export function missingLeaf(tile,e){
 if(!e.grassRoot)return false;
 if(tile.renewal)e.anchor.renewal=tile.renewal;
 return tile.plucked?.has(leafKey(e.anchor,e.benthic[3]));
}
export function leafGroup(tile,g){
 return g.site||g.fixed&&tile.ellipsoids[g.indices[0]]?.grassRoot;
}

function* leaves(props,tile,g,shore,pose,box){
 const rows=g.site?g.rows:tile.ellipsoids;
 if(tile.renewal)g.renewal=tile.renewal;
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
  if(box){
   const [x,y,z]=src.grassRoot,tip=strokes.at(-1);
   const r=2.3*(Math.hypot(tip.cx-x,tip.cy-y,tip.cz-z)+tip.boundR);
   if(box.distanceToPoint(center.set(x,y,z))>r)continue;
  }
  const leaf=[];
  if(poseLeaf(props,strokes,0,strokes.length,grid,(_,e,a,b,...q)=>{
   const out={};writeLeaf(out,e,a,b,...q);
   if(forkedStroke(e,leaf.length))out.fork=true;
   leaf.push(out);
  },pose))yield {leaf,i,id,slots,strokes};
 }
}

export function pickLeaves(props,tile,g,ray){
 const posed=new Map();
 if(ray.distanceSqToPoint(center.set(g.x,g.baseH,g.z))>(1.6*g.r+.35)**2)return posed;
 for(const {i,leaf,slots} of leaves(props,tile,g)){
  const root=(g.site?g.rows:tile.ellipsoids)[i].grassRoot;
  for(let j=0;j<leaf.length;j++){
   leaf[j].cy+=root.bedOffset??g.shift??0;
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
   // Screen picks include the same displacement as the supporting bed.
   // Leave the physical shoot in solver coordinates when it comes loose.
   const shift=target?(g.site?g.rows:tile.ellipsoids)[i].grassRoot.bedOffset??g.shift??0:0;
   for(const e of leaf){
    span.set(e.ax,e.ay,e.az);
    center.set(e.cx,e.cy+shift,e.cz).sub(point);
    const t=Math.max(-1,Math.min(1,-center.dot(span)/Math.max(1e-14,span.lengthSq())));
    const dist=center.addScaledVector(span,t).length()-Math.hypot(e.bx,e.by,e.bz);
    if(dist<best&&dist<=radius){
     best=dist;choice={key,tile,g,id,leaf,i};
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
 const {key,tile,g,id,leaf,i}=choice;
 const source=(g.site?g.rows:tile.ellipsoids)[i];
 const it=g.item??tile.items[g.itemIndices[0]];
 const first=leaf[0],x=first.cx-first.ax,y=first.cy-first.ay,z=first.cz-first.az;
 first.rootStroke=true;
 let length=0,mass=0;
 for(const e of leaf){
  const l=2*Math.hypot(e.ax,e.ay,e.az);
  length+=l;mass+=leafMass(e);
  e.maxRange=24;
 }
 const blade={frond:id,leaf:true,alga:source.benthic[3]>=4,origin:source.grassRoot,materialId:it.materialId,x,z,baseH:y,r:length,
  rows:leaf,indices:leaf.map((_,i)=>i),itemIndices:[0],mass};
 for(const e of leaf)e.anchor=blade;
 (tile.plucked??=new Set()).add(id);
 holdFrond(props,key,tile,blade,point,it.label??labels[it.materialId]);
 return true;
}

// A support can fail while its growth is partly harvested. Transfer the
// surviving material once, in its current pose. Do not replay the original
// complete shoot, or keep bending it about a point on the abandoned bed.
export function liftGrowth(props,tile,g){
 const {sea}=props.view,shore=props.view.activePhysics?.shore;
 const pose=surgePose(props.land,sea,props.ecology,sea.time??0);
 const present=new Map();
 for(const {slots,leaf} of leaves(props,tile,g,shore,pose))
  for(const [i,slot] of slots.entries())present.set(slot,leaf[i]);
 const rows=g.indices.map(i=>{
  const e=tile.ellipsoids[i];
  if(!e.grassRoot)return null;
  const id=leafKey(g,e.benthic[3]),w=tile.renewal?.get(id);
  if(w)w.replaced=true;
  for(const st of props.heldFronds??[])if(st.owner===tile&&st.g.frond===id){
   st.torn=st.uprooted=true;st.holdfast=null;
  }
  return present.get(i)??{severed:true};
 });
 g.recruit.loose=rows;
 applyLift(tile,g);
}

export function applyLift(tile,g){
 g.mass=0;
 for(const [j,i] of g.indices.entries()){
  const e=tile.ellipsoids[i],saved=g.recruit.loose[j];
  if(saved){
   Object.assign(e,saved);
   delete e.grassRoot;
   delete e.benthic;
  }
  if(!e.severed)g.mass+=leafMass(e);
 }
 if(!g.mass)g.spent=true;
}

// Wet mass of the same elliptical sections used by the blade solver.
const leafMass=e=>leafDensity*2*Math.PI*Math.hypot(e.ax,e.ay,e.az)*
 Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz);

// The two dominant orbital modes prescribe the standing canopy. Sample
// them in simulation time, including when no viewer has visited the tile.
function surgePose(land,sea,eco,time){
 const wave=i=>({value:benthicWave(sea.bands?.[i],time,new Vector4())});
 return {
  benthicWaveA:wave(0),benthicWaveB:wave(1),
  benthicDay:{value:land.climate.dayOfYear??155},benthicDatum:{value:land.climate.seaLevelOffset??0},
  benthicHeading:{value:{x:sea.wx??0,y:sea.wz??0}},
  ecoProps:{value:{y:.42+.58*(eco?.cycles?.seagrassHealth??1),z:.48+.52*(eco?.resources?.benthicAlgae??1)}}
 };
}

// Query physical neighbours of a swept blade, or integrate the roots
// around a hydraulic disturbance once per water tick. No visibility or
// drawing range enters either query. A root transmits drag to the bed.
export function localCanopy(props,append,dt,blades){
 const edges=[],{land,ecology}=props;
 const sim=props.view.activePhysics,shore=sim?.shore,sea=sim?.pondSea;
 if(!land?.barrierRunup||!shore?.trackShore||!sea?.height||!dt)return edges;
 const boxes=[];
 if(blades){
  for(const st of blades){
   const box=new Box3();
   for(const n of st.drape.nodes)box.expandByPoint(n.p).expandByPoint(n.last);
   for(const h of st.handles??[])if(h.grip.carrier)box.expandByPoint(h.grip.carrier.position);
   boxes.push(box.expandByScalar(.045));
  }
 }else{
  const f=shore.pools?.wetFocus;
  if(!f)return edges;
  // The wake itself refreshes cell ages. Time from the actual water
  // disturbance instead, so an abandoned pool can still retire.
  if(f!==shore.canopyFocus){shore.canopyFocus=f;shore.canopyAge=0;}
  shore.canopyAge+=dt;
  if(shore.canopyAge>1.6||!(shore.pools.get(f.x,f.z)?.d>0))return edges;
  boxes.push(new Box3(new Vector3(f.x-CELL,-3.65,f.z-CELL),new Vector3(f.x+CELL,.8,f.z+CELL)));
 }
 const time=sea.time??0,pose=surgePose(land,sea,ecology,time),old=surgePose(land,sea,ecology,time-dt);
 const water=!blades&&bladeWater(sim,dt),sample=new Vector3(),vel={};
 const grid=contactsFor(props,shore),seen=new Set();
 function consider(tile,g,box){
  if(!leafGroup(tile,g)||box.distanceToPoint(center.set(g.x,g.baseH,g.z))>g.r*2.3+.02)return;
  for(const {leaf,strokes} of leaves(props,tile,g,shore,pose,box)){
   if(strokes.every(e=>seen.has(e)))continue;
   const spans=[];
   for(let j=0;j<leaf.length;j++){
    if(seen.has(strokes[j]))continue;
    const e=leaf[j];
    center.set(e.cx,e.cy,e.cz);span.set(e.ax,e.ay,e.az);
    if(box.distanceToPoint(center)>(blades?span.length()+.01:0))continue;
    const r=Math.sqrt(Math.hypot(e.bx,e.by,e.bz)*Math.hypot(e.nx,e.ny,e.nz));
    seen.add(strokes[j]);
    spans[j]=rootEdge(center.clone().sub(span),center.clone().add(span),r);
   }
   if(!spans.length)continue;
   poseLeaf(props,strokes,0,strokes.length,grid,(j,e,a,b)=>{
    const row=spans[j];
    if(!row)return;
    const [p,q]=row.p;
    if(blades){
     row.prev=[a.clone(),b.clone()];
     edges.push(row);
    }else{
     sample.lerpVectors(p,q,.5);
     const {x,y,z}=sample,level=sea.height(x,z);
     if(!(level>y))return;
     vel.vx=(x-(a.x+b.x)*.5)/dt;vel.vy=(y-(a.y+b.y)*.5)/dt;vel.vz=(z-(a.z+b.z)*.5)/dt;
     const mass=leafDensity*Math.PI*row.edges[0].r**2*p.distanceTo(q);
     if(mass>0)exchangeBlade(water,sample,vel,mass,sim.matter.groundHeight(sim,x,z),level,1,0);
    }
   },old);
  }
 }
 for(const box of boxes){
  const p=box.getCenter(new Vector3()),r=Math.max(box.max.x-p.x,box.max.z-p.z)+.95;
  const bed=land.height(p.x,p.z);
  if(bed>1||bed< -4.5||box.min.y>bed+1.25||box.max.y<bed-.75)continue;
  for(let tx=Math.floor((p.x-r)/REED_TILE);tx<=Math.floor((p.x+r)/REED_TILE);tx++)
   for(let tz=Math.floor((p.z-r)/REED_TILE);tz<=Math.floor((p.z+r)/REED_TILE);tz++){
    const tile=props._loadTile(tx+','+tz,land,sim.sandTerrain);
    for(const g of tile.groups)consider(tile,g,box);
    for(const g of within(tile,land,tx,tz,p,r,append))consider(tile,g,box);
   }
 }
 if(water)water.finish();
 return edges;
}
