import {CELL,key} from './hydraulic-grid.js';
import {propRadiusSquared as iso} from './timber-surface.js';

// Intersect the vertical line at each column with a covariance ellipsoid.
// Its horizontal marginal gives the footprint, its conditional mean and
// variance give the tilted centre and half-depth. Keep gaps between limbs.
export function section(patch,e,ceiling){
 const {cx,cy,cz,ax,ay,az,bx,by,bz,nx,ny,nz}=e;
 const yy=ay*ay+by*by+ny*ny;
 if(cy-Math.sqrt(iso*yy)>ceiling||e.spent||e.maxRange<0)return;
 const xx=ax*ax+bx*bx+nx*nx,zz=az*az+bz*bz+nz*nz;
 const xz=ax*az+bx*bz+nx*nz,xy=ax*ay+bx*by+nx*ny,yz=az*ay+bz*by+nz*ny;
 const det=xx*zz-xz*xz;
 if(det<1e-14)return;
 const sx=(xy*zz-yz*xz)/det,sz=(yz*xx-xy*xz)/det;
 const variance=yy-sx*xy-sz*yz;
 const rx=Math.sqrt(iso*xx),rz=Math.sqrt(iso*zz);
 for(let i=Math.ceil((cx-rx)/CELL);i*CELL<=cx+rx;i++)
  for(let j=Math.ceil((cz-rz)/CELL);j*CELL<=cz+rz;j++){
   const x=i*CELL,z=j*CELL,u=x-cx,v=z-cz;
   const q=(u*u*zz+v*v*xx-2*u*v*xz)/det;
   if(q>=iso||variance<=0)continue;
   const y=cy+sx*u+sz*v,r=Math.sqrt((iso-q)*variance);
   if(y-r>ceiling)continue;
   const k=key(i,j);
   let site=patch.get(k);
   if(!site)patch.set(k,site={x,z,k,weight:1,spans:[]});
   site.spans.push([y-r,y+r]);
  }
}

export function mergeSections(patch){
 // A short skirt of finite water lets the pressure gradient turn a stream
 // around a support before fading back into the incident wave field.
 for(const {x,z,spans} of [...patch.values()]){
  spans.sort((a,b)=>a[0]-b[0]);
  let n=0;
  for(const span of spans){
   if(n&&span[0]<=spans[n-1][1])spans[n-1][1]=Math.max(span[1],spans[n-1][1]);
   else spans[n++]=span;
  }
  spans.length=n;
  for(let i=-3;i<=3;i++)for(let j=-3;j<=3;j++){
   const weight=Math.min(1,(4-Math.hypot(i,j))*.5);
   if(weight<=0)continue;
   const a=x+i*CELL,b=z+j*CELL,k=key(a/CELL,b/CELL),old=patch.get(k);
   if(!old||weight>old.weight)patch.set(k,{x:a,z:b,k,weight});
  }
 }
 return patch;
}

export function obstructed(a,b,sill,level){
 if(level<=sill)return 0;
 // Union of the two sets along a face. A limb present in both cells
 // obstructs that part of the water column only once.
 let i=0,j=0,y=sill,solid=0;
 while(y<level&&(i<(a?.length??0)||j<(b?.length??0))){
  const span=!b?.[j]||a?.[i]&&a[i][0]<b[j][0]?a[i++]:b[j++];
  solid+=Math.max(0,Math.min(level,span[1])-Math.max(y,span[0]));
  y=Math.max(y,span[1]);
 }
 return Math.min(1,solid/(level-sill));
}

// Only bed-supported objects transfer the pressure reaction to the bed.
// Moving wood instead uses free-body drag and buoyancy. Raster work occurs
// on a change of support or pose, never on a change of camera.
export function updateSupports(shore){
 const {pools,props,sea}=shore;
 if(!pools?.screens||!Number.isFinite(sea?.seaLevel))return;
 const current=shore.grounded??=new Map();
 let changed=false;
 const ceiling=Math.ceil(sea.seaLevel*2)*.5+.35;
 for(const [id,s] of current){
  const st=props.dynamicGroups.get(id);
  if(!st||s.st!==st||st.held||st.g.spent||!(st.sleeping||st.embedded||st.locked)||
     st.dx!==s.x||st.dy!==s.y||st.dz!==s.z||st.yaw!==s.yaw||st.pitch!==s.pitch||st.roll!==s.roll||ceiling!==s.ceiling||
     st.g.indices.length!==s.count){
   current.delete(id);changed=true;
  }
 }
 for(const [id,st] of props.dynamicGroups){
  if(!st.wood||st.held||st.g.spent||!(st.sleeping||st.embedded||st.locked)||current.has(id))continue;
  current.set(id,{st,x:st.dx,y:st.dy,z:st.dz,yaw:st.yaw,pitch:st.pitch,roll:st.roll,count:st.g.indices.length,ceiling});
  changed=true;
 }
 if(!changed)return;
 const patch=new Map();
 for(const {st} of current.values())for(const i of st.g.indices)section(patch,st.tile.ellipsoids[i],ceiling);
 if(patch.size||pools.screenCells?.length)pools.screens(mergeSections(patch));
}
