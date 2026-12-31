import {floorBelow} from './wildlife-routes.js';
import {REED_TILE as tileSize} from './wetland.js';
import {naturalShelf} from './coastal-props.js';
import {facePlanes,rockTop} from './island-shore/rock-shape.js';
import {FAUNA_SECTOR_M as span} from './coastal-food.js';
import {ALONG_DIR_X as ux,ALONG_DIR_Z as uz} from './coastal-climate.js';
import {randomSequence} from './family.js';

// Probe the actual convex surfaces in the deposition habitat, independently
// of drawn tiles, instantaneous tide and the direction of the camera.
function survey(tile){
 const bank=tile?.groups.find(g=>g.outcrop&&g.formation);
 if(!bank)return;
 const cells=[];
 for(const index of bank.indices){
  const e=tile.ellipsoids[index];
  if(!e.planes)continue;
  const planes=facePlanes(e);
  cells.push({e,planes,roof:rockTop(e,planes)});
 }
 return cells;
}

function highest(cells,x,z,below=Infinity){
 let cell,y=-Infinity;
 for(const c of cells){
  const e=c.e;
  if(Math.abs(x-e.cx)>e.boundR||Math.abs(z-e.cz)>e.boundR)continue;
  const h=c.roof.height(x,z);
  if(h>y&&h<=below){cell=c;y=h;}
 }
 if(!cell)return;
 const {e,planes}=cell;
 let gap=Infinity,normal;
 for(const {n,d} of planes){
  if(n.y<1e-7)continue;
  const depth=d-n.x*(x-e.cx)-n.y*(y-e.cy)-n.z*(z-e.cz);
  if(depth<gap){gap=depth;normal=n;}
 }
 if(normal)return {x,y,z,nx:normal.x,ny:normal.y,nz:normal.z,joint:e.joint};
}

const patchCache=new WeakMap();
function reef(land,i,j){
 const coast=land.depositionHabitat??land._baseLandForSand??land;
 let cache=patchCache.get(coast);
 if(!cache||cache.seed!==coast.seed||cache.sea!==coast.climate.seaLevelOffset){
  cache={seed:coast.seed,sea:coast.climate.seaLevelOffset,tiles:new Map()};
  patchCache.set(coast,cache);
 }
 const id=i+','+j;
 if(!cache.tiles.has(id)){
  if(cache.tiles.size>=192)cache.tiles.delete(cache.tiles.keys().next().value);
  cache.tiles.set(id,survey(naturalShelf(coast,i,j)));
 }
 return cache.tiles.get(id);
}

// One patch per suitable exposure. Neighbours share a larval plume but
// each needs a free disc of rock. A single sector owns each source tile.
export function settlementSites(land,sector,worldAtShore,footprint=1,occupied=[]){
 const points=[];
 if(!land.shoreDistance||land.coastVersion!==1)return points;
 const mid=(sector+.5)*span;
 const [x,z]=worldAtShore(land,0,mid),level=land.climate.seaLevelOffset??0;
 const lo=t=>Math.floor((t-60)/tileSize),hi=t=>Math.floor((t+60)/tileSize);
 for(let i=lo(x);i<=hi(x);i++)for(let j=lo(z);j<=hi(z);j++){
  if(Math.floor(((i+.5)*ux+(j+.5)*uz)*tileSize/span)!==sector)continue;
  const cells=reef(land,i,j);
  if(!cells?.length)continue;
  const rand=randomSequence(land.seed^Math.imul(48131,i)^Math.imul(119267,j)^Math.imul(3371,footprint-1));
  let center,score=0;
  for(const {e} of cells)for(let k=0;k<5;k++){
   const u=rand()*1.7-.85,v=rand()*1.7-.85;
   const p=highest(cells,e.cx+u*e.ax+v*e.bx,e.cz+u*e.az+v*e.bz);
   if(!p||p.ny<.62||p.y<level-.64||p.y>level+.21||land.height(p.x,p.z)>p.y-.03)continue;
   const fit=p.ny*(.66+.34*rand())/(1+7*Math.abs(p.y-level+.12));
   if(fit>score){score=fit;center=p;}
  }
  if(!center)continue;
  const count=5+Math.floor(12*rand()),start=points.length;
  for(let k=0;k<55&&points.length-start<count;k++){
   const r=k?.068*footprint*Math.sqrt(rand()):0,t=6.283*rand();
   const p=highest(cells,center.x+r*Math.cos(t),center.z+r*Math.sin(t));
   if(!p||p.ny<.59||Math.abs(p.y-center.y)>.05||p.y>level+.22||land.height(p.x,p.z)>=p.y-.012)continue;
   const diameter=(.012+.012*rand())*footprint;
   const overlaps=b=>Math.hypot(b.x-p.x,b.z-p.z)<.53*(diameter+b.diameter);
   if(points.some(overlaps)||occupied.some(overlaps))continue;
   const edge=diameter*.44;
   if([[edge,0],[-edge,0],[0,edge],[0,-edge]].some(([dx,dz])=>{
    const q=highest(cells,p.x+dx,p.z+dz);
    return !q||Math.abs((q.y-p.y)*p.ny+p.nx*dx+p.nz*dz)>.0015;
   }))continue;
   const id=i+','+j+'/'+k+(footprint===1?'':'/'+footprint);
   points.push({...p,diameter,tile:i+','+j,id,seed:Math.floor(2147483647*rand())});
  }
 }
 return points;
}

// Ship the surviving planes, including cuts to shelves outside the draw radius.
// Older fracture records lack a joint number. Their chip retains it where available.
export function shelfCuts(props){
 let edits=props?.settlementBases?{settlement:props.settlementBases}:undefined;
 if(!props?.cuts?.size)return edits;
 for(const [tile,cuts] of props.cuts)for(const c of cuts){
  // Share only the recovered fraction of a torn blade with the wildlife
  // worker. The strand itself and the loose fragment stay in the shore.
  const wound=c.fringe?.wound;
  if(wound&&!wound.replaced&&wound.length<1)
   ((edits??={}).blades??={})[tile+'/'+c.fringe.id]=wound.length;
  const joint=c.joint??c.row?.joint;
  if(c.flake&&joint!=null)((edits??={})[tile]??={})[joint]=c.remainder;
 }
 return edits;
}
function surviving(cells,cuts){
 if(!cuts||!cells)return cells;
 return cells.filter(c=>cuts[c.e.joint]!==null).map(c=>{
  if(!cuts[c.e.joint])return c;
  const e={...c.e,planes:cuts[c.e.joint]},planes=facePlanes(e);
  return {e,planes,roof:rockTop(e,planes)};
 });
}
export function undercut(land,b,cuts){
 if(cuts?.[b.tile]?.[b.joint]===undefined)return false;
 const [i,j]=b.tile.split(',').map(Number);
 const p=highest(surviving(reef(land,i,j),cuts[b.tile])??[],b.x,b.z);
 return !p||Math.abs(b.y-p.y)>.001;
}

export function solidBelow(land,x,z,y,h,cuts,contact){
 if(!land.shoreDistance||land.coastVersion!==1)return h;
 const i=Math.floor(x/tileSize),j=Math.floor(z/tileSize);
 for(let u=i-1;u<=i+1;u++)for(let v=j-1;v<=j+1;v++){
  const cells=surviving(reef(land,u,v),cuts?.[u+','+v]);
  if(!cells?.length)continue;
  const p=highest(cells,x,z,y);
  if(!p||p.y<=h)continue;
  h=p.y;
  if(contact)Object.assign(contact,{nx:p.nx,ny:p.ny,nz:p.nz,tile:u+','+v});
 }
 return h;
}

export function sinkOnShelf(a,dt,land,wet,cuts,contact){
 if(a.carried)return;
 const base=floorBelow(land,a.x,a.z,a.y),h=.5*a.height;
 if(!a.falling&&base===a.lastBed&&!cuts)return;
 const floor=solidBelow(land,a.x,a.z,a.y+h,base,cuts,contact);
 a.vy=Math.max(wet?-.18:-7,(a.vy??0)-dt*(wet?3.8:9.81));
 a.y=Math.max(floor+h,a.y+dt*a.vy);
 a.falling=a.y>floor+h;
 if(!a.falling){a.vy=0;a.lastBed=base;if(contact)Object.assign(a,contact);}
 a.bedY=floor;
}

// Mobile grazers can walk off a surveyed face. Probe that tile first,
// retaining its actual normal and the effects of cuts on the next step.
export function shelfContact(land,tile,x,z,ceiling,cuts){
 if(!tile||!land.shoreDistance||land.coastVersion!==1)return;
 const [i,j]=tile.split(',').map(Number);
 return highest(surviving(reef(land,i,j),cuts?.[tile])??[],x,z,ceiling);
}

// A small walker's contact frame. Reuse the cut hulls across its feet
// for one solver step. Resolve the much smoother sand locally at one
// body length. Cast against the full terrain beyond two body lengths.
export function reefFooting(land,a,base,cuts,reach){
 const {x,z,len:d,tile}=a;
 const [i,j]=tile?tile.split(',').map(Number):[];
 const cells=tile?surviving(reef(land,i,j),cuts?.[tile]):null;
 const surfaces=cells?.filter(({e})=>Math.abs(x-e.cx)<e.boundR+.18&&Math.abs(z-e.cz)<e.boundR+.18);
 const u=(land.height(x+d,z)-base)/d,v=(land.height(x,z+d)-base)/d;
 return {
  floor(px,pz){
   const dx=px-x,dz=pz-z;
   return dx*dx+dz*dz<4*d*d?base+dx*u+dz*v:land.height(px,pz);
  },
  height(px,pz){
   let top=-Infinity;
   if(surfaces)for(const {roof} of surfaces){
    const y=roof.height(px,pz);
    if(y>top&&y<=a.y+reach)top=y;
   }
   return top;
  }
 };
}
