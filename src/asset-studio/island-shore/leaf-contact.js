import {leafScale} from '../runner-sites.js';
import {Vector3} from 'three';
import {joinSheet} from '../seagrass-blades.js';
import {bladeLength} from './leaf-renewal.js';
import {bedloadPose} from '../shore-bedload.js';
import {ALONG_DIR_X,ALONG_DIR_Z} from '../coastal-climate.js';
import {propRadiusSquared} from './timber-surface.js';
import {FAUNA_SECTOR_M} from '../coastal-food.js';
import {bladeCover} from '../coastal-bed-life.js';
import {facePlanes} from './rock-shape.js';
import {posedLobe} from './prop-contact.js';

// The same solid query serves free tips, pinched blades and rooted shoots.
// Work in metres, including the radius of the leaf. A sponge has a small
// entrance: broad vegetation meets its outer lobes, not the interior voxels.
const normal=new Vector3(),d=new Vector3();
const bin=(x,z)=>Math.floor(x)+65536*Math.floor(z);
export function obstacle(e){
 const center=new Vector3(e.cx,e.cy,e.cz);
 const axes=['a','b','n'].map(c=>new Vector3(e[c+'x'],e[c+'y'],e[c+'z']));
 const planes=e.planes&&facePlanes(e);
 if(e.sponge){
  // Invert the exact floor patch frame used by spongeFrame.
  axes[0].divideScalar(.51);axes[1].divideScalar(.51);axes[2].divideScalar(.104);
  center.addScaledVector(axes[2],.385);
  if(e.sponge>1){center.addScaledVector(axes[0],.46/.59);axes[0].multiplyScalar(1.66);}
  axes[2].multiplyScalar(.5);
 }else if(!planes)for(const a of axes)a.multiplyScalar(Math.sqrt(propRadiusSquared));
 const lengths=axes.map(a=>a.length());
 const bound=(planes?2:1.1)*Math.max(...lengths);
 return {center,axes:axes.map(a=>a.normalize()),lengths,planes,bound};
}
const solidGroups=new WeakMap(),fixedShapes=new WeakMap();
function* visibleSolids(tiles){
 for(const tile of tiles.values()){
  let cached=solidGroups.get(tile);
  if(cached?.count!==tile.groups.length){
   cached={count:tile.groups.length,solids:tile.groups.filter(g=>g.hardbottom||g.grain?.stone||g.outcrop||g.openings)};
   solidGroups.set(tile,cached);
  }
  for(const g of cached.solids)yield {tile,g};
 }
}

// A freely moving leaf queries the shore survey, including supports outside
// the frustum. Manual edits supersede their original survey coordinates.
function* surveyedSolids(props,shore){
 for(const stock of [shore.mineralBeds,shore.spongeBeds])for(const [id,s] of stock??[]){
  if(props.dynamicGroups.has(id)||props.settledEdits.has(id))continue;
  if(s.g.load)bedloadPose(s.g.load,shore.sea,shore.land,shore.sim.sandTerrain,s.g.manual);
  yield s;
 }
 for(const s of props.dynamicGroups.values())if(s.g.openings||s.g.grain?.stone||s.g.outcrop||s.g.hardbottom)yield s;
 yield* props.spongeSurfaces?.values()??[];
}

// Retain only the exterior frame. Querying a loose blade must never pull
// an entire distant render tile into memory.
export function updateSponge(props,tile,g){
 const p=g.recruit.root;
 if(g.recruit.detached){props.spongeSurfaces?.delete(p.id);return;}
 const ellipsoids=g.indices.map(i=>tile.ellipsoids[i]).filter(e=>e.sponge).map(e=>({...e,anchor:null}));
 if(ellipsoids.length)(props.spongeSurfaces??=new Map()).set(p.id,
  {g:{openings:true,indices:ellipsoids.map((_,i)=>i)},tile:{ellipsoids}});
}
export function leafObstacles(tiles){
 return solidIndex(visibleSolids(tiles));
}
function solidIndex(groups){
 const grid=new Map();
 for(const {tile,g} of groups){
   if(g.spent||!g.indices.length)continue;
   const stone=g.outcrop||g.grain?.stone||g.hardbottom;
   if(!stone&&!g.openings)continue;
   for(const i of g.indices){
    const src=tile.ellipsoids[i];
    if(!src||src.spent||src.wallOnly||!stone&&!src.sponge)continue;
    const fixed=g.fixed&&!g.manual&&!g.recruit&&!src.movingPart;
    let o=fixed&&fixedShapes.get(src);
    if(!o){
     const e=posedLobe(src,0,{});
     if(e.cy-e.boundR>.8||e.boundR<.02||e.boundR>12)continue;
     e.sponge=src.sponge;
     o=obstacle(e);
     if(fixed)fixedShapes.set(src,o);
    }
    const r=o.bound+.025;
    for(let x=Math.floor(o.center.x-r);x<=o.center.x+r;x++)
     for(let z=Math.floor(o.center.z-r);z<=o.center.z+r;z++){
      const key=bin(x,z);
      if(!grid.has(key))grid.set(key,[]);
      grid.get(key).push(o);
     }
   }
 }
 return grid;
}
export function projectLeaf(grid,p,r,probe=false){
 const obstacles=grid?.get(bin(p.x,p.z));
 if(!obstacles)return false;
 let changed=false;
 for(const {center,axes,lengths,planes,bound} of obstacles){
  if(d.subVectors(p,center).lengthSq()>(bound+r)**2)continue;
  let gap=-Infinity;
  if(planes){
   for(const face of planes){
    const dist=d.dot(face.n)-face.d;
    if(dist>gap){gap=dist;normal.copy(face.n);}
   }
   if(gap>=r)continue;
  }else{
   // Intersect the ray from the centre with the expanded ellipsoid.
   let t=0;
   for(let i=0;i<3;i++)t+=(d.dot(axes[i])/(lengths[i]+r))**2;
   if(t>=1)continue;
   if(t<1e-14){normal.copy(axes[2]);gap=-lengths[2];}
   else{normal.copy(d).normalize();gap=r-d.length()*(1/Math.sqrt(t)-1);}
  }
  if(probe)return true;
  p.addScaledVector(normal,r-gap);
  changed=true;
 }
 return changed;
}

// Loose bodies share this index for a solver tick. A tile replacement or
// a moved support invalidates it even if the observer is standing still.
export function contactsFor(props,shore){
 if(!props?.tiles)return;
 const tick=props.view?.activePhysics?.time??props.view?.sea?.time;
 if(shore?.mineralBeds){
  const c=shore.leafContacts;
  if(c&&c.tick===tick&&c.count===shore.mineralBeds.size&&c.edits===props.dynamicGroups.size)return c.grid;
  const grid=solidIndex(surveyedSolids(props,shore));
  shore.leafContacts={tick,count:shore.mineralBeds.size,edits:props.dynamicGroups.size,grid};
  return grid;
 }
 const c=props.leafContacts;
 if(c&&c.tick===tick&&c.count===props.tiles.size)return c.grid;
 const grid=leafObstacles(props.tiles);
 props.leafContacts={tick,count:props.tiles.size,grid};
 return grid;
}

// The same local canopy governs a pick on an unrendered shoot and
// its rendered size. Film and biomass refresh together in ecological time.
export function canopy(root,eco,land,sea){
 if(!eco?.canopyAt)return;
 const tick=Math.floor(eco.ecoHours*4);
 if(root.growthTick===tick)return;
 const [x,y,z]=root,along=x*ALONG_DIR_X+z*ALONG_DIR_Z;
 const key=(land.shoreDistance(x,z)>225?'bay:':'gulf:')+Math.floor(along/FAUNA_SECTOR_M);
 const wave=sea?.coastal?.land?sea.coastalAttenuation(x,z).waveFactor:undefined;
 root.biomass=Math.min(1.42,.42+.58*eco.canopyAt(key,y,along,wave));
 root.film=bladeCover(eco,key);root.growthTick=tick;
}

const ramp=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
const endpoint=new Vector3(),start=new Vector3(),probe=new Vector3(),fork=new Vector3(),delta=new Vector3();
// CPU counterpart of poseBenthos for contact and picking. Unobstructed
// leaves stay on the GPU. All segments of a blade use one growth and surge.
// Branch indices use zero for the holdfast and 1..n for the tip of
// each span. Scratch coordinates are local to this synchronous solve.
const joints=[];
export const forkedStroke=(e,i)=>i===2&&e.blade===5&&e.benthic[3]>=4;
export function poseLeaf(props,rows,first,end,grid,write,u=props.uniforms){
 const src=rows[first],root=src.grassRoot,[x,y,z]=root;
 // A draw range can start partway through a shoot at the far clip
 // plane. Never borrow a missing junction from the preceding plant.
 if(src.junction>0)return false;
 const day=u.benthicDay.value;
 const alga=src.benthic[3]>=4;
 if(!alga)canopy(root,props.ecology,props.land,props.view.sea);
 const age=(day*(alga?2:5)/365+src.benthic[3])%1;
 const scale=alga?u.ecoProps.value.z*(.64+.36*ramp(0,.44,age)*(1-ramp(.78,1,age))):
  leafScale(day,age,root.biomass??u.ecoProps.value.y);
 const depth=Math.max(0,u.benthicDatum.value-y);
 const surge=b=>Math.cos(x*b.x+z*b.y+b.z)*b.w*Math.exp(-Math.hypot(b.x,b.y)*depth);
 const flow=surge(u.benthicWaveA.value)+surge(u.benthicWaveB.value);
 const shear=(alga?.42:.8)*flow/(.36+Math.abs(flow));
 const dx=shear*u.benthicHeading.value.x,dz=shear*u.benthicHeading.value.y;
 start.set(x,y,z);
 if(scale<.035||!alga&&projectLeaf(grid,start,.001,true))return false;
 const reach=scale*bladeLength(src);
 if(reach<1e-5)return false;
 const tint=alga?0:.43*ramp(.68,.97,age);
 for(let i=first;i<end;i++){
  if(rows[i].junction>i-first)return false;
  if(rows[i].junction>0)start.copy(joints[rows[i].junction]);
  else if(forkedStroke(rows[i],i-first))start.copy(fork);
  const e=rows[i],h=(e.cy+e.ay-y)*reach;
  endpoint.set(x+(e.cx+e.ax-x)*reach+dx*h,y+h,z+(e.cz+e.az-z)*reach+dz*h);
  const radius=scale*Math.hypot(e.bx,e.by,e.bz);
  // Stop a span cutting across a convex surface even when both ends
  // are clear. Resolve the interior constraint back onto its free end.
  if(grid?.size){
   const rest=delta.set(e.ax+dx*e.ay,e.ay,e.az+dz*e.ay).length()*2*reach;
   if(delta.subVectors(endpoint,start).lengthSq()>rest*rest)endpoint.copy(start).add(delta.setLength(rest));
   for(let j=1;j<=4;j++){
    probe.lerpVectors(start,endpoint,j/4);
    if(projectLeaf(grid,probe,radius)){
     delta.subVectors(probe,start).multiplyScalar(4/j).clampLength(0,rest);
     endpoint.copy(start).add(delta);
    }
   }
  }
  if(rows[i].junction!=null)(joints[i-first+1]??=new Vector3()).copy(endpoint);
  else if(alga&&i===first)fork.copy(endpoint);
  write(i,e,start,endpoint,scale,dx,dz,tint);
  start.copy(endpoint);
 }
 return true;
}

export function writeLeaf(row,e,a,b,k,dx,dz,tint){
 row.cx=(a.x+b.x)*.5;row.cy=(a.y+b.y)*.5;row.cz=(a.z+b.z)*.5;
 row.ax=(b.x-a.x)*.5;row.ay=(b.y-a.y)*.5;row.az=(b.z-a.z)*.5;
 row.bx=k*(e.bx+dx*e.by);row.by=k*e.by;row.bz=k*(e.bz+dz*e.by);
 row.nx=k*(e.nx+dx*e.ny);row.ny=k*e.ny;row.nz=k*(e.nz+dz*e.ny);
 row.r=e.r+(.30-e.r)*tint;row.g=e.g+(.25-e.g)*tint;row.b=e.b+(.095-e.b)*tint;
 if(e.junction!=null)row.junction=e.junction;
 if(e.rim)row.rim=e.rim;
 row.blade=e.blade;row.maxRange=e.maxRange;row.rough=e.rough;row.ecoKind=0;
 row.boundR=Math.hypot(row.ax,row.ay,row.az)+Math.hypot(row.bx,row.by,row.bz)+Math.hypot(row.nx,row.ny,row.nz);
}

// Only leaves in the reach of a solid require individual contact work.
// Keep indices into the uploaded rows, never change the source colony.
export function contactLeaves(props,geometry,full){
 const data=geometry.userData,rows=data.rows;
 if(full){
  data.touching=[];
  if(!rows.some(e=>e.grassRoot&&e.blade))return;
  const grid=contactsFor(props);
  for(let i=0;i<rows.length;){
   const e=rows[i];
   if(!e.grassRoot||!e.blade){i++;continue;}
   let j=i+1;
   while(j<rows.length&&rows[j].grassRoot===e.grassRoot&&rows[j].benthic[3]===e.benthic[3])j++;
   const [x,y,z]=e.grassRoot;
   const tip=rows[j-1],r=1.85*(Math.hypot(tip.cx-x,tip.cy-y,tip.cz-z)+tip.boundR);
   let near=bladeLength(e)<1;
   for(let u=Math.floor(x-r);!near&&u<=x+r;u++)for(let v=Math.floor(z-r);!near&&v<=z+r;v++){
    const bucket=grid.get(bin(u,v));
    if(bucket)for(const o of bucket)if((x-o.center.x)**2+(z-o.center.z)**2+(y-o.center.y)**2<(o.bound+r)**2){near=true;break;}
   }
   if(near)data.touching.push([i,j]);
   i=j;
  }
 }
 if(!data.touching?.length)return;
 const grid=contactsFor(props);
 const {propCenter:c,propAxisA:a,propAxisB:b,propAxisC:n,propColor:color,benthicStroke:mark}=geometry.attributes;
 const row={};
 function write(i,e,p,q,k,dx,dz,tint){
  writeLeaf(row,e,p,q,k,dx,dz,tint);
  c.setXYZW(i,row.cx,row.cy,row.cz,row.maxRange);
  a.setXYZ(i,row.ax,row.ay,row.az);b.setXYZ(i,row.bx,row.by,row.bz);n.setXYZ(i,row.nx,row.ny,row.nz);
  if(e.blade>=9)joinSheet(b,n,i,e,rows[i-1]);
  color.setXYZ(i,row.r,row.g,row.b);
  mark.setXYZW(i,row.cx-e.grassRoot[0],row.cy-e.grassRoot[1],row.cz-e.grassRoot[2],0);
 }
 for(const [i,j] of data.touching){
  if(!poseLeaf(props,rows,i,j,grid,write))for(let k=i;k<j;k++)c.setW(k,0);
  if(!full)for(const attr of [c,a,b,n,color,mark])attr.addUpdateRange(i*attr.itemSize,(j-i)*attr.itemSize);
 }
 for(const attr of [c,a,b,n,color,mark])attr.needsUpdate=true;
}
