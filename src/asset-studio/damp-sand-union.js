// Only the foot of a supported pile joins the terrain. A contact footprint
// per packet keeps overhangs free, even when their island touches elsewhere.
function fade(t){
 t=Math.min(1,Math.max(0,t));
 return t*t*(3-2*t);
}

// The surface mesh and loose-prop contacts sample the same compact kernels.
export const SAND_ISO=.23;
export function packetKernel(wet){
 const width=1.24+.55*wet*(2-wet);
 const gain=wet?(Math.exp(-1.5)-.00775)/(Math.exp(-1.5*(1.24/width)**2)-.00775):1;
 return {width,gain};
}

export function apronWidth(r,wet,gap,distance){
 return 1.85*r*fade((1.35-gap/r)/.35)*fade(wet*2)*fade((3.15-distance/r)/1.3);
}

export function bedKernel(t){
 return t>=1?0:t<.5?1-4/3*Math.max(-.8,t):4/3*(1-t)**2;
}

export function joinSandBed(mesh,island,origin,cell,bed){
 const {size:n,field,isolation:iso}=mesh;
 const reach=mesh.bedReach??=new Float32Array(n*n);
 reach.fill(0);
 for(const p of island.packets){
  if(p.held||p.sphereHeld||p.group.grip)continue;
  const {x,y,z}=p.position,r=p.radius;
  const wet=p.shoreWet??p.group.surfaceMoisture??p.group.wet;
  if(!(wet>0))continue;
  const gap=y-bed.height(x,z);
  if(gap>=1.35*r)continue;
  const ix=(x-origin.x)/cell.x,iz=(z-origin.z)/cell.z;
  const dx=cell.x/r,dz=cell.z/r;
  for(let k=Math.max(1,Math.ceil(iz-3.15/dz));k<=Math.min(n-2,iz+3.15/dz);k++)
   for(let i=Math.max(1,Math.ceil(ix-3.15/dx));i<=Math.min(n-2,ix+3.15/dx);i++){
    const distance=Math.sqrt(((i-ix)*dx)**2+((k-iz)*dz)**2);
    const width=apronWidth(r,wet,gap,distance*r);
    reach[i+n*k]=Math.max(reach[i+n*k],width);
   }
 }
 // Add a quadratic ground kernel to the same density field. Sink it just enough
 // that the apron disappears under the real triangles before its boundary.
 for(let k=1;k<n-1;k++)for(let i=1;i<n-1;i++){
  const width=reach[i+n*k];
  if(!width)continue;
  const h=bed.height(origin.x+i*cell.x,origin.z+k*cell.z)-.026*width;
  const mid=(h-origin.y)/cell.y,band=width/cell.y;
  for(let j=Math.max(1,Math.floor(mid)-2);j<=Math.min(n-2,mid+band);j++){
   // Linear near the join so coarse cells interpolate the ground plane
   // exactly. Ease out at the top to preserve the free surface.
   const t=(j-mid)/band;
   const kernel=bedKernel(t);
   field[i+n*(j+n*k)]+=iso*kernel*fade(band);
  }
 }
}
