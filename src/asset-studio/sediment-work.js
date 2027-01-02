// A sweep is an implement moving through the bed, in metres. The only
// persistent result is the occupied and loose columns. Successive strokes
// can start at different bearings, intersect, double back or break through.
import {NX,NY,NZ,level,flood,east,north,indexAt,width,parcel,refine,advanceGround,put,take,
 volumes,keepVolume,overlaps,continueBed,surface} from './sediment-volume.js';
import {bottomLayer} from './urchin-bed.js';

const {cos,sin,abs,max,min,hypot,floor,round,ceil,sqrt,clz32}=Math;
const count=NX*NZ;
const top=mask=>NY-clz32(mask);

export function patchAt(rec,x,z){
 if(rec)for(const p of volumes(rec)){
  if(abs(x-p.x)<2*p.length&&abs(z-p.z)<2*p.length&&indexAt(p,x,z)>=0)return p;
 }
}

// Resolve the loose layer and the available shear stress at the site,
// independent of what made contact. Partial saturation supplies capillary
// cohesion. It vanishes in dry sand and in fully submerged material.
export function sedimentAt(p,land,material,fines,wet){
 const {x,z,length}=p;
 p.soft=bottomLayer(land,x,z,p.bed,length).soft/length;
 const env=land.environment?.(x,z,p.bed);
 const saturation=wet?1:min(1,max(0,env?.moisture??material?.moisture??0));
 const s=refine(p,material,max(fines,env?.organicMatter??0),wet);
 // Effective pore pressure at a nominal 0.12 mm pore radius. Only
 // the wetted fraction of contacts can carry a tensile load.
 s.shear+=2*.072/.00012*4*saturation*(1-saturation);
 return s;
}

function pages(rec,land,t){
 const {x,z,yaw,run=0,across,along,depth}=t;
 const mx=x+.5*run*cos(yaw),mz=z+.5*run*sin(yaw);
 const reach=.5*run+max(across,along);
 let p=patchAt(rec,x,z)??patchAt(rec,mx,mz);
 const near=[];
 for(const q of volumes(rec)){
  if(abs(q.x-mx)>2*q.length+4*reach||abs(q.z-mz)>2*q.length+4*reach)continue;
  near.push(q);
 }
 if(!p){
  const length=max(1.35*depth,3*across,2.36*along,1.1*run);
  const q={x:mx,z:mz,yaw,bed:land.height(mx,mz),length};
  const adjacent=near.find(v=>overlaps(q,v));
  if(!adjacent){
   if(t.start>t.thickness)return [];
   const wet=q.bed<(land.climate?.seaLevelOffset??0);
   if(sedimentAt(q,land,land.sandMaterial,t.fines??0,wet).base>=level)return [];
   keepVolume(rec,q);
   return [q];
  }
  p=adjacent;
 }
 // Keep the same pitch through a crossing, even when a different
 // animal (or the hand) made the first cut.
 if(reach<=2*p.length)continueBed(p,mx,mz,reach,land,near,page=>{
  sedimentAt(page,land,land.sandMaterial,t.fines??0,page.bed<(land.climate?.seaLevelOffset??0));
  keepVolume(rec,page);
 });
 return near.filter(v=>abs(v.x-mx)<=2*v.length+reach&&abs(v.z-mz)<=2*v.length+reach);
}

// Rasterize the swept volume between two depths. A vertical stroke
// has no horizontal run. A raking tip has a finite vertical thickness.
function brush(p,t){
 const w=width(p),c=cos(p.yaw),s=sin(p.yaw),dx=t.x-p.x,dz=t.z-p.z;
 const ox=c*dx+s*dz,oz=c*dz-s*dx;
 const u=cos(t.yaw-p.yaw),v=sin(t.yaw-p.yaw);
 const {run=0,across,along,depth,start=0,thickness=depth}=t;
 const reach=max(across,along);
 const x0=max(0,floor((ox+min(0,u*run)-reach)/w+NX/2));
 const x1=min(NX,ceil((ox+max(0,u*run)+reach)/w+NX/2));
 const z0=max(0,floor((oz+min(0,v*run)-reach)/w+NZ/2));
 const z1=min(NZ,ceil((oz+max(0,v*run)+reach)/w+NZ/2));
 const mask=new Int32Array(count);
 const heads=[];
 for(let j=z0;j<z1;j++)for(let i=j*NX+x0;i<j*NX+x1;i++){
  const x=east(i)*p.length-ox,z=north(i)*p.length-oz;
  const a=u*x+v*z,b=u*z-v*x;
  const reach2=1-(b/across)**2;
  if(reach2<=0)continue;
  const r=along*sqrt(reach2);
  if(a< -r||a>run+r)continue;
  const last=run?min(1,(a+r)/run):1;
  const first=run?max(0,(a-r)/run):0;
  const bottom=max(p.soil.base,level-round((start+(depth-start)*last)/w));
  const roof=max(0,start+(depth-start)*first-thickness);
  const ceiling=roof>0?level-round(roof/w):NY;
  if(bottom>=ceiling)continue;
  mask[i]=(ceiling===NY?-1:(1<<ceiling)-1)&(-1<<bottom);
  heads.push(i);
 }
 return {mask,heads};
}

// Find water/air that reaches an exposed surface. A buried stroke cannot
// reach an unopened pocket from the far side of a wall. Propagate through
// face neighbours only, then work the exposed frontier inward.
function connected(s){
 const reach=new Int32Array(count),stack=[];
 for(let i=0;i<count;i++){
  const k=top(s.cells[i]);
  reach[i]=k===NY?0:-1<<k;
  if(k<level)stack.push(i);
 }
 flood(s,reach,stack,-1);
 return reach;
}

// Match complete cell faces across a continuation of the same grid.
// A side branch may be many pages from its only opening to the water.
function border(p,q){
 if(p.length!==q.length||p.yaw!==q.yaw)return;
 const c=cos(p.yaw),s=sin(p.yaw),dx=q.x-p.x,dz=q.z-p.z;
 const x=(dx*c+dz*s)/width(p),z=(dz*c-dx*s)/width(p);
 if(abs(abs(x)-NX)<1e-6&&abs(z)<1e-6)return [x>0?NX-1:0,x>0?0:NX-1,NX,NZ];
 if(abs(abs(z)-NZ)<1e-6&&abs(x)<1e-6)return [z>0?count-NX:0,z>0?0:count-NX,1,NX];
}

function passage(rec,start,t){
 const network=new Map(),queue=[start];
 const tiles=[...volumes(rec)].filter(p=>p.length===start.length&&p.yaw===start.yaw);
 for(let n=0;n<queue.length;n++){
  const p=queue[n],links=[];
  for(const q of tiles){
   const edge=border(p,q);
   if(!edge)continue;
   links.push({q,edge});
   if(!queue.includes(q))queue.push(q);
  }
  // Start in the part of the implement already in a void. Walking
  // back from there (below grade only) prevents hauling material
  // through an intact roof or an unrelated nearby entrance.
  const reach=new Int32Array(count),seeds=[];
  const {mask,heads}=brush(p,t);
  for(const i of heads){
   const open=mask[i]&~p.soil.cells[i]&((1<<level)-1);
   if(open){reach[i]=open;seeds.push(i);}
  }
  flood(p.soil,reach,seeds);
  network.set(p,{reach,links});
 }
 // A newly reached column can expose the next page. Propagation
 // terminates because a bit can only be added once.
 while(queue.length){
  const p=queue.pop(),{reach,links}=network.get(p);
  for(const {q,edge:[i,j,stride,n]} of links){
   const other=network.get(q).reach,seeds=[];
   for(let d=0;d<n*stride;d+=stride){
    const more=reach[i+d]&~q.soil.cells[j+d]&~other[j+d];
    if(more){other[j+d]|=more;seeds.push(j+d);}
   }
   if(seeds.length){
    flood(q.soil,other,seeds);
    queue.push(q);
   }
  }
 }
 const {reach,links}=network.get(start);
 const outside=new Int32Array(count);
 for(const {q,edge:[i,j,stride,n]} of links){
  const other=network.get(q).reach;
  for(let d=0;d<n*stride;d+=stride)outside[i+d]|=other[j+d];
 }
 let outlet,best=Infinity;
 for(const [p,{reach}] of network){
  const c=cos(p.yaw),s=sin(p.yaw);
  for(let i=0;i<count;i++){
   if(!(reach[i]&(1<<(level-1)))||top(p.soil.cells[i])>=level)continue;
   const x=p.x+p.length*(c*east(i)-s*north(i));
   const z=p.z+p.length*(s*east(i)+c*north(i));
   const d=(t.x-x)**2+(t.z-z)**2;
   if(d<best){best=d;outlet={p,x,z};}
  }
 }
 return {reach,outside,outlet};
}

function frontier(s,mask,heads,{reach,outside}){
 const front=[];
 for(const i of heads){
  const open=(outside?.[i]??0)|(reach[i]>>>1)|(reach[i]<<1)|reach[i-NX]|reach[i+NX]|
   (i%NX?reach[i-1]:0)|((i+1)%NX?reach[i+1]:0);
  for(let bits=open&mask[i]&s.cells[i];bits;bits&=bits-1){
   front.push(i*NY+31-clz32(bits&-bits));
  }
 }
 return front;
}

// Carry each load back out of the open face. Minimize lift plus
// horizontal haul work among the columns within reach of the stroke.
// No prescribed rim, no subtraction if there is nowhere to put it.
function sweep(rec,p,t,budget,land){
 const {mask,heads}=brush(p,t),s=p.soil;
 if(!heads.some(i=>mask[i]&s.cells[i]))return 0;
 const tunnel=t.start>t.thickness;
 const access=tunnel?passage(rec,p,t):{reach:connected(s)};
 if(tunnel&&!access.outlet)return 0;
 const front=frontier(s,mask,heads,access);
 if(!front.length)return 0;
 const paid=new Int32Array(count),w=width(p);
 // A partial stroke starts at the implement, not at the first row
 // of the grid. Rank exposed parcels by squared distance from the
 // working end. This also avoids endlessly skimming one slumping bank.
 if(front.length>budget){
  const dx=t.x-p.x,dz=t.z-p.z;
  const u=(dx*cos(p.yaw)+dz*sin(p.yaw))/p.length;
  const v=(dz*cos(p.yaw)-dx*sin(p.yaw))/p.length;
  const depth=tunnel?t.start/w:0;
  const cost=key=>{
   const i=key>>>5;
   return (east(i)-u)**2+(north(i)-v)**2+((level-(key&31)-.5-depth)*w/p.length)**2;
  };
  front.sort((a,b)=>cost(a)-cost(b));
 }
 // The load drops when the implement clears the excavation on
 // its outward stroke. It can still roll back down a steep face.
 const swing=max(t.across,t.along);
 const reach=swing*2.5;
 const rim=[];
 const {p:bank,x:lipX,z:lipZ}=access.outlet??{p,x:t.x,z:t.z};
 const load=bank.soil;
 const dx=bank.x-lipX,dz=bank.z-lipZ,c=cos(bank.yaw),b=sin(bank.yaw);
 const x0=dx*c+dz*b,z0=dz*c-dx*b;
 for(let i=0;i<count;i++){
  if(bank===p&&(mask[i]&(1<<(level-1)))||top(load.cells[i])<level)continue;
  const x=east(i)*p.length,z=north(i)*p.length;
  const d=hypot(x+x0,z+z0);
  if(d>=swing*1.6&&(tunnel||d<=reach))rim.push({i,cost:top(load.cells[i])+d/w*load.slope});
 }
 // One lift changes the cost of the minimum column only.
 function sink(j){
  const b=rim[j];
  for(let k=j*2+1;k<rim.length;k=j*2+1){
   if(k+1<rim.length&&rim[k+1].cost<rim[k].cost)k++;
   if(b.cost<=rim[k].cost)break;
   rim[j]=rim[k];j=k;
  }
  rim[j]=b;
 }
 if(!rim.length)return 0;
 for(let k=rim.length>>1;k>=0;k--)sink(k);
 let moved=0;
 for(let row=0;row<front.length&&moved<budget;row++){
  const key=front[row],i=key>>>5,k=key&31;
  if(!(s.cells[i]&(1<<k)))continue;
  while(top(load.cells[rim[0].i])>=NY){
   if(rim.length===1){rim.pop();break;}
   rim[0]=rim.pop();sink(0);
  }
  if(!rim.length)break;
  if(!take(s,i,k))continue;
  put(load,rim[0].i);
  rim[0].cost++;sink(0);
  moved++;
  const offer=(j,h)=>{
   if(j<0||j>=count||h<s.base||h>=NY)return;
   const bit=1<<h;
   if(!(mask[j]&s.cells[j]&bit)||paid[j]&bit)return;
   paid[j]|=bit;
   front.push(j*NY+h);
  };
  offer(i,k-1);offer(i,k+1);
  offer(i-NX,k);offer(i+NX,k);
  if(i%NX)offer(i-1,k);
  if((i+1)%NX)offer(i+1,k);
 }
 if(moved&&bank!==p)advanceGround(bank,land);
 return moved;
}

// Capacity is in cubic metres. Returning a volume lets the caller charge
// the actual stroke, including a partial one. The bed absorbs the load.
export function moveSediment(rec,land,t,capacity){
 if(!rec||!(capacity>0&&t.depth>0&&t.along>0&&t.across>0))return 0;
 let volume=0;
 for(const p of pages(rec,land,t)){
  const v=parcel(p),budget=floor((capacity-volume)/v+1e-8);
  if(!budget)continue;
  advanceGround(p,land);
  const n=sweep(rec,p,t,budget,land);
  if(!n)continue;
  p.soil.edited=true;
  advanceGround(p,land);
  volume+=n*v;
 }
 return volume;
}

export function depthAt(rec,x,z){
 return max(0,-relief(rec,x,z));
}

export function relief(rec,x,z,y=Infinity){
 const p=patchAt(rec,x,z);
 return p?surface(p,indexAt(p,x,z),level+floor(y/width(p))):0;
}

// Sample the actual stock at both shoulders, including spoil tipped
// by other diggers. A rim can be gone even when the floor is intact.
export function shoulder(rec,a,r){
 const dx=-sin(a.yaw??0)*r,dz=cos(a.yaw??0)*r;
 return .5*(max(0,relief(rec,a.x+dx,a.z+dz))+max(0,relief(rec,a.x-dx,a.z-dz)));
}
