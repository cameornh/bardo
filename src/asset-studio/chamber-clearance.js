// Morphological opening on the nonuniform wall grid. Sweep rectangles in
// yz. Their intersection along x is a set of empty runs. Every point in
// a run at least d wide is covered by some d-wide interval, including at
// either end. The width test is in metres, never in voxel counts.
//
// Two words encode a row (the vessel grid is at most 36 cells wide).
// Erode z then y with OR of solid masks, open the x runs, then dilate in
// reverse order. No per-box prefix queries or 3D coverage buffers.
function spans(c,d){
 const pairs=[];
 for(let i=0;i<c.length-1;i++){
  let j=i+1;
  while(j<c.length&&c[j]-c[i]<d)j++;
  if(j<c.length)pairs.push(i,j);
  j=i;
  while(j>=0&&c[i+1]-c[j]<d)j--;
  if(j>=0&&c[i]-c[j]>=d)pairs.push(j,i+1);
 }
 return pairs;
}

export function clearance({cuts,n,solid}){
 const [nx,ny,nz]=n,rows=ny*nz;
 if(nx>64)throw Error('Vessel row exceeds mask width');
 const occ=new Uint32Array(2*rows),covered=new Uint32Array(2*rows);
 const slab=new Uint32Array(2*ny),open=new Uint32Array(2*ny);
 const rank=new Int16Array(solid.length).fill(-1);
 let left=0;
 for(let j=0,k=0;j<rows;j++)for(let i=0;i<nx;i++,k++){
  if(solid[k])occ[2*j+(i>>>5)]|=1<<i;
  else left++;
 }
 const x=cuts[0];
 for(let r=0;left&&r<=40;r++){
  const d=2**(1-r/2);
  if(x[nx]-x[0]<d)continue;
  const ys=spans(cuts[1],d),zs=spans(cuts[2],d);
  if(!ys.length||!zs.length)continue;
  covered.fill(0);
  for(let iz=0;iz<zs.length;iz+=2){
   const z=2*ny*zs[iz],w=2*ny*zs[iz+1];
   slab.fill(0);open.fill(0);
   for(let k=z;k<w;k+=2*ny)for(let j=0;j<2*ny;j++)slab[j]|=occ[k+j];
   for(let iy=0;iy<ys.length;iy+=2){
    const y=2*ys[iy],v=2*ys[iy+1];
    let lo=0,hi=0,a=0,b=0;
    for(let j=y;j<v;j+=2){lo|=slab[j];hi|=slab[j+1];}
    let start=0;
    while(start<nx){
     const end=lo?31-Math.clz32(lo&-lo):hi?63-Math.clz32(hi&-hi):nx;
     if(x[end]-x[start]>=d){
      if(start<32)a|=(-1<<start)&(end>=32?-1:(1<<end)-1);
      if(end>32)b|=(-1<<Math.max(0,start-32))&(end===64?-1:(1<<(end-32))-1);
     }
     if(lo)lo&=lo-1;else hi&=hi-1;
     start=end+1;
    }
    for(let j=y;j<v;j+=2){open[j]|=a;open[j+1]|=b;}
   }
   for(let k=z;k<w;k+=2*ny)for(let j=0;j<2*ny;j++)covered[k+j]|=open[j];
  }
  for(let j=0,k=0;j<rows;j++)for(let i=0;i<nx;i++,k++){
   if(rank[k]<0&&(covered[2*j+(i>>>5)]&(1<<i))){rank[k]=r;left--;}
  }
 }
 return rank;
}
