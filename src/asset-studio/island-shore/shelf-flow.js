import {facePlanes,rockFootprint,rockTop} from './rock-shape.js';
import {CELL,key} from './pools.js';

// Take the upper envelope of the actual surviving convex cells, not the
// extents of their Gaussian proxies. Interior gaps remain open to flow.
export function shelfSurface(tile,g,pitch=CELL){
 if(!Number.isFinite(pitch)||pitch<=0)throw new RangeError('Survey pitch must be positive');
 const tops=new Map();
 for(const n of g.indices){
  const e=tile.ellipsoids[n];
  if(!e.planes)continue;
  const faces=facePlanes(e),skin=rockTop(e,faces),bounds=rockFootprint(faces);
  const rx=1.6*Math.hypot(e.ax,e.bx,e.nx),rz=1.6*Math.hypot(e.az,e.bz,e.nz);
  for(let j=Math.ceil((e.cz-rz)/pitch);j*pitch<=e.cz+rz;j++){
   const z=j*pitch,dz=z-e.cz;
   let lo=-rx,hi=rx;
   // Clip one grid row at a time. Round outwards at grazing faces.
   for(const b of bounds){
    const d=b.d-b.z*dz+1e-9;
    if(b.x>0)hi=Math.min(hi,d/b.x);
    else if(b.x<0)lo=Math.max(lo,d/b.x);
    else if(d<0){hi=-Infinity;break;}
    if(hi<lo)break;
   }
   for(let i=Math.ceil((e.cx+lo)/pitch);i*pitch<=e.cx+hi;i++){
    const x=i*pitch,h=skin.height(x,z);
    if(h===-Infinity)continue;
    const k=key(i,j);
    if(h>(tops.get(k)?.h??-Infinity))tops.set(k,{x,z,k,h});
   }
  }
 }
 return tops;
}

// Priority flood from every open edge. Each settled value is the lowest
// crest a parcel must cross to reach the sea. Seed only the trapped part
// of the previous high water. Subsequent inflow has to cross a real face.
const steps=[1,-1,key(0,1),key(0,-1)];
export function spillLevels(cells){
 const heap=[];
 function add(c,sill){
  c.sill=Math.max(sill,c.bed);
  let i=heap.length;
  while(i){
   const p=(i-1)>>1;
   if(heap[p].sill<=c.sill)break;
   heap[i]=heap[p];i=p;
  }
  heap[i]=c;
 }
 for(const c of cells.values())if(steps.some(s=>!cells.has(c.k+s)))add(c,-Infinity);
 while(heap.length){
  const first=heap[0],last=heap.pop();
  if(heap.length){
   let i=0;
   while(2*i+1<heap.length){
    let j=2*i+1;
    if(j+1<heap.length&&heap[j+1].sill<heap[j].sill)j++;
    if(heap[j].sill>=last.sill)break;
    heap[i]=heap[j];i=j;
   }
   heap[i]=last;
  }
  for(const s of steps){
   const c=cells.get(first.k+s);
   if(c&&c.sill==null)add(c,first.sill);
  }
 }
}

export function seatShelf(pools,id,tile,g,highWater){
 const fields=pools.shelves??=new Map();
 const old=fields.get(id),tops=shelfSurface(tile,g);
 fields.set(id,tops);
 const patch=shelfPatch(tops,pools.ground,old,fields);
 pools.seat(patch,highWater);
}

export function shelfPatch(tops,ground,old,fields){
 // Include the first sand and water columns on both sides of each lip.
 // Extend into narrow channels so that the ocean cannot supply a pool
 // through its bottom. The outermost row exchanges with the open sea.
 const patch=new Map([...tops].map(([k,c])=>[k,{...c}]));
 let front=tops;
 for(let n=0;n<3;n++){
  const next=new Map();
  for(const c of front.values())for(const s of steps){
   const k=c.k+s;
   if(patch.has(k))continue;
   const edge={k,x:c.x+(Math.abs(s)===1?s*CELL:0),z:c.z+(Math.abs(s)===1?0:Math.sign(s)*CELL),h:-Infinity,weight:n<2?1:.5};
   patch.set(k,edge);next.set(k,edge);
  }
  front=next;
 }
 if(old)for(const [k,c] of old)if(!patch.has(k))patch.set(k,{k,x:c.x,z:c.z,h:-Infinity,weight:0});
 for(const c of patch.values()){
  if(fields?.size>1)for(const field of fields.values())if(field!==tops){
   const neighbour=field.get(c.k);
   if(neighbour){c.h=Math.max(c.h,neighbour.h);c.weight=1;}
  }
  c.bed=Math.max(c.h,ground(c.x,c.z));
 }
 if(!old)spillLevels(patch);
 return patch;
}

// Represent the actual volume in flight between two finite-volume
// columns. Each segment spans the release times of one shared face's
// outflow. Gravity stretches the sheet, continuity thins it on descent.
export function fallingSheets(falls,eye,rows){
 let i=0;
 for(const {from,into,flight,depth,t,top,dt} of falls??[]){
  if((eye.x-from.x)**2+(eye.z-from.z)**2>17*17)continue;
  const a=Math.min(t,flight),b=Math.min(t+dt,flight);
  const dz=(into.z-from.z)/CELL,dx=(into.x-from.x)/CELL;
  const run=.47*CELL/flight;
  const y0=top-4.905*a*a,y1=top-4.905*b*b;
  const span=run*(b-a),length=Math.hypot(span,y0-y1);
  if(length<1e-5)continue;
  const thickness=depth*CELL/length;
  const width=Math.min(1,Math.sqrt(thickness/.0035));
  const r=Math.min(.029,thickness/width*.57),out=.46*CELL+run*(a+b)*.5;
  const row=rows[i]??={maxRange:-16,rough:.14};
  row.cx=from.x+dx*out;row.cz=from.z+dz*out;row.cy=(y0+y1)*.5;
  row.ax=.58*span*dx;row.ay=(y1-y0)*.58;row.az=.58*span*dz;
  row.bx=-dz*CELL*width*.52;row.by=0;row.bz=dx*CELL*width*.52;
  row.nx=r*dx*(y0-y1)/length;row.ny=r*span/length;row.nz=r*dz*(y0-y1)/length;
  const bubbles=.44*Math.min(1,(y0-y1)*width*6);
  row.r=.26+bubbles;row.g=.41+bubbles;row.b=.46+bubbles;
  i++;
 }
 rows.length=i;
 return rows;
}
