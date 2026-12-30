import {Vector3 as V} from 'three';
import {throughPermeability} from '../vessel-geometry.js';

// Intersect the actual solid, including oblique axes and planar cuts.
// Work in the translating neighbourhood of the contacts, in world axes.
// Each row of the inverse maps a displacement into the unit ball.
const vec=(e,k)=>new V(e[k+'x'],e[k+'y'],e[k+'z']);
export function obstacle(e,material,owner){
 const a=vec(e,'a'),b=vec(e,'b'),n=vec(e,'n');
 const u=new V().crossVectors(b,n),det=u.dot(a);
 if(Math.abs(det)<1e-15||e.spent||material?.phase!=='solid')return;
 const v=new V().crossVectors(n,a),w=new V().crossVectors(a,b);
 const c=vec(e,'c'),r=new V(...['x','y','z'].map(k=>Math.hypot(a[k],b[k],n[k])));
 return {c,r,u:u.divideScalar(det),v:v.divideScalar(det),w:w.divideScalar(det),
  planes:e.planes,owner,permeability:throughPermeability(material)};
}

function chord(s,x,y,z,dx,dy,dz){
 const {c,u,v,w}=s;
 x-=c.x;y-=c.y;z-=c.z;
 const i=x*u.x+y*u.y+z*u.z,j=x*v.x+y*v.y+z*v.z,k=x*w.x+y*w.y+z*w.z;
 const a=dx*u.x+dy*u.y+dz*u.z,b=dx*v.x+dy*v.y+dz*v.z,f=dx*w.x+dy*w.y+dz*w.z;
 const A=a*a+b*b+f*f,B=i*a+j*b+k*f,D=B*B-A*(i*i+j*j+k*k-1);
 if(D<=0||!A)return;
 const h=Math.sqrt(D);
 let lo=(-B-h)/A,hi=(-B+h)/A;
 for(const [l,m,n,d] of s.planes??[]){
  const den=l*a+m*b+n*f,t=d-l*i-m*j-n*k;
  if(den>0)hi=Math.min(hi,t/den);
  else if(den<0)lo=Math.max(lo,t/den);
  else if(t<0)return;
 }
 if(hi>lo)return {lo,hi,s};
}

export function firstContact(shapes,p,d){
 let t=Infinity,solid;
 for(const s of shapes){
  const {c,r}=s;
  if(Math.abs(p.x+.5*d.x-c.x)>r.x+.5*Math.abs(d.x)||
     Math.abs(p.z+.5*d.z-c.z)>r.z+.5*Math.abs(d.z)||
     Math.abs(p.y+.5*d.y-c.y)>r.y+.5*Math.abs(d.y))continue;
  const cut=chord(s,p.x,p.y,p.z,d.x,d.y,d.z);
  if(cut&&cut.lo>=-1e-7&&cut.lo<=1&&cut.lo<t){t=cut.lo;solid=s;}
 }
 if(!solid)return;
 const point=p.clone().addScaledVector(d,t),q=point.clone().sub(solid.c);
 const {u,v,w}=solid;
 const normal=new V().addScaledVector(u,u.dot(q)).addScaledVector(v,v.dot(q)).addScaledVector(w,w.dot(q));
 for(const [l,m,n,h] of solid.planes??[])if(Math.abs(l*u.dot(q)+m*v.dot(q)+n*w.dot(q)-h)<1e-6)
  normal.set(0,0,0).addScaledVector(u,l).addScaledVector(v,m).addScaledVector(w,n);
 return {t,point,normal:normal.normalize(),solid};
}

// Each air interval has a floor and possibly a ceiling. A bridge must
// leave the passage underneath it open. Store vertical resistance through
// the union once, even where two physical patches overlap.
function gaps(cuts,x,z,i){
 const col=[];
 let bottom=-Infinity,floor,under;
 for(const cut of cuts.sort((a,b)=>a.lo-b.lo)){
  if(cut.lo>bottom){
   under={x,z,i,bottom,floor,ceiling:cut.lo,escape:Infinity,edges:[]};
   col.push(under);
   floor={solid:cut.s,under,lo:cut.lo,resistance:0};
   bottom=cut.lo;
  }
  if(cut.hi>bottom){
   floor.resistance+=(cut.hi-bottom)/cut.s.permeability;
   floor.solid=cut.s;bottom=cut.hi;
  }
 }
 col.push({x,z,i,bottom,floor,ceiling:Infinity,escape:Infinity,edges:[]});
 return col;
}

// Priority flood, starting in free fall. Minimum possible maximum floor
// along any connected exit is the hydrostatic spill height. No opening,
// up direction, interior radius or capacity is supplied by the author.
function flood(columns,n){
 const queue=[];
 function push(p){
  let i=queue.length;
  while(i&&queue[(i-1)>>1].escape>p.escape){
   queue[i]=queue[(i-1)>>1];i=(i-1)>>1;
  }
  queue[i]=p;
 }
 for(const col of columns)for(const p of col){
  if(!p.floor){p.escape=-Infinity;push(p);}
  for(const j of [p.i-n,p.i%n?p.i-1:-1])for(const q of columns[j]??[]){
   if(Math.max(p.bottom,q.bottom)<Math.min(p.ceiling,q.ceiling)){
    p.edges.push(q);q.edges.push(p);
   }
  }
 }
 while(queue.length){
  const p=queue[0],last=queue.pop();
  if(queue.length){
   let i=0;
   while(2*i+1<queue.length){
    let j=2*i+1;
    if(j+1<queue.length&&queue[j+1].escape<queue[j].escape)j++;
    if(queue[j].escape>=last.escape)break;
    queue[i]=queue[j];i=j;
   }
   queue[i]=last;
  }
  // Node weights only. The first neighbour removed from the queue
  // already has the least possible cost of reaching this node.
  for(const q of p.edges)if(q.escape===Infinity){
   q.escape=Math.max(q.bottom,p.escape);push(q);
  }
 }
}

const axes=[new V(1,0,0),new V(0,1,0),new V(0,0,1)];
function depression(seed,step){
 const area=step*step,level=seed.escape;
 const g={cells:[],center:new V(),bottom:Infinity,top:level,volume:0,grid:{axes},faces:[],outlets:[]};
 seed.region=g;
 const list=[seed];
 for(const p of list){
  for(const q of p.edges)if(q.region===undefined&&q.escape===level&&q.bottom<level){
   q.region=g;list.push(q);
  }
  const {x,z,bottom}=p,top=Math.min(level,p.ceiling),h=top-bottom;
  const volume=area*h,center=new V(x,bottom+h*.5,z);
  const half=step*.5;
  g.cells.push({center,volume,bottom,top,spans:[h],lo:[x-half,bottom,z-half],hi:[x+half,top,z+half],p});
  g.volume+=volume;g.center.addScaledVector(center,volume);
  g.bottom=Math.min(g.bottom,bottom);
  for(const q of p.edges)if(q.bottom>=level&&q.bottom<p.ceiling){
   g.outlets.push({point:new V(q.x,q.bottom,q.z),dir:new V(q.x-x,0,q.z-z).normalize(),q});
  }
 }
 g.center.divideScalar(g.volume);
 // Centroids of annular or bent patches can be in solid matter.
 const representative=g.cells.reduce((a,b)=>a.center.distanceToSquared(g.center)<b.center.distanceToSquared(g.center)?a:b);
 g.anchor=representative.center;
 g.support=representative.p.floor.solid.owner;
 g.outlets.sort((a,b)=>a.point.y-b.point.y);
 return g;
}

export function waterGrid(shapes,spacing=.0035){
 if(shapes.length<2)return {regions:[],at:()=>[],step:spacing};
 const low=new V(Infinity,Infinity,Infinity),high=low.clone().negate();
 for(const {c,r} of shapes){
  low.min(c.clone().sub(r));high.max(c.clone().add(r));
 }
 const step=Math.max(spacing,(high.x-low.x)/64,(high.z-low.z)/64);
 const nx=Math.ceil((high.x-low.x)/step)+2,nz=Math.ceil((high.z-low.z)/step)+2;
 const x0=(low.x+high.x-step*(nx-1))*.5,z0=(low.z+high.z-step*(nz-1))*.5;
 const columns=Array.from({length:nx*nz},()=>[]),regions=[];
 for(const s of shapes){
  const {c,r}=s;
  for(let j=Math.ceil((c.z-r.z-z0)/step);j<=(c.z+r.z-z0)/step;j++){
   const z=z0+j*step;
   for(let i=Math.ceil((c.x-r.x-x0)/step);i<=(c.x+r.x-x0)/step;i++){
    const cut=chord(s,x0+i*step,0,z,0,1,0);
    if(cut)columns[j*nx+i].push(cut);
   }
  }
 }
 for(let i=0;i<columns.length;i++)columns[i]=gaps(columns[i],x0+i%nx*step,z0+Math.floor(i/nx)*step,i);
 flood(columns,nx);
 for(const col of columns)for(const p of col)if(p.region===undefined&&Number.isFinite(p.escape)&&p.bottom<p.escape){
  const g=depression(p,step);
  if(g.outlets.length&&g.cells.length>=4&&g.top-g.bottom>step*.25)regions.push(g);
  else for(const c of g.cells)c.p.region=false;
 }
 function at(x,z){
  const i=Math.round((x-x0)/step),j=Math.round((z-z0)/step);
  return i<0||i>=nx||j<0||j>=nz?[]:columns[j*nx+i];
 }
 return {regions,at,step,low,high};
}
