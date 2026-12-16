// Grains still have separate mass, velocity and capillary bonds. Combine
// touching footprints only for extraction, including disconnected dry grains.
export function mantleIslands(islands){
 const output=[],patches=new Map();
 for(const island of islands){
  const p=island.packets.find(p=>p.strandFace);
  if(!p){output.push(island);continue;}
  const id=p.strandId;
  let groups=patches.get(id);
  if(!groups)patches.set(id,groups=[]);
  const pile=groups.find(g=>g.material===island.material&&
   g.anchor.distanceToSquared(p.position)<(8*Math.min(g.radius,island.radius))**2);
  if(!pile){
   const group={...island,anchor:p.position,packets:island.packets.slice(),mantle:true};
   groups.push(group);output.push(group);
  }else{
   pile.packets.push(...island.packets);pile.wet=Math.max(pile.wet,island.wet);
   pile.radius=Math.max(pile.radius,island.radius);pile.bounds=null;
  }
 }
 return output;
}

// Spread one volume over a shallow, tapering footprint. Evaluate the
// supporting surface at each column so the apron curves around a log
// and retreats at a broken edge. The underside intersects the support.
export function addMantle(grid,p,origin,cell){
 const {field,size:n,isolation}=grid,{x,z}=p.position,r=p.radius;
 const wet=p.shoreWet??p.group.surfaceMoisture??p.group.wet??0;
 const reach=(2.31-.27*wet)*r,peak=4*r**3/(1.43*reach**2);
 const ix=(x-origin.x)/cell.x,iz=(z-origin.z)/cell.z;
 for(let k=Math.max(1,Math.floor(iz-reach/cell.z));k<=Math.min(n-2,iz+reach/cell.z);k++)
  for(let i=Math.max(1,Math.floor(ix-reach/cell.x));i<=Math.min(n-2,ix+reach/cell.x);i++){
   const u=origin.x+cell.x*i,v=origin.z+cell.z*k;
   const d=((u-x)**2+(v-z)**2)/reach**2;
   if(d>=1)continue;
   const h=p.strandFace.height(u,v);
   if(!Number.isFinite(h)||Math.abs(h-p.strandSeat)>1.45*r)continue;
   const height=peak*(1-d)**1.1,base=(h-origin.y)/cell.y;
   const w=Math.max(.33*r,cell.y*.84);
   for(let j=Math.max(1,Math.floor(base-1.55*w/cell.y));j<=Math.min(n-2,base+(height+w*1.6)/cell.y);j++){
    const y=(j-base)*cell.y;
    const f=Math.max(0,y+.15*w)/(height+.16*w);
    const density=Math.exp(-1.48*f*f-1.45*Math.min(0,y/w)**2);
    field[i+n*(j+n*k)]+=isolation*4.35*density*Math.min(1,5*(1-d));
   }
  }
}
