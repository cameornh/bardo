import {barriers,blocked} from './wildlife-barriers.js';
export const pitch=.04,cell=2*pitch,limit=30; // 2.4 m of local travel, sampled every 4 cm

// Four-connected shortest paths prevent crossing dry corners or cutting
// through a spit. Only build this temporary field when a pocket reopens.
// The travel budget bounds path length, while the random walk spreads at
// sqrt(time) after several seconds of persistent motion.
export function sampleReachable(land,[x,z],speed,seconds,random,passable){
 const start=land.height(x,z);
 const budget=Math.min(limit*cell,speed*Math.max(0,seconds));
 if(!budget)return [x,z];
 const radius=Math.floor(budget/cell),side=2*radius+1,count=side*side;
 const depth=new Int16Array(count).fill(-1),queue=new Uint16Array(count);
 const heights=new Float64Array(count),center=radius*(side+1);
 queue[0]=center;depth[center]=0;heights[center]=start;
 const persistence=5; // seconds before a typical turn
 const spread2=Math.max(cell*cell,2*speed*speed*seconds*persistence);
 let picked=center,total=1,tail=1;
 const steps=[[1,pitch,0],[-1,-pitch,0],[side,0,pitch],[-side,0,-pitch]];
 for(let head=0;head<tail;head++){
  const i=queue[head],d=depth[i];
  if(d>=radius)continue;
  const u=x+(i%side-radius)*cell,v=z+(Math.floor(i/side)-radius)*cell;
  for(const [delta,dx,dz] of steps){
   const j=i+delta;
   if(depth[j]!==-1)continue;
   const mid=land.height(u+dx,v+dz);
   if(!passable(heights[i],mid,pitch))continue;
   const h=land.height(u+2*dx,v+2*dz);
   if(!passable(mid,h,pitch))continue;
   depth[j]=d+1;heights[j]=h;queue[tail++]=j;
   const distance=(d+1)*cell,weight=Math.exp(-distance*distance/(2*spread2));
   // Weighted reservoir draw, without retaining a second list of targets.
   total+=weight;
   if(random()*total<weight)picked=j;
  }
 }
 // A final short step gives even a slow snail movement below grid scale.
 const u=x+(picked%side-radius)*cell,v=z+(Math.floor(picked/side)-radius)*cell;
 const run=Math.min(pitch,budget-depth[picked]*cell)*Math.sqrt(random()),angle=random()*Math.PI*2;
 const px=u+run*Math.cos(angle),pz=v+run*Math.sin(angle);
 return passable(heights[picked],land.height(px,pz),run)?[px,pz]:[u,v];
}

// These two crawlers are sampled from bed cover when a prop tile loads.
// Give the entire pose one slow, bounded excursion from its feeding site.
// No per-animal record or clock is needed. A manual transform is relative
// to the original pickup site, so reconstruct that pivot on later loads.
export function travelBedGroups(tile,key,land,time,edits,sand){
 const sea=land.climate?.seaLevelOffset??0;
 const height=(x,z)=>land.height(x,z)+(sand?.version?sand.offset(x,z):0);
 for(const g of tile.groups){
  const star=g.origin==='live-sea-star';
  if(!star&&g.origin!=='live-sand-dollar')continue;
  const saved=edits.get(key+':'+g.id);
  let dx,dz;
  if(saved){
   if(!Number.isFinite(saved.x+saved.z+saved.dx+saved.dz))continue;
   dx=saved.x-saved.dx-g.x;dz=saved.z-saved.dz-g.z;
  }else{
   const phase=g.x*13.31+g.z*5.37;
   const range=star?.18:.07,speed=star?.007:.0015;
   const d=range*Math.sin(time*speed/range*(.8+.2*Math.cos(phase)))*Math.cos(.21*phase);
   dx=d*Math.cos(phase);dz=d*Math.sin(phase);
   const n=Math.ceil(Math.abs(d)/pitch);
   let prev=height(g.x,g.z);
   if(prev>=sea-.04)continue;
   for(let i=1;i<=n;i++){
    const next=height(g.x+i*dx/n,g.z+i*dz/n);
    if(next>=sea-.04||Math.abs(next-prev)>Math.abs(d)/n||
       blocked(barriers(land),g.x,prev+.012,g.z,g.x+i*dx/n,next+.012,g.z+i*dz/n,.01)){
     dx*=(i-1)/n;dz*=(i-1)/n;break;
    }
    prev=next;
   }
  }
  if(!dx&&!dz)continue;
  g.x+=dx;g.z+=dz;
  const dy=land.height(g.x,g.z)-g.baseH;
  g.baseH+=dy;
  for(const i of g.indices){
   const e=tile.ellipsoids[i];e.cx+=dx;e.cy+=dy;e.cz+=dz;
  }
  for(const i of g.itemIndices){
   const it=tile.items[i];it.x+=dx;it.y+=dy;it.z+=dz;
  }
 }
}
