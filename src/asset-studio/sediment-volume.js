// A refinement of a small piece of heightfield, in a tangent frame.
// A set bit is one parcel of bulk material, whether in the undisturbed
// bed, a cantilever or loose spoil. Bit 0 is the bottom of the window.
// Ordinary numeric arrays survive both the wildlife delta codec and JSON.
import {repose} from './wind-sand.js';

const {abs,min,max,floor,cos,sin,clz32}=Math;
export const NX=64,NZ=36,NY=32,level=19,step=1/20;
const size=NX*NZ,initial=(1<<level)-1;
const below=k=>k>=NY?-1:(1<<k)-1;
const top=bits=>NY-clz32(bits);
const count=bits=>{
 let n=0;
 for(;bits;bits&=bits-1)n++;
 return n;
};
export const width=p=>step*p.length;
export const parcel=p=>width(p)**3;
export const east=i=>(i%NX+.5-NX/2)*step;
export const north=i=>(floor(i/NX)+.5-NZ/2)*step;
export function column(u,v){
 const x=floor(u/step+NX/2),z=floor(v/step+NZ/2);
 return x<0||x>=NX||z<0||z>=NZ?-1:x+z*NX;
}
export function indexAt(p,x,z){
 const dx=x-p.x,dz=z-p.z,c=cos(p.yaw)/p.length,s=sin(p.yaw)/p.length;
 return column(dx*c+dz*s,dz*c-dx*s);
}

export function refine(p,material,fines=0,submerged=true){
 const {density=1600,cohesion=0,friction=.6,moisture=0}=material??{};
 const weight=9.81*max(1,density-(submerged?1000:0));
 // Saturated fines supply a weak cohesive matrix. This is an effective
 // shear stress in Pa, not the strength of an individual grain.
 const shear=cohesion+320*fines/(.19+fines);
 const slope=repose({friction,moisture,cohesion});
 const base=max(0,level-floor((p.soft??Infinity)/step+1e-7));
 return p.soil={cells:Array(size).fill(initial),loose:Array(size).fill(0),base,
  shear,weight,slope,revision:0};
}

export function excess(p){
 let n=0;
 for(const bits of p.soil.cells)n+=count(bits)-level;
 return n*parcel(p);
}

export function take(soil,i,k){
 if(i<0||k<soil.base||k>=NY||!(soil.cells[i]&(1<<k)))return false;
 soil.cells[i]&=~(1<<k);
 soil.loose[i]&=~(1<<k);
 soil.revision++;
 return true;
}

export function put(soil,i,k=top(soil.cells[i]),packed=false){
 if(i<0||i>=size||k<soil.base||k>=NY||soil.cells[i]&(1<<k))return false;
 soil.cells[i]|=1<<k;
 if(!packed)soil.loose[i]|=1<<k;
 soil.revision++;
 return true;
}

// A strip carrying its own immersed weight loses shear support when
// weight * unsupported span exceeds the shear capacity of its joint.
// Load and area both scale with thickness. Propagate support only across
// shared, intact faces. A detached slab has no starting support at all.
function settle(soil,span){
 const {cells,loose}=soil;
 const rooted=new Int32Array(size);
 let gaps=false;
 for(let i=0;i<size;i++){
  const bits=cells[i]&~loose[i];
  rooted[i]=bits&~(bits+1);
  if(rooted[i]!==bits)gaps=true;
 }
 if(gaps){
  let prev=rooted,next=new Int32Array(size);
  for(let n=0;n<span;n++){
   let changed=false;
   for(let i=0;i<size;i++){
    const side=(i%NX?prev[i-1]:initial)|((i+1)%NX?prev[i+1]:initial)|
     (prev[i-NX]??initial)|(prev[i+NX]??initial);
    const bits=prev[i]|(side&cells[i]&~loose[i]);
    next[i]=bits;
    if(prev[i]!==bits)changed=true;
   }
   if(!changed)break;
   const swap=prev;prev=next;next=swap;
  }
  if(prev!==rooted)rooted.set(prev);
 }
 // Dissipative limit. A failed parcel falls to its first support, never
 // through an intervening ledge. Broken contacts do not heal on impact.
 for(let i=0;i<size;i++){
  let bits=rooted[i],free=0;
  for(let moving=cells[i]&~bits;moving;moving&=moving-1){
   const k=31-clz32(moving&-moving);
   const at=1<<top(bits&below(k));
   bits|=at;free|=at;
  }
  if(bits!==cells[i]||free!==loose[i])soil.revision++;
  cells[i]=bits;loose[i]=free;
 }
}

// Lower gravitational potential at every move. The half-cell allowance
// brackets the continuous angle of repose on the discrete bed.
export function relax(p,bond=0){
 const soil=p.soil,{cells,loose,weight,shear,slope}=soil;
 const span=min(NX,floor(max(0,shear+bond)/(width(p)*weight)));
 settle(soil,span);
 const threshold=max(1,slope+.5);
 let moving=true;
 while(moving){
  moving=false;
  for(let i=0;i<size;i++){
   const k=top(cells[i])-1;
   if(k<soil.base)continue;
   // Undisturbed grains can also shear off a steep cut face. Only
   // bonded material has any extra resistance beyond friction.
   const limit=threshold+((loose[i]&(1<<k))?0:span);
   if(k+1-soil.base<=limit)continue;
   const x=i%NX;
   let dest=i,low=k+1;
   for(const j of [x?i-1:-1,x<NX-1?i+1:-1,i-NX,i+NX]){
    if(j<0||j>=size)continue;
    const y=top(cells[j]);
    if(y>=soil.base&&y<low&&k+1-y>limit){dest=j;low=y;}
   }
   if(dest===i)continue;
   take(soil,i,k);
   put(soil,dest,low);
   moving=true;
  }
 }
 return span;
}

// A positive change of the coarse datum adds loose material from above.
// A negative one strips material from the top. Translate the retained
// column in the opposite direction, keeping buried features in place.
// At the resolution boundary, carry the remaining height change on
// the coarse mesh. Never cut or add a parcel twice in a depleted column.
export function grade(p,delta){
 const s=p.soil;
 const n=Math.round(delta/width(p));
 if(!n)return;
 for(let i=0;i<size;i++){
  let bits=s.cells[i],free=s.loose[i];
  for(let j=0;j<min(abs(n),NY);j++){
   if(!bits)break;
   if(n>0){
    if(!(bits&1))break;
    const at=top(bits);
    bits>>>=1;free>>>=1;
    bits|=1<<(at-1);free|=1<<(at-1);
   }else{
    bits&=~(1<<(top(bits)-1));
    bits=(bits<<1)|1;
    free=(free<<1)&bits;
   }
  }
  s.cells[i]=bits;s.loose[i]=free;
 }
 s.revision++;
 if(p.soft!=null){
  p.soft=max(0,p.soft+n*step);
  s.base=max(0,level-floor(p.soft/step+1e-7));
 }
 p.bed+=n*width(p);
}

export function surface(p,i,k=NY){
 if(i<0)return 0;
 const bits=p.soil.cells[i];
 k=max(0,min(k,NY));
 // A probe starting inside a blocked layer has to reach free space
 // above it. Never report a bearing surface halfway through solid rock.
 while(k<NY&&(bits&(1<<k)))k++;
 return (top(bits&below(k))-level)*width(p);
}
export function solid(p,i,dy){
 const k=floor(dy/width(p))+level;
 return i<0?dy<0:k<0||k<NY&&!!(p.soil.cells[i]&(1<<k));
}
// Two local refinements must never claim the same parent stock. Test
// both pairs of face normals for a separating axis, including yaw.
export function overlaps(a,b){
 const dx=a.x-b.x,dz=a.z-b.z;
 if(dx*dx+dz*dz>4*(a.length+b.length)**2)return false;
 const c=abs(cos(a.yaw-b.yaw)),s=abs(sin(a.yaw-b.yaw));
 for(const p of [a,b]){
  const other=p===a?b:a;
  const u=abs(dx*cos(p.yaw)+dz*sin(p.yaw)),v=abs(dz*cos(p.yaw)-dx*sin(p.yaw));
  if(2*u+1e-9>=width(p)*NX+width(other)*(c*NX+s*NZ)||
     2*v+1e-9>=width(p)*NZ+width(other)*(s*NX+c*NZ))return false;
 }
 return true;
}
// Transport air or water through face-connected voids. Restrict the
// mask to subsurface cells for a hydraulic circuit between two ports.
export function flood(s,connected,stack,mask=initial){
 while(stack.length){
  const i=stack.pop();
  const open=~s.cells[i]&mask;
  let fill=connected[i],prev;
  do{
   prev=fill;
   fill=(fill|(fill<<1)|(fill>>>1))&open;
  }while(fill!==prev);
  connected[i]=fill;
  for(const j of [i-NX,i+NX,i%NX?i-1:-1,(i+1)%NX?i+1:-1]){
   if(j<0||j>=connected.length)continue;
   const extra=fill&~s.cells[j]&~connected[j];
   if(extra){connected[j]|=extra;stack.push(j);}
  }
 }
}

export function* volumes(rec){
 for(const p of rec.galleries??[])if(p.soil)yield p;
 yield* rec.sediment??[];
 for(const block of rec.earth??[])yield expand(block);
}

export function advanceGround(p,land){
 const s=p.soil;
 const dh=land.height(p.x,p.z)-p.bed;
 if(abs(dh)>=.5*width(p))grade(p,dh);
 // Binding changes shear capacity, never the inventory or geometry
 // directly. Undisturbed cohesive sediment can span a gap on its own.
 const bond=(p.bound??0)*(65+150*(p.lining??0));
 const span=floor((s.shear+bond)/(s.weight*width(p)));
 if(s.settled!==s.revision||s.span!==span){
  relax(p,bond);
  s.span=span;s.settled=s.revision;
 }
 const block=owners.get(p);
 if(block&&block.revision!==s.revision)publish(p,block);
}

// Many small retreats can share a sector. Publish only the columns that
// differ from the parent bed. The worker, checkpoint and local fallback
// use the same plain data. Views may decode it without changing the world.
const decoded=new WeakMap(),owners=new WeakMap();
function publish(p,block){
 const {cells,loose,...soil}=p.soil;
 const columns=[];
 for(let i=0;i<size;i++)if(cells[i]!==initial||loose[i])columns.push(i,cells[i],loose[i]);
 Object.assign(block,{x:p.x,z:p.z,bed:p.bed,yaw:p.yaw,length:p.length,soft:p.soft,
  revision:soil.revision,soil,columns:JSON.stringify(columns)});
}
export function keepVolume(rec,p){
 const block={};
 publish(p,block);
 (rec.earth??=[]).push(block);
 decoded.set(block,p);owners.set(p,block);
}
function expand(block){
 let p=decoded.get(block);
 if(p&&p.soil.revision===block.revision)return p;
 const {columns,soil,revision,...site}=block;
 const cells=Array(size).fill(initial),loose=Array(size).fill(0);
 const data=JSON.parse(columns);
 for(let j=0;j<data.length;j+=3){
  cells[data[j]]=data[j+1];
  loose[data[j]]=data[j+2];
 }
 p={...site,soil:{...soil,cells,loose}};
 decoded.set(block,p);owners.set(p,block);
 return p;
}

// Allocate adjacent pages on the same lattice. The number of cuts,
// changes of direction and junctions within the soil is unrestricted.
export function continueBed(p,x,z,r,land,others,add){
 const c=cos(p.yaw),s=sin(p.yaw),w=width(p);
 const u=c*(x-p.x)+s*(z-p.z),v=c*(z-p.z)-s*(x-p.x);
 const dx=w*NX,dz=w*NZ;
 for(let i=floor((u-r)/dx+.5);i<=floor((u+r)/dx+.5);i++)
  for(let j=floor((v-r)/dz+.5);j<=floor((v+r)/dz+.5);j++){
   if(!i&&!j)continue;
   if(max(0,abs(u-i*dx)-dx/2)**2+max(0,abs(v-j*dz)-dz/2)**2>=r*r)continue;
   const a=p.x+c*i*dx-s*j*dz,b=p.z+s*i*dx+c*j*dz;
   const page={x:a,z:b,length:p.length,yaw:p.yaw,bed:land.height(a,b)};
   if(others.some(q=>overlaps(page,q)))continue;
   // Copy the grid, never the geology. The caller samples material
   // and available depth at the new site before publishing it.
   others.push(page);
   add(page);
  }
}
