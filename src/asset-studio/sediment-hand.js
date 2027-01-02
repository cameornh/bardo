// The regional mesh integrates a single solid column. Where the bed
// resolves multiple layers, integrate those parcels instead. The same
// exchange works on bare ground, on spoil and beneath intact material.
import {Vector3} from 'three';
import {ALONG_DIR_X,ALONG_DIR_Z} from './coastal-climate.js';
import {FAUNA_SECTOR_M} from './coastal-food.js';
import {sedimentAt} from './sediment-work.js';
import {advanceGround,NX,NZ,NY,level,east,north,take,put,overlaps,volumes,continueBed,indexAt,parcel,solid,width} from './sediment-volume.js';

const {min,max,hypot,abs,floor,ceil,cos,sin,sqrt}=Math;
const world=sim=>sim.shore?.props?.view?.garden?.fauna?.sim;
const around=(sim,x,z,r)=>{
 const patches=[];
 for(const rec of sim.sectorRecords.values())for(const p of volumes(rec)){
  if(abs(x-p.x)<r+2*p.length&&abs(z-p.z)<r+2*p.length)patches.push(p);
 }
 return patches;
};

function touches(p,x,z,r){
 const c=cos(p.yaw),s=sin(p.yaw),dx=x-p.x,dz=z-p.z,w=width(p);
 const u=abs(dx*c+dz*s)-NX*w/2,v=abs(dz*c-dx*s)-NZ*w/2;
 return hypot(max(0,u),max(0,v))<=r;
}

export function nearVolume(physics,point,r){
 const sim=world(physics);
 return !!sim?.articulatedWorms&&around(sim,point.x,point.z,r).some(p=>
  abs(p.bed-point.y)<r+p.length&&touches(p,point.x,point.z,r));
}

// Small hand tools can resolve new cuts on previously undisturbed ground.
// A patch owns its stock just once. A second stroke reuses that stock.
function prepare(physics,point,r,height){
 const sim=world(physics);
 if(!sim?.articulatedWorms||!physics.sandTerrain)return [];
 const {x,z}=point;
 if(r>.063&&!around(sim,x,z,r).length)return [];
 // Re-read after the fence. A worker publication may replace a sector.
 sim.beforeWorldEdit?.('sediment exchange');
 const here=around(sim,x,z,r);
 const found=here.filter(p=>touches(p,x,z,r));
 if(r>.063)return found;
 const land=sim.land,bed=height(x,z);
 // An underground pass can leave a page through any side. Extend
 // the fine grid before clipping the regional mesh at the boundary.
 const parent=found.find(p=>r<=.8*p.length&&indexAt(p,x,z)>=0)??found.find(p=>r<=.8*p.length);
 if(parent){
  const all=around(sim,x,z,r+4*parent.length);
  const [key,owner]=[...sim.sectorRecords].find(([,rec])=>[...volumes(rec)].includes(parent));
  continueBed(parent,x,z,r,land,all,page=>{
   const wet=page.bed<(physics.pondSea?.height(page.x,page.z)??land.climate?.seaLevelOffset??0);
   const fines=wet?max(0,(sim.ecology?.foodAt('sedimentFood',key)??0)-.02):0;
   sedimentAt(page,land,physics.groundMaterial??land.sandMaterial,fines,wet);
   (owner.sediment??=[]).push(page);
   found.push(page);
  });
 }
 if(found.length||abs(point.y-bed)>=r)return found;
 const key=(land.shoreDistance(x,z)>170?'bay:':'gulf:')+floor((x*ALONG_DIR_X+z*ALONG_DIR_Z)/FAUNA_SECTOR_M);
 const rec=sim.sectorRecords.get(key);
 if(!rec)return [];
 const length=r*1.65;
 const p={x,z,bed:land.height(x,z),length,yaw:0};
 if(around(sim,x,z,2*length).some(old=>overlaps(p,old)))return [];
 const wet=bed<(physics.pondSea?.height(x,z)??land.climate?.seaLevelOffset??0);
 const fines=wet?max(0,(sim.ecology?.foodAt('sedimentFood',key)??0)-.02):0;
 sedimentAt(p,land,physics.groundMaterial??land.sandMaterial,fines,wet);
 (rec.sediment??=[]).push(p);
 return [p];
}

// Join contiguous parcels into pairs of triangular prisms. Keep gaps
// between layers. No empty space goes to the hand or its mass ledger.
export function scoopVolumes(sim,point,r,height,face){
 const patches=prepare(sim,point,r,height);
 for(const p of patches){
  const land=world(sim).land;
  advanceGround(p,land);
  const c=cos(p.yaw),s=sin(p.yaw),w=width(p);
  const dx=p.x-point.x,dz=p.z-point.z;
  const soil=p.soil,revision=soil.revision;
  for(let i=0;i<soil.cells.length;i++){
   const u=east(i)*p.length,v=north(i)*p.length;
   const x=dx+c*u-s*v,z=dz+c*v+s*u;
   const square=r*r-x*x-z*z;
   if(square<=0)continue;
   const span=sqrt(square),h=height(point.x+x,point.z+z)-point.y;
   const low=ceil((-span-h)/w+level-.5),high=min(NY,floor((span-h)/w+level-.5)+1);
   const vertex=(a,b,y)=>new Vector3(x+w*(a*c-b*s),y,z+w*(b*c+a*s));
   const emit=(bottom,top,regional)=>{
    const edge=(a,b)=>[vertex(a,b,top),vertex(a,b,bottom)];
    const a=edge(-.5,-.5),b=edge(.5,-.5),d=edge(-.5,.5),e=edge(.5,.5);
    face(a,b,e,regional);face(a,e,d,regional);
   };
   if(!soil.base&&-span<h-level*w)emit(-span,min(span,h-level*w),true);
   let start;
   for(let k=max(soil.base,low);k<=high;k++){
    if(k<high&&take(soil,i,k))start??=k;
    else if(start!=null){
     emit(h+w*(start-level),h+w*(k-level),false);
     start=undefined;
    }
   }
  }
  if(soil.revision!==revision)soil.edited=true;
  advanceGround(p,land);
 }
 return patches;
}

// Restrict mixed triangles near refinement boundaries by subdivision.
// Coarse nodes receive only exterior prisms and cuts below the window.
export function exterior(patches,point,face){
 if(!patches.length)return face;
 const half=(a,b)=>[a[0].clone().lerp(b[0],.5),a[1].clone().lerp(b[1],.5)];
 return function clip(a,b,c,depth=0){
  const x=(a[0].x+b[0].x+c[0].x)/3,z=(a[0].z+b[0].z+c[0].z)/3;
  const reach=max(...[a,b,c].map(([v])=>hypot(v.x-x,v.z-z)));
  for(const p of patches){
   if(!touches(p,point.x+x,point.z+z,reach))continue;
   const inside=v=>indexAt(p,point.x+v.x,point.z+v.z)>=0;
   if(inside(a[0])&&inside(b[0])&&inside(c[0]))return;
   if(depth>=6||reach<width(p)*.45){
    if(inside({x,z}))return;
    continue;
   }
   const ab=half(a,b),bc=half(b,c),ca=half(c,a);
   clip(a,ab,ca,depth+1);clip(ab,b,bc,depth+1);
   clip(ca,bc,c,depth+1);clip(ab,bc,ca,depth+1);
   return;
  }
  face(a,b,c);
 };
}

// Deposit whole parcels from above. Sub-cell residuals and overflow go
// back to the coarse mesh with the rest of the settling packet.
export function depositVolume(physics,x,z,volume){
 const sim=world(physics);
 if(!sim?.articulatedWorms)return volume;
 const at=()=>around(sim,x,z,0).find(p=>indexAt(p,x,z)>=0);
 if(!at())return volume;
 sim.beforeWorldEdit?.('sediment exchange');
 const p=at();
 if(!p)return volume;
 const i=indexAt(p,x,z),v=parcel(p);
 advanceGround(p,sim.land);
 let n=0;
 for(;n<floor(volume/v);n++){
  if(put(p.soil,i))continue;
  advanceGround(p,sim.land);
  if(!put(p.soil,i))break;
 }
 if(n)p.soil.edited=true;
 advanceGround(p,sim.land);
 return max(0,volume-n*v);
}

// A vertical height sample cannot find the underside of a ledge. Refine
// the coarse pointer hit along the same ray in physical space.
export function groundHit(sim,ray,hit,height){
 if(!hit||!sim?.articulatedWorms)return hit;
 const t=hit.distanceTo(ray.origin),dy=max(.05,abs(ray.direction.y));
 const q=hit.clone();
 let nearest=Infinity;
 for(const p of around(sim,hit.x,hit.z,.25)){
  const w=width(p);
  if(!touches(p,hit.x,hit.z,(level+1)*w/dy))continue;
  for(let d=max(0,t-(NY-level)*w/dy);d<min(nearest,t+(level+1)*w/dy);d+=w*.4){
   ray.at(d,q);
   const i=indexAt(p,q.x,q.z);
   // Outside this tile the next tile may still be empty. Only
   // occupied cells on this tile can stop the ray here.
   if(i>=0&&solid(p,i,q.y-height(q.x,q.z))){nearest=d;break;}
  }
 }
 return nearest<Infinity?ray.at(nearest,q):hit;
}
