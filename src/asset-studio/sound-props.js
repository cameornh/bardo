import {Matrix3,Vector3} from 'three';
import {posedLobe} from './island-shore/prop-contact.js';
import {propRadiusSquared} from './island-shore/timber-surface.js';
import {bedloadPose,bindBedload} from './shore-bedload.js';

// A translation changes neither the inverse axes nor the normal transform.
// Compare the full posed frame so a roll, a cut or a rescale invalidates it.
const frames=new WeakMap();
const minAxis2=.02**2;
const supported=g=>g.timber||g.outcrop||g.hardbottom||g.grain?.stone;

// Take a read-only snapshot at the acoustic update rate. No tile loads, wakeups
// or references to draw rows. The physical surveys persist behind the listener.
export function shoreSolids(view,sim,ear,range){
 const props=view.garden?.props,cells=new Map();
 if(!props)return [];
 const palette=new Map(view.library.materials.map(m=>[m.id,m])),seen=new Set();
 const matrix=new Matrix3(),pose={};
 function add(e,material,source=e){
  if(!material||source.spent||source.severed||source.wallOnly||source.maxRange<0||source.carving)return;
  const {cx,cy,cz,ax,ay,az,bx,by,bz,nx,ny,nz,planes}=e;
  const l=ax*ax+ay*ay+az*az,w=bx*bx+by*by+bz*bz,h=nx*nx+ny*ny+nz*nz;
  // Resolve bulk obstructions, excluding thin grain strokes and flecks.
  if(Math.min(l,w,h)<minAxis2)return;
  const r=Math.sqrt((l+w+h)*(planes?4:propRadiusSquared));
  if((cx-ear.x)**2+(cy-ear.y)**2+(cz-ear.z)**2>(range+r)**2)return;
  matrix.set(ax,bx,nx,ay,by,ny,az,bz,nz);
  let frame=frames.get(source);
  if(!frame?.axes.equals(matrix)){
   if(Math.abs(matrix.determinant())<1e-12)return;
   const inv=matrix.clone().invert();
   frames.set(source,frame={axes:matrix.clone(),inv,normal:inv.clone().transpose()});
  }
  // Group by centre, but bound the full shapes, including long branches
  // protruding out of the cell. Each section belongs to exactly one cell.
  const center=new Vector3(cx,cy,cz),key=Math.floor(cx/6)+','+Math.floor(cz/6);
  let cell=cells.get(key);
  if(!cell)cells.set(key,cell={center,r,rows:[]});
  cell.r=Math.max(cell.r,cell.center.distanceTo(center)+r);
  cell.rows.push({center,r,inv:frame.inv,normal:frame.normal,planes,material});
 }
 function group(key,g,tile,held){
  if(seen.has(key))return;
  seen.add(key);
  if(g.spent||!g.indices.length)return;
  let rows=tile.ellipsoids,slots=g.indices;
  // A rigid rotation preserves thickness. Reject small pebbles before
  // looking up their motion or preparing a copy of the bedload.
  if(g.grain&&slots.length===1){
   const e=rows[slots[0]];
   if(e.nx**2+e.ny**2+e.nz**2<minAxis2)return;
  }
  const id=g.grain?.stone??tile.items?.[g.itemIndices?.[0]]?.materialId??
   (g.timber?'driftwood':g.hardbottom?'limestone-ledge':'coquina-rock');
  const mat=palette.get(id);
  // A moving stone's survey can outlive its rendered pose. Sample rotation,
  // bed rise and travel on a private copy of the load, never the solver's.
  const shore=sim?.shore;
  if(g.grain&&shore?.stones?.body(g.stoneId?g:{x:g.x,z:g.z,grain:g.grain})){
   const copy={...g,itemIndices:[],indices:slots.map((_,i)=>i)};
   rows=slots.map(i=>({...rows[i]}));slots=copy.indices;
   if(bedloadPose(bindBedload({ellipsoids:rows},copy),shore.sea,shore.land,sim.sandTerrain,g.manual).hidden)return;
  }
  for(let j=0;j<slots.length;j++){
   const e=rows[slots[j]];
   const p=e.movingPart||g.shift||held?posedLobe(e,g.shift??0,pose):e;
   if(held&&!g.grain){p.cx+=held.dx;p.cy+=held.dy;p.cz+=held.dz;}
   add(p,mat,tile.ellipsoids[g.indices[j]]);
  }
 }
 for(const [id,st] of props.dynamicGroups??[])if(supported(st.g))group(id,st.g,st.tile,st.swashHeld);
 for(const [key,tile] of props.tiles??[])for(const g of tile.groups){
  if(supported(g))group(key+':'+g.id,g,tile);
 }
 for(const [id,parts] of props.timberWeather?.logs??[]){
  if(seen.has(id)||props.settledEdits?.get(id)?.spent)continue;
  for(const e of parts)add(e,palette.get('driftwood'));
 }
 for(const [id,{g,tile}] of sim?.shore?.mineralBeds??[]){
  if(!props.settledEdits?.has(id))group(id,g,tile);
 }
 return Array.from(cells.values());
}

// Use the same finite planes as a cut rock, or the covariance envelope of a
// branch. Ray parameters stay in metres under a non-uniform transform.
export function shoreIntersections(cells,origin,dir,limit,spans){
 let hit;
 const p=new Vector3(),v=new Vector3();
 function misses(s){
  p.subVectors(origin,s.center);
  const d=-p.dot(dir);
  return d< -s.r||d>limit+s.r||p.lengthSq()-d*d>s.r*s.r;
 }
 for(const cell of cells){
  if(misses(cell))continue;
  for(const s of cell.rows){
   if(misses(s))continue;
   p.applyMatrix3(s.inv);v.copy(dir).applyMatrix3(s.inv);
   let a=0,b=limit,normal;
   if(s.planes){
    for(const plane of s.planes){
     const [x,y,z,h]=plane;
     const q=h-x*p.x-y*p.y-z*p.z,slope=x*v.x+y*v.y+z*v.z;
     if(Math.abs(slope)<1e-10){if(q<0){b=0;break;}continue;}
     const t=q/slope;
     if(slope>0)b=Math.min(b,t);
     else if(t>a){a=t;normal=plane;}
     if(a>=b)break;
    }
   }else{
    const q=p.dot(v),along=v.lengthSq(),disc=q*q-along*(p.lengthSq()-propRadiusSquared);
    if(disc<=0)continue;
    const root=Math.sqrt(disc);
    a=Math.max(0,(-q-root)/along);b=Math.min(limit,(-q+root)/along);
   }
   if(b<=a)continue;
   if(spans)spans.push({a,b,material:s.material});
   else if(!hit||a<hit.t){
    const n=normal?new Vector3().fromArray(normal):p.clone().addScaledVector(v,a);
    hit={t:a,n:n.applyNormalMatrix(s.normal),material:s.material};
   }
  }
 }
 return hit;
}
