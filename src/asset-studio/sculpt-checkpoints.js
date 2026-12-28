import {primitive,smoothMin} from './sculpt.js';
import {LIMITS} from './model.js';
import {strokeLimit} from './sculpt-strokes.js';

// Checkpoint vertices, not cells. A vertex belongs to just one page, and
// surface extraction will invalidate all incident cells across page seams.
export const brickWidth=8,checkpointStride=64;
const depth=3;

function* bricks(g,offset=0){
 const [nx,ny,nz]=g.dims,b=brickWidth;
 for(let z=0;z<nz;z+=b)for(let y=0;y<ny;y+=b)for(let x=0;x<nx;x+=b){
  const start=[x,y,z],size=start.map((v,i)=>Math.min(b,g.dims[i]-v));
  const origin=start.map(v=>v+offset);
  const low=origin.map((v,i)=>g.origin[i]+v*g.h);
  const high=origin.map((v,i)=>g.origin[i]+(v+size[i]-1)*g.h);
  yield {id:origin+':'+size,start,origin,size,low,high,count:size[0]*size[1]*size[2]};
 }
}

// A lower bound for every sample in this axis-aligned brick. The three
// primitives are monotone in absolute displacement on each local axis.
function nearest(page,s){
 const p=s.position.map((v,i)=>Math.max(page.low[i],Math.min(page.high[i],v)));
 return primitive(p,s);
}

function affected(page,stamps,start,end){
 if(!start)return true;
 for(let j=start;j<end;j++){
  const s=stamps[j];
  // Outward margin covers f32 coordinate rounding up to the studio bounds.
  if(s.mode!=='paint'||nearest(page,s)<=.001)return true;
 }
 return false;
}

// One derived field per backend. Each page keeps its current result and
// three nearby checkpoints. Reusing a prefix requires identical operation order
// and sample coordinates. A growing grid can keep its interior bricks.
export class SculptCheckpoints{
 clear(){
  this.pages=null;this.signatures=null;this.grid=null;this.values=null;this.stats=null;
 }
 *batches(key,g,stamps){
  if(g.count>LIMITS.grid||stamps.length>strokeLimit)throw Error('Sculpt history budget exceeded');
  const signatures=stamps.map(s=>JSON.stringify(s));
  const compatible=key&&this.key===key&&g.h===this.grid?.h&&
   g.origin.every((x,i)=>x===this.grid.origin[i]);
  let common=0;
  if(compatible)while(common<signatures.length&&signatures[common]===this.signatures[common])common++;
  const pages=new Map(),n=stamps.length;
  // Undo only moves the cursor. Retain future points for redo until an
  // operation actually diverges. Never reuse a discarded branch by length.
  const rewind=compatible&&common===n;
  const validEnd=rewind?this.signatures.length:common;
  const stats={reusedSamples:0,reusedEvaluations:0,stampEvaluations:0,checkpointBytes:0,
   checkpointSamples:0,readbackBytes:0,readbackMs:0,computeMs:0};
  for(const page of bricks(g)){
   const previous=common&&this.pages.get(page.id);
   page.saved=previous?[...previous.saved,previous.head].filter(c=>c.end<=validEnd):[];
   let head;
   for(const c of page.saved)if(c.end<=common&&(!head||c.end>head.end))head=c;
   page.head=head??{end:0};
   if(head){
    stats.reusedSamples+=page.count;stats.reusedEvaluations+=head.end*page.count;
    if(head!==previous.head)stats.checkpointSamples+=page.count;
   }
   pages.set(page.id,page);
  }
  // Only stop for boundaries that can still be retained after this bake.
  const cuts=[];
  for(let i=Math.floor(n/checkpointStride);i>0&&cuts.length<depth;i--)cuts.unshift(i*checkpointStride);
  if(cuts.at(-1)!==n)cuts.push(n);
  for(const end of cuts){
   const tasks=[];
   for(const page of pages.values()){
    const {end:start,data}=page.head;
    if(start>=end)continue;
    if(affected(page,stamps,start,end))tasks.push({page,start,input:data});
    else page.head={end,data};
   }
   if(tasks.length){
    yield {tasks,grid:g,stamps,end,stats};
    for(const {page,output} of tasks)page.head={end,data:output};
   }
   if(end!==n)for(const page of pages.values()){
    if(page.head.end!==end||page.saved.some(c=>c.end===end))continue;
    page.saved.push(page.head);
   }
  }
  const values=new Float32Array(2*g.count);
  for(const page of pages.values()){
   const {data}=page.head;
   page.saved=page.saved.filter(c=>c.end>n||(c.end<n&&c.end%checkpointStride===0))
    .sort((a,b)=>Math.abs(a.end-n)-Math.abs(b.end-n)).slice(0,depth);
   const buffers=new Set(page.saved.map(c=>c.data));
   buffers.add(data);
   for(const b of buffers)stats.checkpointBytes+=b.byteLength;
   writePage(g,page,data,values);
  }
  this.key=key;this.pages=pages;this.grid={h:g.h,origin:g.origin.slice()};
  if(!rewind)this.signatures=signatures;
  this.values=values;this.stats=stats;
 }
}

function writePage(g,page,data,values){
 const [nx,ny]=g.dims,{start:[x0,y0,z0],size:[w,h,d]}=page;
 let i=0;
 for(let z=0;z<d;z++)for(let y=0;y<h;y++){
  let j=2*(x0+nx*(y0+y+ny*(z0+z)));
  for(let x=0;x<2*w;x++)values[j++]=data[i++];
 }
}

// CPU reference for the paged field keeps the double precision accumulator
// across checkpoints. Narrowing to f32 early can flip a material tie.
function sampleBatch({tasks,grid:g,stamps,end,stats},onPage){
 for(const t of tasks){
  const {page:p,start,input}=t;
  const v=t.output=input?input.slice():new Float64Array(2*p.count);
  let low=Infinity,high=-Infinity;
  for(let i=0;i<v.length;i+=2){
   if(!input)v[i]=1e6;
   low=Math.min(low,v[i]);high=Math.max(high,v[i]);
  }
  const [x0,y0,z0]=p.origin,[w,h,d]=p.size;
  for(let j=start;j<end;j++){
   const s=stamps[j],paint=s.mode==='paint',cut=s.mode==='subtract';
   // Skip only when the entire distance interval is outside the smooth
   // operation. Clipping geometry at the brush bounds breaks future cuts.
   if(nearest(p,s)>(paint?0:(cut?-low:high)+s.blend)+1e-9)continue;
   stats.stampEvaluations+=p.count;
   const [cx,cy,cz]=s.position,[rx,ry,rz]=s.size,r=Math.min(rx,ry,rz);
   let i=0;
   if(!paint){low=Infinity;high=-Infinity;}
   for(let z=z0;z<z0+d;z++)for(let y=y0;y<y0+h;y++){
    const qy=g.origin[1]+y*g.h-cy,qz=g.origin[2]+z*g.h-cz;
    for(let x=x0;x<x0+w;x++,i+=2){
     const qx=g.origin[0]+x*g.h-cx;
     let b;
     if(s.shape==='sphere')b=(Math.hypot(qx/rx,qy/ry,qz/rz)-1)*r;
     else if(s.shape==='capsule')b=Math.hypot(qx,qy-Math.max(-ry,Math.min(ry,qy)),qz)-rx;
     else{
      const dx=Math.abs(qx)-rx,dy=Math.abs(qy)-ry,dz=Math.abs(qz)-rz;
      b=Math.hypot(Math.max(dx,0),Math.max(dy,0),Math.max(dz,0))+Math.min(Math.max(dx,dy,dz),0);
     }
     if(paint){if(b<=0)v[i+1]=j;continue;}
     if(!cut&&b<v[i])v[i+1]=j;
     v[i]=cut?-smoothMin(-v[i],b,s.blend):smoothMin(v[i],b,s.blend);
     low=Math.min(low,v[i]);high=Math.max(high,v[i]);
    }
   }
  }
  onPage?.();
 }
}

export function sampleCheckpointCPU(cache,key,grid,stamps,onPage){
 for(const batch of cache.batches(key,grid,stamps))sampleBatch(batch,onPage);
 return cache.values;
}

// Collision samples the centres of its own coarser cells. Keep the double
// precision sign test, independent of the visual spacing and GPU field.
export function sampleCollisionCells(stamps,grid){
 const tasks=Array.from(bricks(grid,.5),page=>({page,start:0}));
 sampleBatch({tasks,grid,stamps,end:stamps.length,stats:{stampEvaluations:0}});
 const values=new Float64Array(2*grid.count);
 for(const {page,output} of tasks)writePage(grid,page,output,values);
 return values;
}
