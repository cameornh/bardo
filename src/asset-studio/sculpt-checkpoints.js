import {primitive,smoothMin} from './sculpt.js';
import {groupSize,influence} from './sculpt-influence.js';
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

function affected(page,stamps,head,end){
 if(!head.end)return true;
 // The first mark capable of changing a vertex needs an evaluation.
 // Until then the interval of stored distances is still valid. Smooth
 // addition compares with d, subtraction with -d and paint with zero.
 for(let j=head.end;j<end;j++){
  const s=stamps[j];
  const limit=s.mode==='paint'?0:(s.mode==='subtract'?-head.low:head.high)+s.blend;
  if(nearest(page,s)<=limit+.001+Math.abs(limit)*1e-5)return true;
 }
 return false;
}

function result(end,data){
 let low=Infinity,high=-Infinity;
 for(let i=0;i<data.length;i+=2){
  low=Math.min(low,data[i]);high=Math.max(high,data[i]);
 }
 return {end,data,low,high};
}

// One derived field. Each page keeps its current result and
// three nearby checkpoints. Reusing a prefix requires identical operation order
// and sample coordinates. A growing grid can keep its interior bricks.
export class SculptCheckpoints{
 clear(){
  this.pages=null;this.signatures=null;this.grid=null;this.values=null;this.stats=null;
 }
 *batches(key,g,stamps,combine=false){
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
  // For short GPU edits, snapshot intermediate fields in queue order
  // and wait for a single readback. Keep long replays separate so that
  // the updated distance ranges can narrow subsequent work.
  const first=Math.min(...Array.from(pages.values(),p=>p.head.end));
  const pending=cuts.filter(end=>end>first);
  const together=combine&&first>0&&n-first<=depth*checkpointStride;
  for(const stops of together&&pending.length?[pending]:pending.map(end=>[end])){
   const end=stops.at(-1);
   const tasks=[];
   for(const page of pages.values()){
    const {end:start,data}=page.head;
    if(start>=end)continue;
    if(affected(page,stamps,page.head,end))tasks.push({page,start,input:data});
   }
   if(tasks.length)yield {tasks,grid:g,stamps,end,stops,stats};
   for(const [i,at] of stops.entries()){
    for(const task of tasks)if(task.start<at){
     task.page.head=result(at,at===end?task.output:task.snapshots[i]);
    }
    for(const page of pages.values()){
     if(page.head.end<at)page.head={...page.head,end:at};
     if(at!==n&&page.head.end===at&&!page.saved.some(c=>c.end===at))page.saved.push(page.head);
    }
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

// A low-side edit or coarser spacing changes the sample coordinates. Keep
// the old lattice for undo instead of interpolating its distances or paint.
// The stamp prefix is checked again by batches(), even for an exact hit.
export class SculptFieldPool{
 recent=[];
 take(key,g){
  const i=key?this.recent.findIndex(c=>c.key===key&&c.grid.h===g.h&&
   c.grid.origin.every((x,k)=>x===g.origin[k])):-1;
  return i<0?new SculptCheckpoints():this.recent.splice(i,1)[0];
 }
 retain(cache){
  // Only pages survive the handoff. The assembled field belongs to the
  // caller and may already be detached when the next edit arrives.
  cache.values=null;
  if(cache.key){
   this.recent.push(cache);
   if(this.recent.length>depth+1)this.recent.shift();
  }
  // Keep the single-field worst-case data budget, including inactive
  // parts. Shed the oldest part's deepest undo first. An unchanged page
  // can share one array between a number of history positions.
  const stride=cache.pages.values().next().value.head.data.BYTES_PER_ELEMENT*2;
  const limit=(depth+1)*LIMITS.grid*stride;
  let bytes=this.recent.reduce((sum,c)=>sum+c.stats.checkpointBytes,0);
  for(const c of this.recent){
   if(bytes<=limit)break;
   for(let n=depth-1;n>=0&&bytes>limit;n--)for(const page of c.pages.values()){
    if(page.saved.length<=n)continue;
    const {data}=page.saved.pop();
    if(data===page.head.data||page.saved.some(p=>p.data===data))continue;
    bytes-=data.byteLength;
    c.stats.checkpointBytes-=data.byteLength;
   }
  }
  cache.stats.retainedBytes=bytes;
  cache.stats.retainedFields=this.recent.length;
 }
 clear(){this.recent.length=0;}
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
 const first=Math.min(...tasks.map(t=>t.start));
 const bounds=influence(stamps,first,end);
 let evaluations=0;
 for(const t of tasks){
  const {page:p,start,input}=t;
  const v=t.output=input?input.slice():new Float64Array(2*p.count);
  const [x0,y0,z0]=p.origin,[w,h,d]=p.size;
  let i=0;
  for(let z=z0;z<z0+d;z++)for(let y=y0;y<y0+h;y++){
   const py=g.origin[1]+y*g.h,pz=g.origin[2]+z*g.h;
   for(let x=x0;x<x0+w;x++,i+=2){
    const px=g.origin[0]+x*g.h;
    let distance=input?v[i]:1e6,material=input?v[i+1]:0;
    for(let block=Math.floor((start-first)/groupSize);block<bounds.length/8;block++){
     const a=8*block;
     const dx=Math.max(0,bounds[a]-px,px-bounds[a+4]);
     const dy=Math.max(0,bounds[a+1]-py,py-bounds[a+5]);
     const dz=Math.max(0,bounds[a+2]-pz,pz-bounds[a+6]);
     const reach=bounds[a+7]+Math.abs(distance)*bounds[a+3];
     if(dx*dx+dy*dy+dz*dz>reach*reach)continue;
     const from=first+block*groupSize,until=Math.min(end,from+groupSize);
     for(let j=Math.max(start,from);j<until;j++){
      const s=stamps[j],r=s.size,paint=s.mode==='paint',cut=s.mode==='subtract';
      const qx=px-s.position[0],qy=py-s.position[1],qz=pz-s.position[2];
      let b;
      if(s.shape==='sphere'){
       // Avoid a norm for distant samples, but use the original hypot
       // for every possible winner, including ties and smooth blends.
       const x=qx/r[0],y=qy/r[1],z=qz/r[2],size=Math.min(r[0],r[1],r[2]);
       const limit=1+((paint?0:(cut?-distance:distance)+s.blend)+1e-9)/size;
       if(limit<0||x*x+y*y+z*z>limit*limit)continue;
       b=(Math.hypot(x,y,z)-1)*size;
      }else if(s.shape==='capsule')b=Math.hypot(qx,qy-Math.max(-r[1],Math.min(r[1],qy)),qz)-r[0];
      else{
       const dx=Math.abs(qx)-r[0],dy=Math.abs(qy)-r[1],dz=Math.abs(qz)-r[2];
       b=Math.hypot(Math.max(dx,0),Math.max(dy,0),Math.max(dz,0))+Math.min(Math.max(dx,dy,dz),0);
      }
      evaluations++;
      if(paint){if(b<=0)material=j;continue;}
      if(!cut&&b<distance)material=j;
      distance=cut?-smoothMin(-distance,b,s.blend):smoothMin(distance,b,s.blend);
     }
    }
    v[i]=distance;v[i+1]=material;
   }
  }
  onPage?.();
 }
 stats.stampEvaluations+=evaluations;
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
